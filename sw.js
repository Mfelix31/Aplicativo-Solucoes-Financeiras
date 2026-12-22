/*
 * Modo offline — service worker do site (registrado por assets/offline.js em todas as páginas).
 * Guarda no navegador só os arquivos do próprio site (páginas, estilos, scripts, tabelas), nunca dados
 * do cliente. Com internet, tudo vem da rede e a cópia é atualizada; sem internet, abre a última cópia.
 * Consultas a outros sites (Banco Central, B3) não passam por aqui: sem internet elas falham e as páginas
 * mostram os valores de referência identificados, como sempre.
 * A lista ARQUIVOS é conferida por tests/offline.test.js (todo arquivo que as páginas usam precisa estar nela).
 */
'use strict';
const CACHE = 'inteligencia-financeira-v6';
const PRAZO_REDE_MS = 4000;   // com rede lenta, depois disso usa a cópia guardada
const ARQUIVOS = [
  './', 'index.html', 'investimentos.html', 'planejamento.html', 'aquisicao.html', 'sucessao.html', 'alm.html',
  'assets/base.css', 'assets/componentes.css', 'assets/ajuda.css', 'assets/relatorio.css', 'assets/vendor/fontes/source-serif-4.woff2',
  'assets/tema.js', 'assets/offline.js', 'assets/xlsx-leve.js', 'assets/formato.js', 'assets/grafico.js', 'assets/bcb.js', 'assets/ajuda.js',
  'assets/vendor/pdfjs/pdf.min.mjs', 'assets/vendor/pdfjs/pdf.worker.min.mjs',
  'dados/referencias-mercado.js', 'dados/itcmd-uf.js', 'dados/tabuas-br-ems.js', 'dados/ibovespa.json', 'dados/irrbb-mercado.js', 'dados/alm-balanco-base.js',
  'engine/investimentos.js', 'engine/planejamento.js', 'engine/aquisicao.js', 'engine/propostas.js', 'engine/sucessao.js', 'engine/alm.js',
  'paginas/index.css', 'paginas/index.js', 'paginas/index-ajuda.js',
  'paginas/investimentos.css', 'paginas/investimentos.js', 'paginas/investimentos-ajuda.js',
  'paginas/planejamento.css', 'paginas/planejamento.js', 'paginas/planejamento-ajuda.js',
  'paginas/aquisicao.css', 'paginas/aquisicao.js', 'paginas/aquisicao-ajuda.js',
  'paginas/sucessao.css', 'paginas/sucessao.js', 'paginas/sucessao-ajuda.js',
  'paginas/alm.css', 'paginas/alm.js', 'paginas/alm-ajuda.js'
];

self.addEventListener('install', ev => {
  ev.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQUIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', ev => {
  ev.waitUntil(caches.keys()
    .then(nomes => Promise.all(nomes.filter(n => n !== CACHE).map(n => caches.delete(n))))
    .then(() => self.clients.claim()));
});

/** rede primeiro (com prazo); guarda a resposta boa; sem rede, a cópia guardada */
async function redePrimeiro(req) {
  const cache = await caches.open(CACHE);
  try {
    const resp = await Promise.race([
      fetch(req),
      new Promise((_, falha) => setTimeout(() => falha(new Error('rede lenta')), PRAZO_REDE_MS))
    ]);
    if (resp && resp.ok) cache.put(req, resp.clone());
    return resp;
  } catch (err) {
    const guardado = await cache.match(req, { ignoreSearch: true }) ||
      (req.mode === 'navigate' ? await cache.match('index.html') : null);
    if (guardado) return guardado;
    throw err;
  }
}

self.addEventListener('fetch', ev => {
  const req = ev.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  ev.respondWith(redePrimeiro(req));
});
