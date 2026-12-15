import { describe, expect, it } from "vitest";
import { analyzeBrLoan, brBreakEvenFx } from "./brLoan.js";
import { PLANO_OUTUBRO, PROPOSTA_BR, REAIS_OUTUBRO } from "./fixtures.js";
import { impliedMonthlyRate, pmt } from "./finance.js";
import { runCashflow } from "./engine.js";
import {
  actualsAsOverrides,
  applyStrategies,
  evaluateFunding,
  mergeOverrides,
  solveMinimumLoan,
  type FundingOption,
} from "./strategies.js";

const a = PLANO_OUTUBRO;

describe("taxa implícita", () => {
  it("recupera a taxa de uma prestação conhecida", () => {
    const parcela = pmt(0.0745, 24, 20000);
    expect(impliedMonthlyRate(20000, parcela, 24)).toBeCloseTo(0.0745, 6);
  });

  it("devolve zero quando a prestação nem cobre o capital", () => {
    expect(impliedMonthlyRate(20000, 100, 24)).toBe(0);
    expect(impliedMonthlyRate(0, 100, 24)).toBe(0);
  });
});

describe("proposta brasileira de outubro/2026", () => {
  const offer = analyzeBrLoan(a, a.fxFuture, PROPOSTA_BR);

  it("expõe a diferença entre a taxa anunciada e a cobrada", () => {
    expect(offer.statedRate).toBe(0.0735);
    // 24 parcelas de 1870 sobre 20000 cobram bem mais do que 7,45%.
    expect(offer.impliedRate).toBeCloseTo(0.07862194268120246, 4);
    expect(offer.impliedRate).toBeGreaterThan(offer.statedRate);
  });

  it("quantifica os encargos não declarados", () => {
    expect(Math.round(offer.hiddenCostPerMonth)).toBe(72);
    expect(Math.round(offer.hiddenCostTotal)).toBe(1730);
  });

  it("mostra juros maiores que o capital recebido", () => {
    expect(Math.round(offer.receivedEur)).toBe(3333);
    expect(Math.round(offer.totalPaidEur)).toBe(6875);
    expect(Math.round(offer.interestEur)).toBe(3541);
    expect(offer.interestRatio).toBeGreaterThan(1);
  });

  it("passa de 140% ao ano", () => {
    expect(offer.impliedAnnualRate).toBeGreaterThan(1.4);
  });

  it("fica mais barata se o real desvalorizar", () => {
    const forte = analyzeBrLoan(a, 6.2, PROPOSTA_BR);
    const fraco = analyzeBrLoan(a, 12, PROPOSTA_BR);
    expect(fraco.interestEur).toBeLessThan(forte.interestEur);
  });

  it("só empata com a Espanha com o real em colapso", () => {
    const fx = brBreakEvenFx(a, PROPOSTA_BR);
    expect(fx).toBeCloseTo(10.934386678375196, 1);
    // O real teria de quase dobrar de preço face ao euro.
    expect(fx / a.fxToday - 1).toBeCloseTo(1.0248864219213325, 2);
  });
});

describe("a proposta dentro do plano", () => {
  const comBr = (ids: string[]) => {
    const { assumptions, overrides } = applyStrategies(a, ids, PROPOSTA_BR);
    return runCashflow(
      assumptions,
      mergeOverrides(actualsAsOverrides(REAIS_OUTUBRO), overrides)
    );
  };

  it("não chega sequer para o que o plano precisa", () => {
    // O que a proposta entrega em euros não cobre o buraco, e mesmo assim
    // custa mais juros do que o pedido local que o cobria: é o pior dos dois
    // lados, e é por isso que o motor a avalia pela taxa implícita.
    const offer = analyzeBrLoan(a, a.fxFuture, PROPOSTA_BR);
    const precisa = solveMinimumLoan(a, ["defer-3m"], 500, REAIS_OUTUBRO)!;
    expect(precisa.amount).toBeGreaterThan(0);
    expect(offer.receivedEur).toBeLessThan(precisa.amount);
  });

  it("custa património, mesmo resolvendo o aperto", () => {
    const com = comBr(["defer-3m", "br-loan"]);
    const sem = comBr(["defer-3m"]);
    expect(com.finalNetWorth).toBeLessThan(sem.finalNetWorth);
    expect(Math.round(sem.finalNetWorth - com.finalNetWorth)).toBe(3541);
  });

  it("cria 24 parcelas em euros a partir do mês da saída", () => {
    const r = comBr(["defer-3m", "br-loan"]);
    const parcelas = r.months.filter(m =>
      m.lines.some(l => l.label === "Loan instalment")
    );
    expect(parcelas).toHaveLength(PROPOSTA_BR.months);
    expect(Math.round(parcelas[0].events)).toBe(-286);
  });

  it("come um quarto do que sobra todo mês", () => {
    const r = comBr(["defer-3m", "br-loan"]);
    const jun = r.months.find(m => m.label === "Jun 2027")!;
    const parcela = analyzeBrLoan(a, a.fxFuture, PROPOSTA_BR).instalmentEur;
    // A poupança do mês já vem líquida da parcela: soma de volta para comparar.
    const semParcela = jun.savings + parcela;
    expect(parcela / semParcela).toBeGreaterThan(0.2);
  });
});

describe("formas de financiar", () => {
  const term = 24;
  const opcao = (
    id: string,
    esAmount: number,
    useBr: boolean
  ): FundingOption => ({
    id,
    label: id,
    note: "",
    esAmount,
    esMonths: term,
    useBr,
  });

  it("calcula a prestação do empréstimo local", () => {
    const r = evaluateFunding(
      a,
      [],
      opcao("es", 8000, false),
      "Jun 2027",
      REAIS_OUTUBRO,
      PROPOSTA_BR
    );
    expect(r.monthlyInstalment).toBeCloseTo(370.9398724687049, 1);
    expect(Math.round(r.totalInterest)).toBe(903);
  });

  it("soma as duas prestações quando se junta o Brasil", () => {
    const so = evaluateFunding(
      a,
      [],
      opcao("es", 8000, false),
      "Jun 2027",
      REAIS_OUTUBRO,
      PROPOSTA_BR
    );
    const ambos = evaluateFunding(
      a,
      [],
      opcao("es+br", 8000, true),
      "Jun 2027",
      REAIS_OUTUBRO,
      PROPOSTA_BR
    );
    const parcelaBr = analyzeBrLoan(a, a.fxFuture, PROPOSTA_BR).instalmentEur;
    expect(ambos.monthlyInstalment).toBeCloseTo(
      so.monthlyInstalment + parcelaBr,
      0
    );
  });

  it("juntar o Brasil levanta o chão e paga-o duas vezes", () => {
    const so = evaluateFunding(
      a,
      [],
      opcao("es", 8000, false),
      "Jun 2027",
      REAIS_OUTUBRO,
      PROPOSTA_BR
    );
    const ambos = evaluateFunding(
      a,
      [],
      opcao("es+br", 8000, true),
      "Jun 2027",
      REAIS_OUTUBRO,
      PROPOSTA_BR
    );
    // O chão sobe, porque entra dinheiro — e é só isso que se compra: paga-se
    // em património no fim e em sobra todos os meses até lá. Quando o pedido
    // local já evita o negativo, isto não resolve nada que estivesse por
    // resolver.
    expect(so.negativeMonths).toBe(0);
    expect(ambos.lowestBalance).toBeGreaterThan(so.lowestBalance);
    expect(ambos.finalNetWorth).toBeLessThan(so.finalNetWorth);
    expect(ambos.slackAfterInstalments).toBeLessThan(so.slackAfterInstalments);
  });

  it("o Brasil sozinho não evita o negativo, e custa mais juros na mesma", () => {
    const br = evaluateFunding(
      a,
      [],
      opcao("br", 0, true),
      "Jun 2027",
      REAIS_OUTUBRO,
      PROPOSTA_BR
    );
    const esMin = evaluateFunding(
      a,
      [],
      opcao("es-min", 6100, false),
      "Jun 2027",
      REAIS_OUTUBRO,
      PROPOSTA_BR
    );
    // O pedido local pelo mínimo fecha o buraco; a proposta estrangeira não,
    // porque entrega menos — e ainda assim cobra bastante mais juros. Duas
    // propriedades independentes, e é a combinação delas que a condena.
    expect(esMin.negativeMonths).toBe(0);
    expect(br.negativeMonths).toBeGreaterThan(0);
    expect(br.totalInterest).toBeGreaterThan(esMin.totalInterest);
  });

  it("prazos mais longos aliviam a parcela e encarecem o total", () => {
    const curto = evaluateFunding(
      a,
      [],
      opcao("es", 8000, false),
      "Jun 2027",
      REAIS_OUTUBRO,
      PROPOSTA_BR
    );
    const longo = evaluateFunding(
      a,
      [],
      { ...opcao("es", 8000, false), esMonths: 48 },
      "Jun 2027",
      REAIS_OUTUBRO,
      PROPOSTA_BR
    );
    expect(longo.monthlyInstalment).toBeLessThan(curto.monthlyInstalment);
    expect(longo.totalInterest).toBeGreaterThan(curto.totalInterest);
  });

  it("não pedir nada deixa o plano negativo sem as alavancas", () => {
    const nada = evaluateFunding(
      a,
      [],
      opcao("none", 0, false),
      "Jun 2027",
      REAIS_OUTUBRO,
      PROPOSTA_BR
    );
    expect(nada.negativeMonths).toBe(7);
    // E as alavancas, todas ligadas, encurtam o estrago sem o apagar: menos de
    // metade dos meses no vermelho, e ainda assim vermelho. Pedir deixa de ser
    // uma opção entre outras e passa a ser a única que fecha o plano.
    const comAlavancas = evaluateFunding(
      a,
      ["defer-3m", "min-spend", "pause-btc"],
      opcao("none", 0, false),
      "Jun 2027",
      REAIS_OUTUBRO,
      PROPOSTA_BR
    );
    expect(comAlavancas.negativeMonths).toBeGreaterThan(0);
    expect(comAlavancas.negativeMonths).toBeLessThan(
      nada.negativeMonths / 2
    );
  });
});
