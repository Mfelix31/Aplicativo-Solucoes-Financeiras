# Regras de cálculo

Convenções financeiras de cada módulo. A implementação fica nos motores (`engine/`) e cada regra relevante tem teste em `tests/`, conferido contra uma fonte independente (planilha, proposta real ou conta feita à parte).

Arredondamento só na apresentação: os cálculos internos guardam a precisão total.

Número inválido nunca vira zero: a tela mostra "—" e, se o resultado de um motor tiver algum NaN (campo vazio, por exemplo), a página bloqueia os resultados e o PDF e diz o que conferir.

## Convenção de prazo por módulo

| Módulo | Base | Motivo |
|---|---|---|
| Simulador de Investimentos | Rendimento em **dias úteis, base 252**: fator = (1 + taxa)^(DU/252), sem fins de semana e feriados nacionais. **IR e IOF por dias corridos** até o resgate. | É como a renda fixa rende no mercado; a tributação segue dias corridos. |
| Planejamento Financeiro | **360 dias** (12 meses de 30), capitalização mensal com taxa equivalente: i_m = (1 + i_a)^(1/12) − 1. | Projeção de longo prazo, decisão do usuário. |
| Estratégia de Aquisição | **Mensal**, com taxa mensal equivalente. | Parcelas e renda são mensais. |
| Planejamento Sucessório | **Anual** (falecimento ao fim do ano). | Horizonte de décadas, impostos e custos anuais. |
| ALM e Risco de Juros | **Dias corridos / 365** para o prazo de cada linha; pós-fixado reprecifica em **1 dia útil (1/252)**. Choque somado à taxa anual, (1 + taxa + choque)^(−t), como no relatório de IRRBB do Sicoob. | Prazo médio vem em dias nos relatórios gerenciais; a Circular 3.876 usa anos nos vértices. |

Taxa real, em todos os módulos: (1 + nominal) ÷ (1 + inflação) − 1. Nunca a subtração simples.

## Simulador de Investimentos

Motor: `engine/investimentos.js` · testes: `tests/investimentos.test.js`.

- **LCA:** isenta de IR para pessoa física. Prazo mínimo de 6 meses (Resolução CMN 5.215/2025): o simulador trava o prazo e avisa.
- **RDC:** IR regressivo e IOF regressivo nos resgates antes de 30 dias.
- **Operação Compromissada:** lastreada em título de crédito privado, sem IOF, com IR regressivo.
- **IR regressivo:** 22,5% até 180 dias · 20% até 360 · 17,5% até 720 · 15% acima.
- **Prazos** em meses e anos são convertidos pelas datas do calendário (12 meses = 365 dias, portanto IR de 17,5%).
- **Garantia:** LCA e RDC com FGCoop até R$ 250 mil por CPF.
- **CDI:** constante durante o prazo por padrão; opcionalmente projetado por ano pelo Boletim Focus (mediana da Selic de fim de ano − 0,10 p.p.), editável e rotulado como expectativa de mercado.
- **Comparação RDC × Poupança:** a poupança é isenta de IR e IOF e rende só a cada mês completo (aniversário; depósitos nos dias 29, 30 e 31 fazem aniversário no dia 1º do mês seguinte, decisão de 10/12/2026) à taxa (1 + 0,5%) × (1 + TR) − 1 ao mês enquanto a Meta Selic (CDI + 0,10 p.p.) for maior que 8,5% a.a.; senão, 70% da Selic mensalizada, também composta com a TR. A rentabilidade bruta anual mostrada é a taxa mensal capitalizada em 12 meses; a líquida anual usa a base 252 como os demais produtos.
- **Comparativo de mercado:** poupança (0,5% a.m. + TR enquanto a Selic passa de 8,5% a.a.; senão 70% da Selic + TR; só meses completos; isenta), CDB (% do CDI editável; IR, IOF; FGC até R$ 250 mil) e Tesouro Selic (Selic = CDI + 0,10 p.p.; IR, IOF e custódia B3 de 0,20% a.a. sobre o que passar de R$ 10 mil). A rentabilidade anual da tabela é a taxa interna de retorno, que considera o tempo de cada aporte.
- **Aporte mensal:** cada aporte paga IR e IOF pelo próprio prazo até o resgate. Com aportes, a rentabilidade anual e mensal mostrada é a **taxa interna de retorno** (base 252), que considera quanto tempo cada aporte ficou aplicado; sem aportes, é a rentabilidade do próprio valor no prazo.
- **Campos obrigatórios:** CDI, % do CDI, taxa prefixada e TR vazios ou negativos não viram 0%: o campo fica marcado e o cálculo não roda.

## Planejamento Financeiro

Motor: `engine/planejamento.js` · testes: `tests/planejamento.test.js`.

- Aportes e retiradas no **fim** de cada mês (como VF/PGTO do Excel com tipo 0). Aporte mensal nominal fixo, sem reajuste (padrão). **Opcional:** reajustado pela inflação uma vez por ano, como a linha "Correção Monetária" da aba Cenários da planilha: aporte do mês t = aporte × (1 + inflação)^⌊(t − 1) ÷ 12⌋. Com o reajuste, o aporte necessário mostrado é o do 1º ano.
- **Aporte necessário** (decisão de 11/12/2026): o menor aporte que bate a meta **e** paga todos os objetivos de vida até o início da renda, achado por bissecção (com os objetivos exigidos a regra é monótona, então o resultado é o mínimo). Quando há objetivos, o card mostra também o aporte que bateria só a meta, para comparar. Objetivo que nenhum aporte consegue pagar (vence antes de juntar o valor) não entra na exigência e gera aviso no card. Conferido à mão: sem juros, R$ 700 no mês 12 e meta de R$ 1.200 no mês 24 → R$ 79,17/mês (só a meta: R$ 50).
- Rentabilidade da acumulação **nominal e bruta** (antes de IR), em três cenários editáveis: 8%, 10% e 12% a.a. Inflação média fixa (padrão 4% a.a.).
- **Patrimônio necessário** (R$ de hoje) = (renda desejada − outras rendas) ÷ taxa real mensal equivalente de IPCA + 5,16% a.a. Exemplo: R$ 20 mil ÷ 0,4202% ≈ R$ 4,76 milhões. É uma perpetuidade real: paga a renda corrigida pela inflação sem consumir o principal.
- **Comparação com a meta** (metodologia da planilha do usuário): o patrimônio projetado, em valor futuro, é comparado diretamente com o patrimônio necessário (`baseComparacao: 'nominal'`). A opção `'real'` compara em R$ de hoje. Atenção (Stress Test MT, teste 4): no modo `'nominal'` a inflação não altera o veredito (14% nominal atinge a meta em 16,7 anos com IPCA de 10% ou de 0%); em R$ de hoje, 57,7 anos com aporte fixo e 32,9 com aporte reajustado. Decisão do usuário (nov/2026): manter a comparação nominal contra a meta em reais de hoje. Motivo: a meta já usa só a parte real (5,16%) e reinveste a correção pelo IPCA na fase de renda, e o juro real de mercado acima de 5,16% funciona como folga. A tela e o PDF informam que a renda desejada é atingida no valor nominal da data em que começa a renda.
- **Objetivos de vida:** valor em R$ de hoje corrigido pela inflação até a data; só sai do patrimônio se o patrimônio naquele mês cobrir o valor.
- **Entradas extraordinárias** (venda de terra ou imóvel, sobra da safra, herança, bônus): valor em R$ de hoje corrigido pela inflação até a data e somado ao patrimônio no mês. Podem se repetir (todo ano, a cada N anos) até o início da renda. No mesmo mês, entram antes dos objetivos. Stress Test MT, teste 10: R$ 2 mil/mês a 5,16% por 20 anos dá R$ 826 mil; com a venda de R$ 3 mi no ano 10, R$ 5,79 mi.
- **Aportar mais ou render mais?** (`compararAportes`): dois planos que partem do zero no mesmo prazo, com a inflação e o reajuste da etapa 1; mostra o final de cada um (nominal e em R$ de hoje), quantas vezes o maior supera o menor e a rentabilidade que o menor precisaria para empatar (bissecção até 200% a.a.). Stress Test MT, teste 6: R$ 500 a 8% → R$ 284.500; R$ 3.000 a 3% → R$ 980.563 (3,45×); empate a 18,3% a.a.
- **Renda por cenário:** perpétua (patrimônio × taxa real mensal) e consumindo o capital até uma idade (anuidade com a taxa real mensal).
- **Curvas de consumo:** P(k+1) = P(k) × (1 + rentabilidade − consumo); valor real = P ÷ (1 + inflação)^k.

## Estratégia de Aquisição

Motor: `engine/aquisicao.js` · testes: `tests/aquisicao.test.js`.

- **Critério:** patrimônio líquido = capital investido + valor do bem − saldo devedor, no horizonte escolhido (padrão 10 anos), nominal e em R$ de hoje.
- Todo mês o capital rende pela taxa líquida e a parcela sai dele; o que sobra fica investido, o que falta é descapitalização. Aporte mensal opcional entra igual em todos os caminhos.
- **Financiamento** no padrão da proposta Sicoob: saldo corrigido pela TR projetada; juros = saldo corrigido × taxa nominal ÷ 12; SAC ou Price; seguro MIP por faixa de idade e DFI sobre o imóvel; tarifa mensal; despesas não incorporadas saem do capital; 1ª parcela um mês após a contratação. Conferido contra a proposta de 23/10/2026 (diferença de centavos por parcela).
- **Parcelas por safra** (só no modo "Só o CET", para crédito rural, máquinas e veículos): semestrais ou anuais. Nº de parcelas = prazo ÷ 6 ou ÷ 12; a 1ª vence depois da carência informada (padrão = a periodicidade) e as demais a cada 6 ou 12 meses. Entre parcelas, os juros se acumulam no saldo pela taxa mensal equivalente ao CET: juros da parcela = saldo × ((1 + i)^meses desde a anterior − 1); SAC = saldo ÷ parcelas restantes; Price = parcela pela taxa do período, (1 + i)^periodicidade − 1. O saldo devedor mostrado mês a mês já inclui os juros acumulados. A pergunta "a renda paga a parcela?" compara cada parcela com a renda juntada desde a parcela anterior. Conferido com conta à mão: R$ 300 mil a 12% a.a. em 3 anuais SAC = 136 mil, 124 mil e 112 mil; Price = R$ 124.904,69.
- **Consórcio** no padrão da simulação de lance Sicoob: parcela = (100% + administração + fundo de reserva) ÷ nº de parcelas × carta, paga no início do mês; na assembleia da contemplação o lance abate o saldo antes da parcela; lance em % da carta ou em parcelas; seguro proporcional à parcela; reajuste a cada 12 parcelas; modalidade com lance embutido (carta = bem ÷ (1 − embutido)). Conferido contra a simulação de 26/10/2026.
- **Custo efetivo do consórcio:** contemplado na 1ª assembleia, é a taxa interna de retorno do fluxo (crédito recebido, depois parcelas). Contemplado depois, o fluxo troca de sinal duas vezes e a taxa interna de retorno pode ter duas soluções ou nenhuma; então as parcelas pagas antes da contemplação são levadas até a data da contemplação pela taxa líquida do capital e descontadas do crédito, e o custo é a taxa do crédito que resta (única). Se essas parcelas corrigidas já passam do crédito, a tela mostra "sem crédito a custear" (o consórcio funcionou como poupança). Ex.: carta de R$ 300 mil, 120x, adm 15% + fundo 2%, capital a 10% a.a.: 3,31% a.a. na 1ª assembleia, 6,1% na 24ª, 10,0% na 36ª; na 100ª, sem crédito a custear.
- **Capital próprio:** compra quando o capital alcança o preço do bem já valorizado.
- **IR de produtos tributados:** cobrado só nos resgates, sobre a parte de ganho, pela alíquota do prazo médio informado. LCA e "renda líquida em R$" não pagam.
- **Valorização do bem:** IPCA por padrão; valor próprio opcional (negativo para veículos).

## Planejamento Sucessório

Motor: `engine/sucessao.js` · testes: `tests/sucessao.test.js`.

- **Custo esperado do inventário (padrão: pela lei + margem):** conta pela lei (ITCMD por quinhão no estado, honorários, escritura ou custas, registro, certidões, multa) + **margem de mercado de 5%** do que vai a inventário (avaliações, contador, atrasos, imprevistos). Calibração (usuário, 01/11/2026): os 18% observados valem para patrimônios a partir de R$ 10 mi; no caso de referência (R$ 10 mi em MT, R$ 6 mi em fazendas e R$ 4 mi em aplicações, 2 herdeiros) a conta pela lei dá 11,34% em cartório e 14,64% judicial, e a média + 5% ≈ 18%. Com o ITCMD progressivo, o percentual acompanha o patrimônio, o estado e o tipo de inventário (MT: R$ 1,5 mi em cartório ≈ 12,8%; R$ 50 mi ≈ 18,7%; R$ 30 mi com litígio > 20%). Modo alternativo: **percentual fixo** (padrão 18%). É o custo usado na comparação dos caminhos, inclusive no 2º inventário (do cônjuge, sobre a meação), e é recalculado a cada ano da simulação.
- **Meta de liquidez:** custo esperado + despesas da família e custos dos bens durante o inventário (meses padrão: 3 em cartório, 24 judicial, 36 com conflito), corrigidos pelo IPCA.
- **Dívidas do espólio:** dívidas comprovadas (R$ de hoje, corrigidas pelo IPCA) saem do monte antes do ITCMD e dos custos, na proporção de cada estado, e do valor que chega à família. Dívida maior que os bens zera o monte, e o que vem dos bens à família fica em zero, nunca negativo: o excedente não passa aos herdeiros (CC, art. 1.792) e não alcança previdência e seguro, que vão direto aos beneficiários (stress test de nov/2026, cenário S7; antes o excedente era descontado do valor à família).
- **Ganho de capital (alerta):** com o custo de aquisição dos imóveis informado, IR estimado sobre (valor de mercado − custo) pelas faixas da Lei 13.259/2016 (15% até R$ 5 mi, 17,5% até R$ 10 mi, 20% até R$ 30 mi, 22,5% acima, cada faixa sobre a sua parte do ganho). Vale se os herdeiros venderem ou se o inventário atualizar o valor (Lei 9.532/1997, art. 23). Sem fatores de redução nem regras do imóvel rural; não entra na escolha do caminho.
- **Rebanho (semoventes):** bem móvel; paga ITCMD no domicílio, acompanha o IPCA e fica fora da holding e da doação simuladas.
- **Partilha:** meação pelo regime de bens; cônjuge herdeiro pelo art. 1.829 do Código Civil (na comunhão parcial, só sobre os bens particulares), com mínimo de 1/4 se for ascendente de todos (art. 1.832); ITCMD por quinhão; legítima e parte disponível.
- **ITCMD por estado:** imóveis no estado onde ficam; móveis, cotas, veículos e bens no exterior no domicílio (CF, art. 155, § 1º). Regimes: **adequação à LC 227/2026 (padrão desde nov/2026, decisão do usuário: cenário base a partir de 2027)**, lei vigente (a tabela de hoje, sem a reforma) e estresse de 16%. Onde o estado já cumpre a LC 227/2026 (ex.: MT), a reforma é igual à lei vigente; onde ainda não aprovou tabela progressiva, é uma hipótese (faixas de MT em reais), indicada na tela. A base do ITCMD é sempre o **valor de mercado** de hoje informado para cada bem (LC 227/2026), nunca o de compra; o custo de aquisição só entra na estimativa do IR sobre ganho de capital. Simulações salvas antes da mudança reabrem com o regime que tinham. **Estresse** = em cada quinhão (ou doação), o maior entre a lei vigente e a hipótese da reforma com as alíquotas dobradas, limitadas a 16%: nos estados de alíquota fixa (SP, PR, MS…), a hipótese parte das faixas de MT com isenção e sozinha cobraria menos que a lei atual (stress test de nov/2026, cenário S15). Doações feitas hoje sempre pagam pela lei vigente.
- **Tabela própria de ITCMD (opcional):** até 5 faixas informadas pelo planejador, por quinhão e faixa a faixa, no lugar da tabela de todos os estados do caso na herança (doações continuam pela tabela do estado).
- **Previdência:** fora do inventário e sem ITCMD; IR regressivo sobre o rendimento (VGBL) ou sobre o saldo (PGBL). Cobertura medida pelo valor líquido de IR.
- **Whole life:** modelo da planilha Sicoob (capital IPCA + 2,5% a.a., parcela por 10 anos corrigida pelo IPCA), com a parcela ajustada por idade e sexo pela tábua BR-EMSmt da SUSEP (v.2026 padrão; v.2021 opcional).
- **Cotação do cooperado (opcional):** com capital e parcela cotados, a parcela por R$ 100 mil = parcela ÷ capital × 100 mil substitui a estimativa por idade e sexo; a cobertura básica mantém a proporção da cotação base.
- **Combinações testadas:** estrutura (nada, doação com usufruto, holding gradual, holding total) × liquidez (nada, previdência, whole life, ambos), mais offshore quando há bens no exterior acima do limite.
- **Ponto de equilíbrio da holding:** primeiro ano a partir do qual a holding da solução (ou a melhor holding) entrega à família pelo menos o mesmo que a melhor opção sem holding que protege desde o 1º ano, sem voltar a perder até a expectativa de vida.
- **Quem paga cada custo, nesta ordem:** sobra mensal → rendimentos das aplicações → principal das aplicações → valor à parte (que cresce pela rentabilidade e é descontado do valor à família).
- **Recomendação em níveis** (sempre há uma solução): 1) protege e cabe no orçamento; 2) protege com pagamento à parte até o limite da renda (padrão 30%); 3) protege pedindo o menor valor de fora; 4) maior cobertura. Empate abaixo de 3% favorece o mais simples. A ferramenta diz claramente quando a holding não é necessária.
- **Expectativa de vida:** Tábua Completa de Mortalidade do IBGE (2024). Três momentos: próximo ano, 10 anos e expectativa de vida.

## ALM e Risco de Juros

Motor `engine/alm.js`, testado em `tests/alm.test.js`. Segue a Circular BCB 3.876/2018 (texto consolidado, Anexo I com redação da Resolução BCB 592/2026), de forma simplificada para gestão e projeção.

- **Choques (juros em reais, prefixados e pós-fixados):** paralelo 400 pb, curto 500 pb, longo 300 pb. curto(t) = 500·e^(−t/4); longo(t) = 300·(1 − e^(−t/4)). Cenários: paralelo de alta e de baixa (±400), curto de alta e de baixa (±curto), steepener (−0,65·|curto| + 0,9·|longo|) e flattener (+0,8·|curto| − 0,6·|longo|). "Escala do choque" multiplica os seis.
- **Sinal:** ΔEVE = EVE base − EVE chocado e ΔNII = NII base − NII chocado (art. 3º). Positivo é perda. O número regulatório zera ganhos por moeda; aqui os ganhos aparecem negativos.
- **Fluxos de cada linha:** pós-fixado reprecifica todo o saldo em 1 dia útil. Prefixado "vence no prazo": saldo × (1 + taxa)^t no prazo t = dias ÷ 365. Prefixado "amortiza até o prazo": n = arredondar(12·t) parcelas iguais de principal (SAC), cada uma com os juros do saldo devedor no período. Prefixado com prazo 0 conta como 1 dia útil. "Sem vencimento" (depósito à vista, poupança): n = arredondar(12·t) parcelas iguais até o prazo comportamental informado, sem reapreçamento antes; a escolha vence/amortiza não se aplica.
- **ΔEVE:** curva plana na taxa base, com o choque somado à taxa anual, como no relatório de IRRBB do Sicoob: ΔEVE = Σ fluxo·[(1 + taxa base)^(−t) − (1 + max(taxa base + choque, 0))^(−t)].
- **ΔNII (art. 23, § 4º):** ΔR·Σ fluxo(t)·(t − 1), com o fluxo que reprecifica em até 1 ano incluindo os juros (o valor futuro, como no relatório do Sicoob), nos dois cenários paralelos. O pior ΔNII é o pior dos dois.
- **Relatório "IRRBB e Risco de Mercado" do Sicoob (.xlsx):** lido no navegador por `assets/xlsx-leve.js` (sem biblioteca externa, nada é enviado) e por `lerRelatorioIrrbb` no motor. Abas EVE (P3), NII (P3) e ALM (P3): uma linha por produto e fator, com saldo contábil, MtM, duration (data → dias corridos desde a data do risco), taxa contratada e o ΔEVE/ΔNII padronizado ±400 da linha; aba Limites: PR e os totais, para conferência. Na aba NII, o ΔNII é casado com a linha pelo saldo contábil (o relatório às vezes desloca o rótulo). Prefixado: parcelas mensais decrescentes (perfil SAC) com VP = MtM e duration de Macaulay = duration do relatório, na taxa base. Pós (% do CDI e % da Selic): reprecifica em 1 dia útil o valor X implícito no ΔNII oficial, ΔNII = X·4%·%CDI·(1 − 1/252); taxa da margem = taxa base × %CDI + spread. Sem remuneração (S/R) e TR: sem fluxo no motor (o oficial delas é zero ou desprezível). **Conciliação:** ajuste = oficial − motor de cada linha (proporcional ao saldo atual da linha); entra nos paralelos × escala e, no seu cenário, × |d| ÷ 400 (metade no ΔNII); os quatro cenários não paralelos usam só o motor. Assim o "hoje" fica igual ao relatório e operações novas e mudanças de saldo e prazo passam pelo motor. No relatório de out/2026 da 4345, o motor sozinho chega a 98,7% do ΔEVE +400 oficial (1% a 5% por produto prefixado); o ΔNII do prefixado adere menos (50% a 100%), porque o relatório usa o calendário real das parcelas dos próximos 12 meses, que não vem no arquivo.
- **Seu cenário (Selic esperada em 12 meses):** a Selic anda em linha reta de hoje até o valor esperado, d = Selic esperada − taxa base. ΔNII: pós-fixado −d·principal·(1 − t²)/2 (acompanha a trajetória); prefixado que reprecifica em t: d·principal·t·(t − 1) (trava a taxa do dia até o fim do ano). Dá cerca de metade de um choque instantâneo de mesmo tamanho. ΔEVE: choque paralelo d, instantâneo.
- **Sensibilidade a 1 p.p.:** ΔNII e ΔEVE do paralelo de alta com 100 pb, sem a escala nem o seu cenário.
- **Duration e DGAP:** D = Σ t·VP(fluxo) ÷ Σ VP(fluxo), com VP na taxa base, separado para ativo e passivo. DGAP = D_ativo − (VP passivo ÷ VP ativo)·D_passivo. Positivo: alta de juros reduz o valor.
- **Limites e semáforo (régua do Sicoob):** ΔNII e ΔEVE em % do Patrimônio de Referência (PR). Limites do modelo padronizado (S4 e S5): ΔEVE 15% e ΔNII 14% do PR. Gatilho de alerta = limite − 2 p.p. (13% e 12%): abaixo do gatilho, dentro do limite; do gatilho ao limite, no gatilho de alerta; acima do limite, acima. Sem limite informado, não há semáforo.
- **Liquidez:** o principal de cada linha entra na data de vencimento do contrato (o pós-fixado também, pelo prazo informado; prazo 0 em 1 dia), por faixa (até 30 dias, 31–90, 91–180, 181–360, 1–2 anos, acima de 2), com o acumulado. Sem renovação da captação nem caixa livre fora da tabela.
- **Gaps:** principal de ativo e de passivo por faixa (até 1 mês, 1–3 meses, 3–6, 6–12, 1–2 anos, 2–3, 3–5, 5–10, acima de 10), com o acumulado. Margem de 12 meses = Σ saldo × taxa dos ativos − Σ saldo × taxa dos passivos.
- **Projeção:** as operações planejadas somam ao balanço de hoje. Com "fechar o balanço", a diferença entre ativo e passivo novos vira captação pós (funding, padrão 14,75% a.a.) ou aplicação pós na central (padrão 13,65% a.a.), ambas reprecificando em 1 dia útil.
- **Fora do modelo:** opcionalidades, pré-pagamento, resgate antecipado, os limites regulatórios do prazo dos depósitos sem vencimento (arts. 20 e 20-A), agregação por moeda e curva de juros por vértice.

## Fontes de dados

| Dado | Fonte | Série ou documento | Atualização |
|---|---|---|---|
| Meta Selic | Banco Central (Copom) | SGS 432; "vigente desde" = primeiro dia da taxa atual (a série vem preenchida até a próxima reunião, por isso a consulta vai só até hoje) | Ao vivo, a cada decisão do Copom |
| CDI estimado | Calculado | Meta Selic − 0,10 p.p. | Junto com a Selic |
| IPCA 12 meses | IBGE via Banco Central | SGS 13522 | Mensal |
| Expectativa da Selic | Banco Central | Boletim Focus (API Olinda) | Semanal; é expectativa de mercado, não previsão oficial |
| Dólar | Banco Central | PTAX de venda, SGS 1 | Diária |
| TR (poupança) | Banco Central | SGS 226: mediana dos últimos 20 períodos mensais (a TR dos períodos que começam em fim de semana é menor) | Ao vivo no Simulador; referência guardada em `dados/referencias-mercado.js` |
| Ibovespa | B3 | Estatísticas históricas do índice | Diária, pela automação `ibovespa.yml`, no ramo `dados` |
| Valores de referência | `dados/referencias-mercado.js` | Selic, CDI e IPCA com data | Manual, quando o simulador muda os padrões |
| ITCMD | Leis estaduais (MT, MS, RO, PA) e itcmd.com.br (demais) | `dados/itcmd-uf.js`, com `revisadoEm` por estado | Revisão trimestral (issue automática) |
| Tábuas de mortalidade | SUSEP | BR-EMSmt v.2021 e v.2026 | Quando a SUSEP publicar nova versão |
| Tabela IRRBB1 das instituições | APIs Pilar 3 (tema 11) de cada instituição, listadas no catálogo DASFN do Banco Central | `dados/irrbb-mercado.js`, com a data da coleta | Manual (a IRRBB1 é anual) |
| Expectativa de vida | IBGE | Tábua Completa de Mortalidade 2024 | Anual |

Se uma consulta falha, a página mostra o valor de referência identificado com a data, ou um traço, e avisa com a causa (rede, sem resposta a tempo ou resposta inesperada). Nunca inventa um valor substituto. Toda consulta tem prazo de 8 segundos, e Meta Selic (0,5% a 50%), IPCA (−10% a 50%) e TR (0% a 2% a.m.) passam por uma faixa de plausibilidade.
