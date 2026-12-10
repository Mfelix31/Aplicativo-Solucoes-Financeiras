/*
 * Modo offline: registra o service worker (sw.js) para o site abrir sem internet, por exemplo numa reunião
 * em fazenda ou cidade sem sinal. Compartilhado por todas as páginas; carregado no fim do <body>.
 * Só guarda os arquivos do site; nada do que é digitado sai do navegador.
 */
(function () {
  'use strict';
  if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(err => console.warn('Modo offline indisponível:', err && err.message));
  });
})();
