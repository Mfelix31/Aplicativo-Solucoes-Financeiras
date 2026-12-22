// Relatório "IRRBB e Risco de Mercado" FICTÍCIO ("9999 Cooperativa Exemplo") e um gerador de .xlsx mínimo, para os
// testes do motor (tests/alm-relatorio.test.js) e de tela (tests-tela/paginas.spec.js). Mesmo leiaute do relatório real:
// coluna A vazia, blocos Operações Ativas/Passivas → fator → produto, e na aba NII o rótulo deslocado de uma linha.
const zlib = require('node:zlib');
const serial = (a, m, d) => (Date.UTC(a, m - 1, d) - Date.UTC(1899, 11, 30)) / 864e5;   // data → número serial do Excel
const ESP = n => ' '.repeat(n);

// ΔEVE padronizado (sinal do relatório: negativo = perda) e ΔNII de cada linha
const ABAS = {
  Limites: [
    [null, 'Controle de Limites do IRRBB e Risco de Mercado - 9999 Cooperativa Exemplo'],
    [null, 'Data do Risco: 30/10/2026', 0],
    [null, 'Cenários', 'Choque', 'PRÉ', 'TR', 'IPCA', 'IGPM', 'TJLP', '%CDI', '%SELIC', '∆EVE', null],
    [null, 'Paralelo de Alta (Padronizado)', '+ 400 bps', -40, 0, 0, 0, 0, 1.1, 0, -38.9],
    [null, 'Paralelo de Baixa (Padronizado)', '- 400 bps', 45, 0, 0, 0, 0, -1.1, 0, 43.9],
    [null, 'Cenários', 'Choque', 'PRÉ', 'TR', 'IPCA', 'IGPM', 'TJLP', '%CDI', '%SELIC', '∆NII'],
    [null, 'Paralelo de Alta (Padronizado)', '+ 400 bps', 3, 0, 0, 0, 0, -9.75, 0, -6.75],
    [null, 'Paralelo de Baixa (Padronizado)', '- 400 bps', -3, 0, 0, 0, 0, 9.75, 0, 6.75],
    [null, 'Patrimônio de Referência (10/2026)', 1000]
  ],
  'EVE (P3)': [
    [null, 'Risco de Variação das Taxas de Juros na Carteira Bancária (IRRBB - ∆EVE) - 9999 Cooperativa Exemplo'],
    [null, 'Data do Risco: 30/10/2026'],
    [null, 'Matriz Fatores de Risco', 'Valor Contábil', 'Valor MtM', 'Duration', 'PV01 (k)', 'Alta', 'Baixa', 'Paralelo de Alta', 'Paralelo de Baixa'],
    [null, ESP(8) + 'Operações Ativas', 1520, 1570, serial(2028, 1, 1), 0, 0, 0, -59.9, 69.9],
    [null, ESP(20) + 'S/R', 20, 20, serial(2026, 11, 3), 0, 0, 0, 0, 0],
    [null, ESP(31) + 'Disponibilidades', 20, 20, serial(2026, 11, 3), 0, 0, 0, 0, 0],
    [null, ESP(20) + 'Pré', 1000, 1050, serial(2028, 10, 30), 0, 0, 0, -60, 70],
    [null, ESP(31) + 'Empréstimo', 1000, 1050, serial(2028, 10, 30), -0.2, 0, 0, -60, 70],
    [null, ESP(31) + 'Aplicação LF', 0, 0, '-', 0, 0, 0, 0, 0],
    [null, ESP(20) + '%CDI', 500, 500, serial(2026, 11, 3), 0, 0, 0, 0.1, -0.1],
    [null, ESP(31) + 'Centralização Financeira', 500, 500, serial(2026, 11, 3), 0, 0, 0, 0.1, -0.1],
    [null, ESP(8) + 'Operações Passivas', -1100, -1080, serial(2029, 1, 1), 0, 0, 0, 21, -26],
    [null, ESP(20) + 'Pré', -300, -290, serial(2029, 10, 30), 0, 0, 0, 20, -25],
    [null, ESP(31) + 'Captação LF', 0, 0, '-', 0, 0, 0, 0, 0],
    [null, ESP(31) + 'Obrigações por Empréstimos e Repasses', -300, -290, serial(2029, 10, 30), 0.1, 0, 0, 20, -25],
    [null, ESP(20) + '%CDI', -800, -790, serial(2027, 4, 30), 0, 0, 0, 1, -1],
    [null, ESP(31) + 'Captação RDC', -800, -790, serial(2027, 4, 30), 0, 0, 0, 1, -1]
  ],
  // na aba NII o relatório troca o rótulo: o saldo do repasse aparece em "Captação LF" e o ΔNII em "Obrigações"
  'NII (P3)': [
    [null, 'Risco de Variação das Taxas de Juros na Carteira Bancária (IRRBB - ∆NII) - 9999 Cooperativa Exemplo'],
    [null, 'Matriz Fatores de Risco', 'Valor Contábil', 'Duration', 'Alta', 'Baixa', 'Paralelo de Alta', 'Paralelo de Baixa'],
    [null, ESP(8) + 'Operações Ativas', 1520, serial(2028, 1, 1), 0, 0, 25.25, -25.25],
    [null, ESP(20) + 'Pré', 1000, serial(2028, 10, 30), 0, 0, 5, -5],
    [null, ESP(31) + 'Empréstimo', 1000, serial(2028, 10, 30), 0, 0, 5, -5],
    [null, ESP(20) + '%CDI', 500, serial(2026, 11, 3), 0, 0, 20.25, -20.25],
    [null, ESP(31) + 'Centralização Financeira', 500, serial(2026, 11, 3), 0, 0, 20.25, -20.25],
    [null, ESP(8) + 'Operações Passivas', -1100, serial(2029, 1, 1), 0, 0, -32, 32],
    [null, ESP(20) + 'Pré', -300, serial(2029, 10, 30), 0, 0, -2, 2],
    [null, ESP(31) + 'Captação LF', -300, serial(2029, 10, 30), 0, 0, 0, 0],
    [null, ESP(31) + 'Obrigações por Empréstimos e Repasses', 0, '-', 0, 0, -2, 2],
    [null, ESP(20) + '%CDI', -800, serial(2027, 4, 30), 0, 0, -30, 30],
    [null, ESP(31) + 'Captação RDC', -800, serial(2027, 4, 30), 0, 0, -30, 30]
  ],
  'ALM (P3)': [
    [null, 'Gestão de Ativos de Passivos - 9999 Cooperativa Exemplo'],
    [null, 'ALM', 'Valor Contábil (a)', 'Valor MtM (b)', 'Valor Futuro (c)', 'Duration', 'PV01 (k)', 'Taxa Contratada', 'EGL (b - a)'],
    [null, ESP(8) + 'Operações Ativas', 1520, 1570, 2000, serial(2028, 1, 1), 0, '-', 50],
    [null, ESP(20) + 'S/R', 20, 20, 0, serial(2026, 11, 3), 0, null, 0],
    [null, ESP(31) + 'Disponibilidades', 20, 20, 0, serial(2026, 11, 3), 0, '-', 0],
    [null, ESP(20) + 'Pré', 1000, 1050, 1500, serial(2028, 10, 30), 0, null, 50],
    [null, ESP(31) + 'Empréstimo', 1000, 1050, 1500, serial(2028, 10, 30), -0.2, 0.2, 50],
    [null, ESP(20) + '%CDI', 500, 500, 501, serial(2026, 11, 3), 0, null, 0],
    [null, ESP(31) + 'Centralização Financeira', 500, 500, 501, serial(2026, 11, 3), 0, '101,28% + 0%', 0],
    [null, ESP(8) + 'Operações Passivas', -1100, -1080, -1500, serial(2029, 1, 1), 0, '-', 20],
    [null, ESP(20) + 'Pré', -300, -290, -450, serial(2029, 10, 30), 0, null, 10],
    [null, ESP(31) + 'Obrigações por Empréstimos e Repasses', -300, -290, -450, serial(2029, 10, 30), 0.1, 0.12, 10],
    [null, ESP(20) + '%CDI', -800, -790, -1050, serial(2027, 4, 30), 0, null, 10],
    [null, ESP(31) + 'Captação RDC', -800, -790, -1050, serial(2027, 4, 30), 0, '94,3% + 0%', 10]
  ]
};

/** monta um zip mínimo (CRC zerado: o leitor não confere) */
function zip(arquivos) {
  const locais = [], centrais = [];
  let pos = 0;
  for (const [nome, texto, comprimir] of arquivos) {
    const bruto = Buffer.from(texto, 'utf8'), dados = comprimir ? zlib.deflateRawSync(bruto) : bruto, n = Buffer.from(nome, 'utf8');
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(comprimir ? 8 : 0, 8);
    lh.writeUInt32LE(dados.length, 18); lh.writeUInt32LE(bruto.length, 22); lh.writeUInt16LE(n.length, 26);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(comprimir ? 8 : 0, 10);
    ch.writeUInt32LE(dados.length, 20); ch.writeUInt32LE(bruto.length, 24); ch.writeUInt16LE(n.length, 28); ch.writeUInt32LE(pos, 42);
    locais.push(lh, n, dados); centrais.push(ch, n);
    pos += 30 + n.length + dados.length;
  }
  const cd = Buffer.concat(centrais), fim = Buffer.alloc(22);
  fim.writeUInt32LE(0x06054b50, 0); fim.writeUInt16LE(arquivos.length, 8); fim.writeUInt16LE(arquivos.length, 10);
  fim.writeUInt32LE(cd.length, 12); fim.writeUInt32LE(pos, 16);
  return Buffer.concat([...locais, cd, fim]);
}
const xmlEsc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const nomeCol = i => { let s = ''; i++; while (i) { const r = (i - 1) % 26; s = String.fromCharCode(65 + r) + s; i = Math.floor((i - 1) / 26); } return s; };
/** abas { nome: linhas[][] } → .xlsx (textos como inlineStr, números como <v>) */
function xlsx(abas) {
  const nomes = Object.keys(abas);
  const wb = '<?xml version="1.0"?><workbook xmlns="x" xmlns:r="r"><sheets>' + nomes.map((n, i) => '<sheet name="' + xmlEsc(n) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join('') + '</sheets></workbook>';
  const rels = '<?xml version="1.0"?><Relationships>' + nomes.map((n, i) => '<Relationship Id="rId' + (i + 1) + '" Type="t" Target="worksheets/sheet' + (i + 1) + '.xml"/>').join('') + '</Relationships>';
  const aba = linhas => '<?xml version="1.0"?><worksheet><sheetData>' + linhas.map((l, r) => '<row r="' + (r + 1) + '">' + l.map((v, c) => v == null ? '' :
    typeof v === 'number' ? '<c r="' + nomeCol(c) + (r + 1) + '"><v>' + v + '</v></c>' : '<c r="' + nomeCol(c) + (r + 1) + '" t="inlineStr"><is><t>' + xmlEsc(v) + '</t></is></c>').join('') + '</row>').join('') + '</sheetData></worksheet>';
  return zip([['xl/workbook.xml', wb, true], ['xl/_rels/workbook.xml.rels', rels, false]].concat(nomes.map((n, i) => ['xl/worksheets/sheet' + (i + 1) + '.xml', aba(abas[n]), true])));
}

module.exports = { ABAS, xlsx, zip };
