import type { Assumptions } from "./types.js";

/**
 * Frozen scenarios for the tests. **No test reads `defaults.ts`.**
 *
 * The original reason: `DEFAULT_ASSUMPTIONS` tracks the reality of whoever uses
 * the app, and changes whenever a new fact arrives - a move scheduled, a
 * deadline renegotiated, a rent agreed. If the engine tests depended on it,
 * every new fact would break the verification without anything in the
 * arithmetic being wrong.
 *
 * The reason that joined it, and closes the door for good: the seed in
 * `defaults.ts` is one real person's plan, and in a shared repository it has to
 * be replaced by a fictional one - see
 * [`docs/atlas/dados-pessoais.md`](../../docs/atlas/dados-pessoais.md). With the
 * tests tied to the seed, swapping it broke the whole suite, and nobody could
 * say whether the engine was still right.
 *
 * So these values are **literal and ownerless**. They are a scenario, not
 * somebody's plan: the decisions behind them are not here, and do not need to
 * be - what gets verified is arithmetic.
 *
 * Changing a number here changes what the engine promises. If a test fails
 * after you touch one, the number moved; the engine did not break.
 */

/**
 * The base scenario. A plan that **breaks**, deliberately: one deeply negative
 * month, a large deferred outflow, and a master's degree halfway through the
 * horizon. A flat plan exercises neither the reconciler nor the scenario
 * ordering.
 */
export const CENARIO_BASE: Assumptions = {
  startingBalance: 6250,
  pendingOutflow: 1120,

  salary2026: 2050,
  salary2027: 2380,
  freelanceOneOff: 640,
  freelanceMonth: 2,
  incomeGrowth: 0.03,
  postMasterRaise: 0.25,
  postMasterRaiseYear: 2030,

  rent2026: 720,
  rentGrowth: 0.04,
  /** Zero means no house move is planned. */
  moveMonth: 0,
  moveAdvanceMonths: 1,
  newRent: 860,
  moveSetupCost: 900,
  variableCosts: 430,
  costGrowth: 0.03,

  graduationCost: 580,
  tripCost: 1150,
  tripPaymentMonth: 2,
  /** The large outflow, in month 7. This is what makes the plan break. */
  octoberOutflow: 11500,
  octoberOutflowMonth: 7,

  btcMonthly: 170,
  btcStartMonth: 5,

  tuitionScenario: 1,
  tuitionResident: 2480,
  tuitionNonResident: 6900,
  masterStartYear: 2028,
  masterYears: 2,

  maxInstallmentRatio: 0.33,
  mortgageRate: 0.03,
  mortgageYears: 30,
  itpRate: 0.05,
  purchaseCostsRate: 0.02,
  cushionMonths: 6,

  communityMonthly: 95,
  ibiAnnual: 620,
  homeInsuranceAnnual: 310,
  maintenanceRate: 0.01,
  appreciationRate: 0.03,
  sellingCostRate: 0.05,

  loanAmount: 4200,
  loanMonths: 24,
  loanRateES: 0.11,
  loanRateBRMonthly: 0.079,
  fxToday: 5.4,
  fxFuture: 5.9,
};

/**
 * The same scenario with the large outflow still in month 4, and no house move.
 *
 * It exists because the decision to defer that outflow was taken **after**
 * several analyses had been run against this state. Each analysis stays pinned
 * to the scenario it was made against; the engine keeps being verified against
 * numbers that do not move.
 */
/**
 * The base scenario with the large outflow still three months ahead.
 *
 * The deferral levers are relative — "defer by one month" — so a scenario whose
 * outflow has already been pushed as far as the levers go has nothing left to
 * defer. These tests were written when the levers set an absolute month, and in
 * that era "defer to January" happened to be exactly what `CENARIO_BASE`
 * already had: the test passed while proving nothing.
 *
 * Four is the month the levers were authored against, so the three deferrals
 * land on five, six and seven — the values the absolute patches used to set.
 * That is what makes these expectations evidence that the move to relative
 * levers changed no arithmetic.
 */
export const CENARIO_SAIDA_POR_NEGOCIAR: Assumptions = {
  ...CENARIO_BASE,
  octoberOutflowMonth: 4,
};

export const PLANO_OUTUBRO: Assumptions = {
  ...CENARIO_BASE,
  octoberOutflowMonth: 4,
  moveMonth: 0,
  moveAdvanceMonths: 3,
  newRent: 700,
  moveSetupCost: 0,
};

/**
 * The scenario from the spreadsheet the engine replaced, where the EUR 440 fare
 * counted only the outbound leg.
 *
 * **It is the only external verification the engine has** - every other test
 * compares the engine against itself. That is why these numbers are never
 * recomputed: recomputing them against the engine would turn the proof into a
 * tautology.
 */
export const PLANILHA: Assumptions = { ...PLANO_OUTUBRO, tripCost: 575 };

/**
 * Known balances, by month of the plan. Not a projection: it is where the
 * reconciler starts from, so a forecasting error does not drag onwards.
 *
 * In month 2 the balance landed EUR 1,710 below what was projected, and in
 * month 5 the monthly saving was far smaller than forecast. These are the two
 * cases the reconciler has to absorb without breaking the rest of the horizon.
 */
export const SALDOS_REAIS: Record<number, number> = {
  2: 4150,
  5: 5020,
};

/** The balances known at the time the `PLANO_OUTUBRO` analysis was made. */
export const REAIS_OUTUBRO: Record<number, number> = { 2: 4150 };

/**
 * A foreign-currency loan offer, carrying the property the engine cares about:
 * **the advertised rate is not the real rate.** 24 instalments of 1,870 against
 * a 20,000 principal imply a rate higher than the 7.45% per month stated, and
 * the gap is undeclared charges.
 *
 * The engine uses the rate the instalment reveals, not the one the seller
 * quotes. That is the behaviour these numbers exist to pin down.
 */
export const PROPOSTA_BR = {
  label: "Proposta em moeda estrangeira · 24 parcelas",
  principalBrl: 18000,
  instalmentBrl: 1690,
  months: 24,
  /** What was advertised, per month. */
  statedMonthlyRate: 0.0735,
};
