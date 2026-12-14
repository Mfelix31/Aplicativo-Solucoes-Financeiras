/*
 * Tabela IRRBB1 publicada pelas instituições (Pilar 3, tema 11) — usada em alm.html, seção "Como o mercado está".
 * Pior ΔEVE e pior ΔNII de cada instituição, em % do Nível I, na última data-base informada.
 * Origem: catálogo DASFN do Banco Central (olinda.bcb.gov.br, Api = pilar3, recursos /irrbb1/v2/{ano} e
 * /irrbb1/{ano}), que lista o endereço da API de cada instituição; respostas coletadas em 14/12/2026.
 * Ficaram de fora as respostas sem Nível I ou com unidades incoerentes (delta acima de 100% do Nível I) e as
 * instituições cuja API não respondeu na coleta (entre elas Banco Sicoob e as centrais Sicoob listadas).
 * Para atualizar: coletar de novo pelo catálogo, recalcular as porcentagens e trocar a data abaixo.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.IrrbbMercado = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  return {
    coletadoEm: '14/12/2026',
    fonte: 'APIs Pilar 3 (IRRBB1) das instituições, via catálogo DASFN do BCB',
    instituicoes: [
    {"instituicao": "Banco Toyota", "ano": 2025, "eve_pct_n1": 14.66, "nii_pct_n1": 0.34},
    {"instituicao": "Stellantis Financiamentos", "ano": 2025, "eve_pct_n1": 12.58, "nii_pct_n1": 0.29},
    {"instituicao": "Banrisul", "ano": 2025, "eve_pct_n1": 10.77, "nii_pct_n1": 3.38},
    {"instituicao": "Cecred (CC Urbano SC)", "ano": 2025, "eve_pct_n1": 10.6, "nii_pct_n1": 15.17},
    {"instituicao": "Viacredi", "ano": 2025, "eve_pct_n1": 9.42, "nii_pct_n1": 2.68},
    {"instituicao": "Itaú Unibanco", "ano": 2025, "eve_pct_n1": 9.03, "nii_pct_n1": 1.31},
    {"instituicao": "Stone", "ano": 2025, "eve_pct_n1": 7.89, "nii_pct_n1": 1.22},
    {"instituicao": "Santander Brasil", "ano": 2025, "eve_pct_n1": 7.71, "nii_pct_n1": 2.62},
    {"instituicao": "Banco BMG", "ano": 2026, "eve_pct_n1": 6.94, "nii_pct_n1": 0.72},
    {"instituicao": "C6 Bank", "ano": 2025, "eve_pct_n1": 6.42, "nii_pct_n1": 1.96},
    {"instituicao": "BTG Pactual", "ano": 2025, "eve_pct_n1": 5.91, "nii_pct_n1": 1.81},
    {"instituicao": "ABC Brasil", "ano": 2025, "eve_pct_n1": 4.45, "nii_pct_n1": 0.18},
    {"instituicao": "Banco Volvo", "ano": 2025, "eve_pct_n1": 3.67, "nii_pct_n1": 1.28},
    {"instituicao": "Nubank (conglomerado)", "ano": 2025, "eve_pct_n1": 2.89, "nii_pct_n1": 6.72},
    {"instituicao": "Banco BS2", "ano": 2025, "eve_pct_n1": 2.85, "nii_pct_n1": 1.22},
    {"instituicao": "Bocom BBM", "ano": 2025, "eve_pct_n1": 1.86, "nii_pct_n1": 2.86},
    {"instituicao": "Scotiabank Brasil", "ano": 2025, "eve_pct_n1": 1.83, "nii_pct_n1": 3.31},
    {"instituicao": "Unicred do Brasil", "ano": 2025, "eve_pct_n1": 1.61, "nii_pct_n1": 2.46},
    {"instituicao": "Rabobank Brasil", "ano": 2025, "eve_pct_n1": 1.23, "nii_pct_n1": 5.44},
    {"instituicao": "MUFG Brasil", "ano": 2025, "eve_pct_n1": 0.79, "nii_pct_n1": 4.62},
    {"instituicao": "HSBC Brasil", "ano": 2025, "eve_pct_n1": 0.6, "nii_pct_n1": 1.37},
    {"instituicao": "Crédit Agricole Brasil", "ano": 2025, "eve_pct_n1": 0.49, "nii_pct_n1": 2.2}
    ]
  };
});
