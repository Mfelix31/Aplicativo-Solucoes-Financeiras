/* ALM e Risco de Juros — textos de ajuda (botões "?", dicas das etapas e guia "Como usar").
 * Só textos: o componente fica em assets/ajuda.js. Não altera nenhum cálculo. */
Ajuda.iniciar({
  guia: {
    titulo: 'Como usar ALM e Risco de Juros',
    intro: 'Mostra quanto a margem e o valor do balanço da cooperativa mudam quando os juros mudam, e o que uma nova operação faz com esse risco antes de ela acontecer.',
    passos: [
      { titulo: 'Conceitos', texto: 'O que são ΔEVE e ΔNII, os seis cenários de choque da Circular BCB 3.876 e como o ALM transforma essas medidas em decisão. No fim há o ranking das instituições que publicam a Tabela IRRBB1.' },
      { titulo: 'Balanço de hoje', texto: 'Lance uma linha por produto, como no relatório gerencial de ativos e passivos: lado, pré ou pós, saldo, taxa e prazo médio. O app monta o mapa de gaps e calcula ΔEVE e ΔNII em cada cenário.' },
      { titulo: 'Projeção', texto: 'Lance as operações que ainda não aconteceram, como um crédito novo ou uma captação a prazo, e compare hoje com o balanço depois delas: margem, gaps e risco de juros lado a lado.' }
    ],
    dicas: [
      'Nada é guardado: ao fechar a página, a tabela some. Use **Copiar tabela** para levar para uma planilha e **Colar do Excel** para trazer de volta.',
      'Positivo é perda: é a convenção da Circular 3.876 (valor no cenário base menos valor no cenário chocado).',
      'É uma ferramenta de gestão e projeção. O número regulatório tem regras a mais (opcionalidades, depósitos sem vencimento, agregação por moeda).'
    ]
  },

  etapas: {
    'step-1': '**Etapa 1 de 3:** os conceitos por trás dos números. Se já conhece, siga para "Montar o balanço de hoje".',
    'step-2': '**Etapa 2 de 3:** preencha o balanço (ou carregue o exemplo fictício) e veja o mapa de gaps e o resultado dos seis choques. Nada é enviado: tudo roda no seu navegador.',
    'step-3': '**Etapa 3 de 3:** lance operações futuras e compare com o balanço de hoje. Desmarque "Usar" para testar uma de cada vez.'
  },

  topicos: {
    'Os dois deltas': 'ΔEVE olha o valor econômico de toda a carteira bancária; ΔNII olha a margem dos próximos 12 meses. Uma decisão pode melhorar um e piorar o outro, por isso os dois são medidos.',
    'Os seis cenários de choque': 'Os paralelos testam o nível dos juros, os curtos testam a ponta curta da curva e steepener e flattener testam a inclinação. Valores do Anexo I da Circular BCB 3.876 para juros em reais.',
    'ALM: onde o risco de juros vira decisão': 'ALM é a gestão conjunta de ativos e passivos. O comitê decide prazo, indexador e preço; o ΔNII e o ΔEVE mostram o efeito dessas decisões.',
    'Balanço de hoje': 'Uma linha por produto. Pós-fixado (CDI) reprecifica no próximo dia útil, seja qual for o prazo. No prefixado, escolha se o saldo amortiza em parcelas até o prazo (crédito, repasse) ou vence de uma vez (RDC, LCA).\n\nSe o relatório vier por produto e prazo, várias linhas do mesmo produto em prazos diferentes deixam o cálculo mais preciso.',
    'Mapa de gaps de reapreçamento': 'Quanto de ativo e de passivo reprecifica em cada faixa de prazo. Gap negativo no curto prazo indica balanço passivo-sensível: a alta de juros encarece a captação antes de a receita do crédito subir.',
    'Resultado dos choques': 'ΔEVE e ΔNII em cada cenário. Positivo é perda. O pior ΔEVE é o número que a Tabela IRRBB1 mostra na linha "Variação máxima".',
    'Operações planejadas': 'Operações que ainda não aconteceram. Cada uma soma ao balanço de hoje; com "Fechar o balanço automaticamente", a diferença entre ativo e passivo novos vira funding pós ou aplicação na central.',
    'Hoje × com as operações': 'O mesmo cálculo da etapa 2 feito duas vezes: com o balanço de hoje e com as operações planejadas somadas. A coluna Diferença mostra o efeito das operações.'
  },

  campos: {
    taxaBase: 'A taxa de mercado de hoje: é o cenário-base sobre o qual se aplica o choque e com a qual se descontam os fluxos. O certo seria a curva pré inteira (DI futuro por prazo); aqui é uma taxa única. Vem preenchida com a Meta Selic de referência.\n\nMexe pouco no ΔEVE e não muda o ΔNII.',
    nivel1: 'Capital Principal + Capital Complementar da cooperativa (cotas e reservas menos as deduções regulatórias), do Demonstrativo de Limites Operacionais (DLO). Aceita "850 mi" ou "R$ 850.000.000,00".\n\nServe de régua: ΔEVE acima de 15% do Nível I marca exposição elevada (art. 44).',
    escala: 'Multiplica os seis choques oficiais. 100% = ±400 pb no paralelo. Use 25% ou 50% para cenários mais prováveis: com 50%, o paralelo vira ±200 pb.',
    selicAlvo: 'A Selic que você espera daqui a 12 meses. Vira um choque paralelo de (Selic esperada − taxa base) e aparece como "Seu cenário".',
    fecharBalanco: 'Todo crédito novo precisa de dinheiro. Ligado: se as operações somarem mais ativo que passivo, a diferença entra como RDC pós; se sobrar passivo, a sobra vira aplicação pós na central. Desligue se já lançou o funding de cada operação.',
    taxaFunding: 'Taxa da captação pós que financia a diferença quando as operações têm mais ativo que passivo.',
    taxaAplicacao: 'Taxa da aplicação pós da sobra quando as operações têm mais passivo que ativo.',
    colarTexto: 'Copie do Excel um bloco com as colunas Lado, Indexador, Produto, Saldo, Taxa, Prazo e Fluxo, nessa ordem. A primeira linha pode ser o cabeçalho. Saldo aceita "403 mi" ou "R$ 403.000.000,00".'
  }
});
