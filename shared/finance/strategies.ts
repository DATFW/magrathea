import { analyzeBrLoan, type BrLoanOffer } from "./brLoan.js";
import { ACTUAL_BALANCES, BR_LOAN_OFFER } from "./defaults.js";
import { runCashflow } from "./engine.js";
import { formatEur } from "./format.js";
import type { Assumptions, MonthEntry, Overrides } from "./types.js";

/**
 * A lever the plan can pull to absorb a cash squeeze.
 *
 * Every lever is a pure function: it returns what changes in the assumptions
 * and/or the entries it adds, so several can be on at once and the combined
 * effect runs through the same 66-month engine.
 *
 * **Everything here is relative to the plan it is applied to.** A lever that
 * said "defer the outflow to November" or "rent of 450 EUR" was describing one
 * particular person's plan: correct for them, meaningless for anyone else, and
 * a fact about their life sitting in the source. So the amounts are derived
 * from the assumptions and the text is generated from the amounts.
 *
 * That is why `label`, `description`, `tradeoff` and `patch` are functions of
 * the assumptions rather than constants. A lever cannot describe itself
 * truthfully without knowing the plan it is acting on.
 */
export interface Strategy {
  id: string;
  /** Levers in the same group are mutually exclusive. */
  group?: string;
  /** The name shown on the lever, derived from the plan. */
  label: (a: Assumptions) => string;
  /** What it does, in one line. */
  description: (a: Assumptions) => string;
  /** The cost or the trade — no lever is free. */
  tradeoff: (a: Assumptions) => string;
  /** Permanent changes to the assumptions. */
  patch?: (a: Assumptions) => Partial<Assumptions>;
  /**
   * One-off entries the lever introduces.
   *
   * `base` is the original assumptions and `final` the ones already changed by
   * every active lever. Use `base` for values the lever itself moves (an
   * instalment plan computes on the original amount, not on what it has already
   * become) and `final` so as not to undo what another lever did.
   */
  entries?: (
    base: Assumptions,
    final: Assumptions,
    offer: BrLoanOffer
  ) => Overrides;
}

/** `n` months, written out, for the handful of counts the levers use. */
function months(n: number): string {
  const words = ["no", "one", "two", "three", "four", "five", "six"];
  const word = words[n] ?? String(n);
  return `${word} month${n === 1 ? "" : "s"}`;
}

/** The plan's current combined fixed spend: rent plus variables. */
function fixedSpend(a: Assumptions): number {
  return a.rent2026 + a.variableCosts;
}

/**
 * The trimmed spend the minimum-spend lever substitutes in.
 *
 * Clamped at zero, because a plan whose fixed spend is zero — the placeholder
 * seed, or a plan someone has only started filling in — would otherwise be
 * offered a lever promising to spend *minus* twenty a month. The clamp is the
 * difference between a lever that degrades and one that talks nonsense.
 */
function trimmedSpend(a: Assumptions): number {
  return Math.max(0, fixedSpend(a) - 20);
}

/**
 * A lower rent for two months while things are tight, starting at the month
 * investing was due to begin.
 */
function temporaryRent(rentOf: (a: Assumptions) => number) {
  return (base: Assumptions, final: Assumptions): Overrides => {
    const when = [base.btcStartMonth, base.btcStartMonth + 1];
    return Object.fromEntries(
      // Uses the final variables so as not to cancel a cost cut switched on
      // alongside this one.
      when.map(month => [
        month,
        { fixedCosts: rentOf(base) + final.variableCosts },
      ])
    );
  };
}

/**
 * Minimum spend — rent and variables together — from the plan's own outflow
 * month up to the deferred one. Replaces the projected fixed costs in those
 * months, and nothing after.
 */
function minimumSpend(totalOf: (a: Assumptions) => number) {
  return (base: Assumptions, final: Assumptions): Overrides => {
    const result: Overrides = {};
    for (
      let m = base.octoberOutflowMonth;
      m <= final.octoberOutflowMonth;
      m++
    ) {
      result[m] = { fixedCosts: totalOf(base) };
    }
    return result;
  };
}

/** Defers the large outflow by `n` months. */
function deferOutflow(n: number): Strategy {
  return {
    id: `defer-${n}m`,
    group: "outflow",
    label: () => `Defer the outflow by ${months(n)}`,
    description: () =>
      `${months(n)} of extra saving before it lands${
        n >= 3 ? ", and a later month may already carry a higher salary" : ""
      }.`,
    tradeoff: () =>
      n === 1
        ? "Depends on the creditor agreeing. Check there is no late fee."
        : `${months(n)} of negotiation. Get it in writing that no interest accrues.`,
    patch: a => ({ octoberOutflowMonth: a.octoberOutflowMonth + n }),
  };
}

/** Pauses the monthly investment for `n` months. */
function pauseInvesting(n: number): Strategy {
  return {
    id: n <= 3 ? "pause-btc" : "delay-btc",
    group: "btc",
    label: () => `Pause investing for ${months(n)}`,
    description: a =>
      `${n} contribution${n === 1 ? "" : "s"} skipped: ${formatEur(
        n * a.btcMonthly
      )} stays in the account.`,
    tradeoff: () =>
      n <= 3
        ? `${months(n)} without accumulating. It resumes on its own.`
        : `${months(n)} without accumulating. It does not change net worth, only liquidity.`,
    patch: a => ({ btcStartMonth: a.btcStartMonth + n }),
  };
}

export const STRATEGIES: Strategy[] = [
  deferOutflow(1),
  deferOutflow(2),
  deferOutflow(3),
  {
    id: "min-spend",
    group: "costs",
    label: a =>
      `Spend the minimum (${formatEur(trimmedSpend(a))}/month) until the outflow`,
    description: a =>
      `Rent and variables together at ${formatEur(
        trimmedSpend(a)
      )}, instead of the ${formatEur(fixedSpend(a))} projected.`,
    tradeoff: () =>
      "A narrow life for months, and it earns little: 20 EUR a month.",
    entries: minimumSpend(trimmedSpend),
  },
  {
    id: "rent-450",
    group: "costs",
    label: a => `Rent at ${formatEur(a.rent2026 - 50)} for two months`,
    description: () => "Fifty a month less, for two months.",
    tradeoff: () =>
      "Moving house for two months rarely repays the disruption.",
    entries: temporaryRent(a => a.rent2026 - 50),
  },
  {
    id: "rent-400",
    group: "costs",
    label: a => `Rent at ${formatEur(a.rent2026 - 100)} for two months`,
    description: () => "A hundred a month less, for two months.",
    tradeoff: () =>
      "Two hundred in total. It only helps if the outflow is deferred as well.",
    entries: temporaryRent(a => a.rent2026 - 100),
  },
  pauseInvesting(3),
  pauseInvesting(14),
  {
    id: "br-loan",
    label: () => "Foreign-currency loan",
    description: (_a: Assumptions) =>
      "Instalments in another currency, paid by converting from euros.",
    tradeoff: () =>
      "More interest than the capital received, and the instalment eats a quarter of what is left over every month.",
    entries: (base, final, offer) => {
      const loan = analyzeBrLoan(base, base.fxFuture, offer);
      const start = final.octoberOutflowMonth;
      const result: Overrides = {
        [start]: {
          entries: [
            {
              id: "br-in",
              label: "Loan received",
              amount: loan.receivedEur,
            },
          ],
        },
      };
      for (let i = 1; i <= loan.months; i++) {
        result[start + i] = {
          entries: [
            {
              id: `br-${i}`,
              label: "Loan instalment",
              amount: -loan.instalmentEur,
            },
          ],
        };
      }
      return result;
    },
  },
  {
    id: "cut-costs",
    label: a =>
      `Cut ${formatEur(a.variableCosts - Math.round(a.variableCosts * 0.75))}/month from variables`,
    description: a =>
      `From ${formatEur(a.variableCosts)} to ${formatEur(
        Math.round(a.variableCosts * 0.75)
      )} — a quarter less for leisure and the unexpected.`,
    tradeoff: () =>
      "Little effect on the squeeze itself, but it is the one that most improves the whole plan.",
    patch: a => ({ variableCosts: Math.round(a.variableCosts * 0.75) }),
  },
  {
    id: "freelance",
    label: a => `Freelance at ${formatEur(a.freelanceOneOff)}/month for four months`,
    description: () =>
      "Pick the freelance work back up for the four months after the outflow.",
    tradeoff: () =>
      "Time and energy during the squeeze. Declare it, so it counts as history.",
    entries: (base, final) => {
      const result: Overrides = {};
      for (let i = 0; i < 4; i++) {
        result[final.octoberOutflowMonth + 1 + i] = {
          entries: [
            {
              id: `freela-${i}`,
              label: "Freelance",
              amount: base.freelanceOneOff,
            },
          ],
        };
      }
      return result;
    },
  },
];

/** A lever's text, resolved against the plan it is acting on. */
export interface DescribedStrategy {
  id: string;
  group?: string;
  label: string;
  description: string;
  tradeoff: string;
}

/** Resolves one lever's text against a plan. */
export function describeStrategy(
  strategy: Strategy,
  a: Assumptions
): DescribedStrategy {
  return {
    id: strategy.id,
    group: strategy.group,
    label: strategy.label(a),
    description: strategy.description(a),
    tradeoff: strategy.tradeoff(a),
  };
}

/** Every lever, described against a plan. */
export function describeStrategies(a: Assumptions): DescribedStrategy[] {
  return STRATEGIES.map(strategy => describeStrategy(strategy, a));
}

export function mergeOverrides(...sets: Overrides[]): Overrides {
  const result: Overrides = {};
  for (const set of sets) {
    for (const [key, override] of Object.entries(set)) {
      const month = Number(key);
      const current = result[month];
      result[month] = {
        ...current,
        ...override,
        entries: [...(current?.entries ?? []), ...(override.entries ?? [])],
      };
      if (result[month].entries?.length === 0) delete result[month].entries;
    }
  }
  return result;
}

/**
 * Os saldos reais do extrato, no formato de overrides.
 *
 * Aceita um conjunto próprio para que cada análise possa ficar presa aos
 * saldos que existiam quando foi feita — a produção usa os de hoje.
 */
export function actualsAsOverrides(
  balances: Record<number, number> = ACTUAL_BALANCES
): Overrides {
  return Object.fromEntries(
    Object.entries(balances).map(([month, balance]) => [month, { balance }])
  );
}

/** Aplica as estratégias ligadas sobre os pressupostos e os ajustes. */
export function applyStrategies(
  base: Assumptions,
  active: string[],
  offer: BrLoanOffer = BR_LOAN_OFFER
): { assumptions: Assumptions; overrides: Overrides } {
  const chosen = STRATEGIES.filter(s => active.includes(s.id));
  const assumptions = chosen.reduce<Assumptions>(
    (acc, strategy) => ({ ...acc, ...strategy.patch?.(base) }),
    base
  );
  const overrides = mergeOverrides(
    ...chosen.map(strategy => strategy.entries?.(base, assumptions, offer) ?? {})
  );
  return { assumptions, overrides };
}

/** Liga uma alavanca, desligando as do mesmo grupo. */
export function toggleStrategy(active: string[], id: string): string[] {
  if (active.includes(id)) return active.filter(x => x !== id);
  const group = STRATEGIES.find(s => s.id === id)?.group;
  const siblings = group
    ? STRATEGIES.filter(s => s.group === group).map(s => s.id)
    : [];
  return [...active.filter(x => !siblings.includes(x)), id];
}

export interface LoanPlan {
  amount: number;
  instalment: number;
  totalInterest: number;
  /** Mês em que o dinheiro entra. */
  startMonth: number;
  overrides: Overrides;
}

/** Prestação e lançamentos de um empréstimo que entra em `startMonth`. */
export function buildLoan(
  a: Assumptions,
  amount: number,
  startMonth: number
): LoanPlan {
  const rate = Math.pow(1 + a.loanRateES, 1 / 12) - 1;
  const instalment =
    amount > 0 ? (amount * rate) / (1 - Math.pow(1 + rate, -a.loanMonths)) : 0;

  const overrides: Overrides = {};
  if (amount > 0) {
    overrides[startMonth] = {
      entries: [{ id: "loan-in", label: "Empréstimo recebido", amount }],
    };
    for (let i = 1; i <= a.loanMonths; i++) {
      const entry: MonthEntry = {
        id: `loan-${i}`,
        label: "Prestação do empréstimo",
        amount: -instalment,
      };
      overrides[startMonth + i] = { entries: [entry] };
    }
  }

  return {
    amount,
    instalment,
    totalInterest: instalment * a.loanMonths - amount,
    startMonth,
    overrides,
  };
}

const LOAN_STEP = 100;
const LOAN_CEILING = 15000;

/**
 * Menor empréstimo que mantém todos os meses acima de `cushion`.
 *
 * Tem de ser resolvido por iteração, e não por subtração: as prestações do
 * próprio empréstimo afundam os meses seguintes, então o valor pedido muda o
 * problema que ele resolve.
 */
export function solveMinimumLoan(
  base: Assumptions,
  active: string[],
  cushion: number,
  balances?: Record<number, number>
): LoanPlan | null {
  const { assumptions, overrides } = applyStrategies(base, active);
  const actuals = actualsAsOverrides(balances);
  const startMonth = assumptions.octoberOutflowMonth;

  for (let amount = 0; amount <= LOAN_CEILING; amount += LOAN_STEP) {
    const loan = buildLoan(assumptions, amount, startMonth);
    const cashflow = runCashflow(
      assumptions,
      mergeOverrides(actuals, overrides, loan.overrides)
    );
    if (cashflow.lowestBalance.balance >= cushion) return loan;
  }
  return null;
}

export interface FundingOption {
  id: string;
  label: string;
  note: string;
  /** Valor pedido na Espanha, em euros. 0 = não pedir. */
  esAmount: number;
  esMonths: number;
  /** Juntar também a proposta brasileira. */
  useBr: boolean;
}

export interface FundingOutcome {
  option: FundingOption;
  /** Euros que entram na conta no mês do desembolso. */
  received: number;
  /** Soma das parcelas mensais enquanto ambas correm. */
  monthlyInstalment: number;
  totalInterest: number;
  lowestBalance: number;
  lowestLabel: string;
  negativeMonths: number;
  /** O que sobra num mês normal depois de pagar as parcelas. */
  slackAfterInstalments: number;
  finalNetWorth: number;
  overrides: Overrides;
}

/** Lançamentos de um empréstimo em euros: entrada e prestações. */
function loanEntries(
  amount: number,
  instalment: number,
  months: number,
  startMonth: number,
  key: string,
  label: string
): Overrides {
  if (amount <= 0) return {};
  const result: Overrides = {
    [startMonth]: {
      entries: [{ id: `${key}-in`, label: `${label} recebido`, amount }],
    },
  };
  for (let i = 1; i <= months; i++) {
    result[startMonth + i] = {
      entries: [
        { id: `${key}-${i}`, label: `Parcela · ${label}`, amount: -instalment },
      ],
    };
  }
  return result;
}

/**
 * Avalia uma forma concreta de financiar o aperto, sobre as alavancas ligadas.
 *
 * Mede as duas coisas que decidem: o que sai todo mês enquanto as prestações
 * correm, e quanto do plano isso consome até 2031.
 */
export function evaluateFunding(
  base: Assumptions,
  active: string[],
  option: FundingOption,
  referenceMonthLabel = "Jun 2027",
  balances?: Record<number, number>,
  offer: BrLoanOffer = BR_LOAN_OFFER
): FundingOutcome {
  const { assumptions, overrides } = applyStrategies(base, active, offer);
  const startMonth = assumptions.octoberOutflowMonth;

  const esRate = Math.pow(1 + assumptions.loanRateES, 1 / 12) - 1;
  const esInstalment =
    option.esAmount > 0
      ? (option.esAmount * esRate) /
        (1 - Math.pow(1 + esRate, -option.esMonths))
      : 0;
  const es = loanEntries(
    option.esAmount,
    esInstalment,
    option.esMonths,
    startMonth,
    "es",
    "Espanha"
  );

  const br = analyzeBrLoan(base, base.fxFuture, offer);
  const brOverrides = option.useBr
    ? loanEntries(
        br.receivedEur,
        br.instalmentEur,
        br.months,
        startMonth,
        "br",
        "Brasil"
      )
    : {};

  const funding = mergeOverrides(es, brOverrides);
  const cashflow = runCashflow(
    assumptions,
    mergeOverrides(actualsAsOverrides(balances), overrides, funding)
  );

  const reference =
    cashflow.months.find(m => m.label === referenceMonthLabel) ??
    cashflow.months[cashflow.months.length - 1];

  return {
    option,
    received: option.esAmount + (option.useBr ? br.receivedEur : 0),
    monthlyInstalment: esInstalment + (option.useBr ? br.instalmentEur : 0),
    totalInterest:
      esInstalment * option.esMonths -
      option.esAmount +
      (option.useBr ? br.interestEur : 0),
    lowestBalance: cashflow.lowestBalance.balance,
    lowestLabel: cashflow.lowestBalance.label,
    negativeMonths: cashflow.months.filter(m => m.balance < 0).length,
    slackAfterInstalments: reference.savings,
    finalNetWorth: cashflow.finalNetWorth,
    overrides: funding,
  };
}
