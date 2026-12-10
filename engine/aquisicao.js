/*
 * Motor de cálculo — Estratégia de Aquisição de Bens
 * (consórcio × financiamento × capital próprio)
 * --------------------------------------------------------------
 * Funções puras, sem acesso ao DOM. Funcionam no navegador
 * (window.AquisicaoEngine) e no Node (require), para testes.
 *
 * PERGUNTA QUE O MOTOR RESPONDE
 *   "Qual forma de comprar o bem preserva melhor o patrimônio do cliente,
 *    considerando que o capital que continua investido gera renda para
 *    pagar a parcela?"
 *
 * ENTRADA (objeto `e`, montado pela página)
 *   capital, aporteMensal, valorBem, valorizacaoAnual, ipcaAnual, horizonteMeses,
 *   mesCompra, custoEsperaMensal, reservaMinima,
 *   taxaMes (número, lista ou função t → taxa do mês t), aliquotaIRResgate,
 *   financiamento {...}, consorcio {...}, avista {ativo}
 *   (detalhes de cada caminho no comentário da função correspondente)
 *
 * CONVENÇÕES (validadas com o usuário em 26/10/2026)
 * - Base mensal, igual ao Planejamento: i_m = (1 + i_a)^(1/12) − 1.
 * - O capital fica numa "conta" (novaConta): rende todo mês; aportes entram;
 *   parcelas, entradas, lances e custo de espera saem. O que sobra da renda fica
 *   reinvestido; o que falta é descapitalização. Capital negativo = dinheiro que
 *   precisaria vir de fora, corrigido pela mesma taxa (custo de oportunidade).
 * - IR: isento (LCA) ou renda já líquida → alíquota 0. Tributado → o IR é cobrado
 *   só nos resgates, sobre a parte de ganho (ver novaConta).
 * - Valor do bem corrigido pela valorização informada (padrão = IPCA).
 * - Patrimônio líquido = capital + valor do bem (se já comprado) − saldo devedor;
 *   em R$ de hoje, dividido por (1 + IPCA)^(meses/12).
 * - Financiamento: padrão da proposta do Sicoob (ou só o CET) — simularFinanciamento.
 * - Consórcio: padrão da simulação de lance do Sicoob — simularConsorcio.
 * - Capital próprio: compra quando o capital cobre o preço do bem, a partir
 *   do mês previsto para a compra — simularAVista.
 * - Arredondamento só na apresentação (exceto o modo proposta do financiamento,
 *   que arredonda a centavos como o contrato).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.AquisicaoEngine = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const MAX_MESES = 600;

  /* ---------- taxas ---------- */
  function taxaMensal(taxaAnual) { return Math.pow(1 + taxaAnual, 1 / 12) - 1; }
  function taxaAnualDeMensal(taxaMes) { return Math.pow(1 + taxaMes, 12) - 1; }

  /** IR regressivo de renda fixa por dias corridos (mesma tabela do Módulo 1). */
  function aliquotaIR(dias) {
    if (dias <= 180) return 0.225;
    if (dias <= 360) return 0.20;
    if (dias <= 720) return 0.175;
    return 0.15;
  }

  /**
   * Taxa mensal líquida do capital investido.
   *  { modo: 'renda', rendaMensal, capital }            → renda líquida informada ÷ capital
   *  { modo: 'produto', taxaBrutaAnual, isentoIR, prazoMedioDias }
   *       → taxa bruta mensal equivalente × (1 − alíquota de IR do prazo médio)
   */
  /** Lance oferecido em número de parcelas → fração da carta (cada parcela = P ÷ n). */
  function lanceDeParcelas(nParcelas, prazoMeses, taxaAdm, fundoReserva) {
    return nParcelas * (1 + taxaAdm + fundoReserva) / prazoMeses;
  }

  function taxaMensalLiquida(cfg) {
    if (cfg.modo === 'renda') return cfg.capital > 0 ? cfg.rendaMensal / cfg.capital : 0;
    const bruta = taxaMensal(cfg.taxaBrutaAnual);
    return cfg.isentoIR ? bruta : bruta * (1 - aliquotaIR(cfg.prazoMedioDias));
  }

  /** Parcela da Tabela Price. */
  function pmt(pv, i, n) {
    if (n <= 0) return pv;
    if (i === 0) return pv / n;
    return pv * i / (1 - Math.pow(1 + i, -n));
  }

  /** Taxa interna de retorno mensal de um fluxo (bissecção). null se não houver raiz. */
  function tir(fluxos) {
    const vpl = r => fluxos.reduce((s, f, k) => s + f / Math.pow(1 + r, k), 0);
    let lo = -0.5, hi = 1;
    let vlo = vpl(lo);
    const vhi = vpl(hi);
    if (!isFinite(vlo) || !isFinite(vhi) || vlo * vhi > 0) return null;
    for (let k = 0; k < 300; k++) {
      const mid = (lo + hi) / 2, vm = vpl(mid);
      if (vm === 0) return mid;
      if (vlo * vm < 0) hi = mid; else { lo = mid; vlo = vm; }
    }
    return (lo + hi) / 2;
  }

  /* ---------- validação ---------- */
  function validar(e) {
    const erros = [];
    const pos = (v) => typeof v === 'number' && isFinite(v);
    if (!(pos(e.capital) && e.capital >= 0)) erros.push('Capital investido inválido.');
    if (!(pos(e.valorBem) && e.valorBem > 0)) erros.push('Informe o valor do bem.');
    if (!(pos(e.horizonteMeses) && e.horizonteMeses >= 1)) erros.push('Horizonte inválido.');
    const f = e.financiamento;
    if (f && f.ativo) {
      if (!(pos(f.valorFinanciado) && f.valorFinanciado > 0)) erros.push('Financiamento: informe o valor financiado.');
      if (f.modo === 'proposta') {
        if (!(pos(f.jurosNominalAnual) && f.jurosNominalAnual >= 0)) erros.push('Financiamento: taxa nominal de juros inválida.');
        if (!(pos(f.trMensal) && f.trMensal >= 0)) erros.push('Financiamento: TR projetada inválida.');
        if (!(pos(f.dfiMensal) && f.dfiMensal >= 0)) erros.push('Financiamento: seguro DFI inválido.');
        if (!(pos(f.tacMensal) && f.tacMensal >= 0)) erros.push('Financiamento: tarifa mensal inválida.');
        if (!(pos(f.despesasIniciais) && f.despesasIniciais >= 0)) erros.push('Financiamento: despesas iniciais inválidas.');
      } else if (!(pos(f.cetAnual) && f.cetAnual >= 0)) erros.push('Financiamento: CET inválido.');
      if (f.mesInicio !== undefined && !(pos(f.mesInicio) && f.mesInicio >= 0)) erros.push('Financiamento: a data da contratação não pode ser no passado.');
      if (!(pos(f.prazoMeses) && f.prazoMeses >= 1 && f.prazoMeses <= MAX_MESES)) erros.push('Financiamento: prazo inválido.');
      const per = f.periodicidade || 1;
      if (![1, 6, 12].includes(per)) erros.push('Financiamento: periodicidade das parcelas deve ser mensal, semestral ou anual.');
      else if (per > 1) {
        if (f.modo === 'proposta') erros.push('Financiamento: parcelas por safra só no modo "Só o CET" (a proposta do crédito imobiliário é mensal).');
        const car = f.carenciaMeses === undefined ? per : f.carenciaMeses;
        if (!(pos(car) && car >= 1 && car <= 36)) erros.push('Financiamento: a 1ª parcela deve vencer entre 1 e 36 meses depois da contratação.');
        else if (pos(f.prazoMeses) && car + per * (Math.round(f.prazoMeses / per) - 1) > MAX_MESES) erros.push('Financiamento: prazo com carência passa de 50 anos.');
        if (pos(f.prazoMeses) && Math.round(f.prazoMeses / per) < 1) erros.push('Financiamento: o prazo precisa caber ao menos uma parcela ' + (per === 12 ? 'anual' : 'semestral') + '.');
      }
    }
    const c = e.consorcio;
    if (c && c.ativo) {
      if (!(pos(c.carta) && c.carta > 0)) erros.push('Consórcio: informe o valor da carta.');
      if (!(pos(c.prazoMeses) && c.prazoMeses >= 1 && c.prazoMeses <= MAX_MESES)) erros.push('Consórcio: prazo inválido.');
      ['taxaAdm', 'fundoReserva', 'seguroValor', 'reajusteAnual'].forEach(k => {
        if (!(pos(c[k] || 0) && (c[k] || 0) >= 0)) erros.push('Consórcio: ' + ({ taxaAdm: 'taxa de administração', fundoReserva: 'fundo de reserva', seguroValor: 'seguro', reajusteAnual: 'reajuste' })[k] + ' inválido.');
      });
      if (!(pos(c.lanceTotal) && c.lanceTotal >= 0 && c.lanceTotal <= 1)) erros.push('Consórcio: lance total deve ficar entre 0% e 100%.');
      if (!(pos(c.lanceEmbutido) && c.lanceEmbutido >= 0)) erros.push('Consórcio: lance embutido inválido.');
      else if (c.lanceEmbutido > c.lanceTotal + 1e-12) erros.push('Consórcio: o lance embutido não pode ser maior que o lance total.');
      if (!(pos(c.mesContemplacao) && c.mesContemplacao >= 1 && c.mesContemplacao <= c.prazoMeses)) erros.push('Consórcio: o mês de contemplação deve estar dentro do prazo.');
    }
    return erros;
  }

  /* ---------- núcleo da simulação ---------- */
  function contexto(e, override) {
    const ctx = Object.assign({
      capital: e.capital,
      aporteMensal: e.aporteMensal || 0,
      valorBem: e.valorBem,
      valorizacaoAnual: e.valorizacaoAnual || 0,
      ipcaAnual: e.ipcaAnual || 0,
      custoEsperaMensal: e.custoEsperaMensal || 0,
      reservaMinima: e.reservaMinima || 0,
      mesCompraAlvo: Math.max(0, Math.round(e.mesCompra || 0)),
      aliquotaIR: e.aliquotaIRResgate || 0,
      horizonteMeses: Math.round(e.horizonteMeses)
    }, override || {});
    // taxa do mês m (1..): função, lista ou número
    const t = override && override.taxaMes !== undefined ? override.taxaMes : e.taxaMes;
    ctx.taxa = typeof t === 'function' ? t : (Array.isArray(t) ? (m => t[Math.min(m - 1, t.length - 1)]) : (() => t || 0));
    ctx.precoBem = m => ctx.valorBem * Math.pow(1 + ctx.valorizacaoAnual, m / 12);
    ctx.deflator = m => Math.pow(1 + ctx.ipcaAnual, m / 12);
    return ctx;
  }

  /*
   * Conta do capital investido.
   * - Isento (LCA) ou renda já líquida: alíquota 0, a conta é só um saldo que rende.
   * - Tributado (RDC, CDB, compromissada): a conta guarda o saldo BRUTO e o custo
   *   (quanto foi aplicado). O IR só é cobrado no resgate, sobre a parte de ganho do
   *   valor resgatado: ganho = resgate × (saldo − custo) ÷ saldo. Enquanto não há
   *   resgate, o imposto continua rendendo. Capital exibido = saldo líquido de IR.
   *   Premissa: o capital de hoje entra com custo = saldo (sem ganho anterior a tributar).
   * - Saldo negativo = dinheiro que precisaria vir de fora, corrigido pela mesma taxa.
   * - Contadores para mostrar o custo de cada caminho: `saidas` (tudo o que saiu do capital
   *   para comprar e pagar o bem, inclusive aluguel; aportes não contam) e `aluguel`.
   *   Use pagar/pagarAluguel/receber para movimentos da compra e sacar/depositar para o resto.
   */
  function novaConta(ctx) {
    const a = ctx.aliquotaIR || 0;
    return {
      B: ctx.capital, K: ctx.capital, irPago: 0, saidas: 0, aluguel: 0,
      pagar(v) { this.saidas += v; this.sacar(v); },
      pagarAluguel(v) { if (v > 0) { this.aluguel += v; this.pagar(v); } },
      receber(v) { this.saidas -= v; this.depositar(v); },
      liquido() { return this.B > 0 ? this.B - a * Math.max(0, this.B - this.K) : this.B; },
      /** rende o mês t; devolve a renda líquida do mês (ganho bruto menos o IR que ele vai gerar) */
      render(t) {
        const ganho = this.B * ctx.taxa(t);
        this.B += ganho;
        return this.B - ganho > 0 ? ganho * (1 - a) : ganho;
      },
      rendaPrevista(t) { const g = this.B * ctx.taxa(t); return this.B > 0 ? g * (1 - a) : g; },
      depositar(v) {
        if (!(v > 0)) { if (v < 0) this.sacar(-v); return; }
        if (this.B < 0) { this.B += v; if (this.B > 0) this.K = this.B; }
        else { this.B += v; this.K += v; }
      },
      /** retira v líquidos (já descontado o IR do resgate) */
      sacar(v) {
        if (!(v > 0)) { if (v < 0) this.depositar(-v); return; }
        if (this.B <= 0) { this.B -= v; return; }
        const f = Math.max(0, (this.B - this.K) / this.B);
        const bruto = v / (1 - a * f);
        if (bruto <= this.B + 1e-9) {
          this.irPago += bruto - v;
          this.K -= bruto * this.K / this.B;
          this.B -= bruto;
          if (this.B < 1e-9) { this.B = 0; this.K = 0; }
        } else {
          const disp = this.liquido();
          this.irPago += this.B - disp;
          this.B = -(v - disp); this.K = 0;
        }
      }
    };
  }

  /** registro do mês m; os acumulados da `conta` alimentam o custo de cada caminho */
  function novoRegistro(ctx, m, conta, saldo, temBem, extra) {
    const C = conta.liquido();
    const bem = temBem ? ctx.precoBem(m) : 0;
    const pl = C + bem - saldo;
    return Object.assign({ mes: m, capital: C, saldoDevedor: saldo, valorBem: bem, temBem, patrimonio: pl, patrimonioReal: pl / ctx.deflator(m),
      acumSaidas: conta.saidas, acumAluguel: conta.aluguel }, extra);
  }

  /** capital líquido mês a mês se o cliente não comprasse nada (base do rendimento perdido) */
  function serieSemCompra(ctx, Hsim) {
    const conta = novaConta(ctx);
    const v = [conta.liquido()];
    for (let t = 1; t <= Hsim; t++) { conta.render(t); conta.depositar(ctx.aporteMensal); v.push(conta.liquido()); }
    return v;
  }

  /** Métricas comuns, a partir da série mensal. */
  function metricas(ctx, serie, base) {
    const H = Math.min(ctx.horizonteMeses, serie.length - 1);
    const pos = serie.filter(s => s.mes >= (base.mesCompra === null ? 0 : base.mesCompra));
    let capMin = null;
    pos.forEach(s => { if (capMin === null || s.capital < capMin.capital) capMin = s; });
    const esgota = serie.find(s => s.capital < -0.005);
    const furaReserva = ctx.reservaMinima > 0 && base.mesCompra !== null
      ? serie.find(s => s.mes >= base.mesCompra && s.capital < ctx.reservaMinima - 0.005) : null;
    const h = serie[H];
    // A pergunta central: quanto das parcelas a renda do capital pagou até o horizonte?
    let somaParcelas = 0, rendaUsada = 0, retirado = 0, mesesCobertos = 0, mesesComParcela = 0;
    // Conta todas as parcelas até o horizonte (no consórcio, também as pagas antes da contemplação).
    // Parcela paga no início do mês (consórcio) é comparada com a renda daquele mês, que entra no fim dele.
    // Parcela por safra (semestral ou anual): comparada com a renda juntada desde a parcela anterior (ou a compra).
    const porSafra = base.periodicidade > 1;
    let inicioJanela = base.mesCompra === null ? 0 : base.mesCompra;
    serie.forEach(s => {
      if (s.mes > H || !(s.parcela > 0)) return;
      const ref = base.pagamentoAntecipado ? serie[s.mes + 1] : s;
      let r = Math.max(0, ref ? ref.renda : 0);
      if (porSafra) {
        r = 0;
        for (let k = inicioJanela + 1; k <= s.mes; k++) r += Math.max(0, serie[k].renda);
        inicioJanela = s.mes;
      }
      somaParcelas += s.parcela; rendaUsada += Math.min(r, s.parcela);
      retirado += Math.max(0, s.parcela - r);
      mesesComParcela++; if (r >= s.parcela - 1e-6) mesesCobertos++;
    });
    // Quanto custa comprar o bem por este caminho até o horizonte (valores nominais). As quatro parcelas somam
    // exatamente a diferença para quem não comprou nada:
    //   patrimônio = capital sem compra + (valor do bem no horizonte − valor do bem hoje) − total
    // por isso o menor total é sempre o maior patrimônio.
    //  - credito: juros, TR, seguros, tarifas e taxas = tudo o que foi pago e ainda se deve além do preço do bem
    //    (no consórcio inclui taxa de administração, fundo de reserva, seguro, reajuste e o custo do lance embutido)
    //  - aluguel: custo de espera pago até ter o bem
    //  - valorizacao: quanto o bem encareceu enquanto o cliente esperava para comprar
    //  - rendimentoPerdido: o que o dinheiro tirado do investimento teria rendido
    //    (capital sem compra − capital do caminho − tudo o que saiu)
    const comprou = base.mesCompra !== null && base.mesCompra <= H;
    const custos = { aluguel: h.acumAluguel, saidas: h.acumSaidas,
      rendimentoPerdido: ctx.semCompra[H] - h.capital - h.acumSaidas,
      credito: null, valorizacao: null, total: null };
    if (comprou) {
      custos.credito = h.acumSaidas - h.acumAluguel - base.precoCompra + h.saldoDevedor;
      custos.valorizacao = base.precoCompra - ctx.valorBem;
      custos.total = custos.credito + custos.aluguel + custos.valorizacao + custos.rendimentoPerdido;
    }
    return Object.assign(base, {
      custos,
      periodo: { somaParcelas, rendaUsada, retiradoDoCapital: retirado, mesesComParcela, mesesCobertos,
        cobertura: somaParcelas > 0 ? rendaUsada / somaParcelas : null },
      capitalMinimo: capMin ? capMin.capital : null,
      mesCapitalMinimo: capMin ? capMin.mes : null,
      mesEsgota: esgota ? esgota.mes : null,
      mesAbaixoReserva: furaReserva ? furaReserva.mes : null,
      cobertura: base.parcelaInicial > 0 ? (base.rendaAtePrimeiraParcela !== undefined ? base.rendaAtePrimeiraParcela : base.rendaInicial) / base.parcelaInicial : null,
      horizonte: { mes: H, patrimonio: h.patrimonio, patrimonioReal: h.patrimonioReal, capital: h.capital, saldoDevedor: h.saldoDevedor },
      serie
    });
  }

  /* ---------- financiamento ---------- */
  /*
   * Dois modos:
   *  - 'proposta' (padrão do crédito imobiliário do Sicoob, conferido com a proposta
   *    de 23/10/2026): todo mês o saldo é corrigido pela TR projetada; juros = saldo
   *    corrigido × taxa nominal anual ÷ 12; amortização SAC = saldo corrigido ÷ meses
   *    restantes (Price: parcela recalculada sobre o saldo corrigido); seguro MIP =
   *    % do saldo corrigido pela faixa de idade do proponente; seguro DFI = % do valor
   *    do imóvel, corrigido pela TR; tarifa mensal (TAC) fixa; despesas não
   *    incorporadas saem do capital na contratação.
   *  - 'cet': só o CET informado como taxa de juros, sem TR, seguros ou tarifas à parte.
   * A contratação acontece no mês f.mesInicio (0 = hoje); até lá o capital rende.
   * A 1ª parcela vence um mês depois da contratação.
   * Parcelas por safra (só no modo 'cet'): periodicidade 6 (semestral) ou 12 (anual); n = prazo ÷ periodicidade
   *   parcelas; a 1ª vence `carenciaMeses` depois da contratação (padrão = a periodicidade) e as demais a cada
   *   periodicidade. Entre uma parcela e outra os juros se acumulam no saldo (mês a mês, pela taxa mensal
   *   equivalente ao CET); na parcela, juros = saldo × ((1 + i)^meses desde a anterior − 1), SAC = saldo ÷
   *   parcelas restantes e Price = parcela pela taxa do período. Com periodicidade 1 é o caso mensal.
   * Campos de f: ativo, modo ('proposta' | 'cet'), valorFinanciado, prazoMeses,
   *   sistema ('SAC' | 'PRICE'), mesInicio, cetAnual, periodicidade, carenciaMeses;
   *   no modo proposta: jurosNominalAnual, trMensal, tabelaMIP [{idadeAte, taxa}],
   *   idadeMesesHoje, dfiMensal, tacMensal, despesasIniciais.
   */
  function faixaMIP(tabela, idadeAnos) {
    for (let k = 0; k < tabela.length; k++) if (idadeAnos <= tabela[k].idadeAte) return tabela[k].taxa;
    return tabela.length ? tabela[tabela.length - 1].taxa : 0;
  }

  function simularFinanciamento(f, ctx, Hsim) {
    const proposta = f.modo === 'proposta';
    const i = proposta ? f.jurosNominalAnual / 12 : taxaMensal(f.cetAnual);
    const tr = proposta ? (f.trMensal || 0) : 0;
    const per = proposta ? 1 : (f.periodicidade || 1);
    const car = per === 1 ? 1 : Math.round(f.carenciaMeses === undefined ? per : f.carenciaMeses);
    const n = Math.max(1, Math.round(f.prazoMeses / per));
    const D = Math.max(0, Math.round(f.mesInicio || 0));
    const vence = t => t - D >= car && (t - D - car) % per === 0;   // mês t tem parcela?
    const tac = proposta ? (f.tacMensal || 0) : 0;
    const dfi = proposta ? (f.dfiMensal || 0) : 0;
    const despesas = proposta ? (f.despesasIniciais || 0) : 0;
    const tabMIP = proposta ? (f.tabelaMIP || []) : [];
    const idade0 = proposta && f.idadeMesesHoje >= 0 ? f.idadeMesesHoje : null;

    const conta = novaConta(ctx);
    let saldo = 0, temBem = false, p = 0, ultimoPag = D;
    let rendaMes = 0, entrada = 0, valorImovel = 0;
    const info = { mesCompra: null, desembolsoCompra: 0, capitalAposCompra: null, rendaInicial: 0, parcelaInicial: 0 };
    const fluxos = [];
    let totalParcelas = 0, juros = 0, seguros = 0, tarifas = 0, correcao = 0, parcelaFinal = 0;
    const serie = [];
    for (let t = 0; t <= Hsim; t++) {
      let pago = 0, det = null;
      if (t >= 1) {
        rendaMes = conta.render(t);
        conta.depositar(ctx.aporteMensal);
        if (!temBem) conta.pagarAluguel(ctx.custoEsperaMensal);
      }
      if (t > D && p < n && saldo > 1e-9 && vence(t)) {
        p += 1;
        // no modo proposta, cada componente é arredondado a centavos, como no contrato
        const cent = v => proposta ? Math.round(v * 100) / 100 : v;
        const cm = cent(saldo * tr);
        const corr = saldo + cm;
        const gap = t - ultimoPag;                                  // meses desde a contratação ou a parcela anterior
        const j = cent(gap === 1 ? corr * i : corr * (Math.pow(1 + i, gap) - 1));
        const iPer = per === 1 ? i : Math.pow(1 + i, per) - 1;      // taxa do período entre parcelas
        const rest = n - p + 1;
        ultimoPag = t;
        let amort = cent(f.sistema === 'PRICE' ? pmt(corr, iPer, rest) - j : corr / rest);
        if (p === n || amort > corr) amort = corr;
        const mip = idade0 === null ? 0 : cent(corr * faixaMIP(tabMIP, Math.floor((idade0 + t) / 12)));
        const dfiV = cent(valorImovel * dfi * Math.pow(1 + tr, p - 1));
        saldo = corr - amort;
        if (saldo < 1e-6) saldo = 0;
        pago = amort + j + mip + dfiV + tac;
        det = { correcao: cm, amortizacao: amort, juros: j, mip, dfi: dfiV, tac };
        juros += j; seguros += mip + dfiV; tarifas += tac; correcao += cm;
        totalParcelas += pago; parcelaFinal = pago;
        conta.pagar(pago);
        fluxos[t] = (fluxos[t] || 0) - pago;
        if (p === 1) info.parcelaInicial = pago;
      }
      if (t === D) {
        valorImovel = ctx.precoBem(t);
        entrada = valorImovel - f.valorFinanciado; // negativo = sobra de crédito volta ao capital
        saldo = f.valorFinanciado;
        conta.pagar(entrada + despesas);
        temBem = true;
        fluxos[t] = (fluxos[t] || 0) + f.valorFinanciado - despesas;
        info.mesCompra = t;
        info.precoCompra = valorImovel;
        info.desembolsoCompra = Math.max(0, entrada) + despesas;
        info.capitalAposCompra = conta.liquido();
        info.rendaInicial = conta.rendaPrevista(t + 1);
        // parcela por safra: a renda que o capital junta até a 1ª parcela (estimada pela renda do 1º mês)
        if (per > 1) info.rendaAtePrimeiraParcela = info.rendaInicial * car;
      }
      // saldo devedor do mês com os juros já acumulados desde a última parcela (parcelas por safra)
      const saldoMes = per > 1 && saldo > 0 && t > ultimoPag ? saldo * Math.pow(1 + i, t - ultimoPag) : saldo;
      serie.push(novoRegistro(ctx, t, conta, saldoMes, temBem, { renda: t >= 1 ? rendaMes : 0, parcela: pago, detalhe: det }));
    }
    for (let t = 0; t < fluxos.length; t++) if (fluxos[t] === undefined) fluxos[t] = 0;
    const ti = fluxos.length > 1 ? tir(fluxos) : null;
    // se a simulação não alcançou o fim do contrato, o custo efetivo usa o fluxo parcial (aproximação)
    return metricas(ctx, serie, Object.assign(info, {
      id: 'financiamento',
      modo: proposta ? 'proposta' : 'cet',
      irPagoNoPeriodo: conta.irPago,
      parcelaFinal,
      totalPago: totalParcelas + info.desembolsoCompra,
      totalParcelas,
      custoCredito: juros + seguros + tarifas + correcao + despesas,
      juros, seguros, tarifas, correcao, despesas,
      creditoUtil: f.valorFinanciado,
      custoEfetivoAnual: ti === null ? null : taxaAnualDeMensal(ti),
      periodicidade: per, nParcelas: n, carenciaMeses: car,
      fimContrato: D + car + per * (n - 1)
    }));
  }

  /** Quantas vezes o fluxo troca de sinal (zeros ignorados). Uma troca = uma única taxa interna de retorno. */
  function trocasDeSinal(f) {
    let n = 0, ant = 0;
    f.forEach(x => { if (Math.abs(x) < 1e-9) return; const s = x > 0 ? 1 : -1; if (ant && s !== ant) n++; ant = s; });
    return n;
  }

  /*
   * Custo efetivo do consórcio (a.a.).
   *  - Contemplação na 1ª assembleia: o fluxo é o de um crédito comum (recebe, depois paga) e a taxa interna
   *    de retorno é única → metodo 'tir'. Fluxo que começa por parcelas nunca é tratado assim: se só paga antes
   *    e recebe no fim (o lance quita o saldo), a taxa interna seria o rendimento de uma poupança, não um custo.
   *  - Contemplação depois: há parcelas antes e depois do crédito, o fluxo troca de sinal duas vezes e a taxa
   *    interna de retorno pode ter duas soluções ou nenhuma. As parcelas pagas antes da contemplação são então
   *    levadas até a data da contemplação pela taxa líquida do capital (o que esse dinheiro renderia) e
   *    descontadas do crédito; daí em diante é um crédito comum, com taxa única → metodo 'contemplacao'.
   *  - Se o que foi pago até a contemplação (corrigido) já passa do crédito, não há crédito líquido a custear:
   *    custo efetivo null, metodo 'semCredito'.
   */
  function custoEfetivoConsorcio(fluxos, mesCompra, ctx) {
    if (!(fluxos.some(f => f > 0) && fluxos.some(f => f < 0))) return { anual: null, metodo: null, nota: null, antes: 0 };
    const primeiro = fluxos.find(f => Math.abs(f) >= 1e-9);
    if (trocasDeSinal(fluxos) <= 1 && primeiro > 0) {   // crédito primeiro, parcelas depois: um crédito comum
      const ti = tir(fluxos);
      return { anual: ti === null ? null : taxaAnualDeMensal(ti), metodo: 'tir', nota: null, antes: 0 };
    }
    const k = mesCompra;
    let antes = 0;
    for (let t = 0; t < k; t++) antes = (antes - fluxos[t]) * (1 + ctx.taxa(t + 1) * (1 - (ctx.aliquotaIR || 0)));
    const g = fluxos.slice(k);
    g[0] -= antes;
    if (!(g[0] > 0) || trocasDeSinal(g) !== 1) return { anual: null, metodo: 'semCredito', antes,
      nota: 'as parcelas pagas antes da contemplação, corrigidas pela taxa do capital, já passam do crédito recebido' };
    const ti = tir(g);
    return { anual: ti === null ? null : taxaAnualDeMensal(ti), metodo: 'contemplacao', antes,
      nota: 'a partir da contemplação, com as parcelas pagas antes corrigidas pela taxa do capital' };
  }

  /* ---------- consórcio ---------- */
  /*
   * Padrão da simulação de lance do Sicoob (Sisbr, 26/10/2026):
   *   - n = número de parcelas que o cooperado paga (prazo de rateio);
   *   - percentual devido P = 100% (fundo comum) + taxa de administração + fundo de reserva,
   *     dividido igualmente pelas n parcelas;
   *   - a parcela nº p vence no início do mês, em t = p − 1 (a 1ª na adesão);
   *   - na assembleia da contemplação (parcela nº k), o lance abate o saldo ANTES da
   *     parcela daquele mês: "reduzir parcela" divide o saldo pelas parcelas k..n;
   *     "reduzir prazo" mantém a parcela e encurta o plano;
   *   - lance embutido sai do crédito; o restante do lance sai do capital;
   *   - seguro: valor da 1ª parcela informado em R$, proporcional ao valor da parcela
   *     (cai junto com ela depois do lance) e reajustado com a carta;
   *   - carta, parcelas e saldo reajustados a cada 12 parcelas pelo índice informado;
   *   - crédito acima do preço do bem abate o saldo devedor; abaixo, a diferença sai do capital.
   * Campos de c: ativo, carta, prazoMeses (nº de parcelas), taxaAdm, fundoReserva,
   *   seguroValor (R$ na 1ª parcela), reajusteAnual, lanceTotal (fração da carta),
   *   lanceEmbutido (fração da carta), lanceReduz ('parcela' | 'prazo'),
   *   mesContemplacao (nº da assembleia, 1 = a primeira).
   */
  function simularConsorcio(c, ctx, Hsim) {
    const n = Math.round(c.prazoMeses);
    const k = Math.round(c.mesContemplacao);
    const P = 1 + c.taxaAdm + c.fundoReserva;
    const fator = p => Math.pow(1 + c.reajusteAnual, Math.floor((Math.max(p, 1) - 1) / 12));
    const carta = p => c.carta * fator(p);
    const pctOrig = P / n;
    const seguroBase = c.seguroValor || 0;
    let pct = P, pctMes = pctOrig;
    const conta = novaConta(ctx);
    let temBem = false, p = 0, rendaMes = 0;
    const info = { mesCompra: null, desembolsoCompra: 0, capitalAposCompra: null, rendaInicial: 0, parcelaInicial: 0 };
    let totalPago = 0, totalSeguro = 0, mesFim = null, credito = 0, lanceProprio = 0, lanceValor = 0, complemento = 0, excedente = 0;
    const fluxos = [], serie = [];
    for (let t = 0; t <= Hsim; t++) {
      if (t >= 1) {
        rendaMes = conta.render(t);
        conta.depositar(ctx.aporteMensal);
        if (!temBem) conta.pagarAluguel(ctx.custoEsperaMensal);
      }
      let pago = 0, fluxo = 0, compraAgora = false;
      if (t + 1 === k) {
        // contemplação: o lance abate o saldo antes da parcela desta assembleia
        const cartaP = carta(k);
        const lanceT = Math.min(c.lanceTotal, pct);
        const emb = Math.min(c.lanceEmbutido, lanceT);
        lanceValor = lanceT * cartaP;
        lanceProprio = (lanceT - emb) * cartaP;
        credito = cartaP * (1 - emb);
        pct -= lanceT;
        const preco = ctx.precoBem(t);
        const dif = credito - preco;
        if (dif >= 0) {
          const abate = Math.min(dif / cartaP, pct);
          excedente = abate * cartaP;
          pct -= abate;
          conta.receber(dif - excedente);
        } else {
          complemento = -dif; conta.pagar(complemento);
        }
        conta.pagar(lanceProprio);
        totalPago += lanceProprio;
        fluxo += credito - lanceProprio;
        if (pct <= 1e-12) { pct = 0; mesFim = t; }
        if (pct > 0) pctMes = c.lanceReduz === 'prazo' ? pctOrig : pct / (n - k + 1);
        temBem = true; compraAgora = true;
      }
      if (pct > 1e-12) {
        p = t + 1;
        const cartaP = carta(p);
        const amort = Math.min(pctMes, pct);
        const seguro = seguroBase * (amort / pctOrig) * fator(p);
        pct -= amort;
        pago = amort * cartaP + seguro;
        totalSeguro += seguro;
        if (pct <= 1e-12) { pct = 0; mesFim = t; }
        conta.pagar(pago); totalPago += pago; fluxo -= pago;
      }
      if (compraAgora) {
        info.mesCompra = t;
        info.precoCompra = ctx.precoBem(t);
        info.desembolsoCompra = lanceProprio + complemento;
        info.parcelaInicial = pago;
        info.capitalAposCompra = conta.liquido();
        info.rendaInicial = conta.rendaPrevista(t + 1);
      }
      if (pago > 0 || compraAgora) fluxos[t] = fluxo;
      serie.push(novoRegistro(ctx, t, conta, pct * carta(Math.max(p, 1)), temBem, { renda: t >= 1 ? rendaMes : 0, parcela: pago }));
    }
    for (let t = 0; t < fluxos.length; t++) if (fluxos[t] === undefined) fluxos[t] = 0;
    const ce = custoEfetivoConsorcio(fluxos, info.mesCompra, ctx);
    return metricas(ctx, serie, Object.assign(info, {
      id: 'consorcio',
      custoEfetivoMetodo: ce.metodo, custoEfetivoNota: ce.nota, parcelasAntesCorrigidas: ce.antes,
      pagamentoAntecipado: true,
      parcelaOriginal: pctOrig * c.carta + seguroBase,
      creditoRecebido: credito,
      lanceValor, lanceProprio, complemento, excedenteAbatido: excedente,
      totalPago, totalSeguro,
      custoCredito: totalPago - credito,
      creditoUtil: credito,
      irPagoNoPeriodo: conta.irPago,
      custoEfetivoAnual: ce.anual,
      fimContrato: mesFim === null ? n - 1 : mesFim
    }));
  }

  /* ---------- capital próprio ---------- */
  function simularAVista(ctx, Hsim) {
    const conta = novaConta(ctx);
    let temBem = false, rendaMes = 0;
    const info = { mesCompra: null, desembolsoCompra: 0, capitalAposCompra: null, rendaInicial: 0, parcelaInicial: 0, rendaAntesCompra: 0 };
    const comprar = m => {
      const preco = ctx.precoBem(m);
      if (!temBem && m >= ctx.mesCompraAlvo && conta.liquido() >= preco - 1e-6) {
        info.rendaAntesCompra = conta.rendaPrevista(m + 1);
        conta.pagar(preco); temBem = true;
        info.mesCompra = m; info.precoCompra = preco; info.desembolsoCompra = preco; info.capitalAposCompra = conta.liquido();
        info.rendaInicial = conta.rendaPrevista(m + 1);
      }
    };
    comprar(0);
    const serie = [novoRegistro(ctx, 0, conta, 0, temBem, { renda: 0, parcela: 0 })];
    for (let m = 1; m <= Hsim; m++) {
      rendaMes = conta.render(m);
      conta.depositar(ctx.aporteMensal);
      if (!temBem) conta.pagarAluguel(ctx.custoEsperaMensal);
      comprar(m);
      serie.push(novoRegistro(ctx, m, conta, 0, temBem, { renda: rendaMes, parcela: 0 }));
    }
    return metricas(ctx, serie, Object.assign(info, {
      id: 'avista',
      totalPago: info.desembolsoCompra,
      custoCredito: 0,
      custoEfetivoAnual: null,
      irPagoNoPeriodo: conta.irPago,
      fimContrato: info.mesCompra || 0,
      precoNaCompra: info.desembolsoCompra
    }));
  }

  /* ---------- análise completa ---------- */
  function horizonteSimulacao(e) {
    let H = Math.round(e.horizonteMeses);
    if (e.financiamento && e.financiamento.ativo) H = Math.max(H, Math.round(e.financiamento.prazoMeses) + Math.round(e.financiamento.mesInicio || 0));
    if (e.consorcio && e.consorcio.ativo) H = Math.max(H, Math.round(e.consorcio.prazoMeses));
    return Math.min(MAX_MESES, Math.max(1, H));
  }

  function analisar(e, override) {
    const erros = validar(e);
    if (erros.length) return { ok: false, erros };
    const ctx = contexto(e, override);
    const Hsim = horizonteSimulacao(e);
    ctx.semCompra = serieSemCompra(ctx, Hsim);
    const cenarios = {};
    if (e.financiamento && e.financiamento.ativo) cenarios.financiamento = simularFinanciamento(e.financiamento, ctx, Hsim);
    if (e.consorcio && e.consorcio.ativo) cenarios.consorcio = simularConsorcio(e.consorcio, ctx, Hsim);
    if (!e.avista || e.avista.ativo !== false) cenarios.avista = simularAVista(ctx, Hsim);
    // maior patrimônio líquido no horizonte entre os caminhos que compram o bem dentro do horizonte
    let melhor = null;
    Object.keys(cenarios).forEach(id => {
      const c = cenarios[id];
      if (c.mesCompra === null || c.mesCompra > ctx.horizonteMeses) return;
      if (!melhor || c.horizonte.patrimonio > cenarios[melhor].horizonte.patrimonio) melhor = id;
    });
    return { ok: true, erros: [], horizonteMeses: ctx.horizonteMeses, mesesSimulados: Hsim, cenarios, melhor };
  }

  /** Análise com uma taxa anual LÍQUIDA constante (usada no teste de estresse). */
  function analisarComTaxa(e, taxaAnualLiquida, H) {
    return analisar(Object.assign({}, e, { horizonteMeses: H || e.horizonteMeses }), { taxaMes: taxaMensal(taxaAnualLiquida), aliquotaIR: 0 });
  }

  /** Patrimônio líquido no horizonte com uma taxa anual líquida constante. */
  function patrimonioComTaxa(e, taxaAnualLiquida, id, H) {
    const r = analisarComTaxa(e, taxaAnualLiquida, H);
    if (!r.ok || !r.cenarios[id]) return null;
    return r.cenarios[id].horizonte.patrimonio;
  }

  /**
   * Taxa anual líquida do capital em que os caminhos A e B empatam em patrimônio
   * no horizonte. Acima dela, o caminho que mantém mais capital investido vence.
   * Retorna null se não houver empate entre 0% e 40% a.a.
   */
  function taxaEquilibrio(e, idA, idB, H) {
    // caminho ausente ou inválido: sem empate (antes, null − null = 0 fazia a bissecção devolver ~0% a.a.)
    const dif = t => {
      const a = patrimonioComTaxa(e, t, idA, H), b = patrimonioComTaxa(e, t, idB, H);
      return a === null || b === null ? NaN : a - b;
    };
    let lo = 0, hi = 0.40;
    let dlo = dif(lo), dhi = dif(hi);
    if (!isFinite(dlo) || !isFinite(dhi) || dlo * dhi > 0) return null;
    for (let k = 0; k < 80; k++) {
      const mid = (lo + hi) / 2, dm = dif(mid);
      if (dlo * dm <= 0) { hi = mid; dhi = dm; } else { lo = mid; dlo = dm; }
    }
    return (lo + hi) / 2;
  }

  /** Patrimônio líquido no horizonte para uma lista de taxas anuais líquidas constantes. */
  function sensibilidade(e, taxasAnuais, H) {
    return taxasAnuais.map(t => {
      const r = analisarComTaxa(e, t, H);
      const linha = { taxa: t };
      if (r.ok) Object.keys(r.cenarios).forEach(id => {
        const c = r.cenarios[id];
        linha[id] = { patrimonio: c.horizonte.patrimonio, mesEsgota: c.mesEsgota, comprou: c.mesCompra !== null && c.mesCompra <= r.horizonteMeses };
      });
      return linha;
    });
  }

  return {
    MAX_MESES, lanceDeParcelas, novaConta, trocasDeSinal, custoEfetivoConsorcio,
    taxaMensal, taxaAnualDeMensal, aliquotaIR, taxaMensalLiquida, pmt, tir,
    validar, analisar, taxaEquilibrio, sensibilidade, patrimonioComTaxa
  };
});
