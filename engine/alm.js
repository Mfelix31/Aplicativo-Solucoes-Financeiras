/*
 * Motor de cálculo — Gestão de Ativos e Passivos (ALM) e risco de juros da carteira bancária (IRRBB)
 * --------------------------------------------------------------
 * Funções puras, sem acesso ao DOM. Funcionam no navegador
 * (window.AlmEngine) e no Node (require), para testes. Usado por alm.html.
 *
 * CONVENÇÕES (Circular BCB 3.876/2018, texto consolidado até a Resolução BCB 592/2026)
 * - Choques padronizados (art. 11, § 2º-B, e Anexo I) para juros em reais, prefixados e pós-fixados:
 *   paralelo 400 pb, curto 500 pb, longo 300 pb.
 *       curto(t) = R_curto · e^(−t/4)      longo(t) = R_longo · (1 − e^(−t/4))
 *       1 paralelo de alta  = +R_paralelo          2 paralelo de baixa = −R_paralelo
 *       3 curto de alta     = +curto(t)            4 curto de baixa    = −curto(t)
 *       5 steepener         = −0,65·|curto(t)| + 0,9·|longo(t)|
 *       6 flattener         = +0,8·|curto(t)| − 0,6·|longo(t)|
 * - Sinal (art. 3º, IV e V): ΔEVE = EVE base − EVE chocado e ΔNII = NII base − NII chocado.
 *   Positivo = perda. O número regulatório zera os ganhos (max(0, ·)); aqui eles aparecem negativos.
 * - ΔEVE simplificado: curva plana na taxa base (desconto contínuo, r = ln(1 + taxa)), fluxo de cada linha
 *   com os juros pela própria taxa, descontado na data em que reprecifica.
 * - ΔNII (art. 23, § 4º): ΔR · Σ fluxo(t) · (t − 1), só com o principal que reprecifica em até 1 ano,
 *   nos dois cenários paralelos.
 * - Cenário próprio ("Selic daqui a 12 meses"): a Selic anda em linha reta de hoje até o valor esperado.
 *   ΔNII: o pós-fixado acompanha a trajetória, −d · fluxo · (1 − t²) / 2; o prefixado que reprecifica em t
 *   trava a taxa do dia, d · fluxo · t · (t − 1). Dá cerca de metade de um choque instantâneo de mesmo tamanho.
 *   ΔEVE: curva já no nível esperado (choque paralelo d).
 * - Reapreçamento: pós-fixado (CDI) no próximo dia útil (t = 1/252), seja qual for o prazo.
 *   Prefixado "vence": tudo no prazo informado. Prefixado "amortiza": parcelas mensais iguais até o prazo.
 *   Prazo em dias corridos (t = dias ÷ 365). Prefixado com prazo 0 é tratado como 1 dia útil.
 *   Sem vencimento (depósito à vista, poupança): parcelas mensais iguais até o prazo comportamental informado,
 *   sem reapreçamento antes; a escolha "vence/amortiza" não se aplica.
 * - Liquidez: o principal entra na data de vencimento do contrato (o pós-fixado também), sem renovação.
 * - Duration: média dos prazos dos fluxos ponderada pelo valor presente na taxa base.
 *   DGAP = D_ativo − (VP passivo ÷ VP ativo) · D_passivo.
 * - Sem pré-pagamento, resgate antecipado nem opcionalidades.
 *   Serve para gestão e projeção, não para o reporte regulatório.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.AlmEngine = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /** Anexo I da Circular 3.876 (redação da Resolução BCB 592, de 30/09/2026), juros em reais, em pontos-base */
  const CHOQUES_BRL = { paralelo: 400, curto: 500, longo: 300, fonte: 'Circular BCB 3.876/2018, Anexo I (Res. BCB 592/2026)' };
  const UM_DIA_UTIL = 1 / 252;

  const curto = t => CHOQUES_BRL.curto * Math.exp(-t / 4);
  const longo = t => CHOQUES_BRL.longo * (1 - Math.exp(-t / 4));

  /** os seis cenários do art. 11, na ordem da Tabela IRRBB1; f(t) devolve o choque em pontos-base */
  const CENARIOS = [
    { chave: 'paralelo_alta', nome: 'Paralelo de alta', paralelo: true, f: () => CHOQUES_BRL.paralelo },
    { chave: 'paralelo_baixa', nome: 'Paralelo de baixa', paralelo: true, f: () => -CHOQUES_BRL.paralelo },
    { chave: 'curto_alta', nome: 'Curto de alta', paralelo: false, f: t => curto(t) },
    { chave: 'curto_baixa', nome: 'Curto de baixa', paralelo: false, f: t => -curto(t) },
    { chave: 'steepener', nome: 'Steepener', paralelo: false, f: t => -0.65 * Math.abs(curto(t)) + 0.9 * Math.abs(longo(t)) },
    { chave: 'flattener', nome: 'Flattener', paralelo: false, f: t => 0.8 * Math.abs(curto(t)) - 0.6 * Math.abs(longo(t)) }
  ];

  /** choque (pb) do cenário no prazo t (anos) */
  function choque(chave, t) {
    const c = CENARIOS.find(x => x.chave === chave);
    if (!c) throw new Error('cenário desconhecido: ' + chave);
    return c.f(t);
  }

  /** faixas do mapa de gaps (anos) */
  const FAIXAS = [
    [0, 1 / 12, 'Até 1 mês'], [1 / 12, 0.25, '1 a 3 meses'], [0.25, 0.5, '3 a 6 meses'], [0.5, 1, '6 a 12 meses'],
    [1, 2, '1 a 2 anos'], [2, 3, '2 a 3 anos'], [3, 5, '3 a 5 anos'], [5, 10, '5 a 10 anos'], [10, Infinity, 'Acima de 10 anos']
  ];

  /** número em texto brasileiro ("14,45", "1.234,5" ou "14.45") → número; vazio → 0; inválido → NaN */
  function lerNumero(texto) {
    let s = String(texto == null ? '' : texto).trim();
    if (s === '') return 0;
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    const n = Number(s);
    return Number.isFinite(n) ? n : NaN;
  }

  /**
   * valor em reais digitado de qualquer jeito → número.
   * Aceita "R$ 1.130.000.000,00", "1130000000", "1,13 bi", "403 mi", "11,8 mil". Vazio → 0; inválido → NaN.
   * Sem vírgula, o ponto é separador de milhar ("1.130" = 1130).
   */
  function lerValor(texto) {
    let s = String(texto == null ? '' : texto).toLowerCase().replace(/r\$|\s| /g, '');
    if (s === '') return 0;
    let mult = 1;
    if (s.endsWith('mil')) { mult = 1e3; s = s.slice(0, -3); }
    else if (s.endsWith('bi')) { mult = 1e9; s = s.slice(0, -2); }
    else if (s.endsWith('mi')) { mult = 1e6; s = s.slice(0, -2); }
    s = s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/\./g, '');
    if (!/^-?\d+(\.\d+)?$/.test(s)) return NaN;
    return Number(s) * mult;
  }

  /** indexadores aceitos: prefixado, pós-fixado (CDI) e sem vencimento (depósito à vista, poupança) */
  const INDEXADORES = ['pre', 'pos', 'sv'];

  /**
   * parcelas de principal (sem sinal) de uma linha.
   * porVencimento = false: datas de reapreçamento (o pós-fixado reprecifica em 1 dia útil).
   * porVencimento = true: datas de vencimento do contrato, para o mapa de liquidez.
   * devolve [{ t (anos), valor, pos (true se reprecifica pelo CDI) }]
   */
  function parcelas(linha, porVencimento) {
    const saldo = Number(linha.saldo) || 0, prazo = Number(linha.prazo) || 0;
    if (saldo <= 0) return [];
    const pos = linha.indexador === 'pos';
    if ((pos && !porVencimento) || prazo <= 0) return [{ t: porVencimento ? 1 / 365 : UM_DIA_UTIL, valor: saldo, pos }];
    const T = prazo / 365;
    const vence = linha.indexador === 'sv' ? false : linha.fluxo === 'vence';
    if (vence) return [{ t: T, valor: saldo, pos: false }];
    const n = Math.max(1, Math.round(T * 12)), lista = [];
    for (let i = 1; i <= n; i++) lista.push({ t: T * i / n, valor: saldo / n, pos: false });
    return lista;
  }

  /**
   * fluxos de reapreçamento de uma linha do balanço.
   * linha: { lado: 'ativo'|'passivo', indexador: 'pre'|'pos'|'sv', saldo (R$), taxa (% a.a.), prazo (dias), fluxo: 'amortiza'|'vence' }
   * devolve [{ t (anos), cf (principal + juros, com sinal), principal (com sinal), pos }]; ativo positivo, passivo negativo.
   */
  function fluxos(linha) {
    const sinal = linha.lado === 'passivo' ? -1 : 1, taxa = (Number(linha.taxa) || 0) / 100;
    return parcelas(linha, false).map(p => ({
      t: p.t, cf: sinal * p.valor * (p.pos ? 1 : Math.pow(1 + taxa, p.t)), principal: sinal * p.valor, pos: p.pos
    }));
  }

  /**
   * ΔEVE e ΔNII (R$, positivo = perda) de cada cenário.
   * params: { taxaBase (% a.a.), escala (1 = choque oficial), selicAlvo (% a.a. ou null) }
   * Com selicAlvo, acrescenta o cenário próprio, com a Selic chegando aos poucos a selicAlvo em 12 meses.
   */
  function simular(linhas, params) {
    const p = Object.assign({ taxaBase: 13.75, escala: 1, selicAlvo: null }, params);
    const r = Math.log(1 + p.taxaBase / 100);
    const todos = linhas.flatMap(fluxos);
    const lista = CENARIOS.map(c => ({ chave: c.chave, nome: c.nome, paralelo: c.paralelo, f: t => c.f(t) * p.escala }));
    if (p.selicAlvo != null && Number.isFinite(p.selicAlvo)) {
      const d = (p.selicAlvo - p.taxaBase) * 100;
      lista.push({ chave: 'proprio', nome: 'Seu cenário', paralelo: true, gradual: true, f: () => d });
    }
    return lista.map(c => {
      let eve = 0, nii = null;
      for (const { t, cf } of todos) {
        const d = c.f(t) / 10000;
        eve += cf * (Math.exp(-r * t) - Math.exp(-Math.max(r + d, 0) * t));
      }
      if (c.paralelo) {
        nii = 0;
        for (const { t, principal, pos } of todos) {
          if (t > 1) continue;
          const d = c.f(t) / 10000;
          if (!c.gradual) nii += d * principal * (t - 1);
          else if (pos) nii -= d * principal * (1 - t * t) / 2;
          else nii += d * principal * t * (t - 1);
        }
      }
      return { chave: c.chave, nome: c.nome, eve, nii };
    });
  }

  /** mapa de gaps de reapreçamento (principal), por faixa, com o acumulado */
  function gaps(linhas) {
    const todos = linhas.flatMap(fluxos);
    let acumulado = 0;
    return FAIXAS.map(([de, ate, nome]) => {
      let ativo = 0, passivo = 0;
      for (const f of todos) if (f.t > de && f.t <= ate) { if (f.principal > 0) ativo += f.principal; else passivo -= f.principal; }
      acumulado += ativo - passivo;
      return { nome, ativo, passivo, gap: ativo - passivo, acumulado };
    });
  }

  /** faixas do mapa de liquidez (dias) */
  const FAIXAS_LIQUIDEZ = [[0, 30, 'Até 30 dias'], [30, 90, '31 a 90 dias'], [90, 180, '91 a 180 dias'], [180, 360, '181 a 360 dias'], [360, 720, '1 a 2 anos'], [720, Infinity, 'Acima de 2 anos']];

  /** mapa de liquidez: principal que vence em cada faixa (entradas = ativo, saídas = passivo), sem renovação */
  function liquidez(linhas) {
    let acumulado = 0;
    return FAIXAS_LIQUIDEZ.map(([de, ate, nome]) => {
      let entradas = 0, saidas = 0;
      for (const l of linhas) for (const p of parcelas(l, true)) {
        const dias = p.t * 365;
        if (dias > de && dias <= ate) { if (l.lado === 'passivo') saidas += p.valor; else entradas += p.valor; }
      }
      acumulado += entradas - saidas;
      return { nome, entradas, saidas, gap: entradas - saidas, acumulado };
    });
  }

  /** duration (anos) do ativo e do passivo e gap de duration, com os fluxos descontados na taxa base */
  function duration(linhas, params) {
    const p = Object.assign({ taxaBase: 13.75 }, params);
    const r = Math.log(1 + p.taxaBase / 100);
    let vpA = 0, tA = 0, vpP = 0, tP = 0;
    for (const { t, cf } of linhas.flatMap(fluxos)) {
      const vp = Math.abs(cf) * Math.exp(-r * t);
      if (cf > 0) { vpA += vp; tA += vp * t; } else { vpP += vp; tP += vp * t; }
    }
    const ativo = vpA ? tA / vpA : NaN, passivo = vpP ? tP / vpP : NaN;
    return { ativo, passivo, gap: vpA ? ativo - (vpP / vpA) * (Number.isFinite(passivo) ? passivo : 0) : NaN };
  }

  /** efeito de +1 ponto percentual de Selic (choque paralelo instantâneo de 100 pb) na margem (ΔNII) e no valor (ΔEVE) */
  function sensibilidade1pp(linhas, params) {
    const p = Object.assign({ taxaBase: 13.75 }, params, { escala: 0.25, selicAlvo: null });
    const alta = simular(linhas, p)[0];
    return { nii: alta.nii, eve: alta.eve };
  }

  /**
   * semáforo de limite: uso = valor ÷ limite. Abaixo de 80% → 'ok'; de 80% a 100% → 'atencao'; acima → 'acima'.
   * Sem limite (vazio ou ≤ 0) ou valor inválido → null.
   */
  function semaforo(valorPct, limitePct) {
    if (limitePct == null || !(limitePct > 0) || !Number.isFinite(valorPct)) return null;
    const uso = valorPct / limitePct * 100;
    return { uso, nivel: uso > 100 ? 'acima' : uso >= 80 ? 'atencao' : 'ok', texto: uso > 100 ? 'acima do limite' : uso >= 80 ? 'perto do limite' : 'dentro do limite' };
  }

  /** margem financeira de 12 meses no cenário base: Σ saldo × taxa dos ativos − Σ saldo × taxa dos passivos */
  function margem(linhas) {
    return linhas.reduce((m, l) => {
      const v = (Number(l.saldo) || 0) * (Number(l.taxa) || 0) / 100;
      return m + (l.lado === 'passivo' ? -v : v);
    }, 0);
  }

  /** indicadores de um balanço */
  function resumo(linhas, params) {
    const s = simular(linhas, params), g = gaps(linhas);
    let ativo = 0, passivo = 0, ativoPos = 0, passivoPos = 0;
    for (const l of linhas) {
      const v = Number(l.saldo) || 0;
      if (l.lado === 'passivo') { passivo += v; if (l.indexador === 'pos') passivoPos += v; }
      else { ativo += v; if (l.indexador === 'pos') ativoPos += v; }
    }
    const achar = k => s.find(x => x.chave === k);
    const piorEve = s.reduce((a, b) => (b.eve > a.eve ? b : a));
    const piorNii = s.filter(x => x.nii != null && x.chave !== 'proprio').reduce((a, b) => (b.nii > a.nii ? b : a));
    return {
      ativo, passivo, gapPos: ativoPos - passivoPos, gap12m: g[3].acumulado, margem: margem(linhas),
      niiAlta: achar('paralelo_alta').nii, niiBaixa: achar('paralelo_baixa').nii,
      niiProprio: achar('proprio') ? achar('proprio').nii : null,
      piorEve: { chave: piorEve.chave, nome: piorEve.nome, valor: piorEve.eve },
      piorNii: { chave: piorNii.chave, nome: piorNii.nome, valor: piorNii.nii },
      cenarios: s, gaps: g, liquidez: liquidez(linhas),
      duration: duration(linhas, params), sensibilidade1pp: sensibilidade1pp(linhas, params)
    };
  }

  /**
   * linhas que fecham o balanço das operações planejadas.
   * Mais ativo que passivo → a diferença vira captação pós (funding); mais passivo → aplicação pós (sobra).
   * opcoes: { fechar (bool), taxaFunding (% a.a.), taxaAplicacao (% a.a.) }
   */
  function fecharBalanco(operacoes, opcoes) {
    const o = Object.assign({ fechar: true, taxaFunding: 14.75, taxaAplicacao: 13.65 }, opcoes);
    if (!o.fechar) return [];
    const liquido = operacoes.reduce((s, l) => s + (l.lado === 'passivo' ? -1 : 1) * (Number(l.saldo) || 0), 0);
    if (Math.abs(liquido) < 0.005) return [];
    return liquido > 0
      ? [{ nome: 'Funding automático', lado: 'passivo', indexador: 'pos', saldo: liquido, taxa: o.taxaFunding, prazo: 0, fluxo: 'vence' }]
      : [{ nome: 'Sobra aplicada', lado: 'ativo', indexador: 'pos', saldo: -liquido, taxa: o.taxaAplicacao, prazo: 0, fluxo: 'vence' }];
  }

  /** compara o balanço de hoje com o balanço acrescido das operações planejadas (e do fechamento) */
  function projetar(base, operacoes, opcoes, params) {
    const extras = operacoes.concat(fecharBalanco(operacoes, opcoes));
    const projetado = base.concat(extras);
    return { hoje: resumo(base, params), projetado: resumo(projetado, params), extras };
  }

  /**
   * registro do histórico mês a mês: só o resumo dos números de uma data-base ("aaaa-mm"), sem a tabela.
   * r = resumo(...); params = { taxaBase, nivel1 }. Data-base inválida → null.
   */
  function registroHistorico(dataBase, r, params) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(dataBase || ''))) return null;
    const p = Object.assign({ taxaBase: 13.75, nivel1: 0 }, params);
    const num = v => (Number.isFinite(v) ? Math.round(v * 100) / 100 : null);
    return {
      dataBase, taxaBase: p.taxaBase, margem: num(r.margem), gap12m: num(r.gap12m),
      piorNii: num(r.piorNii.valor), piorNiiNome: r.piorNii.nome, niiPctMargem: num(r.margem > 0 ? r.piorNii.valor / r.margem * 100 : NaN),
      piorEve: num(r.piorEve.valor), piorEveNome: r.piorEve.nome, evePctNivel1: num(p.nivel1 > 0 ? r.piorEve.valor / p.nivel1 * 100 : NaN),
      dgap: num(r.duration.gap), nii1pp: num(r.sensibilidade1pp.nii)
    };
  }

  /** junta um registro ao histórico: substitui a mesma data-base e ordena do mais antigo ao mais novo */
  function mesclarHistorico(lista, registro) {
    const outros = (Array.isArray(lista) ? lista : []).filter(h => h && h.dataBase !== registro.dataBase);
    return outros.concat([registro]).sort((a, b) => String(a.dataBase).localeCompare(String(b.dataBase)));
  }

  /* ---------- arquivo do balanço base (fica no computador de quem usa; nunca no repositório) ---------- */
  const FORMATO_ARQUIVO = 'alm-balanco';

  /** conteúdo do arquivo do balanço base: { formato, versao, dataBase, linhas } com números */
  function arquivoBalanco(linhas, dataBase) {
    return {
      formato: FORMATO_ARQUIVO, versao: 1, dataBase: /^\d{4}-(0[1-9]|1[0-2])$/.test(String(dataBase || '')) ? dataBase : null,
      linhas: linhas.map(l => ({
        lado: l.lado === 'passivo' ? 'passivo' : 'ativo', indexador: INDEXADORES.includes(l.indexador) ? l.indexador : 'pre',
        produto: String(l.produto || '').slice(0, 40), saldo: Number(l.saldo) || 0, taxa: Number(l.taxa) || 0, prazo: Number(l.prazo) || 0,
        fluxo: l.fluxo === 'vence' ? 'vence' : 'amortiza'
      }))
    };
  }

  const semAcento = s => String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

  /** uma linha vinda de texto ou JSON → linha do motor; null se o lado não for reconhecido */
  function normalizarLinha(c) {
    const lado = semAcento(c.lado);
    const ladoOk = lado.startsWith('a') ? 'ativo' : lado.startsWith('p') && lado !== 'pre' && lado !== 'pos' ? 'passivo' : null;
    if (!ladoOk) return null;
    const ix = semAcento(c.indexador);
    const indexador = ix.startsWith('pos') ? 'pos' : (ix.startsWith('sem') || ix === 'sv') ? 'sv' : 'pre';
    const fl = semAcento(c.fluxo);
    const fluxo = fl.startsWith('v') ? 'vence' : fl.startsWith('a') ? 'amortiza' : (ladoOk === 'ativo' ? 'amortiza' : 'vence');
    const num = (v, f) => (typeof v === 'number' ? v : f(v));
    const saldo = num(c.saldo, lerValor), taxa = num(c.taxa, lerNumero), prazo = num(c.prazo, lerNumero);
    if (![saldo, taxa, prazo].every(Number.isFinite) || saldo < 0 || prazo < 0) return null;
    return { lado: ladoOk, indexador, produto: String(c.produto || '').slice(0, 40), saldo, taxa, prazo, fluxo };
  }

  /**
   * lê o arquivo do balanço base: o JSON salvo pelo app ou uma tabela de texto (CSV com ";" ou tabulação),
   * com as colunas Lado, Indexador, Produto, Saldo, Taxa, Prazo e Fluxo, nessa ordem.
   * devolve { dataBase, linhas, ignoradas (números das linhas) } ou { erro }.
   */
  function lerArquivoBalanco(texto) {
    const t = String(texto == null ? '' : texto).replace(/^\uFEFF/, '').trim();
    if (!t) return { erro: 'arquivo vazio' };
    if (t[0] === '{') {
      let o;
      try { o = JSON.parse(t); } catch (e) { return { erro: 'o arquivo não é um JSON válido' }; }
      if (!o || o.formato !== FORMATO_ARQUIVO || !Array.isArray(o.linhas)) return { erro: 'o arquivo não é um balanço salvo por este app' };
      const linhas = [], ignoradas = [];
      o.linhas.forEach((l, i) => { const n = l && normalizarLinha(l); if (n) linhas.push(n); else ignoradas.push(i + 1); });
      if (!linhas.length) return { erro: 'nenhuma linha válida no arquivo' };
      return { dataBase: /^\d{4}-(0[1-9]|1[0-2])$/.test(String(o.dataBase || '')) ? o.dataBase : null, linhas, ignoradas };
    }
    const linhas = [], ignoradas = [];
    t.split(/\r?\n/).forEach((txt, i) => {
      if (!txt.trim()) return;
      const c = txt.split(/\t|;/).map(s => s.trim());
      const n = normalizarLinha({ lado: c[0], indexador: c[1], produto: c[2], saldo: c[3], taxa: c[4], prazo: c[5], fluxo: c[6] });
      if (n) linhas.push(n);
      else if (i > 0 || !/lado/.test(semAcento(c[0]))) ignoradas.push(i + 1);
    });
    if (!linhas.length) return { erro: 'nenhuma linha reconhecida (a primeira coluna precisa ser Ativo ou Passivo)' };
    return { dataBase: null, linhas, ignoradas };
  }

  return {
    CHOQUES_BRL, CENARIOS, FAIXAS, FAIXAS_LIQUIDEZ, INDEXADORES, UM_DIA_UTIL, choque, lerNumero, lerValor, parcelas, fluxos, simular, gaps,
    liquidez, duration, sensibilidade1pp, semaforo, margem, resumo, fecharBalanco, projetar, registroHistorico, mesclarHistorico,
    arquivoBalanco, lerArquivoBalanco
  };
});
