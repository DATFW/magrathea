import { labelOf, yearOf } from "./finance.js";
import {
  PLAN_HORIZON_MONTHS,
  PLAN_START_MONTH,
  PLAN_START_YEAR,
  type Assumptions,
  type CashflowResult,
  type MonthEntry,
  type MonthLine,
  type MonthOverride,
  type MonthRow,
  type Overrides,
  type YearRow,
} from "./types.js";

/** Um override só conta se realmente altera alguma coisa. */
export function hasAnyOverride(override: MonthOverride | undefined): boolean {
  if (!override) return false;
  return (
    override.income !== undefined ||
    override.fixedCosts !== undefined ||
    override.balance !== undefined ||
    override.skipBitcoin === true ||
    (override.entries?.length ?? 0) > 0
  );
}

/** Salário do mês, já com reajustes anuais e o salto pós-mestrado. */
export function salaryFor(a: Assumptions, year: number): number {
  let salary: number;
  if (year <= PLAN_START_YEAR) {
    salary = a.salary2026;
  } else if (year === PLAN_START_YEAR + 1) {
    salary = a.salary2027;
  } else {
    // O reajuste anual só começa a correr a partir de 2028.
    salary =
      a.salary2027 * Math.pow(1 + a.incomeGrowth, year - (PLAN_START_YEAR + 1));
  }
  if (year >= a.postMasterRaiseYear) {
    salary *= 1 + a.postMasterRaise;
  }
  return salary;
}

/**
 * Aluguel + custos variáveis do mês, cada um com o seu próprio crescimento.
 *
 * `month` só é preciso quando há mudança de casa planeada: a partir dela o
 * aluguel base passa a ser o do sítio novo.
 */
export function fixedCostsFor(
  a: Assumptions,
  year: number,
  month?: number
): number {
  const elapsed = year - PLAN_START_YEAR;
  const moved = a.moveMonth > 0 && month !== undefined && month >= a.moveMonth;
  const baseRent = moved ? a.newRent : a.rent2026;
  const rent = baseRent * Math.pow(1 + a.rentGrowth, elapsed);
  const variable = a.variableCosts * Math.pow(1 + a.costGrowth, elapsed);
  return rent + variable;
}

/** Adiantamento pago na assinatura do novo arrendamento. */
export function moveAdvanceFor(a: Assumptions, month: number): number {
  if (a.moveMonth <= 0 || month !== a.moveMonth) return 0;
  const year = yearOf(month, PLAN_START_YEAR, PLAN_START_MONTH);
  const rent = a.newRent * Math.pow(1 + a.rentGrowth, year - PLAN_START_YEAR);
  return rent * a.moveAdvanceMonths;
}

/** Custo total do 2º mestrado conforme o cenário de propina. */
export function tuitionCost(a: Assumptions): number {
  if (a.tuitionScenario === 1) return a.tuitionResident;
  if (a.tuitionScenario === 2) return a.tuitionNonResident;
  return 0;
}

/** Propina mensalizada — só nos anos em que o mestrado está a decorrer. */
export function mastersFor(a: Assumptions, year: number): number {
  const inCourse =
    year >= a.masterStartYear && year < a.masterStartYear + a.masterYears;
  if (!inCourse || a.masterYears <= 0) return 0;
  return tuitionCost(a) / a.masterYears / 12;
}

/** Eventos do plano nesse mês, já discriminados (positivo entra, negativo sai). */
export function planEventsFor(a: Assumptions, month: number): MonthLine[] {
  const lines: MonthLine[] = [];
  if (month === 1) {
    lines.push({ label: "Pendentes de julho", amount: -a.pendingOutflow });
    lines.push({ label: "Graduation trip", amount: -a.graduationCost });
  }
  if (month === a.tripPaymentMonth) {
    lines.push({ label: "Passagens · Brasil", amount: -a.tripCost });
  }
  if (month === a.octoberOutflowMonth) {
    lines.push({ label: "Saída de outubro", amount: -a.octoberOutflow });
  }
  if (month === a.freelanceMonth) {
    lines.push({ label: "Freela pontual", amount: a.freelanceOneOff });
  }
  const advance = moveAdvanceFor(a, month);
  if (advance > 0) {
    lines.push({
      label: `Fiança da mudança (${a.moveAdvanceMonths} ${a.moveAdvanceMonths === 1 ? "mês" : "meses"})`,
      amount: -advance,
    });
  }
  if (a.moveMonth > 0 && month === a.moveMonth && a.moveSetupCost > 0) {
    lines.push({ label: "Mobília e instalação", amount: -a.moveSetupCost });
  }
  return lines.filter(line => line.amount !== 0);
}

/** Eventos pontuais líquidos do mês (positivo = entra, negativo = sai). */
export function eventsFor(a: Assumptions, month: number): number {
  return planEventsFor(a, month).reduce(
    (total, line) => total + line.amount,
    0
  );
}

/**
 * Motor do plano: 66 meses contínuos a partir de Julho/2026.
 *
 * O saldo em conta não rende juros — é liquidez, propositadamente. O BTC sai da
 * conta e é acumulado a valor de aporte (sem valorização projetada), então
 * património = saldo + BTC investido.
 *
 * `overrides` são as correções mês a mês: renda ou custos reais, lançamentos
 * manuais, pular o aporte em BTC, ou fixar o saldo do extrato. Um saldo fixado
 * reconcilia a partir dali — a diferença não se arrasta como erro.
 */
export function runCashflow(
  a: Assumptions,
  overrides: Overrides = {}
): CashflowResult {
  const months: MonthRow[] = [];
  let balance = a.startingBalance;
  let btcInvested = 0;

  for (let month = 1; month <= PLAN_HORIZON_MONTHS; month++) {
    const year = yearOf(month, PLAN_START_YEAR, PLAN_START_MONTH);
    const override: MonthOverride = overrides[month] ?? {};
    const entries: MonthEntry[] = override.entries ?? [];

    const baseIncome = salaryFor(a, year);
    const baseFixedCosts = fixedCostsFor(a, year, month);

    const income = override.income ?? baseIncome;
    const fixedCosts = -(override.fixedCosts ?? baseFixedCosts);
    const planEvents = planEventsFor(a, month);
    const manualLines: MonthLine[] = entries.map(entry => ({
      label: entry.label || "Lançamento",
      amount: entry.amount,
      manual: true,
      entryId: entry.id,
    }));
    const events = [...planEvents, ...manualLines].reduce(
      (sum, line) => sum + line.amount,
      0
    );
    const masters = -mastersFor(a, year);
    const bitcoin =
      month >= a.btcStartMonth && !override.skipBitcoin ? -a.btcMonthly : 0;

    const savings = income + fixedCosts + events + masters + bitcoin;
    const projectedBalance = balance + savings;
    const reconciled = override.balance !== undefined;
    balance = reconciled ? (override.balance as number) : projectedBalance;
    btcInvested += -bitcoin;

    const lines: MonthLine[] = [
      { label: "Renda", amount: income },
      { label: "Custos fixos", amount: fixedCosts },
      ...planEvents,
      ...manualLines,
    ];
    if (masters !== 0) lines.push({ label: "Mestrado", amount: masters });
    if (bitcoin !== 0) lines.push({ label: "Bitcoin DCA", amount: bitcoin });

    months.push({
      month,
      label: labelOf(month, PLAN_START_YEAR, PLAN_START_MONTH),
      year,
      income,
      fixedCosts,
      events,
      masters,
      bitcoin,
      savings,
      balance,
      btcInvested,
      netWorth: balance + btcInvested,
      baseIncome,
      baseFixedCosts,
      lines,
      entries,
      hasOverride: hasAnyOverride(override),
      reconciled,
      reconciliationDelta: reconciled ? balance - projectedBalance : 0,
    });
  }

  const lowestBalance = months.reduce(
    (min, m) => (m.balance < min.balance ? m : min),
    months[0]
  );
  const last = months[months.length - 1];

  return {
    months,
    years: summarizeYears(months),
    lowestBalance,
    firstNegativeMonth: months.find(m => m.balance < 0) ?? null,
    finalBalance: last.balance,
    finalNetWorth: last.netWorth,
    totalSaved: months.reduce((sum, m) => sum + m.savings, 0),
    incomeAtRaiseYear: averageIncomeInYear(months, a.postMasterRaiseYear),
  };
}

/** Agrupa a projeção mensal por ano civil (2026 tem apenas Jul–Dez). */
export function summarizeYears(months: MonthRow[]): YearRow[] {
  const byYear = new Map<number, MonthRow[]>();
  for (const m of months) {
    const bucket = byYear.get(m.year);
    if (bucket) bucket.push(m);
    else byYear.set(m.year, [m]);
  }

  return Array.from(byYear.entries())
    .sort(([a], [b]) => a - b)
    .map(([year, rows]) => {
      const last = rows[rows.length - 1];
      const income = sum(rows, m => m.income);
      return {
        year,
        monthCount: rows.length,
        hasOverride: rows.some(m => m.hasOverride),
        income,
        fixedCosts: sum(rows, m => m.fixedCosts),
        events: sum(rows, m => m.events),
        masters: sum(rows, m => m.masters),
        bitcoin: sum(rows, m => m.bitcoin),
        savings: sum(rows, m => m.savings),
        endBalance: last.balance,
        btcInvested: last.btcInvested,
        netWorth: last.netWorth,
        averageMonthlyIncome: income / rows.length,
      };
    });
}

/** Renda mensal média de um ano civil; 0 se o ano não está no horizonte. */
export function averageIncomeInYear(months: MonthRow[], year: number): number {
  const rows = months.filter(m => m.year === year);
  if (rows.length === 0) return 0;
  return sum(rows, m => m.income) / rows.length;
}

function sum<T>(items: T[], pick: (item: T) => number): number {
  return items.reduce((total, item) => total + pick(item), 0);
}
