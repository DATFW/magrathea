import { runCashflow } from "./engine.js";
import { annualToMonthly, pmt } from "./finance.js";
import { evaluateHouse } from "./housing.js";
import { actualsAsOverrides, mergeOverrides } from "./strategies.js";
import type { Assumptions, Overrides } from "./types.js";

export interface RentOutcome {
  rent: number;
  /** Custos fixos mensais já com o aluguel novo, em 2027. */
  fixedCosts: number;
  /** O que sobra num mês normal de 2027. */
  monthlySlack: number;
  /** Fração da renda que sobra (0..1). */
  savingsRate: number;
  /** Adiantamento pago na assinatura. */
  advance: number;
  /** Menor empréstimo que evita saldo negativo, em passos de €100. */
  loanNeeded: number | null;
  loanInstalment: number;
  /** Mês em que junta a entrada da casa de referência; null se nunca. */
  houseMonth: string | null;
  finalNetWorth: number;
  negativeMonths: number;
}

const LOAN_STEP = 100;
const LOAN_CEILING = 25000;

function loanOverrides(
  a: Assumptions,
  amount: number,
  startMonth: number,
  months: number
): Overrides {
  if (amount <= 0) return {};
  const rate = annualToMonthly(a.loanRateES);
  const instalment = pmt(rate, months, amount);
  const result: Overrides = {
    [startMonth]: {
      entries: [{ id: "es-in", label: "Empréstimo recebido", amount }],
    },
  };
  for (let i = 1; i <= months; i++) {
    result[startMonth + i] = {
      entries: [
        { id: `es-${i}`, label: "Parcela · Espanha", amount: -instalment },
      ],
    };
  }
  return result;
}

/**
 * Avalia um nível de aluguel contra o plano inteiro.
 *
 * O aluguel não é só uma linha de custo: ele decide se ainda sobra o suficiente
 * para juntar a entrada da casa. Por isso o resultado inclui a janela de compra.
 */
export function evaluateRent(
  base: Assumptions,
  rent: number,
  housePrice: number,
  balances?: Record<number, number>
): RentOutcome {
  const a: Assumptions = { ...base, newRent: rent };
  const actuals = actualsAsOverrides(balances);

  // Sem empréstimo, para medir o plano puro.
  const plain = runCashflow(a, actuals);
  const reference =
    plain.months.find(m => m.label === "Jun 2027") ??
    plain.months[plain.months.length - 1];

  const raiseYear = plain.years.find(y => y.year === a.postMasterRaiseYear);
  const referenceIncome =
    raiseYear?.averageMonthlyIncome ??
    plain.years[plain.years.length - 1].averageMonthlyIncome;
  const house = evaluateHouse(a, plain.months, housePrice, referenceIncome);

  // Empréstimo mínimo para não ficar negativo em nenhum mês.
  let loanNeeded: number | null = null;
  let loanInstalment = 0;
  const start = a.octoberOutflowMonth;
  for (let amount = 0; amount <= LOAN_CEILING; amount += LOAN_STEP) {
    const withLoan = runCashflow(
      a,
      mergeOverrides(actuals, loanOverrides(a, amount, start, a.loanMonths))
    );
    if (withLoan.lowestBalance.balance >= 0) {
      loanNeeded = amount;
      loanInstalment =
        amount > 0
          ? pmt(annualToMonthly(a.loanRateES), a.loanMonths, amount)
          : 0;
      break;
    }
  }

  const moveYear = a.moveMonth > 0 ? a.moveMonth : 1;
  const advanceRent = rent * Math.pow(1 + a.rentGrowth, moveYear >= 7 ? 1 : 0);

  return {
    rent,
    fixedCosts: Math.abs(reference.fixedCosts),
    monthlySlack: reference.savings,
    savingsRate:
      reference.income > 0 ? reference.savings / reference.income : 0,
    advance: advanceRent * a.moveAdvanceMonths,
    loanNeeded,
    loanInstalment,
    houseMonth: house.reachedMonth?.label ?? null,
    finalNetWorth: plain.finalNetWorth,
    negativeMonths: plain.months.filter(m => m.balance < 0).length,
  };
}

/**
 * Maior aluguel que ainda deixa juntar a entrada da casa dentro do horizonte.
 *
 * É o número que decide a mudança: acima dele, alugar e comprar deixam de ser
 * compatíveis com esta renda.
 */
export function solveMaxRent(
  base: Assumptions,
  housePrice: number,
  step = 50,
  max = 2000,
  balances?: Record<number, number>
): number | null {
  let last: number | null = null;
  for (let rent = step; rent <= max; rent += step) {
    const outcome = evaluateRent(base, rent, housePrice, balances);
    if (!outcome.houseMonth) return last;
    last = rent;
  }
  return last;
}
