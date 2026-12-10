# pdf.js (Mozilla) — cópia local

Versão **4.10.38** do pacote `pdfjs-dist` (build `pdf.min.mjs` e `pdf.worker.min.mjs`), licença Apache 2.0 (arquivo `LICENSE`).

Usada só pela Estratégia de Aquisição para ler o texto dos PDFs do Sicoob (`paginas/aquisicao.js`, função `carregarPdfjs`).

Por que fica no repositório e não vem de uma CDN:
- a versão 3.11.174, carregada antes pela CDN, tem a falha CVE-2024-4367 (execução de JavaScript por um PDF malicioso), corrigida na 4.2.67;
- o site funciona sem internet (modo offline) e não depende de terceiros para abrir o leitor.

Além da versão corrigida, o app abre os PDFs com `isEvalSupported: false`, que desliga o caminho da falha mesmo em versões antigas.

Para atualizar: `npm pack pdfjs-dist@<versão>`, copiar os dois arquivos de `package/build/` e o `LICENSE`, trocar a versão acima e testar a importação dos PDFs de `tests/fixtures` na página.
