/* ALM e Risco de Juros — textos de ajuda (botões "?", dicas das etapas e guia "Como usar").
 * Só textos: o componente fica em assets/ajuda.js. Não altera nenhum cálculo. */
Ajuda.iniciar({
  guia: {
    titulo: 'Como usar ALM e Risco de Juros',
    intro: 'Mostra quanto a margem e o valor do balanço da cooperativa mudam quando os juros mudam, e o que uma nova operação faz com esse risco antes de ela acontecer.',
    passos: [
      { titulo: 'Balanço de hoje', texto: 'Lance uma linha por produto, como no relatório gerencial de ativos e passivos: lado, indexador, saldo, taxa e prazo médio. O app monta o mapa de gaps, calcula ΔEVE e ΔNII em cada cenário, a duration e o semáforo dos limites, e resume tudo no topo.' },
      { titulo: 'Liquidez', texto: 'O mesmo balanço pelo vencimento do principal: quanto entra e quanto sai em 30, 90, 180 e 360 dias, sem renovação.' },
      { titulo: 'Projeção', texto: 'Lance as operações que ainda não aconteceram, como um crédito novo ou uma captação a prazo, e compare hoje com o balanço depois delas: margem, gaps e risco de juros lado a lado.' },
      { titulo: 'Conceitos', texto: 'O que são ΔEVE e ΔNII, os seis cenários de choque da Circular BCB 3.876 e como o ALM transforma essas medidas em decisão. No fim há o ranking das instituições que publicam a Tabela IRRBB1.' }
    ],
    dicas: [
      'Ao fechar a página, a tabela some. Use **Copiar tabela** para levar para uma planilha e **Colar do Excel** para trazer de volta.',
      'Para abrir sempre com o balanço da cooperativa, use **Salvar balanço base**: baixa um arquivo com a tabela e a data-base, que fica só no seu computador. Na próxima vez, **Carregar balanço base** e escolha o arquivo.',
      'O **histórico mês a mês** guarda o resumo de cada data-base neste navegador (nada é enviado). Em outro computador ou navegador, ele começa vazio.',
      'Nas tabelas, cada número vem escrito como **perda** ou **ganho**. Por trás, vale a convenção da Circular 3.876: positivo é perda (valor no cenário base menos valor no cenário chocado).',
      'Use **Imprimir ou salvar em PDF** para levar o resumo, o balanço, a liquidez e a projeção ao comitê.',
      'É uma ferramenta de gestão e projeção. O número regulatório tem regras a mais (opcionalidades, limites de prazo dos depósitos sem vencimento, agregação por moeda).'
    ]
  },

  etapas: {
    'step-1': '**Etapa 1 de 4:** preencha o balanço (ou carregue o exemplo fictício) e veja o mapa de gaps, a duration e o resultado dos seis choques. O resumo do topo se atualiza sozinho. Nada é enviado: tudo roda no seu navegador.',
    'step-2': '**Etapa 2 de 4:** a liquidez do mesmo balanço, pelo vencimento do principal e sem renovação.',
    'step-3': '**Etapa 3 de 4:** lance operações futuras e compare com o balanço de hoje. Desmarque "Usar" para testar uma de cada vez.',
    'step-4': '**Etapa 4 de 4:** os conceitos por trás dos números: ΔEVE, ΔNII, os seis cenários e o ALM.'
  },

  topicos: {
    'Resumo': 'O essencial em uma linha: o pior ΔNII e o pior ΔEVE, o efeito de 1 ponto de Selic na margem do ano e o gap de duration. Com os limites preenchidos, o selo mostra se cada número está dentro, perto (80% a 100%) ou acima do limite.',
    'Liquidez: o que vence em cada prazo': 'Entradas são o principal do ativo que vence em cada faixa; saídas, o do passivo. O pós-fixado entra no vencimento do contrato. Gap acumulado negativo mostra quanto da captação precisa ser renovada ou reposta até aquele prazo.',
    'Os dois deltas': 'ΔEVE olha o valor econômico de toda a carteira bancária; ΔNII olha a margem dos próximos 12 meses. Uma decisão pode melhorar um e piorar o outro, por isso os dois são medidos.',
    'Os seis cenários de choque': 'Os paralelos testam o nível dos juros, os curtos testam a ponta curta da curva e steepener e flattener testam a inclinação. Valores do Anexo I da Circular BCB 3.876 para juros em reais.',
    'ALM: onde o risco de juros vira decisão': 'ALM é a gestão conjunta de ativos e passivos. O comitê decide prazo, indexador e preço; o ΔNII e o ΔEVE mostram o efeito dessas decisões.',
    'Balanço de hoje': 'Uma linha por produto. Pós-fixado (CDI) reprecifica no próximo dia útil, seja qual for o prazo. No prefixado, escolha se o saldo amortiza em parcelas até o prazo (crédito, repasse) ou vence de uma vez (RDC, LCA). Depósito à vista e poupança vão como "Sem vencimento", com o prazo comportamental no campo de prazo.\n\nSe o relatório vier por produto e prazo, várias linhas do mesmo produto em prazos diferentes deixam o cálculo mais preciso.',
    'Mapa de gaps de reapreçamento': 'Quanto de ativo e de passivo reprecifica em cada faixa de prazo. Gap negativo no curto prazo indica balanço passivo-sensível: a alta de juros encarece a captação antes de a receita do crédito subir.',
    'Histórico mês a mês': 'Um resumo por data-base: margem, gap até 12 meses, pior ΔNII e pior ΔEVE, com os percentuais e o DGAP. Fica só neste navegador, no armazenamento local; a tabela do balanço não é guardada. O × remove um mês; "Apagar o histórico" pede um segundo clique para confirmar.',
    'Resultado dos choques': 'ΔEVE e ΔNII em cada cenário, escritos como perda ou ganho. O pior ΔEVE é o número que a Tabela IRRBB1 mostra na linha "Variação máxima". Abaixo dos destaques, o uso de cada limite da política.',
    'Operações planejadas': 'Operações que ainda não aconteceram. Cada uma soma ao balanço de hoje; com "Fechar o balanço automaticamente", a diferença entre ativo e passivo novos vira funding pós ou aplicação na central.',
    'Hoje × com as operações': 'O mesmo cálculo da etapa 1 feito duas vezes: com o balanço de hoje e com as operações planejadas somadas. A coluna Diferença mostra o efeito das operações.'
  },

  campos: {
    taxaBase: 'A taxa de mercado de hoje: é o cenário-base sobre o qual se aplica o choque e com a qual se descontam os fluxos. O certo seria a curva pré inteira (DI futuro por prazo); aqui é uma taxa única. Vem preenchida com a Meta Selic de referência.\n\nMexe pouco no ΔEVE e não muda o ΔNII.',
    pr: 'Patrimônio de Referência da cooperativa no mês, da aba Limites do relatório de IRRBB ou do Demonstrativo de Limites Operacionais (DLO). Aceita "500 mi" ou "R$ 499.597.965,29". Ao carregar o relatório de IRRBB, vem preenchido.\n\nÉ a régua do Sicoob: ΔEVE e ΔNII são medidos em % do PR.',
    escala: 'Multiplica os seis choques oficiais. 100% = ±400 pb no paralelo. Use 25% ou 50% para cenários mais prováveis: com 50%, o paralelo vira ±200 pb.',
    selicAlvo: 'A Selic que você espera daqui a 12 meses, com a sua visão de juros ou a do Focus. Diferente dos choques regulatórios, que acontecem de uma vez, aqui a Selic anda aos poucos, em linha reta, até esse valor: o pós-fixado acompanha cada passo e o prefixado que renova no meio do ano trava a taxa do dia. Por isso o efeito na margem fica perto da metade de um choque instantâneo do mesmo tamanho. Aparece como "Seu cenário".',
    dataBase: 'O mês do relatório que alimentou a tabela. Aparece no resumo e na impressão. Não é guardado.',
    limNii: 'Limite de ΔNII em % do PR. No Sicoob (modelo padronizado, S4 e S5), 14% do PR, com gatilho de alerta em 12% (limite − 2 p.p.). A Circular 3.876 pede limites em NII e em EVE, alinhados à RAS (art. 31). O selo fica verde abaixo do gatilho, amarelo do gatilho ao limite e vermelho acima.',
    limEve: 'Limite de ΔEVE em % do PR. No Sicoob, 15% do PR, com gatilho de alerta em 13%. Ao atingir o gatilho, a cooperativa comunica a área de riscos da central para mitigação.',
    fecharBalanco: 'Todo crédito novo precisa de dinheiro. Ligado: se as operações somarem mais ativo que passivo, a diferença entra como RDC pós; se sobrar passivo, a sobra vira aplicação pós na central. Desligue se já lançou o funding de cada operação.',
    taxaFunding: 'Taxa da captação pós que financia a diferença quando as operações têm mais ativo que passivo.',
    taxaAplicacao: 'Taxa da aplicação pós da sobra quando as operações têm mais passivo que ativo.',
    colarTexto: 'Copie do Excel um bloco com as colunas Lado, Indexador, Produto, Saldo, Taxa, Prazo e Fluxo, nessa ordem. A primeira linha pode ser o cabeçalho. Saldo aceita "403 mi" ou "R$ 403.000.000,00".'
  }
});
