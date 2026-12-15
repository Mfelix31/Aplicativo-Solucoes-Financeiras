/*
 * ALM e Risco de Juros (alm.html) — lógica da página.
 * Lê o balanço e as operações digitados, chama o motor (engine/alm.js) e desenha tabelas e gráficos.
 * O balanço fica só na memória da página (use "Copiar tabela" para levar). Exceção do projeto, só neste módulo:
 * o histórico mês a mês guarda o resumo de cada data-base no localStorage (chave HIST_CHAVE), nunca a tabela.
 * Etapas: 1 balanço de hoje (com o resumo no topo), 2 liquidez, 3 projeção, 4 conceitos.
 */
(function(){
'use strict';
const E = window.AlmEngine;
const $ = id => document.getElementById(id);
const {brl, curto, esc} = Formato;

/* ---------- formatação ---------- */
/** porcentagem já em pontos percentuais (14,6 → "14,6%") */
const pp = (v, c = 1) => Number.isFinite(v) ? v.toLocaleString('pt-BR', {minimumFractionDigits: c, maximumFractionDigits: c}) + '%' : '—';
const sinalBrl = v => (v > 0.005 ? '+ ' : '') + brl(v);
/** delta em que positivo é perda (convenção da Circular 3.876) → "Perda de R$ x" ou "Ganho de R$ x" */
const perdaGanho = v => !Number.isFinite(v) ? '—' : Math.abs(v) < 0.005 ? brl(0) : (v > 0 ? 'Perda de ' : 'Ganho de ') + brl(Math.abs(v));
const anos = v => Number.isFinite(v) ? v.toLocaleString('pt-BR', {minimumFractionDigits: 2, maximumFractionDigits: 2}) + ' anos' : '—';
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
/** "2026-10" → "out/2026" */
const mesAno = t => { const m = /^(\d{4})-(\d{2})$/.exec(String(t || '').trim()); return m && +m[2] >= 1 && +m[2] <= 12 ? MESES[+m[2] - 1] + '/' + m[1] : ''; };
/** selo do semáforo de limite (ou '' sem limite) */
const selo = s => s ? ' <span class="semaforo ' + s.nivel + '">' + esc(s.texto) + ' (' + pp(s.uso, 0) + ' do limite)</span>' : '';
/** campo de dinheiro: o que foi digitado vira "R$ x.xxx,xx" ao sair do campo */
const textoMoeda = t => { const s = String(t == null ? '' : t).trim(); if(!s) return ''; const v = E.lerValor(s); return Number.isFinite(v) ? brl(v) : s; };

/* ---------- tabela de choques (etapa 1) ---------- */
const LEITURA = {
  paralelo_alta: ['Aperto monetário forte que contamina toda a curva', 'Balanço passivo-sensível: capta pós ou curto e empresta pré e longo. Perde margem e valor.'],
  paralelo_baixa: ['Ciclo amplo de cortes de juros', 'Balanço ativo-sensível: muito ativo pós (caixa na central, crédito CDI+) contra passivo que não cai junto.'],
  curto_alta: ['Copom sobe forte e o longo quase não se mexe', 'Quem tem gap negativo até 1 ou 2 anos: captação pós financiando crédito pré curto.'],
  curto_baixa: ['Corte rápido concentrado na ponta curta', 'Quem tem gap positivo curto: aplicações de liquidez diária e crédito pós grandes contra captação pré.'],
  steepener: ['Curto cai e longo sobe: corte com piora de risco fiscal ou de inflação futura', 'Quem tem ativo prefixado longo (acima de 4 ou 5 anos) financiado no curto.'],
  flattener: ['Curto sobe e longo cai: aperto com credibilidade', 'Quem tem ativo prefixado de curto e médio prazo (até uns 3 anos) contra passivo pós.']
};
function desenharChoques(){
  const fmt = v => (v > 0 ? '+' : '') + Math.round(v);
  $('tbChoques').innerHTML = E.CENARIOS.map(c =>
    '<tr><td><strong>' + esc(c.nome) + '</strong></td>' +
    [0.25, 1, 5, 10].map(t => '<td class="n">' + fmt(E.choque(c.chave, t)) + '</td>').join('') +
    '<td>' + esc(LEITURA[c.chave][0]) + '</td><td>' + esc(LEITURA[c.chave][1]) + '</td></tr>').join('');
}

/* ---------- mercado (etapa 1, recolhido) ---------- */
function desenharMercado(){
  const M = window.IrrbbMercado;
  if(!M){ $('mercadoLista').textContent = '—'; return; }
  $('mercadoFonte').textContent = 'Fonte: ' + M.fonte + ', coletado em ' + M.coletadoEm + '.';
  const lista = M.instituicoes.slice().sort((a, b) => b.eve_pct_n1 - a.eve_pct_n1);
  const max = Math.max(16, ...lista.map(i => Math.max(i.eve_pct_n1, i.nii_pct_n1)));
  const larg = v => Math.max(0, Math.min(100, v / max * 100)).toFixed(2);
  $('mercadoLista').innerHTML = lista.map(i =>
    '<div class="barra-linha"><div class="barra-nome">' + esc(i.instituicao) + ' <small>' + esc(i.ano) + '</small></div>' +
    '<div class="barra-trilho" style="--ref:' + larg(15) + '%;">' +
      '<div class="barra b-eve' + (i.eve_pct_n1 > 15 ? ' alerta' : '') + '" style="--w:' + larg(i.eve_pct_n1) + '%;"><span>' + pp(i.eve_pct_n1) + '</span></div>' +
      '<div class="barra b-nii" style="--w:' + larg(i.nii_pct_n1) + '%;"><span>' + pp(i.nii_pct_n1) + '</span></div>' +
    '</div></div>').join('');
}

/* ---------- linhas do balanço e das operações ---------- */
let seq = 1;
const base = [];
const operacoes = [];
const novaLinha = (lado, extra) => Object.assign({id: seq++, lado, indexador: 'pre', produto: '', saldo: '', taxa: '', prazo: '', fluxo: lado === 'ativo' ? 'amortiza' : 'vence', usar: true, relatorio: null}, extra || {});

const EXEMPLO = [
  ['ativo', 'pre', 'Empréstimo', 'R$ 300.000.000,00', '24', '1200', 'amortiza'],
  ['ativo', 'pre', 'Crédito rural', 'R$ 120.000.000,00', '12,5', '600', 'amortiza'],
  ['ativo', 'pos', 'Empréstimo', 'R$ 80.000.000,00', '14,5', '900', 'amortiza'],
  ['ativo', 'pos', 'Aplicação na central', 'R$ 40.000.000,00', '13,65', '0', 'vence'],
  ['passivo', 'pos', 'RDC', 'R$ 380.000.000,00', '14,6', '10', 'vence'],
  ['passivo', 'pos', 'LCA', 'R$ 90.000.000,00', '11,8', '60', 'vence'],
  ['passivo', 'pre', 'Repasse', 'R$ 60.000.000,00', '11,5', '1100', 'amortiza']
];
const deLista = ([lado, indexador, produto, saldo, taxa, prazo, fluxo]) => novaLinha(lado, {indexador, produto, saldo, taxa, prazo, fluxo});

/** converte a linha digitada para o motor; devolve null (e o motivo) se algum número for inválido */
function paraMotor(l){
  const saldo = E.lerValor(l.saldo), taxa = E.lerNumero(l.taxa), prazo = E.lerNumero(l.prazo);
  const erro = !Number.isFinite(saldo) ? 'saldo' : !Number.isFinite(taxa) ? 'taxa' : !Number.isFinite(prazo) ? 'prazo' : (saldo < 0 || prazo < 0) ? 'valor negativo' : null;
  return erro ? {erro} : {linha: Object.assign({lado: l.lado, indexador: l.indexador, produto: l.produto, saldo, taxa, prazo, fluxo: l.fluxo}, l.relatorio ? {relatorio: l.relatorio} : {})};
}

function opcoes(lista, atual){
  return lista.map(([v, t]) => '<option value="' + v + '"' + (v === atual ? ' selected' : '') + '>' + t + '</option>').join('');
}
function htmlLinha(l, comUsar){
  return (comUsar ? '<td><input type="checkbox" data-k="usar" aria-label="Usar esta operação"' + (l.usar ? ' checked' : '') + '></td>' : '') +
    '<td><select data-k="lado" aria-label="Lado">' + opcoes([['ativo', 'Ativo'], ['passivo', 'Passivo']], l.lado) + '</select></td>' +
    '<td><select data-k="indexador" aria-label="Indexador">' + opcoes([['pre', 'Pré'], ['pos', 'Pós'], ['sv', 'Sem vencimento']], l.indexador) + '</select></td>' +
    '<td><input type="text" data-k="produto" maxlength="60" aria-label="' + (comUsar ? 'Descrição' : 'Produto') + '" value="' + esc(l.produto) + '"></td>' +
    '<td><input type="text" inputmode="decimal" class="dinheiro" data-k="saldo" aria-label="Saldo em reais" placeholder="R$ 0,00" value="' + esc(textoMoeda(l.saldo)) + '"></td>' +
    '<td><input type="text" inputmode="decimal" class="num" data-k="taxa" aria-label="Taxa ao ano" value="' + esc(l.taxa) + '"></td>' +
    '<td><input type="text" inputmode="decimal" class="num" data-k="prazo" aria-label="Prazo médio em dias" value="' + esc(l.prazo) + '"></td>' +
    '<td><select data-k="fluxo" aria-label="Fluxo">' + opcoes([['amortiza', 'Amortiza até o prazo'], ['vence', 'Vence no prazo']], l.fluxo) + '</select></td>' +
    '<td><button type="button" class="btn-rm" aria-label="Remover linha">×</button></td>';
}
function desenharLinhas(lista, tbodyId, vazioId, comUsar){
  const tb = $(tbodyId);
  tb.innerHTML = '';
  $(vazioId).classList.toggle('hidden', lista.length > 0);
  lista.forEach(l => {
    const tr = document.createElement('tr');
    tr.innerHTML = htmlLinha(l, comUsar);
    if(l.relatorio){ tr.classList.add('do-relatorio'); tr.title = 'Linha do relatório de IRRBB: o resultado de hoje usa o ΔEVE e o ΔNII oficiais desta linha. Saldo e prazo podem ser alterados para simular.'; }
    tr.querySelectorAll('[data-k]').forEach(el => {
      const k = el.dataset.k;
      const ev = (el.tagName === 'SELECT' || el.type === 'checkbox') ? 'change' : 'input';
      // mudar lado, indexador ou fluxo de uma linha do relatório de IRRBB desliga a conciliação dela (vira linha comum do motor)
      el.addEventListener(ev, () => { l[k] = el.type === 'checkbox' ? el.checked : el.value; if(l.relatorio && (k === 'lado' || k === 'indexador' || k === 'fluxo')){ l.relatorio = null; tr.classList.remove('do-relatorio'); } recalcular(); });
      if(k === 'saldo') el.addEventListener('blur', () => { const f = textoMoeda(el.value); if(f !== el.value){ el.value = f; l.saldo = f; recalcular(); } });
    });
    tr.querySelector('.btn-rm').addEventListener('click', () => {
      lista.splice(lista.indexOf(l), 1);
      desenharLinhas(lista, tbodyId, vazioId, comUsar);
      recalcular();
    });
    tb.appendChild(tr);
  });
}
const desenharBase = () => desenharLinhas(base, 'linhasBase', 'baseVazia', false);
const desenharOps = () => desenharLinhas(operacoes, 'linhasOps', 'opsVazia', true);

/* ---------- copiar e colar ---------- */
const CAB = ['Lado', 'Indexador', 'Produto', 'Saldo', 'Taxa', 'Prazo', 'Fluxo'];
function copiarTabela(){
  const linhas = [CAB.join('\t')].concat(base.map(l => [l.lado, l.indexador === 'pos' ? 'pós' : l.indexador === 'sv' ? 'sem vencimento' : 'pré', l.produto, textoMoeda(l.saldo), l.taxa, l.prazo, l.fluxo === 'vence' ? 'vence' : 'amortiza'].join('\t')));
  const texto = linhas.join('\n');
  const ok = () => { $('colarMsg').textContent = 'Tabela copiada: cole numa planilha ou de volta aqui.'; };
  if(navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(texto).then(ok, () => { $('colarTexto').value = texto; $('colarMsg').textContent = 'Copie o texto da caixa abaixo.'; });
  else { $('colarTexto').value = texto; $('colarMsg').textContent = 'Copie o texto da caixa abaixo.'; }
  $('colarTexto').closest('details').open = true;
}
const semAcento = s => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
function colar(){
  const linhas = $('colarTexto').value.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  const novas = [], ignoradas = [];
  linhas.forEach((txt, i) => {
    const c = txt.split(/\t|;/).map(s => s.trim());
    const lado = semAcento(c[0]);
    const ladoOk = lado.startsWith('a') ? 'ativo' : lado.startsWith('p') && lado !== 'pre' && lado !== 'pos' ? 'passivo' : null;
    if(!ladoOk){ if(i > 0 || !/lado/.test(lado)) ignoradas.push(i + 1); return; }
    const ix = semAcento(c[1] || '');
    const idx = ix.startsWith('pos') ? 'pos' : (ix.startsWith('sem') || ix === 'sv') ? 'sv' : 'pre';
    const fluxo = semAcento(c[6] || '').startsWith('v') ? 'vence' : semAcento(c[6] || '').startsWith('a') ? 'amortiza' : (ladoOk === 'ativo' ? 'amortiza' : 'vence');
    novas.push(novaLinha(ladoOk, {indexador: idx, produto: c[2] || '', saldo: textoMoeda(c[3] || ''), taxa: c[4] || '', prazo: c[5] || '', fluxo}));
  });
  if(!novas.length){ $('colarMsg').textContent = 'Nenhuma linha reconhecida. A primeira coluna precisa ser Ativo ou Passivo.'; return; }
  base.splice(0, base.length, ...novas);
  desenharBase();
  recalcular();
  $('colarMsg').textContent = novas.length + ' linha(s) carregada(s)' + (ignoradas.length ? '; ignoradas: ' + ignoradas.join(', ') : '') + '.';
}

/* ---------- balanço base em arquivo (no computador de quem usa) ---------- */
const msgBase = t => { $('baseMsg').textContent = t; };
const textoTaxa = v => v.toLocaleString('pt-BR', {maximumFractionDigits: 6, useGrouping: false});
function salvarBase(){
  const validas = base.map(l => ({l, r: paraMotor(l)})).filter(x => x.r.linha);
  if(!validas.length){ msgBase('Preencha o balanço antes de salvar.'); return; }
  const arq = E.arquivoBalanco(validas.map(x => Object.assign({}, x.r.linha, {produto: x.l.produto})), $('dataBase').value);   // linhas do relatório levam o campo relatorio
  const blob = new Blob([JSON.stringify(arq, null, 2)], {type: 'application/json'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'balanco-base-' + (arq.dataBase || 'sem-data-base') + '.json';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  msgBase('Arquivo salvo com ' + arq.linhas.length + ' linha(s)' + (validas.length < base.length ? '; linhas com erro ficaram de fora' : '') + '.');
}
/** relatório "IRRBB e Risco de Mercado" (.xlsx): lido no próprio navegador por assets/xlsx-leve.js, nada é enviado */
async function carregarRelatorio(arquivo){
  if(arquivo.size > 20e6){ msgBase('Arquivo grande demais (mais de 20 MB).'); return; }
  let r;
  try {
    const {abas} = await XlsxLeve.ler(await arquivo.arrayBuffer());
    r = E.lerRelatorioIrrbb(abas, {taxaBase: E.lerNumero($('taxaBase').value) || 13.75});
  } catch(e){ msgBase('Não consegui ler a planilha: ' + (e && e.message ? e.message : 'formato inesperado') + '.'); return; }
  if(!r){ msgBase('Não carreguei: a planilha não tem as abas EVE (P3), NII (P3) e ALM (P3) do relatório de IRRBB.'); return; }
  if(!r.linhas.length){ msgBase('Não carreguei: nenhuma linha com saldo no relatório.'); return; }
  base.splice(0, base.length, ...r.linhas.map(l => novaLinha(l.lado, {indexador: l.indexador, produto: l.produto, saldo: brl(l.saldo), taxa: textoTaxa(l.taxa), prazo: String(l.prazo), fluxo: l.fluxo, relatorio: l.relatorio})));
  if(r.dataBase) $('dataBase').value = r.dataBase;
  if(r.pr) $('pr').value = brl(r.pr);
  if(!$('limEve').value.trim()) $('limEve').value = '15';
  if(!$('limNii').value.trim()) $('limNii').value = '14';
  $('escala').value = '100';
  $('baseFonte').textContent = 'Balanço do relatório de IRRBB' + (r.cooperativa ? ' · ' + r.cooperativa : '') + (r.dataBase ? ' · ' + mesAno(r.dataBase) : '') + '.';
  $('conciliacao').open = true;
  desenharBase();
  recalcular();
  const s = r.somaLinhas, o = r.oficial, bate = (a, b) => a == null ? '' : Math.abs(a - b) <= 1 ? ' (bate com a aba Limites)' : ' (aba Limites: ' + brl(a) + ')';
  msgBase(r.linhas.length + ' linha(s) do relatório' + (r.dataBase ? ', data-base ' + mesAno(r.dataBase) : '') + (r.pr ? ', PR ' + brl(r.pr) : '') +
    '. Paralelo de alta: ΔEVE ' + perdaGanho(s.eveAlta) + bate(o.eveAlta, s.eveAlta) + '; ΔNII ' + perdaGanho(s.niiAlta) + bate(o.niiAlta, s.niiAlta) + '.' + (r.avisos.length ? ' Atenção: ' + r.avisos.join('; ') + '.' : ''));
}
function carregarBase(arquivo){
  if(!arquivo) return;
  if(/\.xlsx$/i.test(arquivo.name)){ carregarRelatorio(arquivo); return; }
  if(arquivo.size > 2e6){ msgBase('Arquivo grande demais para um balanço (mais de 2 MB).'); return; }
  const leitor = new FileReader();
  leitor.onerror = () => msgBase('Não foi possível ler o arquivo.');
  leitor.onload = () => {
    const r = E.lerArquivoBalanco(leitor.result);
    if(r.erro){ msgBase('Não carreguei: ' + r.erro + '.'); return; }
    base.splice(0, base.length, ...r.linhas.map(l => novaLinha(l.lado, {indexador: l.indexador, produto: l.produto, saldo: brl(l.saldo), taxa: textoTaxa(l.taxa), prazo: String(l.prazo), fluxo: l.fluxo, relatorio: l.relatorio || null})));
    if(r.dataBase) $('dataBase').value = r.dataBase;
    desenharBase();
    recalcular();
    msgBase(r.linhas.length + ' linha(s) carregada(s)' + (r.dataBase ? ', data-base ' + mesAno(r.dataBase) : '') + (r.ignoradas.length ? '; ignoradas: ' + r.ignoradas.join(', ') : '') + '.');
  };
  leitor.readAsText(arquivo);
}

/* ---------- balanço base que vem com o app (dados/alm-balanco-base.js) ---------- */
function usarBasePadrao(){
  const B = window.AlmBalancoBase;
  if(!B || !Array.isArray(B.linhas)) return false;
  base.splice(0, base.length, ...B.linhas.map(l => novaLinha(l.lado, {indexador: l.indexador, produto: l.produto, saldo: brl(l.saldo), taxa: textoTaxa(l.taxa), prazo: String(l.prazo), fluxo: l.fluxo})));
  if(B.dataBase) $('dataBase').value = B.dataBase;
  $('baseFonte').textContent = 'A página abre com o balanço base: ' + B.fonte + '.';
  return true;
}

/* ---------- parâmetros ---------- */
function params(){
  const alvo = $('selicAlvo').value.trim();
  return {
    taxaBase: E.lerNumero($('taxaBase').value),
    escala: E.lerNumero($('escala').value) / 100,
    selicAlvo: alvo === '' ? null : E.lerNumero(alvo),
    pr: E.lerValor($('pr').value),
    limNii: $('limNii').value.trim() === '' ? null : E.lerNumero($('limNii').value),
    limEve: $('limEve').value.trim() === '' ? null : E.lerNumero($('limEve').value),
    dataBase: $('dataBase').value
  };
}
function validos(lista, rotulo){
  const linhas = [], erros = [];
  lista.forEach((l, i) => {
    const r = paraMotor(l);
    if(r.erro) erros.push(rotulo + ' ' + (i + 1) + ': ' + r.erro + ' inválido');
    else linhas.push(r.linha);
  });
  return {linhas, erros};
}

/* ---------- gráficos (SVG simples, nas cores do tema) ---------- */
function grafBarras(id, faixas, series, aria){
  const el = $(id);
  const W = Math.max(280, el.clientWidth || 600), H = 230, m = {t: 10, r: 8, b: W < 560 ? 64 : 30, l: 72};
  const todos = faixas.flatMap(f => series.map(s => f[s.k]));
  let lo = Math.min(0, ...todos), hi = Math.max(0, ...todos);
  if(lo === hi){ hi = 1; }
  const y = v => m.t + (hi - v) / (hi - lo) * (H - m.t - m.b);
  const bw = (W - m.l - m.r) / faixas.length, gb = bw * 0.75 / series.length;
  const ticks = [...new Set([lo, 0, hi])].map(v => '<line class="g-grade" x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + y(v) + '" y2="' + y(v) + '"/><text class="g-eixo" x="' + (m.l - 6) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + esc(curto(v)) + '</text>').join('');
  const barras = faixas.map((f, i) => series.map((s, j) => {
    const v = f[s.k], x = m.l + i * bw + bw * 0.125 + j * gb, y0 = y(Math.max(0, v)), h = Math.abs(y(v) - y(0));
    return '<rect class="' + s.cls + (v < 0 && s.neg ? ' neg' : '') + '" x="' + x.toFixed(1) + '" y="' + y0.toFixed(1) + '" width="' + Math.max(1, gb - 2).toFixed(1) + '" height="' + Math.max(0.5, h).toFixed(1) + '"><title>' + esc(f.nome + ' · ' + s.nome + ': ' + brl(v)) + '</title></rect>';
  }).join('')).join('');
  const rot = faixas.map((f, i) => {
    const x = m.l + i * bw + bw / 2;
    return W < 560 ? '<text class="g-eixo" transform="translate(' + x + ',' + (H - m.b + 12) + ') rotate(-35)" text-anchor="end">' + esc(f.nome) + '</text>' : '<text class="g-eixo" x="' + x + '" y="' + (H - m.b + 16) + '" text-anchor="middle">' + esc(f.nome) + '</text>';
  }).join('');
  el.innerHTML = '<svg width="' + W + '" height="' + H + '" role="img" aria-label="' + esc(aria) + '">' + ticks + '<line class="g-zero" x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + y(0) + '" y2="' + y(0) + '"/>' + barras + rot + '</svg>';
}

/* ---------- cálculo e desenho ---------- */
let ultimo = null;
function recalcular(){
  const p = params();
  const B = validos(base, 'Linha'), O = validos(operacoes.filter(o => o.usar), 'Operação');
  const erros = B.erros.concat(O.erros);
  if(!Number.isFinite(p.taxaBase)) erros.push('Taxa base inválida');
  if(!Number.isFinite(p.escala)) erros.push('Escala do choque inválida');
  if(p.selicAlvo != null && !Number.isFinite(p.selicAlvo)) erros.push('Selic do seu cenário inválida');
  if(!Number.isFinite(p.pr)) erros.push('PR inválido');
  if(p.limNii != null && !Number.isFinite(p.limNii)) erros.push('Limite de ΔNII inválido');
  if(p.limEve != null && !Number.isFinite(p.limEve)) erros.push('Limite de ΔEVE inválido');
  $('errBanner').textContent = erros.length ? 'Confira: ' + erros.join(' · ') + '. As linhas com erro ficam fora do cálculo.' : '';
  $('errBanner').classList.toggle('show', erros.length > 0);
  if(!Number.isFinite(p.taxaBase) || !Number.isFinite(p.escala) || (p.selicAlvo != null && !Number.isFinite(p.selicAlvo))){ limpar(); return; }
  if(!B.linhas.length){ limpar(); desenharResumo(null, p); desenharProjecao(null, p); return; }
  const op = {fechar: $('fecharBalanco').checked, taxaFunding: E.lerNumero($('taxaFunding').value), taxaAplicacao: E.lerNumero($('taxaAplicacao').value)};
  const proj = E.projetar(B.linhas, O.linhas, op, p);
  ultimo = {proj, p};
  desenharResumo(proj.hoje, p);
  desenharHoje(proj.hoje, p);
  desenharConciliacao(B.linhas, p);
  desenharLiquidez(proj.hoje);
  desenharProjecao(proj, p);
}
function limpar(){
  ultimo = null;
  ['kAtivo', 'kPassivo', 'kGapPos', 'kMargem', 'kDurAtivo', 'kDurPassivo', 'kDgap', 'k1pp', 'resEve', 'resNii'].forEach(id => { $(id).textContent = '—'; });
  ['resEveTxt', 'resNiiTxt'].forEach(id => { $(id).textContent = 'Preencha o balanço.'; });
  ['tbGaps', 'tbCenarios', 'tbComparacao', 'tbLiquidez', 'resLimites', 'tbConciliacao'].forEach(id => { $(id).innerHTML = ''; });
  $('conciliacao').classList.add('hidden');
  ['grafGaps', 'grafCenarios', 'grafGapsComp', 'grafLiquidez'].forEach(id => { $(id).innerHTML = ''; });
  desenharResumo(null, params());
}
/** resumo no topo: data-base, frase com o maior risco e quatro indicadores */
function desenharResumo(r, p){
  const db = mesAno(p.dataBase);
  $('resumoData').textContent = 'Data-base do balanço: ' + (db || 'não informada (campo nas premissas da etapa 1)') + '.';
  if(!r){
    $('resumoTexto').textContent = 'Preencha o balanço de hoje (etapa 1) ou carregue o exemplo fictício para ver o resumo.';
    ['rNii', 'rEve', 'r1pp', 'rDgap'].forEach(id => { $(id).textContent = '—'; });
    ['rNiiTxt', 'rEveTxt', 'r1ppTxt', 'rDgapTxt'].forEach(id => { $(id).innerHTML = ''; });
    return;
  }
  const n = r.piorNii, e = r.piorEve, s1 = r.sensibilidade1pp, d = r.duration, pr = p.pr > 0 ? p.pr : null;
  const niiPct = pr ? n.valor / pr * 100 : NaN, evePct = pr ? e.valor / pr * 100 : NaN, niiMg = r.margem > 0 ? n.valor / r.margem * 100 : NaN;
  let t = n.valor > 0
    ? 'O maior risco para o resultado é o ' + n.nome.toLowerCase() + ': a margem dos próximos 12 meses cairia ' + brl(n.valor) + (Number.isFinite(niiPct) ? ', ' + pp(niiPct) + ' do PR' : '') + (Number.isFinite(niiMg) ? ' (' + pp(niiMg) + ' da margem de ' + brl(r.margem) + ')' : '') + '.'
    : 'Nenhum choque paralelo reduz a margem dos próximos 12 meses (' + brl(r.margem) + ').';
  if(e.valor > 0 && Number.isFinite(evePct)) t += ' No valor econômico, o ' + e.nome.toLowerCase() + ' tira ' + brl(e.valor) + ', ' + pp(evePct) + ' do PR.';
  t += ' Cada 1 ponto de Selic a ' + (s1.nii > 0 ? 'mais' : 'menos') + ' tira cerca de ' + brl(Math.abs(s1.nii)) + ' da margem do ano.';
  if(r.niiProprio != null) t += ' No seu cenário (Selic a ' + pp(p.selicAlvo, 2) + ' em 12 meses, chegando aos poucos), a margem ' + (r.niiProprio > 0 ? 'perde ' : 'ganha ') + brl(Math.abs(r.niiProprio)) + '.';
  $('resumoTexto').textContent = t;
  $('rNii').textContent = brl(Math.max(0, n.valor));
  $('rNiiTxt').innerHTML = n.valor > 0 ? esc(n.nome) + (pr ? ' · ' + pp(niiPct) + ' do PR' + selo(E.semaforo(niiPct, p.limNii)) : ' · informe o PR para ver o %') : 'Sem perda nos cenários paralelos.';
  $('rEve').textContent = brl(Math.max(0, e.valor));
  $('rEveTxt').innerHTML = e.valor > 0 ? esc(e.nome) + (pr ? ' · ' + pp(evePct) + ' do PR' + selo(E.semaforo(evePct, p.limEve)) : ' · informe o PR para ver o %') : 'Nenhum cenário gera perda de valor.';
  $('r1pp').textContent = brl(Math.abs(s1.nii));
  $('r1ppTxt').textContent = (s1.nii > 0 ? 'Perda' : 'Ganho') + ' na margem do ano se a Selic subir 1 p.p. (o contrário se cair). No valor: ' + perdaGanho(s1.eve) + '.';
  $('rDgap').textContent = anos(d.gap);
  $('rDgapTxt').textContent = 'Ativo ' + anos(d.ativo) + ' × passivo ' + anos(d.passivo) + '. ' + (d.gap > 0 ? 'Positivo: alta de juros reduz o valor do balanço.' : 'Negativo: alta de juros aumenta o valor do balanço.');
}

/** conciliação das linhas do relatório de IRRBB: oficial × motor, por produto (etapa 1) */
function desenharConciliacao(linhas, p){
  const C = E.conciliacao(linhas, p);
  $('conciliacao').classList.toggle('hidden', !C.length);
  if(!C.length){ $('tbConciliacao').innerHTML = ''; $('concTexto').textContent = ''; return; }
  // aderência só onde o oficial pesa (≥ 0,1% do maior valor da coluna); linhas sem risco (sem remuneração, TR) ficam de fora
  const maxE = Math.max(...C.map(c => Math.abs(c.oficial.eveAlta))), maxN = Math.max(...C.map(c => Math.abs(c.oficial.niiAlta)));
  const ad = (m, o, ref) => !(Math.abs(o) > 0) || Math.abs(o) < (ref || 0) * 1e-3 ? '—' : pp(m / o * 100, 1);
  const T = {oe: 0, me: 0, on: 0, mn: 0};
  const linhasHtml = C.filter(c => Math.abs(c.oficial.eveAlta) + Math.abs(c.oficial.niiAlta) + Math.abs(c.motor.eveAlta) + Math.abs(c.motor.niiAlta) > 0.005).map(c => {
    T.oe += c.oficial.eveAlta; T.me += c.motor.eveAlta; T.on += c.oficial.niiAlta; T.mn += c.motor.niiAlta;
    return '<tr><td>' + esc(c.linha.produto || '') + '</td><td class="n">' + brl(c.oficial.eveAlta) + '</td><td class="n">' + brl(c.motor.eveAlta) + '</td><td class="n">' + ad(c.motor.eveAlta, c.oficial.eveAlta, maxE) + '</td><td class="n">' + brl(c.oficial.niiAlta) + '</td><td class="n">' + brl(c.motor.niiAlta) + '</td><td class="n">' + ad(c.motor.niiAlta, c.oficial.niiAlta, maxN) + '</td></tr>';
  });
  $('tbConciliacao').innerHTML = linhasHtml.join('') + '<tr class="total"><td>Total</td><td class="n">' + brl(T.oe) + '</td><td class="n">' + brl(T.me) + '</td><td class="n">' + ad(T.me, T.oe) + '</td><td class="n">' + brl(T.on) + '</td><td class="n">' + brl(T.mn) + '</td><td class="n">' + ad(T.mn, T.on) + '</td></tr>';
  $('concTexto').textContent = C.length + ' linha(s) vieram do relatório. Sozinho, o motor chega a ' + ad(T.me, T.oe) + ' do ΔEVE oficial no paralelo de alta; o ajuste de ' + brl(T.oe - T.me) + ' fecha a diferença. Aderência = motor ÷ oficial.';
}

/** mapa de liquidez (etapa 2) */
function desenharLiquidez(r){
  $('tbLiquidez').innerHTML = r.liquidez.map(g => '<tr><td>' + esc(g.nome) + '</td><td class="n">' + brl(g.entradas) + '</td><td class="n">' + brl(g.saidas) + '</td><td class="n' + (g.gap < 0 ? ' neg' : '') + '">' + brl(g.gap) + '</td><td class="n' + (g.acumulado < 0 ? ' neg' : '') + '">' + brl(g.acumulado) + '</td></tr>').join('');
  grafBarras('grafLiquidez', r.liquidez.map(g => ({nome: g.nome, ent: g.entradas, sai: -g.saidas})), [{k: 'ent', nome: 'Entradas', cls: 'b-ent'}, {k: 'sai', nome: 'Saídas', cls: 'b-sai'}], 'Entradas e saídas de principal por faixa de vencimento');
}

function desenharHoje(r, p){
  $('kAtivo').textContent = brl(r.ativo);
  $('kPassivo').textContent = brl(r.passivo);
  $('kGapPos').textContent = brl(r.gapPos);
  $('kMargem').textContent = brl(r.margem);
  $('kDurAtivo').textContent = anos(r.duration.ativo);
  $('kDurPassivo').textContent = anos(r.duration.passivo);
  $('kDgap').textContent = anos(r.duration.gap);
  $('k1pp').textContent = perdaGanho(r.sensibilidade1pp.nii);
  const n1 = p.pr > 0 ? p.pr : null;
  const e = r.piorEve, n = r.piorNii;
  $('resEve').textContent = brl(Math.max(0, e.valor));
  $('resEveTxt').textContent = e.valor <= 0 ? 'Nenhum cenário gera perda de valor.' : e.nome + (n1 ? ' · ' + pp(e.valor / n1 * 100) + ' do PR' : ' · informe o PR para ver o %');
  $('resNii').textContent = brl(Math.max(0, n.valor));
  $('resNiiTxt').textContent = n.valor <= 0 ? 'Nenhum cenário paralelo reduz a margem.' : n.nome + (n1 ? ' · ' + pp(n.valor / n1 * 100) + ' do PR' : ' · informe o PR para ver o %') + (r.margem > 0 ? ' · ' + pp(n.valor / r.margem * 100) + ' da margem de 12 meses' : '');
  $('tbGaps').innerHTML = r.gaps.map(g => '<tr><td>' + esc(g.nome) + '</td><td class="n">' + brl(g.ativo) + '</td><td class="n">' + brl(g.passivo) + '</td><td class="n' + (g.gap < 0 ? ' neg' : '') + '">' + brl(g.gap) + '</td><td class="n' + (g.acumulado < 0 ? ' neg' : '') + '">' + brl(g.acumulado) + '</td></tr>').join('');
  const niiPct = n1 ? Math.max(0, n.valor) / n1 * 100 : NaN, evePct = n1 ? Math.max(0, e.valor) / n1 * 100 : NaN;
  const linhaLimite = (rot, v, lim, falta) => '<p>' + esc(rot) + ': ' + (Number.isFinite(v) ? pp(v) + (lim != null ? ' · limite ' + pp(lim) + selo(E.semaforo(v, lim)) : ' · sem limite informado') : esc(falta)) + '</p>';
  $('resLimites').innerHTML = linhaLimite('Pior ΔNII / PR', niiPct, p.limNii, 'informe o PR') + linhaLimite('Pior ΔEVE / PR', evePct, p.limEve, 'informe o PR');
  $('tbCenarios').innerHTML = r.cenarios.map(c => '<tr><td>' + esc(c.chave === 'proprio' ? 'Seu cenário (Selic gradual)' : c.nome) + '</td><td class="n">' + perdaGanho(c.eve) + '</td><td class="n">' + (c.nii == null ? '—' : perdaGanho(c.nii)) + '</td><td class="n">' + (n1 ? pp(c.eve / n1 * 100) : '—') + '</td><td class="n">' + (c.nii == null || !n1 ? '—' : pp(c.nii / n1 * 100)) + '</td></tr>').join('');
  grafBarras('grafGaps', r.gaps.map(g => ({nome: g.nome, gap: g.gap})), [{k: 'gap', nome: 'Gap', cls: 'b-a', neg: true}], 'Gap de reapreçamento por faixa de prazo');
  grafBarras('grafCenarios', r.cenarios.map(c => ({nome: c.nome, eve: c.eve, nii: c.nii == null ? 0 : c.nii})), [{k: 'eve', nome: 'ΔEVE', cls: 'b-a'}, {k: 'nii', nome: 'ΔNII', cls: 'b-b'}], 'ΔEVE e ΔNII por cenário; positivo é perda');
}
function desenharProjecao(proj, p){
  if(!proj){
    $('tbComparacao').innerHTML = '<tr><td colspan="4" class="vazio">Preencha o balanço de hoje na etapa 1.</td></tr>';
    $('grafGapsComp').innerHTML = '';
    return;
  }
  const a = proj.hoje, b = proj.projetado, n1 = p.pr > 0 ? p.pr : null;
  // [rótulo, valor, tipo ('R' reais | 'P' %), direção boa (+1 maior é melhor, −1 menor é melhor, 0 neutro)]
  const L = [
    ['Ativo total', m => m.ativo, 'R', 0], ['Passivo total', m => m.passivo, 'R', 0],
    ['Gap pós-fixado (reprecifica em 1 dia)', m => m.gapPos, 'R', 0], ['Gap acumulado até 12 meses', m => m.gap12m, 'R', 0],
    ['Margem financeira de 12 meses', m => m.margem, 'R', 1],
    ['ΔNII no paralelo de alta', m => m.niiAlta, 'R', -1], ['ΔNII no paralelo de baixa', m => m.niiBaixa, 'R', -1]
  ];
  if(a.niiProprio != null) L.push(['ΔNII no seu cenário', m => m.niiProprio, 'R', -1]);
  L.push(['Pior ΔEVE (' + b.piorEve.nome.toLowerCase() + ')', m => m.piorEve.valor, 'R', -1]);
  if(n1){ L.push(['Pior ΔEVE / PR', m => m.piorEve.valor / n1 * 100, 'P', -1]); L.push(['ΔNII no paralelo de alta / PR', m => m.niiAlta / n1 * 100, 'P', -1]); }
  $('tbComparacao').innerHTML = L.map(([rot, f, tipo, dir]) => {
    const v0 = f(a), v1 = f(b), d = v1 - v0, igual = !Number.isFinite(d) || Math.abs(d) < 0.005;
    const fm = v => tipo === 'R' ? (dir < 0 ? perdaGanho(v) : brl(v)) : pp(v);
    const fd = igual ? '—' : tipo === 'R' ? sinalBrl(d) : (d > 0 ? '+' : '') + pp(d).replace('%', ' p.p.');
    const cls = igual || !dir ? '' : (d * dir > 0 ? ' bom' : ' neg');
    return '<tr><td>' + esc(rot) + '</td><td class="n">' + fm(v0) + '</td><td class="n">' + fm(v1) + '</td><td class="n' + cls + '">' + fd + '</td></tr>';
  }).join('');
  grafBarras('grafGapsComp', a.gaps.map((g, i) => ({nome: g.nome, hoje: g.gap, proj: b.gaps[i].gap})), [{k: 'hoje', nome: 'Hoje', cls: 'b-a'}, {k: 'proj', nome: 'Com as operações', cls: 'b-b'}], 'Gap por faixa, hoje e com as operações planejadas');
}

/* ---------- histórico mês a mês (localStorage, só o resumo) ---------- */
const HIST_CHAVE = 'alm-historico-v1';
function lerHistorico(){
  try { const v = JSON.parse(localStorage.getItem(HIST_CHAVE) || '[]'); return Array.isArray(v) ? v.filter(h => h && typeof h.dataBase === 'string') : []; }
  catch(e){ return []; }
}
function gravarHistorico(lista){
  try { if(lista.length) localStorage.setItem(HIST_CHAVE, JSON.stringify(lista)); else localStorage.removeItem(HIST_CHAVE); return true; }
  catch(e){ return false; }
}
const msgHist = t => { $('histMsg').textContent = t; };
function desenharHistorico(){
  const H = lerHistorico();
  $('histVazio').classList.toggle('hidden', H.length > 0);
  $('btnApagarHist').disabled = !H.length;
  $('tbHistorico').innerHTML = H.map(h => '<tr><td>' + esc(mesAno(h.dataBase) || h.dataBase) + '</td><td class="n">' + brl(h.margem) + '</td><td class="n' + (h.gap12m < 0 ? ' neg' : '') + '">' + brl(h.gap12m) + '</td><td class="n">' + perdaGanho(h.piorNii) + '</td><td class="n">' + pp(h.niiPctPR) + '</td><td class="n">' + perdaGanho(h.piorEve) + '</td><td class="n">' + pp(h.evePctPR) + '</td><td class="n">' + anos(h.dgap) + '</td><td><button type="button" class="btn-rm" data-db="' + esc(h.dataBase) + '" aria-label="Remover ' + esc(mesAno(h.dataBase)) + '">×</button></td></tr>').join('');
  $('tbHistorico').querySelectorAll('.btn-rm').forEach(b => b.addEventListener('click', () => {
    gravarHistorico(lerHistorico().filter(h => h.dataBase !== b.dataset.db));
    msgHist('Removido: ' + (mesAno(b.dataset.db) || b.dataset.db) + '.');
    desenharHistorico();
  }));
  if(H.length) grafBarras('grafHistorico', H.map(h => ({nome: mesAno(h.dataBase) || h.dataBase, eve: Number(h.piorEve) || 0, nii: Number(h.piorNii) || 0})), [{k: 'eve', nome: 'Pior ΔEVE', cls: 'b-a'}, {k: 'nii', nome: 'Pior ΔNII', cls: 'b-b'}], 'Pior ΔEVE e pior ΔNII por data-base');
  else $('grafHistorico').innerHTML = '';
}
function guardarMes(){
  const p = params();
  if(!ultimo){ msgHist('Preencha o balanço antes de guardar.'); return; }
  const reg = E.registroHistorico(p.dataBase, ultimo.proj.hoje, p);
  if(!reg){ msgHist('Preencha a data-base nas premissas antes de guardar.'); $('dataBase').focus(); return; }
  const existia = lerHistorico().some(h => h.dataBase === reg.dataBase);
  if(!gravarHistorico(E.mesclarHistorico(lerHistorico(), reg))){ msgHist('Este navegador não deixou guardar (modo privado ou armazenamento cheio).'); return; }
  msgHist((existia ? 'Atualizado: ' : 'Guardado: ') + mesAno(reg.dataBase) + '.');
  desenharHistorico();
}
let confirmarApagar = false;
function apagarHistorico(){
  if(!confirmarApagar){ confirmarApagar = true; $('btnApagarHist').textContent = 'Confirmar: apagar tudo'; msgHist('Clique de novo para apagar todos os meses.'); return; }
  confirmarApagar = false;
  $('btnApagarHist').textContent = 'Apagar o histórico';
  gravarHistorico([]);
  msgHist('Histórico apagado.');
  desenharHistorico();
}

/* ---------- navegação ---------- */
function irPara(n){
  document.querySelectorAll('.step-btn').forEach(b => b.classList.toggle('active', b.dataset.step == String(n)));
  document.querySelectorAll('.step-panel').forEach(p => p.classList.toggle('active', p.id === 'step-' + n));
  recalcular();
  window.scrollTo({top: 0, behavior: 'smooth'});
}
document.querySelectorAll('.step-btn').forEach(b => b.addEventListener('click', () => irPara(parseInt(b.dataset.step, 10))));
document.querySelectorAll('[data-goto]').forEach(b => b.addEventListener('click', () => irPara(parseInt(b.dataset.goto, 10))));

/* ---------- ligações ---------- */
$('btnAddAtivo').addEventListener('click', () => { base.push(novaLinha('ativo')); desenharBase(); recalcular(); });
$('btnAddPassivo').addEventListener('click', () => { base.push(novaLinha('passivo')); desenharBase(); recalcular(); });
$('btnExemplo').addEventListener('click', () => { base.splice(0, base.length, ...EXEMPLO.map(deLista)); desenharBase(); recalcular(); });
$('btnLimpar').addEventListener('click', () => { base.splice(0, base.length); desenharBase(); recalcular(); });
$('btnBasePadrao').addEventListener('click', () => { if(usarBasePadrao()){ desenharBase(); recalcular(); } });
$('btnCopiar').addEventListener('click', copiarTabela);
$('btnColar').addEventListener('click', colar);
$('btnOpAtivo').addEventListener('click', () => { operacoes.push(novaLinha('ativo', {usar: true})); desenharOps(); recalcular(); });
$('btnOpPassivo').addEventListener('click', () => { operacoes.push(novaLinha('passivo', {usar: true})); desenharOps(); recalcular(); });
['taxaBase', 'pr', 'escala', 'selicAlvo', 'limNii', 'limEve', 'dataBase', 'taxaFunding', 'taxaAplicacao'].forEach(id => $(id).addEventListener('input', recalcular));
$('btnImprimir').addEventListener('click', () => window.print());
$('btnGuardarMes').addEventListener('click', guardarMes);
$('btnSalvarBase').addEventListener('click', salvarBase);
$('btnCarregarBase').addEventListener('click', () => $('arquivoBase').click());
$('arquivoBase').addEventListener('change', e => { carregarBase(e.target.files[0]); e.target.value = ''; });
$('btnApagarHist').addEventListener('click', apagarHistorico);
$('fecharBalanco').addEventListener('change', recalcular);
$('pr').addEventListener('blur', () => { const f = textoMoeda($('pr').value); if(f !== $('pr').value){ $('pr').value = f; recalcular(); } });
window.addEventListener('resize', () => { desenharHistorico(); if(ultimo){ desenharHoje(ultimo.proj.hoje, ultimo.p); desenharLiquidez(ultimo.proj.hoje); desenharProjecao(ultimo.proj, ultimo.p); } });
Tema.ligarBotao($('btnTema'));

/* taxa base: Meta Selic de referência da plataforma */
const ref = window.ReferenciasMercado;
if(ref && ref.metaSelic){
  $('taxaBase').value = ref.metaSelic.valor.toLocaleString('pt-BR', {minimumFractionDigits: 2});
  $('taxaBaseHint').textContent = 'Meta Selic de referência (' + ref.metaSelic.fonte + ', conferida em ' + ref.metaSelic.conferidaEm + '). Troque se quiser.';
}

desenharChoques();
desenharMercado();
desenharHistorico();
$('btnBasePadrao').classList.toggle('hidden', !usarBasePadrao());
desenharBase();
desenharOps();
recalcular();
})();
