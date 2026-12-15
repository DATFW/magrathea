import type { Assumptions } from "./types.js";

/**
 * The plan's **seed**: what the UI shows to someone opening the app with
 * nothing stored yet.
 *
 * **It is a placeholder, not a plan.** Every amount is zero and every life
 * event is off: no house move, no travel, no loan, no deferred outflow, no
 * tuition. The only visible figure is `startingBalance`, set to an
 * unmistakable marker so nobody reads it as a measurement.
 *
 * It was a plausible fictional plan before this, and that was the wrong answer.
 * A plausible seed invites the reader to treat it as somebody's and leaves the
 * question of whose it is open; a repository with more than one person in it
 * cannot afford that question. The rule and the inventory behind it are in
 * [`docs/atlas/dados-pessoais.md`](../../docs/atlas/dados-pessoais.md).
 *
 * What it costs, stated plainly: an empty seed demonstrates nothing. The
 * reconciler has no gap to absorb, the scenario ordering has nothing to order,
 * and the shadow has nothing to say until a user enters their own figures. That
 * demonstration belongs in [`fixtures.ts`](fixtures.ts), which is where a
 * constructed scenario was always supposed to live.
 *
 * Rates, month indices and years are kept at sane values. They describe a
 * market or a calendar rather than a person, and the engine needs them to
 * compute at all.
 *
 * **No test reads this file.** If changing the seed breaks the suite, that is a
 * defect in the suite, not in the seed.
 */
export const DEFAULT_ASSUMPTIONS: Assumptions = {
  startingBalance: 9999999,
  /** Already committed, not yet debited. */
  pendingOutflow: 0,

  salary2026: 0,
  salary2027: 0,
  freelanceOneOff: 0,
  freelanceMonth: 0,
  incomeGrowth: 0.03,
  postMasterRaise: 0.2,
  postMasterRaiseYear: 2030,

  rent2026: 0,
  rentGrowth: 0.03,
  /** Zero means no house move is planned. */
  moveMonth: 0,
  moveAdvanceMonths: 1,
  newRent: 0,
  moveSetupCost: 0,
  variableCosts: 0,
  costGrowth: 0.03,

  graduationCost: 0,
  tripCost: 0,
  tripPaymentMonth: 0,
  /**
   * The large deferred outflow. This is what makes the plan break, and it is
   * the number to move first when exploring what the engine does with a plan
   * that does not survive contact with a calendar.
   */
  octoberOutflow: 0,
  octoberOutflowMonth: 0,

  btcMonthly: 0,
  btcStartMonth: 6,

  tuitionScenario: 1,
  tuitionResident: 0,
  tuitionNonResident: 0,
  masterStartYear: 2028,
  masterYears: 2,

  // Market parameters rather than personal facts: they describe a mortgage
  // market, not a person, and are the defaults a user is expected to adjust.
  maxInstallmentRatio: 0.33,
  mortgageRate: 0.03,
  mortgageYears: 30,
  itpRate: 0.05,
  purchaseCostsRate: 0.02,
  cushionMonths: 6,

  communityMonthly: 0,
  ibiAnnual: 0,
  homeInsuranceAnnual: 0,
  maintenanceRate: 0.01,
  appreciationRate: 0.03,
  sellingCostRate: 0.05,

  loanAmount: 0,
  loanMonths: 24,
  loanRateES: 0.12,
  loanRateBRMonthly: 0.08,
  fxToday: 6.0,
  fxFuture: 6.5,
};

/** Salary scenarios from 2027 onwards. */
export const SALARY_SCENARIOS = [
  { key: "conservador", label: "Conservative", salary: 2000 },
  { key: "base", label: "Base", salary: 2300 },
  { key: "otimista", label: "Optimistic", salary: 2600 },
] as const;

export type SalaryScenarioKey = (typeof SALARY_SCENARIOS)[number]["key"];

/** The price range of properties under consideration. */
export const HOUSE_PRICES = [
  180000, 200000, 220000, 240000, 260000, 280000, 300000,
];

/** The two candidates the purchase decision comes down to. */
export const COMPARISON_PRICES: [number, number] = [200000, 220000];

export const TUITION_LABELS: Record<number, string> = {
  1: "Resident",
  2: "Non-resident",
  3: "Employer pays",
};

/**
 * The plan's narrative, month by month. The engine does not read this — it is
 * what the ledger shows beside the numbers, so that a month with a large
 * movement says why.
 */
/**
 * The plan's milestones. Empty, because the seed has no events: a timeline is
 * written from what is in the plan, and this one is a placeholder.
 */
export const TIMELINE: {
  when: string;
  what: string;
  tone: "ok" | "warn" | "danger";
}[] = [];

export const PURCHASE_RISKS = [
  "Emptying the account on the deposit. The savings target already includes a six-month cushion.",
  "Undeclared freelance income — with no self-employment history, borrowing capacity drops by roughly 20%.",
  "Applying for a mortgage straight after finishing a degree. Lenders want 6–12 months of payslips at the new salary.",
  "€200,000 plus €20,000 of works usually beats €220,000 move-in ready — the works pay neither transfer tax nor 30 years of interest.",
];

/**
 * Notes on the loan decision. Empty: what was here was one person's reasoning
 * about one offer they had been given.
 */
export const LOAN_NOTES: string[] = [];

export interface MasterOption {
  name: string;
  program: string;
  duration: string;
  language: string;
  resident: string;
  nonResident: string;
  phd: string;
  workCompatibility: string;
  alignment: string;
}

/**
 * Two programmes being compared. Generic on purpose: a seed that names real
 * institutions alongside invented fees would be making claims about them.
 */
export const MASTER_OPTIONS: MasterOption[] = [
  {
    name: "Option A",
    program: "Automation and Robotics",
    duration: "2 years (120 ECTS)",
    language: "English",
    resident: "≈ €2,800 total",
    nonResident: "≈ €7,000 (1.5× per credit)",
    phd: "Yes — research oriented",
    workCompatibility: "Moderate — load spread over two years",
    alignment: "Robotics is a change of field",
  },
  {
    name: "Option B",
    program: "Computer Vision",
    duration: "1 year (60 ECTS)",
    language: "English",
    resident: "≈ €1,200",
    nonResident: "≈ €4,500",
    phd: "Yes",
    workCompatibility: "Hard — intensive over one year",
    alignment: "A natural extension of the current field",
  },
];

export const MASTER_TRAPS = [
  "A programme marketed as a “professional master's” is often not an official degree, and does not grant access to a doctorate. Check which register it is on before comparing prices.",
  "An official degree from the same institution can cost a third of the professional one, with the same contact hours.",
  "If an employer pays: read the retention clause. Many require two years of service, which collides with leaving for a doctorate.",
];

/**
 * Balances already known from the statement, by month of the plan. Not a
 * projection — this is what happened, and the engine reconciles forward from
 * here so a forecasting error does not drag onwards.
 *
 * Month 3 came in below projection: the travel cost more than planned. Keeping
 * one such month in the seed is what makes the reconciler visible in a fresh
 * install; with no known balances it has nothing to do.
 */
/**
 * Known statement balances, by month. Empty: a placeholder plan has no account
 * behind it, and a balance read off an account is the most personal fact the
 * app handles.
 */
export const ACTUAL_BALANCES: Record<number, number> = {};

/**
 * A foreign-currency loan offer, **empty**.
 *
 * The shape stays because `analyzeBrLoan` and `brBreakEvenFx` take an offer as
 * a default parameter, and the engine has to compile without one being entered.
 * The numbers are gone: an offer is something a person received, with a rate a
 * lender quoted them, and that is a fact about them and about the lender.
 *
 * The property the engine exists to expose — **the advertised rate is not the
 * real rate**, because the instalment implies a higher one and the gap is
 * undeclared charges — is pinned down by `PROPOSTA_BR` in
 * [`fixtures.ts`](fixtures.ts), where a constructed offer belongs.
 */
export const BR_LOAN_OFFER = {
  label: "",
  principalBrl: 0,
  instalmentBrl: 0,
  months: 0,
  /** What was advertised, per month. */
  statedMonthlyRate: 0,
};
