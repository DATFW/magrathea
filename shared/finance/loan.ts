import { annualToMonthly, pmt } from "./finance.js";
import type { Assumptions, LoanComparison } from "./types.js";

/**
 * Compara pedir o mesmo empréstimo na Espanha (TAE anual) ou no Brasil (taxa ao
 * mês, convertida pelo câmbio futuro estimado).
 *
 * O teste de stress cambial responde à objeção clássica: de quanto teria de ser
 * a desvalorização do real para o empréstimo brasileiro empatar.
 */
export function compareLoans(a: Assumptions): LoanComparison {
  const esRate = annualToMonthly(a.loanRateES);
  const esInstallment = pmt(esRate, a.loanMonths, a.loanAmount);
  const esTotal = esInstallment * a.loanMonths;

  const brPrincipal = a.loanAmount * a.fxToday;
  const brInstallment = pmt(a.loanRateBRMonthly, a.loanMonths, brPrincipal);
  const brTotalBrl = brInstallment * a.loanMonths;
  const brTotalEur = brTotalBrl / a.fxFuture;

  // Câmbio em que o total pago no Brasil, convertido, iguala o total espanhol.
  const breakEvenFx =
    esTotal > 0 ? brTotalBrl / esTotal : Number.POSITIVE_INFINITY;

  return {
    es: {
      principal: a.loanAmount,
      monthlyRate: esRate,
      installment: esInstallment,
      totalPaid: esTotal,
      totalPaidEur: esTotal,
      interestEur: esTotal - a.loanAmount,
      interestRatio: (esTotal - a.loanAmount) / a.loanAmount,
    },
    br: {
      principalBrl: brPrincipal,
      monthlyRate: a.loanRateBRMonthly,
      installmentBrl: brInstallment,
      totalPaidBrl: brTotalBrl,
      totalPaidEur: brTotalEur,
      interestEur: brTotalEur - a.loanAmount,
      interestRatio: (brTotalEur - a.loanAmount) / a.loanAmount,
    },
    breakEvenFx,
    requiredDevaluation: breakEvenFx / a.fxToday - 1,
  };
}
