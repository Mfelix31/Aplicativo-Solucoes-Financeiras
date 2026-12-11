/*
 * Consultas ao Banco Central do Brasil — compartilhado pelas páginas.
 * Só busca e valida os dados; o texto mostrado ao usuário fica em cada página.
 *  - Meta Selic definida pelo Copom: SGS 432 (o CDI é estimado em Selic − 0,10 p.p.)
 *  - IPCA acumulado em 12 meses: SGS 13522
 *  - Expectativa de Selic de fim de ano: Boletim Focus (API Olinda), mediana mais recente
 *  - Dólar comercial PTAX de venda: SGS 1 (R$ por US$, diária)
 *  - TR mensal (poupança): SGS 226, período mensal que começa na data informada
 * Cada função lança erro se a rede falhar, demorar mais que o prazo ou o formato/valor vier inesperado.
 */
(function () {
  'use strict';
  const SPREAD_CDI_SELIC = 0.10; // p.p. entre o CDI e a Meta Selic
  const PRAZO_MS = 8000;         // depois disso a consulta é abandonada e a página usa a referência
  /** fetch com prazo: uma consulta lenta (o Focus costuma demorar) não segura a página */
  async function fetchComPrazo(url, opcoes, ms) {
    const ctl = typeof AbortController === 'function' ? new AbortController() : null;
    const t = ctl ? setTimeout(() => ctl.abort(), ms || PRAZO_MS) : null;
    try {
      return await fetch(url, Object.assign({}, opcoes, ctl ? { signal: ctl.signal } : {}));
    } finally { if (t) clearTimeout(t); }
  }
  /** confere a faixa plausível: uma mudança de escala na fonte (1375 no lugar de 13,75) não entra como dado atual */
  function naFaixa(v, min, max) {
    if (!(v >= min && v <= max)) throw new Error('valor fora da faixa esperada (' + v + ')');
    return v;
  }
  async function sgsUltimo(serie) {
    const resp = await fetchComPrazo('https://api.bcb.gov.br/dados/serie/bcdata.sgs.' + serie + '/dados/ultimos/1?formato=json');
    if (!resp.ok) throw new Error('resposta não OK');
    const data = await resp.json();
    if (!data || !data[0] || data[0].valor == null || data[0].valor === '') throw new Error('formato inesperado');
    const valor = parseFloat(String(data[0].valor).replace(',', '.'));
    if (!isFinite(valor)) throw new Error('valor inválido');
    return { valor, data: data[0].data };
  }
  /** últimos n valores (até 20) de uma série diária, do mais antigo ao mais recente */
  async function sgsUltimos(serie, n) {
    const resp = await fetchComPrazo('https://api.bcb.gov.br/dados/serie/bcdata.sgs.' + serie + '/dados/ultimos/' + n + '?formato=json');
    if (!resp.ok) throw new Error('resposta não OK');
    const data = await resp.json();
    if (!Array.isArray(data) || !data.length) throw new Error('formato inesperado');
    const pontos = data.map(d => ({ data: d.data, valor: parseFloat(String(d.valor).replace(',', '.')) })).filter(d => isFinite(d.valor) && d.valor > 0);
    if (!pontos.length) throw new Error('valor inválido');
    return pontos;
  }
  /** dias corridos entre "dd/mm/aaaa" e hoje */
  function diasDesde(dataBR) {
    const p = String(dataBR).split('/');
    if (p.length !== 3) return Infinity;
    return (Date.now() - new Date(+p[2], +p[1] - 1, +p[0]).getTime()) / 864e5;
  }
  /** último valor diário, a variação sobre o dia anterior e se está atualizado (até 7 dias corridos) */
  async function diaria(serie, min, max) {
    const pts = await sgsUltimos(serie, 2);
    const ult = pts[pts.length - 1], ant = pts.length > 1 ? pts[pts.length - 2] : null;
    if (!(ult.valor >= min && ult.valor <= max)) throw new Error('valor fora da faixa esperada');
    return { valor: ult.valor, data: ult.data, variacao: ant ? ult.valor / ant.valor - 1 : null, recente: diasDesde(ult.data) <= 7 };
  }
  /** {valor (R$ por US$), data, variacao, recente} — PTAX de venda */
  const dolarPtax = () => diaria(1, 1, 20);
  const dataBR = d => String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear();
  /**
   * {metaSelic, cdi, data} em % a.a.; data = início da vigência da taxa atual.
   * A série 432 vem preenchida até a próxima reunião do Copom (o "último" valor pode ter data futura),
   * por isso a consulta vai só até hoje e procura o dia em que a taxa atual começou a valer.
   */
  async function metaSelic() {
    const hoje = new Date(), ini = new Date(hoje.getTime() - 400 * 864e5);
    const resp = await fetchComPrazo('https://api.bcb.gov.br/dados/serie/bcdata.sgs.432/dados?formato=json&dataInicial=' +
      dataBR(ini) + '&dataFinal=' + dataBR(hoje));
    if (!resp.ok) throw new Error('resposta não OK');
    const data = await resp.json();
    if (!Array.isArray(data) || !data.length) throw new Error('formato inesperado');
    const pts = data.map(d => ({ data: d.data, valor: parseFloat(String(d.valor).replace(',', '.')) })).filter(d => isFinite(d.valor));
    if (!pts.length) throw new Error('valor inválido');
    const atual = naFaixa(pts[pts.length - 1].valor, 0.5, 50);
    let i = pts.length - 1;
    while (i > 0 && pts[i - 1].valor === atual) i--;
    return { metaSelic: atual, cdi: atual - SPREAD_CDI_SELIC, data: pts[i].data };
  }
  /** {valor, data, mesRef} — IPCA acumulado em 12 meses, em % */
  async function ipca12m() {
    const r = await sgsUltimo(13522);
    naFaixa(r.valor, -10, 50);
    const p = String(r.data).split('/');
    const meses = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
    return { valor: r.valor, data: r.data, mesRef: p.length === 3 ? meses[parseInt(p[1], 10) - 1] + '/' + p[2] : r.data };
  }
  /** {data, porAno: {ano: Selic esperada %}} — anos a partir de `anoMinimo` (inclusive) */
  async function focusSelic(anoMinimo) {
    const url = "https://olinda.bcb.gov.br/olinda/servico/Expectativas/versao/v1/odata/ExpectativasMercadoAnuais" +
      "?$top=60&$filter=Indicador%20eq%20'Selic'&$orderby=Data%20desc&$format=json&$select=Indicador,Data,DataReferencia,Mediana,baseCalculo";
    const resp = await fetchComPrazo(url);
    if (!resp.ok) throw new Error('resposta não OK');
    const json = await resp.json();
    const linhas = ((json && json.value) || []).filter(l => l.baseCalculo == null || l.baseCalculo === 0);
    if (!linhas.length) throw new Error('sem dados');
    const data = linhas[0].Data, porAno = {};
    linhas.filter(l => l.Data === data).forEach(l => {
      const a = parseInt(l.DataReferencia, 10), v = parseFloat(l.Mediana);
      if (a >= anoMinimo && v > 0 && v < 60) porAno[a] = v;
    });
    if (!Object.keys(porAno).length) throw new Error('sem anos futuros');
    return { data, porAno };
  }
  /**
   * {valor (% a.m.), de, ate, n} — TR mensal de referência para a poupança.
   * A SGS 226 publica uma TR para cada período mensal que começa num dia; ela cai nos períodos que começam
   * em fim de semana ou feriado. Para não depender do dia da consulta, usa a mediana dos últimos 20 períodos.
   */
  async function trMensal() {
    const resp = await fetchComPrazo('https://api.bcb.gov.br/dados/serie/bcdata.sgs.226/dados/ultimos/20?formato=json');
    if (!resp.ok) throw new Error('resposta não OK');
    const data = await resp.json();
    if (!Array.isArray(data) || !data.length) throw new Error('formato inesperado');
    const v = data.map(d => parseFloat(String(d.valor).replace(',', '.'))).filter(x => isFinite(x));
    if (v.length < Math.min(5, data.length)) throw new Error('valor inválido');
    v.forEach(x => naFaixa(x, 0, 2));
    const o = v.slice().sort((a, b) => a - b), m = o.length >> 1;
    return { valor: o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2, de: data[0].data, ate: data[data.length - 1].data, n: v.length };
  }
  window.BCB = { SPREAD_CDI_SELIC, PRAZO_MS, fetchComPrazo, metaSelic, ipca12m, focusSelic, dolarPtax, trMensal, diasDesde };
})();
