// Testes de estrutura das páginas: protegem contra quebras ao mexer no código.
// Conferem que arquivos referenciados existem, que todo id usado pelo JavaScript
// existe no HTML e que os scripts não têm erro de sintaxe. Rodar: node --test tests/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const RAIZ = path.join(__dirname, '..');
const ler = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');
const PAGINAS = ['index.html', 'investimentos.html', 'planejamento.html', 'aquisicao.html', 'sucessao.html', 'alm.html'];

/** arquivos locais carregados pela página (scripts e folhas de estilo) */
function recursosLocais(html) {
  return [...html.matchAll(/<(?:script[^>]*\ssrc|link[^>]*\shref)="([^"]+)"/g)]
    .map(m => m[1]).filter(u => !/^(https?:)?\/\//.test(u) && !u.startsWith('#') && !u.startsWith('mailto:'));
}
/** JavaScript da página: scripts em linha + arquivos de paginas/ */
function scriptsDaPagina(html) {
  const emLinha = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  const proprios = recursosLocais(html).filter(u => u.startsWith('paginas/') && u.endsWith('.js')).map(ler);
  return emLinha.concat(proprios).join('\n');
}

for (const pagina of PAGINAS) {
  const html = ler(pagina);

  test(`${pagina}: todos os arquivos referenciados existem`, () => {
    for (const u of recursosLocais(html)) assert.ok(fs.existsSync(path.join(RAIZ, u)), `${u} não encontrado`);
    for (const m of html.matchAll(/<a[^>]*\shref="([^"#:]+\.html)"/g)) assert.ok(fs.existsSync(path.join(RAIZ, m[1])), `link para ${m[1]} quebrado`);
  });

  test(`${pagina}: todo id usado no JavaScript existe no HTML`, () => {
    const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]));
    const js = scriptsDaPagina(html);
    const usados = new Set([...js.matchAll(/(?:\$|getElementById)\('([\w-]+)'\)/g)].map(m => m[1]));
    const faltando = [...usados].filter(id => !ids.has(id));
    assert.deepEqual(faltando, [], 'ids usados no JavaScript sem elemento no HTML');
  });

  test(`${pagina}: ids não se repetem`, () => {
    const lista = [...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
    const repetidos = lista.filter((id, i) => lista.indexOf(id) !== i);
    assert.deepEqual(repetidos, []);
  });
}

test('todos os arquivos JavaScript têm sintaxe válida', () => {
  const pastas = ['assets', 'dados', 'engine', 'paginas', 'scripts'];
  for (const pasta of pastas) {
    for (const f of fs.readdirSync(path.join(RAIZ, pasta)).filter(f => f.endsWith('.js'))) {
      assert.doesNotThrow(() => new vm.Script(ler(path.join(pasta, f)), { filename: f }), `${pasta}/${f}`);
    }
  }
  for (const pagina of PAGINAS) {
    for (const m of ler(pagina).matchAll(/<script>([\s\S]*?)<\/script>/g)) {
      assert.doesNotThrow(() => new vm.Script(m[1], { filename: pagina }), pagina);
    }
  }
});

test('nenhum estilo em linha fixo nas páginas (só variáveis CSS por item, como --c ou --accent)', () => {
  // permitido: style="--accent: var(--gold);" (o script troca a variável); proibido: margens, cores e tamanhos fixos
  const soVariaveis = s => s.split(';').map(d => d.trim()).filter(Boolean).every(d => /^--[\w-]+\s*:/.test(d));
  for (const pagina of PAGINAS) {
    const estilos = [...ler(pagina).matchAll(/\sstyle="([^"]*)"/g)].map(m => m[1]).filter(s => !soVariaveis(s));
    assert.deepEqual(estilos, [], pagina);
  }
});

test('valores de referência da página inicial são os mesmos dos simuladores', () => {
  const ref = require('../dados/referencias-mercado.js');
  const cdi = +(ref.metaSelic.valor - ref.spreadCdi).toFixed(2);
  for (const [pagina, ids] of [['investimentos.html', ['s_cdi', 'c_cdi']], ['aquisicao.html', ['cdi']]]) {
    for (const id of ids) {
      const m = ler(pagina).match(new RegExp('id="' + id + '" value="([0-9.]+)"'));
      assert.ok(m, `${pagina}: campo ${id} não encontrado`);
      assert.equal(+m[1], cdi, `${pagina}: ${id} difere da referência`);
    }
  }
  const ipca = ler('investimentos.html').match(/id="s_ipca" value="([0-9.]+)"/);
  assert.equal(+ipca[1], ref.ipca12m.valor);
  assert.match(ler('investimentos.html'), new RegExp(ref.metaSelic.data.replace(/\//g, '\\/')));
  // IPCA citado no Planejamento (dica do campo e PDF) e TR padrão do Simulador acompanham a referência
  const ipcaTxt = ref.ipca12m.valor.toFixed(2).replace('.', ',') + '%';
  for (const [arq, onde] of [['planejamento.html', 'dica da inflação'], ['paginas/planejamento.js', 'PDF']]) {
    assert.ok(ler(arq).includes(ipcaTxt) && ler(arq).includes(ref.ipca12m.mesRef), `${arq} (${onde}): IPCA de referência diferente de ${ipcaTxt} ${ref.ipca12m.mesRef}`);
  }
  for (const id of ['s_refTr', 'c_poup_tr']) {
    const tr = ler('investimentos.html').match(new RegExp('id="' + id + '" value="([0-9.]+)"'));
    assert.equal(+tr[1], ref.trMensal.valor, `investimentos.html: ${id} difere da TR de referência`);
  }
  assert.ok(ler('paginas/investimentos.js').includes(ref.trMensal.valor.toFixed(4).replace('.', ',') + '% a.m.'), 'texto da TR de referência no Simulador');
});

test('investimentos.html: PDF da aba Comparação tem botão e todas as células do documento de impressão', () => {
  const html = ler('investimentos.html');
  const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]));
  for (const id of ['c_btnPdf', 'printAreaPar', 'prp_titulo', 'prp_subtitulo', 'prp_veredito', 'prp_premissas']) assert.ok(ids.has(id), `falta #${id}`);
  const chaves = ['nome', 'prod', 'pv', 'prazo', 'taxa', 'bruto', 'pbrutoanual', 'iof', 'ir', 'liq', 'panual', 'pperiodo', 'pmensal', 'preal', 'vreal', 'final'];
  for (const k of chaves) for (const lado of ['E', 'D']) assert.ok(ids.has(`prp_${k}${lado}`), `falta #prp_${k}${lado}`);
  // só um documento de impressão por vez: o JS alterna os três e o CSS esconde o #printArea inativo
  assert.match(ler('paginas/investimentos.js'), /\['printArea', 'printAreaCmp', 'printAreaPar'\]/);
  assert.match(ler('paginas/investimentos.css'), /#printArea:not\(\.print-active\)\{display:none !important;\}/);
});
