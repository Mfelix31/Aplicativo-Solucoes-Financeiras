# Arquitetura

Como o código está organizado e por quê. Para as regras financeiras, veja [CALCULOS.md](CALCULOS.md); para o padrão de código e o fluxo de trabalho, [CONTRIBUTING.md](../CONTRIBUTING.md).

## Princípios

- **Site estático, sem build.** HTML, CSS e JavaScript puros, publicados pelo GitHub Pages a partir do `main`. Nenhuma biblioteca é instalada. Fora do código próprio, só a fonte Source Serif 4 (`assets/vendor/fontes`, licença OFL) e o pdf.js (Mozilla), guardado no próprio site em `assets/vendor/pdfjs/` e carregado sob demanda para importar PDFs na Estratégia de Aquisição (veja o `LEIAME.md` da pasta).
- **Cálculo separado da tela.** As regras financeiras ficam em `engine/`, em funções puras que rodam no navegador e no Node (para os testes). A página só lê os campos, chama o motor e desenha o resultado.
- **Nada de dados pessoais.** O app pede só idade e números. Nada é enviado nem guardado fora do navegador; o que fica lembrado é o tema, se as dicas das etapas estão ocultas e, só no módulo ALM, o histórico mês a mês (resumo dos números por data-base, no localStorage, chave `alm-historico-v1`). O ALM abre com o cenário base de `dados/alm-balanco-base.js` (balanço de out/2026, publicado por decisão do dono do projeto); outros balanços ficam num arquivo JSON no computador de quem usa ("Salvar/Carregar balanço base"), e o relatório de IRRBB do mês (.xlsx) é lido no próprio navegador, sem envio.
- **Dados com fonte e data.** Toda tabela ou referência de mercado registra de onde veio e quando foi conferida. Se uma consulta falha, a página mostra o valor de referência identificado como tal, ou um traço; nunca um número inventado.

## Camadas

| Camada | Pasta | Regra |
|---|---|---|
| Marcação | `<página>.html` | Só estrutura e textos fixos. Sem `<style>`, sem `style="..."` fixo (apenas variáveis CSS por item, como `--accent` ou `--c`) e sem lógica. |
| Estilo da página | `paginas/<página>.css` | O que é só daquela página. Usa os tokens de `assets/base.css`. |
| Lógica da página | `paginas/<página>.js` | Lê campos, valida, chama o motor, desenha resultados e o PDF. Textos mostrados ao usuário ficam aqui. |
| Ajuda da página | `paginas/<página>-ajuda.js` | Só os textos dos botões "?", das dicas das etapas e do guia "Como usar". |
| Componentes | `assets/` | Compartilhados entre páginas (tabela abaixo). |
| Motores | `engine/` | Funções puras de cálculo, sem acesso ao DOM, cobertas por testes. |
| Dados | `dados/` | Tabelas e referências, sem lógica de tela. |

## Componentes compartilhados (`assets/`)

| Arquivo | Global | O que faz |
|---|---|---|
| `tema.js` | `Tema` | Tema claro (padrão) ou escuro, lembrado entre as páginas. Carrega no `<head>`, antes do CSS, para não piscar. |
| `base.css` | — | Paleta nos dois temas (tokens `--ink`, `--line`, `--latao`, `--r`, `--f-titulo`…), fonte dos títulos, barra de navegação e regras globais. |
| `relatorio.css` | — | Visual comum dos PDFs (impressão): títulos em serifa, filetes de latão, tabelas finas, cabeçalho "Documento de uso exclusivo do cooperado", rodapé de confidencialidade e "Página X de Y". Carregado depois do CSS da página. |
| `componentes.css` | — | Etapas, painéis, campos, indicadores, gráfico e avisos das páginas da Consultoria. |
| `formato.js` | `Formato` | Moeda, porcentagem, prazos e máscara de valores no padrão brasileiro. Valor que não é número aparece como "—", nunca como zero; `primeiroInvalido` procura NaN num resultado antes de mostrá-lo. |
| `grafico.js` | `Grafico` | Gráfico de linhas em canvas com tooltip, nas cores do tema. |
| `bcb.js` | `BCB` | Consultas ao Banco Central (Meta Selic, IPCA 12 meses, Focus, PTAX, TR), com prazo de 8 s (`fetchComPrazo`) e faixa de plausibilidade. |
| `offline.js` + `sw.js` (na raiz) | — | Modo offline: o service worker guarda só os arquivos do site (lista em `sw.js`, conferida por `tests/offline.test.js`). Com internet, tudo vem da rede e a cópia é atualizada; sem internet, abre a cópia. Não guarda dados digitados. Ao criar um arquivo novo usado por uma página, inclua-o na lista. |
| `ajuda.js` + `ajuda.css` | `Ajuda` | Botão "?", balão, dica no topo das etapas e guia "Como usar". |

## Motores e dados

| Arquivo | Global | Usado por |
|---|---|---|
| `engine/investimentos.js` | `InvestEngine` | Simulador de Investimentos: calendário (feriados e dias úteis), IR, IOF, aportes, evolução e referências de mercado |
| `engine/planejamento.js` | `PlanEngine` | Planejamento Financeiro |
| `engine/aquisicao.js` | `AquisicaoEngine` | Estratégia de Aquisição |
| `engine/propostas.js` | `PropostasSicoob` | Estratégia de Aquisição (leitura dos PDFs do Sicoob) |
| `engine/sucessao.js` | `SucessaoEngine` | Planejamento Sucessório |
| `engine/alm.js` | `AlmEngine` | ALM e Risco de Juros: choques da Circular 3.876, fluxos de reapreçamento e de vencimento, ΔEVE, ΔNII, gaps, liquidez, duration, sensibilidade a 1 p.p., semáforo de limites e projeção |
| `dados/itcmd-uf.js` | `ItcmdUF` | Planejamento Sucessório: ITCMD dos 27 estados, com lei e data de revisão |
| `dados/tabuas-br-ems.js` | `TabuasBREMS` | Planejamento Sucessório: tábuas de mortalidade da SUSEP |
| `assets/xlsx-leve.js` | `XlsxLeve` | ALM e Risco de Juros: lê o .xlsx do relatório de IRRBB no navegador, sem biblioteca externa (zip + XML, com o descompactador do próprio navegador) |
| `dados/referencias-mercado.js` | `ReferenciasMercado` | Página inicial: valores de referência enquanto o BCB não responde; ALM: taxa base padrão (Meta Selic) |
| `dados/alm-balanco-base.js` | `AlmBalancoBase` | ALM e Risco de Juros: cenário base com que a página abre (balanço de out/2026, sem Caixa Central) |
| `dados/irrbb-mercado.js` | `IrrbbMercado` | ALM e Risco de Juros: Tabela IRRBB1 publicada pelas instituições (Pilar 3), com fonte e data da coleta |
| `dados/ibovespa.json` | — | Página inicial: cópia de reserva do fechamento do Ibovespa, publicada com o site. O arquivo atualizado todo dia fica no ramo `dados` (`ibovespa.json`), lido direto pela página. |

O calendário do Simulador depende do dia da aplicação, por isso o `InvestEngine` cria uma calculadora para uma data: `InvestEngine.calculadora(new Date())`. Nos testes, a data é fixa, o que torna os resultados reproduzíveis.

Os motores e os arquivos de dados usam o mesmo padrão de módulo, que funciona no navegador (global) e no Node (`require`):

```js
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NomeDoModulo = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  // ...
  return { funcaoA, funcaoB };
});
```

## Ordem de carregamento

Em toda página, nesta ordem:

1. `assets/tema.js` (no `<head>`, sem `defer`)
2. `assets/base.css` → `assets/componentes.css` (se usar) → `assets/ajuda.css` → `paginas/<página>.css` → `assets/relatorio.css` (páginas com PDF)
3. No fim do `<body>`: `assets/formato.js`, `assets/grafico.js`, `assets/bcb.js` (os que a página usar) → `dados/*.js` → `engine/*.js` → `paginas/<página>.js`
4. Depois: `assets/ajuda.js` → `paginas/<página>-ajuda.js`
5. Por último: `assets/offline.js` (registra o modo offline)

O teste `tests/paginas.test.js` confere que todo arquivo referenciado existe; `tests/ajuda.test.js` confere a ordem da ajuda.

## Automações (`.github/workflows/`)

| Workflow | Quando roda | O que faz |
|---|---|---|
| `testes.yml` | A cada envio e pull request | Dois jobs: `motores` (`npm test`) e `tela` (`npm run test:tela`, Playwright num Chromium). Um X vermelho no commit indica teste quebrado; se a tela falhar, o relatório fica nos artefatos da execução. |
| `ibovespa.yml` | Dias úteis, depois do pregão (ou à mão) | Roda `scripts/atualizar-ibovespa.js`, que lê o fechamento publicado pela B3 e grava `ibovespa.json` no ramo `dados`. Se a B3 mudar o formato ou demorar mais de 30 s, falha sem gravar. |
| `revisao-dados.yml` | Dia 2 de jan, abr, jul e out (ou à mão) | Roda `scripts/verificar-dados.js` e abre uma issue com as tabelas do Sucessório a revisar. |

O Ibovespa diário é gravado no ramo `dados` (só com `ibovespa.json` e um `LEIAME.md`), e não no `main`: o histórico do site fica só com mudanças de verdade e o GitHub Pages não é republicado todo dia. A rotina lê o script do `main` e grava o arquivo nesse ramo.

## Pontos de atenção conhecidos

- **Ibovespa sem API documentada.** A B3 só oferece API oficial para empresas (com credenciais); a automação lê a página pública de estatísticas, que pode mudar de formato.
- **Tabelas de ITCMD de fontes secundárias** fora de MT, MS, RO e PA. Precisam de conferência por advogado ou contador de cada estado.
