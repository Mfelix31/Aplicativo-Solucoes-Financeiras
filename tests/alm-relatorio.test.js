// Testes do leitor do relatório "IRRBB e Risco de Mercado" (engine/alm.js: lerRelatorioIrrbb, conciliacao)
// e do leitor de .xlsx sem biblioteca (assets/xlsx-leve.js). Rodar: node --test tests/*.test.js
// Dados FICTÍCIOS ("9999 Cooperativa Exemplo"), no mesmo leiaute do relatório: coluna A vazia, blocos
// Operações Ativas/Passivas → fator → produto, e na aba NII o rótulo deslocado de uma linha (como acontece no relatório real).
const test = require('node:test');
const assert = require('node:assert/strict');
const A = require('../engine/alm.js');
const X = require('../assets/xlsx-leve.js');

const perto = (v, esperado, tol = 1e-9, msg) => assert.ok(Math.abs(v - esperado) <= tol, `${msg || ''} esperado ${esperado}, veio ${v}`);
const { ABAS, xlsx, zip } = require('./fixtures/relatorio-irrbb-ficticio.js');

test('relatório de IRRBB: data-base, cooperativa, PR, totais da aba Limites e uma linha por produto com saldo', () => {
  const r = A.lerRelatorioIrrbb(ABAS, { taxaBase: 13.75 });
  assert.equal(r.dataBase, '2026-10');
  assert.equal(r.cooperativa, '9999 Cooperativa Exemplo');
  assert.equal(r.pr, 1000);
  assert.deepEqual(r.avisos, []);
  // sinal do painel: positivo = perda
  perto(r.oficial.eveAlta, 38.9); perto(r.oficial.eveBaixa, -43.9); perto(r.oficial.niiAlta, 6.75); perto(r.oficial.niiBaixa, -6.75);
  perto(r.somaLinhas.eveAlta, 38.9, 1e-9); perto(r.somaLinhas.niiAlta, 6.75, 1e-9);
  assert.deepEqual(r.linhas.map(l => l.produto), ['Disponibilidades', 'Empréstimo · pré', 'Centralização Financeira · pós CDI', 'Obrigações por Empréstimos e Repasses · pré', 'Captação RDC · pós CDI']);
  const [disp, emp, cent, rep, rdc] = r.linhas;
  assert.equal(disp.relatorio.tipo, 'fixo');
  assert.equal(disp.indexador, 'sv');
  assert.equal(emp.indexador, 'pre');
  assert.equal(emp.prazo, 731);                   // 30/10/2026 → 30/10/2028
  perto(emp.taxa, 20);
  assert.equal(emp.relatorio.mtm, 1050);
  perto(emp.relatorio.oficial.eveAlta, 60);
  assert.equal(cent.indexador, 'pos');
  perto(cent.relatorio.pctCdi, 101.28);
  perto(cent.taxa, 13.75 * 1.0128, 1e-4);
  // valor que reprecifica: ΔNII = X · 4% · %CDI · (1 − 1/252)
  perto(cent.relatorio.valorReprecifica, 20.25 / (0.04 * 1.0128 * (1 - 1 / 252)), 1e-9);
  // rótulo deslocado na aba NII: o ΔNII de −2 é casado pelo saldo com o repasse
  perto(rep.relatorio.oficial.niiAlta, 2);
  assert.equal(rep.lado, 'passivo');
  perto(rdc.relatorio.pctCdi, 94.3);
  assert.equal(A.lerRelatorioIrrbb({ Limites: ABAS.Limites }), null);
});

test('relatório de IRRBB: os paralelos de hoje batem com o oficial e o motor fica perto dele no prefixado', () => {
  const r = A.lerRelatorioIrrbb(ABAS, { taxaBase: 13.75 });
  const s = A.simular(r.linhas, { taxaBase: 13.75 });
  perto(s[0].eve, 38.9, 1e-9); perto(s[0].nii, 6.75, 1e-9);
  perto(s[1].eve, -43.9, 1e-9); perto(s[1].nii, -6.75, 1e-9);
  const res = A.resumo(r.linhas, { taxaBase: 13.75 });
  assert.equal(res.piorEve.chave, 'paralelo_alta');
  // o pós do relatório reproduz o ΔNII oficial sem ajuste (mesma fórmula)
  const C = A.conciliacao(r.linhas, { taxaBase: 13.75 });
  const cent = C.find(c => /Centraliza/.test(c.linha.produto));
  perto(cent.motor.niiAlta, cent.oficial.niiAlta, 1e-9);
  // linhas sem remuneração e TR: o motor não gera fluxo; o oficial delas é zero
  assert.deepEqual(A.fluxos(r.linhas[0]), []);
  // a escala corta o choque do motor e o ajuste juntos: com 0, nada acontece
  const zero = A.simular(r.linhas, { taxaBase: 13.75, escala: 0 });
  perto(zero[0].eve, 0, 1e-9); perto(zero[0].nii, 0, 1e-9);
});

test('relatório de IRRBB: mudar o saldo de uma linha muda o oficial na mesma proporção; o arquivo base guarda o relatório', () => {
  const r = A.lerRelatorioIrrbb(ABAS, { taxaBase: 13.75 });
  const metade = r.linhas.map(l => (/^Empréstimo/.test(l.produto) ? Object.assign({}, l, { saldo: l.saldo / 2 }) : l));
  perto(A.fatorRelatorio(metade[1]), 0.5);
  const c = A.conciliacao(metade, { taxaBase: 13.75 }).find(x => /^Empréstimo/.test(x.linha.produto));
  perto(c.oficial.eveAlta, 30);
  perto(A.simular(metade, { taxaBase: 13.75 })[0].eve, 38.9 - 30, 1e-9);
  const lido = A.lerArquivoBalanco(JSON.stringify(A.arquivoBalanco(r.linhas, r.dataBase)));
  assert.equal(lido.linhas.length, 5);
  perto(A.simular(lido.linhas, { taxaBase: 13.75 })[0].eve, 38.9, 1e-9);
  // relatório malformado no arquivo é descartado, a linha fica comum
  const ruim = A.lerArquivoBalanco(JSON.stringify({ formato: 'alm-balanco', linhas: [{ lado: 'ativo', indexador: 'pre', saldo: 10, taxa: 10, prazo: 365, fluxo: 'vence', relatorio: { tipo: 'x' } }] }));
  assert.equal(ruim.linhas[0].relatorio, undefined);
});

/* ---------- leitor de .xlsx sem biblioteca ---------- */

test('xlsx-leve: textos compartilhados, texto em linha, números, booleanos, células puladas e entidades XML', async () => {
  const wb = '<workbook xmlns:r="r"><sheets><sheet name="Dados &amp; Notas" sheetId="1" r:id="rId1"/><sheet name="Vazia" sheetId="2" r:id="rId2"/></sheets></workbook>';
  const rels = '<Relationships><Relationship Id="rId1" Target="/xl/worksheets/sheet1.xml"/><Relationship Id="rId2" Target="worksheets/sheet2.xml"/></Relationships>';
  const ss = '<sst><si><t>Saldo &lt;R$&gt;</t></si><si><r><t>Ope</t></r><r><t xml:space="preserve">rações</t></r></si></sst>';
  const s1 = '<worksheet><sheetData><row r="1"><c r="B1" t="s"><v>0</v></c><c r="D1"><v>-1.5E3</v></c></row>' +
    '<row r="3"><c r="A3" t="s"><v>1</v></c><c r="C3" t="inlineStr"><is><t>ação &#227;&#x00E9;</t></is></c><c r="E3" t="b"><v>1</v></c><c r="F3" t="str"><v>fórmula</v></c></row></sheetData></worksheet>';
  const r = await X.ler(zip([['xl/workbook.xml', wb, true], ['xl/_rels/workbook.xml.rels', rels, false], ['xl/sharedStrings.xml', ss, true],
    ['xl/worksheets/sheet1.xml', s1, true], ['xl/worksheets/sheet2.xml', '<worksheet><sheetData/></worksheet>', false]]));
  assert.deepEqual(r.nomes, ['Dados & Notas', 'Vazia']);
  const a = r.abas['Dados & Notas'];
  assert.deepEqual(a[0], [null, 'Saldo <R$>', null, -1500]);
  assert.deepEqual(a[1], []);
  assert.deepEqual(a[2], ['Operações', null, 'ação ãé', null, true, 'fórmula']);
  assert.deepEqual(r.abas.Vazia, []);
  assert.equal(X.coluna('AB12'), 27);
  await assert.rejects(X.ler(Buffer.from('isto não é um zip')), /zip/);
  await assert.rejects(X.ler(zip([['outro.xml', '<a/>', false]])), /planilha/);
});

test('relatório de IRRBB de ponta a ponta: .xlsx fictício → xlsx-leve → lerRelatorioIrrbb → mesmo resultado', async () => {
  const { abas } = await X.ler(xlsx(ABAS));
  const r = A.lerRelatorioIrrbb(abas, { taxaBase: 13.75 });
  assert.equal(r.linhas.length, 5);
  assert.equal(r.pr, 1000);
  const s = A.simular(r.linhas, { taxaBase: 13.75 });
  perto(s[0].eve, 38.9, 1e-9); perto(s[0].nii, 6.75, 1e-9);
});
