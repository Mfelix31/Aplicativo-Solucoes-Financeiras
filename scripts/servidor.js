/*
 * Servidor estático mínimo para os testes de tela (tests-tela/) e para rodar o site localmente:
 *   node scripts/servidor.js [porta]   (padrão 8000)
 * Só lê arquivos da pasta do projeto; sem dependências.
 */
const http = require('http');
const fs = require('fs');
const path = require('path');

const RAIZ = path.resolve(__dirname, '..');
const PORTA = +process.argv[2] || +process.env.PORTA || 8000;
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json', '.md': 'text/plain; charset=utf-8' };

http.createServer((req, res) => {
  let rel = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (rel.endsWith('/')) rel += 'index.html';
  const arq = path.join(RAIZ, path.normalize(rel));
  if (!arq.startsWith(RAIZ + path.sep)) { res.writeHead(403); res.end(); return; }
  fs.readFile(arq, (err, dados) => {
    if (err) { res.writeHead(404); res.end('não encontrado'); return; }
    res.writeHead(200, { 'Content-Type': TIPOS[path.extname(arq)] || 'application/octet-stream' });
    res.end(dados);
  });
}).listen(PORTA, () => console.log('Site em http://localhost:' + PORTA));
