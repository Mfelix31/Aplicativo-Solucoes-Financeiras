/*
 * Balanço base do módulo ALM (alm.html): a página já abre com estas linhas na etapa "Balanço de hoje".
 * Relatório gerencial "Realizado – Ativos e Passivos", data-base out/2026, enviado pelo dono do projeto,
 * que decidiu publicá-lo como cenário base. Sem Caixa Central (ativo e passivo) e sem as linhas de saldo zero
 * (LCI pós e pré, DAP pré). Totais conferidos com o relatório: ativo R$ 6,47 bi; passivo R$ 6,53 bi.
 * Saldo em R$, taxa em % a.a., prazo médio em dias; fluxo vale para o prefixado ('amortiza' | 'vence').
 * Para trocar a base: substituir as linhas e a data-base abaixo (ou usar "Carregar balanço base" na página).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AlmBalancoBase = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  return {
    dataBase: '2026-10',
    fonte: 'Relatório gerencial Realizado – Ativos e Passivos (out/2026), sem Caixa Central',
    linhas: [
      { lado: 'ativo', indexador: 'pos', produto: 'CPRF', saldo: 403000000, taxa: 10.85, prazo: 911, fluxo: 'amortiza' },
      { lado: 'ativo', indexador: 'pos', produto: 'Crédito rural', saldo: 121000000, taxa: 11.43, prazo: 981, fluxo: 'amortiza' },
      { lado: 'ativo', indexador: 'pos', produto: 'Empréstimo', saldo: 589000000, taxa: 14.20, prazo: 948, fluxo: 'amortiza' },
      { lado: 'ativo', indexador: 'pos', produto: 'Financiamento', saldo: 17500000, taxa: 7.71, prazo: 354, fluxo: 'amortiza' },
      { lado: 'ativo', indexador: 'pre', produto: 'CPRF', saldo: 1130000000, taxa: 14.45, prazo: 1335, fluxo: 'amortiza' },
      { lado: 'ativo', indexador: 'pre', produto: 'Crédito rural', saldo: 975000000, taxa: 12.21, prazo: 617, fluxo: 'amortiza' },
      { lado: 'ativo', indexador: 'pre', produto: 'Empréstimo', saldo: 2810000000, taxa: 24.13, prazo: 1237, fluxo: 'amortiza' },
      { lado: 'ativo', indexador: 'pre', produto: 'Financiamento', saldo: 424000000, taxa: 23.79, prazo: 957, fluxo: 'amortiza' },
      { lado: 'passivo', indexador: 'pos', produto: 'Capital de giro', saldo: 18700000, taxa: 4.53, prazo: 426, fluxo: 'amortiza' },
      { lado: 'passivo', indexador: 'pos', produto: 'DAP', saldo: 11800, taxa: 1.67, prazo: 0, fluxo: 'vence' },
      { lado: 'passivo', indexador: 'pos', produto: 'LCA', saldo: 1390000000, taxa: 11.82, prazo: 54, fluxo: 'vence' },
      { lado: 'passivo', indexador: 'pos', produto: 'RDC', saldo: 3730000000, taxa: 14.75, prazo: 9, fluxo: 'vence' },
      { lado: 'passivo', indexador: 'pos', produto: 'Repasse', saldo: 52500000, taxa: 8.19, prazo: 1102, fluxo: 'amortiza' },
      { lado: 'passivo', indexador: 'pre', produto: 'Capital de giro', saldo: 227000000, taxa: 10.88, prazo: 574, fluxo: 'amortiza' },
      { lado: 'passivo', indexador: 'pre', produto: 'LCA', saldo: 44200000, taxa: 10.61, prazo: 46, fluxo: 'vence' },
      { lado: 'passivo', indexador: 'pre', produto: 'RDC', saldo: 32000000, taxa: 12.60, prazo: 76, fluxo: 'vence' },
      { lado: 'passivo', indexador: 'pre', produto: 'Repasse', saldo: 1040000000, taxa: 11.46, prazo: 1147, fluxo: 'amortiza' }
    ]
  };
});
