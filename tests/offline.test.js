// Modo offline (sw.js): a lista de arquivos guardados precisa cobrir tudo o que as páginas usam,
// senão a página abre sem internet faltando um script ou estilo.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const RAIZ = path.join(__dirname, '..');
const ler = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');
const sw = ler('sw.js');
const lista = JSON.parse('[' + sw.slice(sw.indexOf('const ARQUIVOS = [') + 18, sw.indexOf('];', sw.indexOf('const ARQUIVOS'))).replace(/'/g, '"').replace(/,\s*$/, '') + ']');
const PAGINAS = ['index.html', 'investimentos.html', 'planejamento.html', 'aquisicao.html', 'sucessao.html', 'alm.html'];

test('sw.js: todo arquivo da lista existe', () => {
  for (const f of lista) if (f !== './') assert.ok(fs.existsSync(path.join(RAIZ, f)), 'não existe: ' + f);
});

test('sw.js: guarda as 6 páginas e todo script e estilo que elas carregam', () => {
  const usados = new Set(PAGINAS);
  for (const p of PAGINAS) for (const m of ler(p).matchAll(/(?:src|href)="([^"#?:]+\.(?:js|css|woff2))"/g)) usados.add(m[1]);
  // carregados por código: pdf.js (Aquisição) e o arquivo do Ibovespa (início)
  ['assets/vendor/pdfjs/pdf.min.mjs', 'assets/vendor/pdfjs/pdf.worker.min.mjs', 'dados/ibovespa.json'].forEach(f => usados.add(f));
  const faltam = [...usados].filter(f => !lista.includes(f));
  assert.deepEqual(faltam, [], 'faltam no modo offline: ' + faltam.join(', '));
});

test('todas as páginas registram o modo offline', () => {
  for (const p of PAGINAS) assert.match(ler(p), /<script src="assets\/offline\.js"><\/script>/, p);
});
