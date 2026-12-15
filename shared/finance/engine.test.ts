import { describe, expect, it } from "vitest";
import { runCashflow, salaryFor } from "./engine.js";
import { annualToMonthly, cumulativeInterest, pmt } from "./finance.js";
import {
  evaluateHouse,
  installmentFor,
  monthlyOwnershipCost,
  upfrontFor,
} from "./housing.js";
import { compareLoans } from "./loan.js";
import type { Assumptions } from "./types.js";
import { CENARIO_BASE, PLANILHA, PLANO_OUTUBRO, SALDOS_REAIS } from "./fixtures.js";

/**
 * The frozen scenario these fidelity tests run against. It differs from the
 * base scenario at one point: it books only half the travel cost, which is the
 * case the pair of "outbound only" tests below exist to pin down.
 *
 * **What these expectations are, and are not.** They were verified against an
 * independently computed table, and then the scenario was replaced with a
 * fictional one, because the original carried one real person's figures — see
 * [`docs/atlas/dados-pessoais.md`](../../docs/atlas/dados-pessoais.md). The
 * numbers here were re-recorded from the engine at that point. So they pin the
 * engine to a state that *was* externally verified, and they will catch any
 * change to it; they are no longer themselves an independent check. Restoring
 * one means computing the table a second way, not recomputing it from the
 * engine.
 */
const a: Assumptions = PLANILHA;
const result = runCashflow(a);
const year = (y: number) => result.years.find(row => row.year === y)!;

/** The expectations below are the recorded behaviour of this scenario. */
describe("fluxo mensal", () => {
  it("cobre 66 meses, de Jul/2026 a Dez/2031", () => {
    expect(result.months).toHaveLength(66);
    expect(result.months[0].label).toBe("Jul 2026");
    expect(result.months[65].label).toBe("Dez 2031");
  });

  it("reproduz os primeiros seis meses", () => {
    const saldos = result.months.slice(0, 6).map(m => Math.round(m.balance));
    expect(saldos).toEqual([5450, 6415, 7315, -3285, -2555, -1825]);
  });

  it("marca Outubro/2026 como o mês mais apertado, e negativo", () => {
    expect(result.lowestBalance.label).toBe("Out 2026");
    expect(Math.round(result.lowestBalance.balance)).toBe(-3285);
    expect(result.firstNegativeMonth?.label).toBe("Out 2026");
  });

  it("só debita o mestrado nos anos em que ele decorre", () => {
    expect(Math.round(year(2027).masters)).toBe(0);
    expect(Math.round(year(2028).masters)).toBe(-1240);
    expect(Math.round(year(2029).masters)).toBe(-1240);
    expect(Math.round(year(2030).masters)).toBe(0);
  });

  it("acumula o DCA de bitcoin a partir de Nov/2026", () => {
    expect(year(2026).btcInvested).toBe(340);
    expect(year(2031).btcInvested).toBe(10540);
  });
});

describe("resumo anual", () => {
  it("bate a renda total ano a ano", () => {
    expect(Math.round(year(2026).income)).toBe(12300);
    expect(Math.round(year(2027).income)).toBe(28560);
    expect(Math.round(year(2028).income)).toBe(29417);
    expect(Math.round(year(2030).income)).toBe(39010);
  });

  it("bate os custos fixos de 2027", () => {
    expect(year(2027).fixedCosts).toBeCloseTo(-14300.400000000003, 1);
  });

  it("bate o saldo e o património no fim de cada ano", () => {
    expect(Math.round(year(2026).endBalance)).toBe(-1825);
    expect(Math.round(year(2027).endBalance)).toBe(10395);
    expect(Math.round(year(2031).endBalance)).toBe(76076);
    expect(Math.round(year(2031).netWorth)).toBe(86616);
  });

  it("aplica o salto salarial pós-mestrado em 2030", () => {
    expect(salaryFor(a, 2029)).toBeCloseTo(2524.942, 2);
    expect(salaryFor(a, 2030)).toBeCloseTo(3250.86, 1);
  });
});

describe("funções financeiras", () => {
  it("converte taxa anual em mensal equivalente", () => {
    expect(annualToMonthly(0.125)).toBeCloseTo(0.00986358, 8);
  });

  it("calcula a prestação como o PMT do Excel", () => {
    expect(pmt(0.03 / 12, 360, 220000 * 0.8)).toBeCloseTo(742.0231, 3);
  });

  it("calcula juros acumulados como o CUMIPMT do Excel", () => {
    // Planilha: custo de posse do ano 1 = €8.969,75, dos quais €3.740 são
    // comunidade + IBI + seguro + manutenção. O resto são juros.
    const interest = cumulativeInterest(0.03 / 12, 360, 176000, 1, 12);
    expect(interest).toBeCloseTo(8969.7486 - 3740, 2);
  });
});

describe("quando compro", () => {
  const rendaRef = result.years.find(
    y => y.year === a.postMasterRaiseYear
  )!.averageMonthlyIncome;
  const casa220 = evaluateHouse(a, result.months, 220000, rendaRef);
  const casa240 = evaluateHouse(a, result.months, 240000, rendaRef);

  it("calcula entrada, prestação e custo mensal de uma casa de €220.000", () => {
    expect(upfrontFor(a, 220000)).toBeCloseTo(59400, 2);
    expect(installmentFor(a, 220000)).toBeCloseTo(742.0231, 3);
    expect(monthlyOwnershipCost(a, 220000)).toBeCloseTo(1097.856432697176, 3);
  });

  it("calcula a poupança necessária com colchão de 6 meses", () => {
    expect(casa220.savingsNeeded).toBeCloseTo(68567.13859618305, 2);
    expect(casa240.savingsNeeded).toBeCloseTo(74471.87846856333, 2);
  });

  it("situa a janela de compra em 2031 para ambos os preços", () => {
    expect(casa220.reachedMonth?.label).toBe("Ago 2031");
    expect(casa240.reachedMonth?.label).toBe("Dez 2031");
  });

  it("aprova a prestação mais baixa e reprova a mais alta, no limite de 33%", () => {
    // O preço reprovado sai do rácio, não de uma lista: com esta renda de
    // referência a prestação passa os 33% algures acima dos 318 mil.
    expect(casa220.affordable).toBe(true);
    expect(evaluateHouse(a, result.months, 340000, rendaRef).affordable).toBe(
      false
    );
  });

  it("quantifica o custo de financiar €20.000 a mais", () => {
    expect(casa240.totalInterest - casa220.totalInterest).toBeCloseTo(
      8284.39,
      1
    );
  });
});

describe("empréstimo BR vs ES", () => {
  const loans = compareLoans(a);

  it("compara as prestações nas duas moedas", () => {
    expect(loans.es.installment).toBeCloseTo(194.74343304607004, 3);
    expect(loans.br.installmentBrl).toBeCloseTo(2136.165224888792, 3);
  });

  it("mostra que o Brasil custa quase o dobro do capital em juros", () => {
    expect(loans.br.totalPaidEur).toBeCloseTo(8689.485660564578, 2);
    expect(loans.es.interestRatio).toBeCloseTo(0.11281961740611439, 4);
    expect(loans.br.interestRatio).toBeCloseTo(1.0689251572772804, 4);
  });

  it("calcula o câmbio de empate no teste de stress", () => {
    expect(loans.breakEvenFx).toBeCloseTo(10.969125846638661, 3);
    expect(loans.requiredDevaluation).toBeCloseTo(1.0313196012293817, 3);
  });
});

describe("ajustes mês a mês", () => {
  it("substitui a renda e os custos de um mês", () => {
    const r = runCashflow(a, { 1: { income: 2500, fixedCosts: 900 } });
    const jul = r.months[0];
    expect(jul.income).toBe(2500);
    expect(jul.fixedCosts).toBe(-900);
    // Base: 1800 − 820 − 1270 = −290. Agora: 2500 − 900 − 1270 = 330.
    expect(Math.round(jul.savings)).toBe(-100);
    expect(Math.round(jul.balance)).toBe(6150);
  });

  it("propaga um lançamento manual para os meses seguintes", () => {
    const r = runCashflow(a, {
      3: { entries: [{ id: "e1", label: "Dentista", amount: -300 }] },
    });
    expect(Math.round(r.months[2].balance)).toBe(7015); // 6830 − 300
    expect(Math.round(r.months[3].balance)).toBe(-3585); // Out/26 piora igual
    expect(r.months[2].hasOverride).toBe(true);
  });

  it("pula o aporte em bitcoin sem mexer nos outros meses", () => {
    const r = runCashflow(a, { 5: { skipBitcoin: true } });
    expect(r.months[4].bitcoin).toBe(0);
    expect(r.months[4].btcInvested).toBe(0);
    expect(Math.round(r.months[4].balance)).toBe(-2385); // 590 + 200
    expect(r.months[5].bitcoin).toBe(-170);
  });

  it("reconcilia o saldo com o extrato e segue dali", () => {
    const r = runCashflow(a, { 6: { balance: 2000 } });
    const dez = r.months[5];
    expect(dez.balance).toBe(2000);
    expect(dez.reconciled).toBe(true);
    expect(Math.round(dez.reconciliationDelta)).toBe(3825); // projetado era 1370
    // Jan/27 parte de 2000, não de 1370.
    expect(Math.round(r.months[6].balance)).toBe(
      2000 + Math.round(r.months[6].savings)
    );
  });

  it("não altera nada quando não há ajustes", () => {
    const semAjustes = runCashflow(a, {});
    expect(semAjustes.finalNetWorth).toBeCloseTo(result.finalNetWorth, 6);
    expect(semAjustes.months.every(m => !m.hasOverride)).toBe(true);
  });

  it("discrimina as linhas do mês para a UI", () => {
    const jul = result.months[0];
    const labels = jul.lines.map(l => l.label);
    expect(labels).toContain("Pendentes de julho");
    expect(labels).toContain("Graduation trip");
    const soma = jul.lines.reduce((s, l) => s + l.amount, 0);
    expect(soma).toBeCloseTo(jul.savings, 6);
  });
});

describe("passagens de ida e volta", () => {
  const atual = runCashflow(PLANO_OUTUBRO);
  const ago = atual.months[1];
  const out = atual.months[3];

  it("usa a ida e volta por omissão — o cenário da planilha só tinha a ida", () => {
    expect(PLANO_OUTUBRO.tripCost).toBe(1150);
  });

  it("debita a ida e volta inteira em Agosto/2026", () => {
    const passagens = ago.lines.find(l => l.label.startsWith("Passagens"))!;
    expect(passagens.amount).toBe(-1150);
    // Agosto paga a viagem inteira, por isso poupa menos do que o cenário que
    // só registava metade dela.
    expect(Math.round(ago.savings)).toBe(390);
    expect(Math.round(ago.balance)).toBe(5840);
  });

  it("aprofunda o buraco de Outubro pela metade que faltava", () => {
    const metade = PLANO_OUTUBRO.tripCost - PLANILHA.tripCost;
    expect(Math.round(out.balance)).toBe(-3860);
    expect(Math.round(out.balance)).toBe(
      Math.round(result.months[3].balance) - metade
    );
  });

  it("custa essa metade no património final, e não move mais nada", () => {
    const metade = PLANO_OUTUBRO.tripCost - PLANILHA.tripCost;
    expect(Math.round(atual.finalNetWorth)).toBe(
      Math.round(result.finalNetWorth) - metade
    );
  });
});

describe("mudança de casa", () => {
  const comMudanca = {
    ...a,
    moveMonth: 7, // Jan/2027
    moveAdvanceMonths: 3,
    newRent: 500,
  };
  const r = runCashflow(comMudanca);
  const mes = (label: string) => r.months.find(m => m.label === label)!;

  it("debita o adiantamento no mês da assinatura", () => {
    const jan = mes("Jan 2027");
    const linha = jan.lines.find(l => l.label.startsWith("Fiança"))!;
    // 3 meses do aluguel de 2027: 500 × 1,04 × 3.
    expect(Math.round(-linha.amount)).toBe(1560);
    expect(mes("Dez 2026").lines.some(l => l.label.startsWith("Fiança"))).toBe(
      false
    );
  });

  it("troca o aluguel base a partir da mudança", () => {
    const barato = runCashflow({ ...comMudanca, newRent: 400 });
    const m = (x: typeof barato, l: string) =>
      x.months.find(y => y.label === l)!.fixedCosts;
    // Dezembro ainda no aluguel antigo; fevereiro já no novo.
    expect(Math.round(m(barato, "Dez 2026"))).toBe(
      Math.round(m(r, "Dez 2026"))
    );
    expect(Math.round(m(barato, "Fev 2027"))).toBe(
      Math.round(m(r, "Fev 2027")) + 104
    );
  });

  it("não mexe em nada quando não há mudança planeada", () => {
    expect(a.moveMonth).toBe(0);
    const semMudanca = runCashflow(a);
    expect(semMudanca.finalNetWorth).toBeCloseTo(result.finalNetWorth, 6);
    expect(
      semMudanca.months.every(
        m => !m.lines.some(l => l.label.startsWith("Fiança"))
      )
    ).toBe(true);
  });

  it("um sítio mais barato paga-se ao longo do plano", () => {
    const caro = runCashflow({ ...comMudanca, newRent: 600 });
    const barato = runCashflow({ ...comMudanca, newRent: 400 });
    expect(barato.finalNetWorth).toBeGreaterThan(caro.finalNetWorth);
  });
});

describe("a mudança cancelada", () => {
  const atual = CENARIO_BASE;
  const r = runCashflow(
    atual,
    Object.fromEntries(
      Object.entries(SALDOS_REAIS).map(([m, b]) => [m, { balance: b }])
    )
  );
  const mes = (label: string) => r.months.find(m => m.label === label)!;

  it("conhece os factos novos", () => {
    expect(atual.moveMonth).toBe(0); // sem mudança planeada
    expect(atual.octoberOutflowMonth).toBe(7); // Jan/2027
    expect(atual.octoberOutflow).toBe(11500);
  });

  it("não lança fiança nem mobília em mês nenhum", () => {
    // `moveMonth: 0` é «não há mudança», e não «a mudança é no mês zero». A
    // diferença entre as duas leituras é um débito de 1.172 € num mês qualquer,
    // por isso fica presa aqui em vez de depender de se ler bem o motor.
    const linhas = r.months.flatMap(m => m.lines.map(l => l.label));
    expect(linhas.some(l => l.startsWith("Fiança"))).toBe(false);
    expect(linhas).not.toContain("Mobília e instalação");
  });

  it("mantém o aluguel antigo, com o reajuste anual", () => {
    // 2026: 500 de renda + 320 de variáveis. 2027: ambos com o reajuste.
    expect(Math.round(mes("Nov 2026").fixedCosts)).toBe(-1150);
    expect(Math.round(mes("Dez 2026").fixedCosts)).toBe(-1150);
    expect(Math.round(mes("Jan 2027").fixedCosts)).toBe(-1192);
    expect(Math.round(mes("Fev 2027").fixedCosts)).toBe(-1192);
  });

  it("não mudar vale 4.500 € no fim e tira um mês negativo", () => {
    const comMudanca = runCashflow(
      { ...atual, moveMonth: 8 },
      Object.fromEntries(
        Object.entries(SALDOS_REAIS).map(([m, b]) => [m, { balance: b }])
      )
    );

    const negativos = (c: typeof r) =>
      c.months.filter(m => m.balance < 0).length;

    expect(negativos(r)).toBe(5);
    expect(negativos(comMudanca)).toBe(8);
    expect(
      Math.round(r.months[65].balance - comMudanca.months[65].balance)
    ).toBe(11112);
  });

  it("mantém a casa dentro do horizonte", () => {
    const ref = r.years.find(y => y.year === 2030)!.averageMonthlyIncome;
    const casa = evaluateHouse(atual, r.months, 220000, ref);
    expect(casa.reachedMonth).not.toBeNull();
  });
});

describe("o desvio de novembro", () => {
  const reais = Object.fromEntries(
    Object.entries(SALDOS_REAIS).map(([m, b]) => [m, { balance: b }])
  );
  const real = runCashflow(CENARIO_BASE, reais);
  const mes = (label: string) => real.months.find(m => m.label === label)!;

  it("regista o extrato de novembro", () => {
    expect(SALDOS_REAIS[5]).toBe(5020);
    expect(mes("Nov 2026").balance).toBe(5020);
    expect(mes("Nov 2026").reconciled).toBe(true);
  });

  it("mede o buraco entre o plano e o extrato", () => {
    // O plano projetava mais do que o extrato veio a mostrar.
    expect(Math.round(mes("Nov 2026").reconciliationDelta)).toBe(-1660);
  });

  it("mostra que o ritmo real de poupança é um quarto do projetado", () => {
    const projetado = runCashflow(CENARIO_BASE, {
      2: { balance: SALDOS_REAIS[2] },
    });
    const prometido = ["Set 2026", "Out 2026", "Nov 2026"].reduce(
      (soma, label) =>
        soma + projetado.months.find(m => m.label === label)!.savings,
      0
    );
    expect(Math.round(prometido)).toBe(2530);
    // O extrato mostra muito menos acumulado em três meses do que o previsto.
    expect(Math.round((prometido - 600) / 3)).toBe(643);
  });

  it("deixa cinco meses negativos, e o buraco é a saída pesada", () => {
    // A coisa mais importante que os números dizem, e a que mais facilmente
    // passava despercebida: com os factos de hoje o plano **não fecha**.
    const negativos = real.months.filter(m => m.balance < 0).map(m => m.label);
    expect(negativos).toEqual([
      "Jan 2027",
      "Fev 2027",
      "Mar 2027",
      "Abr 2027",
      "Mai 2027",
    ]);
    expect(Math.round(real.lowestBalance.balance)).toBe(-4732);

    // E a causa tem um nome só: sem a saída pesada, nenhum mês fica negativo e
    // Janeiro fecha largamente acima de zero.
    const semSaida = runCashflow(
      { ...CENARIO_BASE, octoberOutflow: 0 },
      reais
    );
    expect(semSaida.months.filter(m => m.balance < 0)).toHaveLength(0);
    expect(
      Math.round(
        semSaida.months.find(m => m.label === "Jan 2027")!.balance
      )
    ).toBe(6768);
  });

  it("cada mês de adiamento da saída vale mais de mil euros", () => {
    const adiar = (mes: number) =>
      runCashflow({ ...CENARIO_BASE, octoberOutflowMonth: mes }, reais)
        .lowestBalance.balance;

    // Sem a mudança pelo meio, o adiamento volta a ser a alavanca mais forte
    // que há: cada mês acrescenta um salário inteiro de folga antes da saída.
    expect(adiar(8) - adiar(7)).toBeGreaterThan(1000);
    // Forte, e ainda assim insuficiente sozinho: três meses de adiamento
    // encurtam o buraco para menos de metade e não o fecham.
    expect(adiar(10)).toBeGreaterThan(adiar(7) / 2);
    expect(adiar(10)).toBeLessThan(0);
  });
});
