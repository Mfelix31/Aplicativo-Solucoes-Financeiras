// Testes de tela: abrem cada página num navegador de verdade e conferem o que o usuário vê.
// Complementam os testes dos motores (tests/), que não passam pela tela.
// A internet fica bloqueada (as páginas usam os valores de referência identificados), exceto onde
// o teste simula a resposta do Banco Central. Rodar: npm run test:tela
const { test, expect } = require('@playwright/test');

const PAGINAS = ['index.html', 'investimentos.html', 'planejamento.html', 'aquisicao.html', 'sucessao.html', 'alm.html'];

/** bloqueia tudo que não é o próprio site e junta os erros de JavaScript da página */
async function abrir(page, pagina, { rotas } = {}) {
  const erros = [];
  page.on('pageerror', e => erros.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) erros.push(m.text()); });
  await page.route(url => !/^http:\/\/localhost:8123\//.test(url.href), r => r.abort());
  if (rotas) for (const [padrao, corpo] of rotas) await page.route(padrao, r => r.fulfill({ json: corpo }));
  await page.goto('/' + pagina);
  await page.waitForTimeout(800);
  return erros;
}
/** muda o valor de um campo (mesmo escondido em seção recolhida) e avisa a página */
const preencher = (page, id, valor) => page.evaluate(([i, v]) => {
  const el = document.getElementById(i); el.value = v;
  el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
}, [id, valor]);
const textoDaPagina = page => page.evaluate(() => document.body.innerText);

for (const pagina of PAGINAS) {
  test(`${pagina}: abre sem erro de JavaScript e sem NaN, Infinity ou undefined na tela`, async ({ page }) => {
    const erros = await abrir(page, pagina);
    // mostra todas as etapas para conferir também os resultados
    await page.evaluate(() => document.querySelectorAll('[id^="step-"]').forEach(s => { s.hidden = false; s.style.display = 'block'; }));
    const texto = await textoDaPagina(page);
    expect(texto).not.toMatch(/\bNaN\b|Infinity|undefined/);
    expect(erros).toEqual([]);
  });

  test(`${pagina}: no celular (390 px) não há rolagem para o lado`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await abrir(page, pagina);
    const sobra = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(sobra).toBeLessThanOrEqual(1);
  });
}

test('início: sem internet mostra os valores de referência identificados com a data', async ({ page }) => {
  await abrir(page, 'index.html');
  await expect(page.locator('#indSelicData')).toContainText('referência de');
  await expect(page.locator('#indIpcaData')).toContainText('referência até');
  await expect(page.locator('#indFocus')).toHaveText('—');
  // o Ibovespa ainda vem da cópia do próprio site; o resto, da referência
  await expect(page.locator('#mesaEstado')).toHaveText(/indisponível|referência/);
});

test('início: Selic "vigente desde" é o início da taxa atual, mesmo com a série preenchida até a próxima reunião', async ({ page }) => {
  const serie = [{ data: '15/09/2026', valor: '14.00' }, { data: '16/09/2026', valor: '14.00' },
    { data: '17/09/2026', valor: '13.75' }, { data: '18/09/2026', valor: '13.75' }, { data: '09/12/2026', valor: '13.75' }];
  await abrir(page, 'index.html', { rotas: [['**/bcdata.sgs.432/**', serie]] });
  await expect(page.locator('#indSelic')).toHaveText('13,75%');
  await expect(page.locator('#indSelicData')).toHaveText('vigente desde 17/09/2026');
});

test('início: valor fora da faixa plausível não entra como dado atual', async ({ page }) => {
  await abrir(page, 'index.html', { rotas: [['**/bcdata.sgs.432/**', [{ data: '17/09/2026', valor: '1375' }]]] });
  await expect(page.locator('#indSelicData')).toContainText('referência de');
});

test('Simulador: LCA com aporte mensal mostra a rentabilidade da taxa contratada (taxa interna de retorno)', async ({ page }) => {
  await abrir(page, 'investimentos.html');
  await preencher(page, 's_aporte', '1.000,00');
  await page.click('#s_btnCalc');
  const cdi = await page.inputValue('#s_cdi'), perc = await page.inputValue('#s_perc');
  const esperado = (parseFloat(cdi) * parseFloat(perc) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%';
  await expect(page.locator('#s_panual')).toHaveText(esperado);
});

test('Simulador: CDI apagado bloqueia o cálculo em vez de virar 0%', async ({ page }) => {
  await abrir(page, 'investimentos.html');
  await preencher(page, 's_cdi', '');
  await page.click('#s_btnCalc');
  await expect(page.locator('#s_prazoMsg')).toContainText('Preencha o CDI');
  await expect(page.locator('#s_resultsBlock')).toHaveClass(/stale/);
});

test('Simulador: sem internet, a TR e o CDI continuam identificados como referência', async ({ page }) => {
  await abrir(page, 'investimentos.html');
  await page.click('#s_btnCdi');
  await expect(page.locator('#s_cdiStatus')).toContainText('valor de referência');
  await expect(page.locator('#s_refNote')).toContainText('TR de referência');
});

test('Planejamento: renda desejada vazia bloqueia resultados e PDF', async ({ page }) => {
  await abrir(page, 'planejamento.html');
  await expect(page.locator('#btnPdf')).toBeEnabled();
  await preencher(page, 'renda', '');
  await page.waitForTimeout(400);
  await expect(page.locator('#errBanner')).toHaveClass(/show/);
  await expect(page.locator('#btnPdf')).toBeDisabled();
});

test('Aquisição: parcelas anuais por safra aparecem no card com o mês da 1ª parcela', async ({ page }) => {
  const erros = await abrir(page, 'aquisicao.html');
  await page.evaluate(() => document.querySelector('#segFinModo button[data-v="cet"]').click());
  await preencher(page, 'finPer', '12');
  await preencher(page, 'finPrazo', '120');
  await page.waitForTimeout(500);
  await expect(page.locator('#hintPer')).toContainText('10 parcelas anuais');
  await page.click('.step-btn[data-step="3"]');
  await page.waitForTimeout(400);
  const texto = await textoDaPagina(page);
  expect(texto).toMatch(/1ª parcela anual \(\w{3}\/\d{4}\)/);
  expect(texto).not.toMatch(/\bNaN\b/);
  expect(erros).toEqual([]);
});

test('Sucessão: percentual apagado (ITBI) bloqueia o resultado e o PDF com o nome do campo', async ({ page }) => {
  await abrir(page, 'sucessao.html');
  await expect(page.locator('#btnPdf')).toBeEnabled();
  await preencher(page, 'hItbi', '');
  await page.waitForTimeout(600);
  await expect(page.locator('#errBanner')).toContainText('ITBI na integralização: preencha o campo.');
  await expect(page.locator('#btnPdf')).toBeDisabled();
});

test('Sucessão: arquivo de simulação malformado gera mensagem, nunca falha em silêncio', async ({ page }) => {
  await abrir(page, 'sucessao.html');
  await page.setInputFiles('input[type=file]', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"modulo":"sucessao","campos":null}') });
  await expect(page.locator('#arquivoMsg')).toContainText('não é uma simulação');
  await page.setInputFiles('input[type=file]', { name: 'y.json', mimeType: 'application/json', buffer: Buffer.from('{"modulo":"sucessao","salvoEm":123,"campos":{"idade":"60"}}') });
  await expect(page.locator('#arquivoMsg')).toContainText('data não informada');
});

test('ALM: exemplo, choques e projeção de + R$ 5 mi aparecem em R$ sem NaN', async ({ page }) => {
  const erros = await abrir(page, 'alm.html');
  await page.click('#btnExemplo');
  await expect(page.locator('#linhasBase tr')).toHaveCount(7);
  await expect(page.locator('#resNii')).toHaveText(/^R\$\s?10\.095\.016,81$/);   // conferido em tests/alm.test.js
  await expect(page.locator('#rNii')).toHaveText(/^R\$\s?10\.095\.016,81$/);     // o resumo do topo mostra o mesmo número
  await expect(page.locator('#tbCenarios tr')).toHaveCount(6);
  await expect(page.locator('#tbCenarios')).toContainText('Perda de');
  await page.fill('#dataBase', '2026-10');
  await expect(page.locator('#resumoData')).toContainText('out/2026');
  await page.fill('#pr', '100 mi');                                             // limites em % do PR
  await page.fill('#limNii', '14');
  await expect(page.locator('#rNiiTxt .semaforo')).toBeVisible();
  await expect(page.locator('#rNiiTxt')).toContainText('10,1% do PR');
  await page.fill('#selicAlvo', '12,25');
  await expect(page.locator('#tbCenarios tr')).toHaveCount(7);
  await expect(page.locator('#resumoTexto')).toContainText('chegando aos poucos');
  await expect(page.locator('#linhasBase select[data-k="indexador"]').first().locator('option[value="sv"]')).toHaveCount(1);
  await page.click('.step-btn[data-step="2"]');
  await expect(page.locator('#tbLiquidez tr')).toHaveCount(6);
  await expect(page.locator('#grafLiquidez svg')).toBeVisible();
  await page.click('.step-btn[data-step="3"]');
  await page.click('#btnOpAtivo');
  const linha = page.locator('#linhasOps tr').first();
  await linha.locator('[data-k="saldo"]').fill('5 mi');
  await linha.locator('[data-k="saldo"]').blur();
  await expect(linha.locator('[data-k="saldo"]')).toHaveValue(/^R\$\s?5\.000\.000,00$/);
  await linha.locator('[data-k="taxa"]').fill('23,79');
  await linha.locator('[data-k="prazo"]').fill('957');
  await expect(page.locator('#tbComparacao')).toContainText('452.000,00');   // 5 mi × (23,79% − 14,75%)
  const texto = await textoDaPagina(page);
  expect(texto).not.toMatch(/\bNaN\b|Infinity|undefined/);
  expect(erros).toEqual([]);
});

test('ALM: a página abre com o balanço base de out/2026 já calculado', async ({ page }) => {
  const erros = await abrir(page, 'alm.html');
  await expect(page.locator('#linhasBase tr')).toHaveCount(17);
  await expect(page.locator('#dataBase')).toHaveValue('2026-10');
  await expect(page.locator('#resumoData')).toContainText('out/2026');
  await expect(page.locator('#rNii')).toHaveText(/^R\$\s?124\.788\.332,48$/);   // conferido em tests/alm.test.js
  await expect(page.locator('#kAtivo')).toHaveText(/^R\$\s?6\.469\.500\.000,00$/);
  await page.click('#btnExemplo');
  await expect(page.locator('#linhasBase tr')).toHaveCount(7);
  await page.click('#btnBasePadrao');
  await expect(page.locator('#linhasBase tr')).toHaveCount(17);
  expect(erros).toEqual([]);
});

test('ALM: balanço base salvo em arquivo volta igual ao carregar (dados fictícios)', async ({ page }) => {
  const erros = await abrir(page, 'alm.html');
  await page.click('#btnExemplo');
  await page.fill('#dataBase', '2026-10');
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#btnSalvarBase')]);
  expect(download.suggestedFilename()).toBe('balanco-base-2026-10.json');
  const caminho = await download.path();
  const conteudo = JSON.parse(require('fs').readFileSync(caminho, 'utf8'));
  expect(conteudo.linhas).toHaveLength(7);
  await page.click('#btnLimpar');
  await page.fill('#dataBase', '');
  await expect(page.locator('#linhasBase tr')).toHaveCount(0);
  await page.setInputFiles('#arquivoBase', caminho);
  await expect(page.locator('#linhasBase tr')).toHaveCount(7);
  await expect(page.locator('#dataBase')).toHaveValue('2026-10');
  await expect(page.locator('#resNii')).toHaveText(/^R\$\s?10\.095\.016,81$/);   // mesmo resultado do exemplo
  await expect(page.locator('#baseMsg')).toContainText('7 linha(s)');
  // CSV com sem vencimento e uma linha inválida
  await page.setInputFiles('#arquivoBase', {name: 'base.csv', mimeType: 'text/csv', buffer: Buffer.from('Lado;Indexador;Produto;Saldo;Taxa;Prazo;Fluxo\nAtivo;Pré;Crédito;10 mi;20;365;vence\nPassivo;Sem vencimento;Depósito à vista;8 mi;0;720;\nqualquer;;;;;;')});
  await expect(page.locator('#linhasBase tr')).toHaveCount(2);
  await expect(page.locator('#baseMsg')).toContainText('ignoradas: 4');
  await page.setInputFiles('#arquivoBase', {name: 'ruim.json', mimeType: 'application/json', buffer: Buffer.from('{"formato":"outro"}')});
  await expect(page.locator('#baseMsg')).toContainText('Não carreguei');
  await expect(page.locator('#linhasBase tr')).toHaveCount(2);                // tabela intacta
  expect(erros).toEqual([]);
});

test('ALM: histórico mês a mês fica neste navegador, sobrevive ao recarregar e pode ser apagado', async ({ page }) => {
  const erros = await abrir(page, 'alm.html');
  await expect(page.locator('#histVazio')).toBeVisible();
  await page.click('#btnExemplo');
  await page.fill('#dataBase', '');                                         // a página abre com 2026-10
  await page.click('#btnGuardarMes');
  await expect(page.locator('#histMsg')).toContainText('data-base');      // sem data-base, não guarda
  await page.fill('#dataBase', '2026-10');
  await page.click('#btnGuardarMes');
  await expect(page.locator('#tbHistorico tr')).toHaveCount(1);
  await expect(page.locator('#tbHistorico')).toContainText('out/2026');
  await expect(page.locator('#tbHistorico')).toContainText('Perda de R$');
  await page.fill('#dataBase', '2026-09');
  await page.click('#btnGuardarMes');
  await page.click('#btnGuardarMes');                                         // o mesmo mês substitui
  await expect(page.locator('#tbHistorico tr')).toHaveCount(2);
  const guardado = await page.evaluate(() => localStorage.getItem('alm-historico-v1'));
  expect(guardado).not.toContain('Empréstimo');                              // só o resumo, nunca a tabela
  await page.reload();
  await expect(page.locator('#tbHistorico tr')).toHaveCount(2);
  await expect(page.locator('#tbHistorico tr').first()).toContainText('set/2026');
  await page.locator('#tbHistorico .btn-rm').first().click();
  await expect(page.locator('#tbHistorico tr')).toHaveCount(1);
  await page.click('#btnApagarHist');
  await expect(page.locator('#tbHistorico tr')).toHaveCount(1);              // primeiro clique só pede confirmação
  await page.click('#btnApagarHist');
  await expect(page.locator('#tbHistorico tr')).toHaveCount(0);
  await expect(page.locator('#histVazio')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('alm-historico-v1'))).toBeNull();
  expect(erros).toEqual([]);
});

test('modo offline: depois da 1ª visita, as 6 páginas abrem e calculam sem internet', async ({ context, page }) => {
  const erros = await abrir(page, 'index.html');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();                       // a partir daqui o service worker controla a página
  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  for (const p of PAGINAS) {
    await page.goto('/' + p);
    await page.waitForTimeout(700);
    await expect(page.locator('body')).not.toContainText('não encontrado');
    const texto = await textoDaPagina(page);
    expect(texto, p).not.toMatch(/\bNaN\b/);
  }
  // o Planejamento calcula offline (motor e formatação vieram da cópia guardada)
  await page.goto('/planejamento.html');
  await expect(page.locator('#k_meta')).not.toHaveText('—');
  await context.setOffline(false);
  expect(erros).toEqual([]);
});

test('ALM: relatório de IRRBB em .xlsx (fictício) vira a tabela, preenche PR e limites e bate com o oficial', async ({ page }) => {
  const { ABAS, xlsx } = require('../tests/fixtures/relatorio-irrbb-ficticio.js');
  const erros = await abrir(page, 'alm.html');
  await page.setInputFiles('#arquivoBase', {name: 'Coop_9999_IRRBBeRMercado_20261030.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: xlsx(ABAS)});
  await expect(page.locator('#linhasBase tr')).toHaveCount(5);
  await expect(page.locator('#linhasBase tr.do-relatorio')).toHaveCount(5);
  await expect(page.locator('#dataBase')).toHaveValue('2026-10');
  await expect(page.locator('#pr')).toHaveValue(/^R\$\s?1\.000,00$/);
  await expect(page.locator('#limEve')).toHaveValue('15');
  await expect(page.locator('#limNii')).toHaveValue('14');
  await expect(page.locator('#baseMsg')).toContainText('bate com a aba Limites');
  await expect(page.locator('#resEve')).toHaveText(/^R\$\s?38,90$/);          // ΔEVE +400 oficial da aba Limites
  await expect(page.locator('#resNii')).toHaveText(/^R\$\s?6,75$/);           // ΔNII +400 oficial
  await expect(page.locator('#resEveTxt')).toContainText('3,9% do PR');
  await expect(page.locator('#rEveTxt .semaforo')).toHaveCount(1);
  await expect(page.locator('#conciliacao')).toBeVisible();
  await expect(page.locator('#tbConciliacao tr')).toHaveCount(5);              // 4 produtos com risco + total
  await expect(page.locator('#tbConciliacao tr').first()).toContainText('Empréstimo · pré');
  // mudar o indexador desliga a conciliação daquela linha
  await page.locator('#linhasBase tr').nth(1).locator('select[data-k="indexador"]').selectOption('pos');
  await expect(page.locator('#linhasBase tr.do-relatorio')).toHaveCount(4);
  const texto = await textoDaPagina(page);
  expect(texto).not.toMatch(/\bNaN\b|Infinity|undefined/);
  expect(erros).toEqual([]);
});
