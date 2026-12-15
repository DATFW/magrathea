import { BR_LOAN_OFFER } from "./defaults.js";

/**
 * The shape of a foreign-currency loan offer. Exported so a caller can hand
 * one in rather than inherit the seed's: a frozen test scenario needs its own,
 * and so will a user whose offer is not the one in `defaults.ts`.
 */
export type BrLoanOffer = typeof BR_LOAN_OFFER;
import { impliedMonthlyRate } from "./finance.js";
import type { Assumptions } from "./types.js";

export interface BrLoanAnalysis {
  principalBrl: number;
  instalmentBrl: number;
  months: number;
  /** A taxa que o vendedor anunciou. */
  statedRate: number;
  /** A taxa que a parcela realmente cobra. */
  impliedRate: number;
  /** Diferença entre a parcela anunciada e a que a taxa anunciada daria. */
  hiddenCostPerMonth: number;
  /** Total dos encargos não declarados, ao longo do prazo. */
  hiddenCostTotal: number;
  impliedAnnualRate: number;
  totalPaidBrl: number;
  interestBrl: number;
  /** Euros que entram na conta hoje. */
  receivedEur: number;
  /** Parcela em euros, ao câmbio informado. */
  instalmentEur: number;
  totalPaidEur: number;
  interestEur: number;
  /** Juros como fração do que foi recebido. */
  interestRatio: number;
}

/**
 * Analisa a proposta brasileira em euros, que é a moeda em que ele ganha.
 *
 * `fx` é o câmbio médio esperado ao longo do pagamento: cada parcela é paga
 * convertendo euros em reais, então um real mais fraco barateia a dívida.
 */
export function analyzeBrLoan(
  a: Assumptions,
  fx: number,
  offer = BR_LOAN_OFFER
): BrLoanAnalysis {
  const impliedRate = impliedMonthlyRate(
    offer.principalBrl,
    offer.instalmentBrl,
    offer.months
  );
  const statedInstalment =
    (offer.principalBrl * offer.statedMonthlyRate) /
    (1 - Math.pow(1 + offer.statedMonthlyRate, -offer.months));

  const totalPaidBrl = offer.instalmentBrl * offer.months;
  const receivedEur = offer.principalBrl / a.fxToday;
  const totalPaidEur = totalPaidBrl / fx;

  return {
    principalBrl: offer.principalBrl,
    instalmentBrl: offer.instalmentBrl,
    months: offer.months,
    statedRate: offer.statedMonthlyRate,
    impliedRate,
    hiddenCostPerMonth: offer.instalmentBrl - statedInstalment,
    hiddenCostTotal: (offer.instalmentBrl - statedInstalment) * offer.months,
    impliedAnnualRate: Math.pow(1 + impliedRate, 12) - 1,
    totalPaidBrl,
    interestBrl: totalPaidBrl - offer.principalBrl,
    receivedEur,
    instalmentEur: offer.instalmentBrl / fx,
    totalPaidEur,
    interestEur: totalPaidEur - receivedEur,
    interestRatio: (totalPaidEur - receivedEur) / receivedEur,
  };
}

/**
 * Câmbio que faria a proposta brasileira custar o mesmo que financiar o mesmo
 * valor na Espanha. Acima dele, o real desvalorizou o suficiente para compensar.
 */
export function brBreakEvenFx(a: Assumptions, offer = BR_LOAN_OFFER): number {
  const esRate = Math.pow(1 + a.loanRateES, 1 / 12) - 1;
  const received = offer.principalBrl / a.fxToday;
  const esTotal =
    ((received * esRate) / (1 - Math.pow(1 + esRate, -offer.months))) *
    offer.months;
  return (offer.instalmentBrl * offer.months) / esTotal;
}
