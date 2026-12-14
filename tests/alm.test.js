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

test('ΔEVE de um ativo prefixado de 1 ano à taxa base, paralelo de alta: saldo·(1 − e^(−0,04)) (fórmula fechada)', () => {
  // fluxo = 100·1,1375; valor base = 100; chocado = 100·e^(−0,04) → ΔEVE = 3,9211 (perda)
  const r = A.simular([linha('ativo', 'pre', 100, 13.75, 365, 'vence')], { taxaBase: 13.75 });
  perto(r[0].eve, 100 * (1 - Math.exp(-0.04)), 1e-9);
  perto(r[1].eve, 100 * (1 - Math.exp(0.04)), 1e-9);  // na baixa o ativo vale mais: ganho
});

test('ΔNII de captação pós de R$ 100 no paralelo de alta: 0,04 × 100 × (1 − 1/252) (art. 23, § 4º, conta à mão)', () => {
  const r = A.simular([linha('passivo', 'pos', 100, 14, 30)], { taxaBase: 13.75 });
  perto(r[0].nii, 0.04 * 100 * (1 - 1 / 252), 1e-9);
  perto(r[1].nii, -0.04 * 100 * (1 - 1 / 252), 1e-9);
  assert.equal(r[2].nii, null, 'ΔNII só nos cenários paralelos');
});

test('exemplo fictício de 7 linhas confere com a conta à parte em Python', () => {
  const ex = [
    linha('ativo', 'pre', 300e6, 24, 1200), linha('ativo', 'pre', 120e6, 12.5, 600), linha('ativo', 'pos', 80e6, 14.5, 900),
    linha('ativo', 'pos', 40e6, 13.65, 0), linha('passivo', 'pos', 380e6, 14.6, 10, 'vence'),
    linha('passivo', 'pos', 90e6, 11.8, 60, 'vence'), linha('passivo', 'pre', 60e6, 11.5, 1100)
  ];
  const r = A.simular(ex, { taxaBase: 13.75 });
  const esperado = {
    paralelo_alta: [23995926.35, 11295375.07], paralelo_baixa: [-26123750.40, -11295375.07],
    curto_alta: [18302172.34, null], curto_baixa: [-19343918.90, null], steepener: [-5542922.27, null], flattener: [10410171.14, null]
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
  // ΔNII alta: funding 0,04·5 mi·(1 − 1/252) = 199.206,35 menos as 11 parcelas do crédito que vencem em até 1 ano
  // (31 parcelas mensais em 957 dias: 0,04·(5 mi/31)·Σ(1 − tᵢ) = 34.953,89) → 164.252,46 (conta à parte em Python)
  perto(p.projetado.niiAlta, 164252.46, 0.01);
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
  const proprio = A.simular(l, { taxaBase: 13.75, selicAlvo: 11.75 }).find(c => c.chave === 'proprio');
  perto(proprio.nii, meio[1].nii, 1e-9);   // −200 pb = metade do paralelo de baixa
});
