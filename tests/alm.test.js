// Testes do motor de ALM e IRRBB (engine/alm.js). Rodar: node --test tests/*.test.js
// Cada valor esperado foi conferido de forma independente: conta à mão (fórmula fechada)
// ou implementação à parte em Python do mesmo método, citada em cada teste.
const test = require('node:test');
const assert = require('node:assert/strict');
const A = require('../engine/alm.js');

const perto = (v, esperado, tol = 0.01, msg) => assert.ok(Math.abs(v - esperado) <= tol, `${msg || ''} esperado ${esperado}, veio ${v}`);
const linha = (lado, indexador, saldo, taxa, prazo, fluxo = 'amortiza') => ({ lado, indexador, saldo, taxa, prazo, fluxo });

test('choques do art. 11, § 2º-B, no prazo zero: curto = 500, longo = 0 (conta à mão)', () => {
  perto(A.choque('paralelo_alta', 0), 400);
  perto(A.choque('paralelo_baixa', 7), -400);
  perto(A.choque('curto_alta', 0), 500);
  perto(A.choque('curto_baixa', 0), -500);
  perto(A.choque('steepener', 0), -325);   // −0,65 × 500 + 0,9 × 0
  perto(A.choque('flattener', 0), 400);    //  0,8 × 500 − 0,6 × 0
});

test('choques em 1 e 10 anos batem com a fórmula exponencial (conta à mão)', () => {
  // curto(1) = 500·e^(−0,25) = 389,40; longo(1) = 300·(1 − e^(−0,25)) = 66,36
  perto(A.choque('curto_alta', 1), 389.40);
  perto(A.choque('steepener', 1), -0.65 * 389.4004 + 0.9 * 66.3598, 0.01);
  // curto(10) = 500·e^(−2,5) = 41,04; longo(10) = 300·(1 − e^(−2,5)) = 275,37
  perto(A.choque('flattener', 10), 0.8 * 41.0425 - 0.6 * 275.3745, 0.01);
  assert.equal(A.CHOQUES_BRL.paralelo, 400);
  assert.equal(A.CHOQUES_BRL.curto, 500);
  assert.equal(A.CHOQUES_BRL.longo, 300);
});

test('ΔEVE de um ativo prefixado de 1 ano à taxa base, paralelo de alta: choque somado à taxa anual (fórmula fechada)', () => {
  // fluxo = 100·1,1375; valor base = 100; chocado = 113,75 ÷ 1,1775 → ΔEVE = 100·(1 − 1,1375/1,1775) = 3,3970 (perda)
  const r = A.simular([linha('ativo', 'pre', 100, 13.75, 365, 'vence')], { taxaBase: 13.75 });
  perto(r[0].eve, 100 * (1 - 1.1375 / 1.1775), 1e-9);
  perto(r[1].eve, 100 * (1 - 1.1375 / 1.0975), 1e-9);  // na baixa o ativo vale mais: ganho
});

test('ΔNII de captação pós de R$ 100 no paralelo de alta: 0,04 × 100 × (1 − 1/252) (art. 23, § 4º, conta à mão)', () => {
  const r = A.simular([linha('passivo', 'pos', 100, 14, 30)], { taxaBase: 13.75 });
  perto(r[0].nii, 0.04 * 100 * (1 - 1 / 252), 1e-9);
  perto(r[1].nii, -0.04 * 100 * (1 - 1 / 252), 1e-9);
  assert.equal(r[2].nii, null, 'ΔNII só nos cenários paralelos');
});

test('exemplo fictício de 7 linhas confere com a conta à parte em Python (SAC, choque na taxa anual, ΔNII sobre o fluxo com juros)', () => {
  const ex = [
    linha('ativo', 'pre', 300e6, 24, 1200), linha('ativo', 'pre', 120e6, 12.5, 600), linha('ativo', 'pos', 80e6, 14.5, 900),
    linha('ativo', 'pos', 40e6, 13.65, 0), linha('passivo', 'pos', 380e6, 14.6, 10, 'vence'),
    linha('passivo', 'pos', 90e6, 11.8, 60, 'vence'), linha('passivo', 'pre', 60e6, 11.5, 1100)
  ];
  const r = A.simular(ex, { taxaBase: 13.75 });
  const esperado = {
    paralelo_alta: [16688062.07, 10095016.81], paralelo_baixa: [-18460807.84, -10095016.81],
    curto_alta: [13546977.69, null], curto_baixa: [-14589441.07, null], steepener: [-4960532.14, null], flattener: [8226489.13, null]
  };
  for (const c of r) {
    perto(c.eve, esperado[c.chave][0], 0.01, c.chave + ' ΔEVE');
    if (esperado[c.chave][1] == null) assert.equal(c.nii, null);
    else perto(c.nii, esperado[c.chave][1], 0.01, c.chave + ' ΔNII');
  }
  assert.equal(A.margem(ex), 31060000);
});

test('projeção: + R$ 5 mi de financiamento pré com funding pós automático (conta à mão)', () => {
  const op = [linha('ativo', 'pre', 5e6, 23.79, 957)];
  const extras = A.fecharBalanco(op, { fechar: true, taxaFunding: 14.75 });
  assert.equal(extras.length, 1);
  assert.equal(extras[0].lado, 'passivo');
  assert.equal(extras[0].saldo, 5e6);
  const p = A.projetar([], op, { fechar: true, taxaFunding: 14.75 }, { taxaBase: 13.75 });
  // margem: 5 mi × (23,79% − 14,75%) = R$ 452.000,00
  perto(p.projetado.margem, 452000, 1e-6);
  // ΔNII alta: funding 0,04·5 mi·(1 − 1/252) = 199.206,35 menos as parcelas do crédito (principal + juros do saldo
  // devedor, SAC) que vencem em até 1 ano, 0,04·Σ fluxoᵢ·(1 − tᵢ) → 146.606,08 (conta à parte em Python)
  perto(p.projetado.niiAlta, 146606.08, 0.01);
  assert.equal(p.hoje.margem, 0);
});

test('fechar o balanço: sobra de passivo vira aplicação; desligado não acrescenta nada', () => {
  const sobra = A.fecharBalanco([linha('passivo', 'pre', 2e6, 12, 365, 'vence')], { fechar: true, taxaAplicacao: 13.65 });
  assert.equal(sobra[0].lado, 'ativo');
  assert.equal(sobra[0].taxa, 13.65);
  assert.deepEqual(A.fecharBalanco([linha('ativo', 'pre', 1e6, 20, 365)], { fechar: false }), []);
  assert.deepEqual(A.fecharBalanco([linha('ativo', 'pre', 1e6, 20, 365), linha('passivo', 'pos', 1e6, 14, 0)], {}), []);
});

test('gaps: pós cai em "Até 1 mês" e o acumulado soma as faixas', () => {
  const g = A.gaps([linha('ativo', 'pre', 120, 12, 365, 'vence'), linha('passivo', 'pos', 100, 14, 900)]);
  assert.equal(g[0].passivo, 100);
  assert.equal(g[3].ativo, 120);
  assert.equal(g[3].acumulado, 20);
  assert.equal(g[g.length - 1].acumulado, 20);
});

test('leitura de valores: R$ completo, abreviado e número brasileiro', () => {
  assert.equal(A.lerValor('R$ 1.130.000.000,00'), 1130000000);
  assert.equal(A.lerValor('1,13 bi'), 1130000000);
  assert.equal(A.lerValor('403 mi'), 403000000);
  assert.equal(A.lerValor('11,8 mil'), 11800);
  assert.equal(A.lerValor('1.130'), 1130);
  assert.equal(A.lerValor(''), 0);
  assert.ok(Number.isNaN(A.lerValor('abc')));
  assert.equal(A.lerNumero('14,45'), 14.45);
  assert.equal(A.lerNumero('14.45'), 14.45);
  assert.equal(A.lerNumero(''), 0);
});

test('casos-limite: balanço vazio, taxa zero, saldo zero e prefixado com prazo 0 não geram NaN', () => {
  const vazio = A.resumo([], { taxaBase: 13.75 });
  assert.equal(vazio.ativo, 0);
  assert.equal(vazio.piorEve.valor, 0);
  for (const c of vazio.cenarios) assert.ok(Number.isFinite(c.eve));
  const r = A.resumo([linha('ativo', 'pre', 1000, 0, 0), linha('passivo', 'pre', 0, 10, 365)], { taxaBase: 0, escala: 0.5, selicAlvo: 12 });
  for (const c of r.cenarios) { assert.ok(Number.isFinite(c.eve)); if (c.nii != null) assert.ok(Number.isFinite(c.nii)); }
  assert.ok(Number.isFinite(r.niiProprio));
  assert.equal(A.fluxos(linha('ativo', 'pre', 1000, 10, 0))[0].t, A.UM_DIA_UTIL);
});

test('escala do choque e cenário próprio: escala 0,5 corta o paralelo pela metade', () => {
  const l = [linha('passivo', 'pos', 1000, 14, 10)];
  const cheio = A.simular(l, { taxaBase: 13.75, escala: 1 });
  const meio = A.simular(l, { taxaBase: 13.75, escala: 0.5 });
  perto(meio[0].nii, cheio[0].nii / 2, 1e-9);
});

test('seu cenário com Selic gradual: pós-fixado sente metade do choque instantâneo (conta à mão)', () => {
  // passivo pós de R$ 1.000, Selic de 13,75% para 11,75% em linha reta: ΔNII = −d·fluxo·(1 − t²)/2
  // d = −0,02, fluxo = −1.000, t = 1/252 → −10·(1 − 1/252²) (ganho de margem)
  const l = [linha('passivo', 'pos', 1000, 14, 10)];
  const s = A.simular(l, { taxaBase: 13.75, selicAlvo: 11.75 });
  const proprio = s.find(c => c.chave === 'proprio');
  perto(proprio.nii, -10 * (1 - 1 / (252 * 252)), 1e-9);
  const instantaneo = A.simular(l, { taxaBase: 13.75, escala: 0.5 })[1].nii;   // −200 pb de uma vez
  perto(proprio.nii / instantaneo, (1 + 1 / 252) / 2, 1e-9);                     // ≈ metade
  // prefixado que vence em 6 meses: renova com +1 p.p. (metade do caminho até +200 pb) pelos 6 meses restantes
  // ΔNII = d·fluxo·t·(t − 1), fluxo com juros = 1.000·1,12^0,5 → 0,02 · 1.058,30 · 0,5 · (−0,5) = −5,29 (ganho)
  const pre = A.simular([linha('ativo', 'pre', 1000, 12, 182.5, 'vence')], { taxaBase: 13.75, selicAlvo: 15.75 }).find(c => c.chave === 'proprio');
  perto(pre.nii, -5 * Math.sqrt(1.12), 1e-9);
  // o pior ΔNII regulatório olha só os paralelos, não o seu cenário
  assert.notEqual(A.resumo(l, { taxaBase: 13.75, selicAlvo: 30 }).piorNii.chave, 'proprio');
});

test('sem vencimento: parcelas mensais até o prazo comportamental, ignorando "vence" (conta à mão)', () => {
  const sv = linha('passivo', 'sv', 1200, 0, 365, 'vence');
  const f = A.fluxos(sv);
  assert.equal(f.length, 12);
  perto(f[0].principal, -100, 1e-9);
  perto(f[11].t, 1, 1e-9);
  const g = A.gaps([sv]);
  perto(g[0].passivo, 100, 1e-9);        // 1ª parcela em t = 1/12: faixa "Até 1 mês"
  perto(g[3].acumulado, -1200, 1e-9);
  // sem pós-fixado, a margem do ano não muda no paralelo de alta só pelo prazo: ΔNII = 0,04·Σ(−100)·(tᵢ − 1)
  const esperado = 0.04 * Array.from({ length: 12 }, (_, i) => -100 * ((i + 1) / 12 - 1)).reduce((a, b) => a + b, 0);
  perto(A.simular([sv], { taxaBase: 13.75 })[0].nii, esperado, 1e-9);
});

test('liquidez: pós-fixado entra no vencimento do contrato e o acumulado soma as faixas', () => {
  const L = A.liquidez([linha('passivo', 'pos', 500, 14.75, 9, 'vence'), linha('ativo', 'pre', 800, 20, 400, 'vence'), linha('ativo', 'pos', 300, 13, 100, 'vence')]);
  assert.equal(L[0].saidas, 500);       // RDC de 9 dias
  assert.equal(L[2].entradas, 300);     // pós de 100 dias, pelo vencimento (não 1 dia)
  assert.equal(L[4].entradas, 800);     // 400 dias: "1 a 2 anos"
  assert.equal(L[0].acumulado, -500);
  assert.equal(L[L.length - 1].acumulado, 600);
});

test('duration e DGAP: ativo de 1 ano contra passivo pós (fórmula fechada)', () => {
  // ativo pré de 100 vence em 1 ano à taxa base: VP = 100, D = 1. Passivo pós de 100: t = 1/252, VP = 100·e^(−r/252)
  const r = Math.log(1.1375), vpP = 100 * Math.exp(-r / 252);
  const d = A.duration([linha('ativo', 'pre', 100, 13.75, 365, 'vence'), linha('passivo', 'pos', 100, 14, 30)], { taxaBase: 13.75 });
  perto(d.ativo, 1, 1e-9);
  perto(d.passivo, 1 / 252, 1e-9);
  perto(d.gap, 1 - (vpP / 100) * (1 / 252), 1e-9);
  assert.ok(Number.isNaN(A.duration([], {}).gap));
});

test('histórico: registro só com o resumo, data-base válida e mesma data-base substituída', () => {
  const l = [linha('ativo', 'pre', 1000, 20, 730), linha('passivo', 'pos', 1000, 14, 10, 'vence')];
  const r = A.resumo(l, { taxaBase: 13.75 });
  const reg = A.registroHistorico('2026-10', r, { taxaBase: 13.75, pr: 500 });
  assert.equal(reg.dataBase, '2026-10');
  perto(reg.piorNii, Math.round(r.piorNii.valor * 100) / 100, 1e-9);
  perto(reg.evePctPR, Math.round(r.piorEve.valor / 500 * 100 * 100) / 100, 1e-9);
  perto(reg.niiPctPR, Math.round(r.piorNii.valor / 500 * 100 * 100) / 100, 1e-9);
  assert.equal(reg.margem, 60);                         // 1.000 × (20% − 14%)
  assert.ok(!('linhas' in reg), 'não guarda a tabela');
  assert.equal(A.registroHistorico('2026-13', r, {}), null);
  assert.equal(A.registroHistorico('', r, {}), null);
  assert.equal(A.registroHistorico('2026-09', r, {}).evePctPR, null);   // sem PR
  let h = A.mesclarHistorico([], reg);
  h = A.mesclarHistorico(h, Object.assign({}, reg, { dataBase: '2026-09' }));
  h = A.mesclarHistorico(h, Object.assign({}, reg, { margem: 99 }));
  assert.deepEqual(h.map(x => x.dataBase), ['2026-09', '2026-10']);
  assert.equal(h[1].margem, 99);
  assert.deepEqual(A.mesclarHistorico(null, reg).length, 1);
});

test('arquivo do balanço base: salvar e ler de volta dá o mesmo balanço; CSV e erros', () => {
  const l = [linha('ativo', 'pre', 300e6, 24, 1200), linha('passivo', 'sv', 50e6, 0, 720), linha('passivo', 'pos', 80e6, 14.6, 10, 'vence')];
  l[0].produto = 'Empréstimo';
  const arq = A.arquivoBalanco(l, '2026-10');
  assert.equal(arq.formato, 'alm-balanco');
  const lido = A.lerArquivoBalanco(JSON.stringify(arq));
  assert.equal(lido.dataBase, '2026-10');
  assert.deepEqual(lido.ignoradas, []);
  assert.deepEqual(lido.linhas, arq.linhas);
  assert.equal(A.arquivoBalanco(l, '2026-13').dataBase, null);
  // tabela de texto com cabeçalho, ";" e valores abreviados
  const csv = '\uFEFFLado;Indexador;Produto;Saldo;Taxa;Prazo;Fluxo\nAtivo;Pré;Empréstimo;2,81 bi;24,13;1237;amortiza\nPassivo;sem vencimento;Depósito à vista;R$ 50.000.000,00;0;720;\nxx;pós;?;1;1;1;v';
  const c = A.lerArquivoBalanco(csv);
  assert.equal(c.linhas.length, 2);
  assert.equal(c.linhas[0].saldo, 2.81e9);
  assert.equal(c.linhas[0].taxa, 24.13);
  assert.equal(c.linhas[1].indexador, 'sv');
  assert.equal(c.linhas[1].fluxo, 'vence');           // passivo sem fluxo informado
  assert.deepEqual(c.ignoradas, [4]);
  assert.ok(A.lerArquivoBalanco('').erro);
  assert.ok(A.lerArquivoBalanco('{ruim').erro);
  assert.ok(A.lerArquivoBalanco('{"formato":"outro","linhas":[]}').erro);
  assert.ok(A.lerArquivoBalanco('{"formato":"alm-balanco","linhas":[{"lado":"ativo","saldo":-5}]}').erro);
});

test('balanço base (dados/alm-balanco-base.js): totais do relatório e resultado igual ao painel de referência', () => {
  const B = require('../dados/alm-balanco-base.js');
  assert.equal(B.dataBase, '2026-10');
  assert.equal(B.linhas.length, 17);
  const soma = lado => B.linhas.filter(l => l.lado === lado).reduce((s, l) => s + l.saldo, 0);
  assert.equal(soma('ativo'), 6469500000);     // "TOTAL 6,47 bi" do relatório
  assert.equal(soma('passivo'), 6534411800);   // "TOTAL 6,53 bi"
  for (const l of B.linhas) assert.ok(A.INDEXADORES.includes(l.indexador) && ['amortiza', 'vence'].includes(l.fluxo));
  // conferido com a conta à parte em Python e com o painel do Claude (mesmo método, códigos separados)
  const r = A.resumo(B.linhas, { taxaBase: 13.75 });
  perto(r.piorNii.valor, 124788332.48, 0.01);
  perto(r.piorEve.valor, 207328850.89, 0.01);
  assert.equal(r.piorNii.chave, 'paralelo_alta');
});

test('sensibilidade a +1 p.p. e semáforo de limite (conta à mão)', () => {
  const s = A.sensibilidade1pp([linha('passivo', 'pos', 100, 14, 30)], { taxaBase: 13.75, escala: 3, selicAlvo: 10 });
  perto(s.nii, 0.01 * 100 * (1 - 1 / 252), 1e-9);   // ignora a escala e o seu cenário
  // metodologia Sicoob: gatilho de alerta = limite − 2 p.p.
  assert.equal(A.semaforo(29.63, 15).nivel, 'acima');
  assert.equal(A.semaforo(13, 15).nivel, 'atencao');    // no gatilho (15% − 2 p.p.)
  assert.equal(A.semaforo(15, 15).nivel, 'atencao');    // no limite ainda não passou
  assert.equal(A.semaforo(12.99, 15).nivel, 'ok');
  assert.equal(A.semaforo(5.08, 14).nivel, 'ok');
  assert.equal(A.semaforo(10, 20).nivel, 'ok');
  perto(A.semaforo(10, 20).uso, 50, 1e-9);
  assert.equal(A.semaforo(10, null), null);
  assert.equal(A.semaforo(NaN, 20), null);
});
