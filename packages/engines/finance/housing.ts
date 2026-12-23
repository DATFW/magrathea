import { cumulativeInterest, pmt } from "./finance.js";
import { fixedCostsFor } from "./engine.js";
import {
  PLAN_START_YEAR,
  type Assumptions,
  type HouseScenario,
  type MonthRow,
  type RentVsBuyResult,
  type RentVsBuyRow,
} from "./types.js";

/** Fração financiada pelo banco — os bancos espanhóis financiam 80%. */
export const LTV = 0.8;

/** Prestação mensal (capital + juros) para um preço de imóvel. */
export function installmentFor(a: Assumptions, price: number): number {
  return pmt(a.mortgageRate / 12, a.mortgageYears * 12, price * LTV);
}

/** Dinheiro que sai da conta no dia da escritura: entrada + ITP + gastos. */
export function upfrontFor(a: Assumptions, price: number): number {
  return price * (1 - LTV + a.itpRate + a.purchaseCostsRate);
}

/** Custo mensal de ter a casa: prestação + comunidade + IBI + seguro + manutenção. */
export function monthlyOwnershipCost(a: Assumptions, price: number): number {
  return (
    installmentFor(a, price) +
    a.communityMonthly +
    a.ibiAnnual / 12 +
    a.homeInsuranceAnnual / 12 +
    (price * a.maintenanceRate) / 12
  );
}

/**
 * Avalia um preço de imóvel contra o fluxo de caixa projetado.
 *
 * A poupança necessária inclui o colchão pós-compra — sem ele, comprar deixa a
 * conta vazia no primeiro imprevisto.
 */
export function evaluateHouse(
  a: Assumptions,
  months: MonthRow[],
  price: number,
  referenceMonthlyIncome: number
): HouseScenario {
  const installment = installmentFor(a, price);
  const monthlyCost = monthlyOwnershipCost(a, price);
  const upfront = upfrontFor(a, price);
  const savingsNeeded =
    upfront + a.cushionMonths * (monthlyCost + a.variableCosts);

  // Só a partir do início do DCA (Nov/2026) — antes disso o saldo ainda absorve
  // a saída de outubro e não representa capacidade real de compra.
  const reachedMonth =
    months.find(
      m => m.month >= a.btcStartMonth && m.balance >= savingsNeeded
    ) ?? null;

  return {
    price,
    upfront,
    installment,
    monthlyCost,
    savingsNeeded,
    reachedMonth,
    affordable: installment <= referenceMonthlyIncome * a.maxInstallmentRatio,
    totalInterest: installment * a.mortgageYears * 12 - price * LTV,
  };
}

export function evaluateHouses(
  a: Assumptions,
  months: MonthRow[],
  prices: number[],
  referenceMonthlyIncome: number
): HouseScenario[] {
  return prices.map(price =>
    evaluateHouse(a, months, price, referenceMonthlyIncome)
  );
}

/**
 * Alugar vs comprar, ano a ano.
 *
 * A amortização de capital não entra como custo — é poupança forçada. O custo
 * real de comprar é juros + taxas + manutenção + custos de transação, menos a
 * valorização acumulada do imóvel.
 */
export function rentVsBuy(
  a: Assumptions,
  price: number,
  purchaseYear: number,
  horizonYears = 10
): RentVsBuyResult {
  const principal = price * LTV;
  const monthlyRate = a.mortgageRate / 12;
  const totalPeriods = a.mortgageYears * 12;

  const rentAtPurchase =
    a.rent2026 * Math.pow(1 + a.rentGrowth, purchaseYear - PLAN_START_YEAR);
  const installment = installmentFor(a, price);
  const monthlyCost = monthlyOwnershipCost(a, price);
  const annualFixedOwnership =
    a.communityMonthly * 12 +
    a.ibiAnnual +
    a.homeInsuranceAnnual +
    price * a.maintenanceRate;

  const rows: RentVsBuyRow[] = [];
  for (let year = 1; year <= horizonYears; year++) {
    // Soma de uma progressão geométrica: o aluguel também sobe todo ano.
    const rentPaid =
      rentAtPurchase *
      12 *
      ((Math.pow(1 + a.rentGrowth, year) - 1) / a.rentGrowth);
    const ownershipCost =
      cumulativeInterest(monthlyRate, totalPeriods, principal, 1, year * 12) +
      year * annualFixedOwnership;
    const appreciation = price * (Math.pow(1 + a.appreciationRate, year) - 1);
    const transactionCosts =
      price * (a.itpRate + a.purchaseCostsRate) +
      price * Math.pow(1 + a.appreciationRate, year) * a.sellingCostRate;
    const realCostOfBuying = ownershipCost + transactionCosts - appreciation;

    rows.push({
      year,
      rentPaid,
      ownershipCost,
      appreciation,
      transactionCosts,
      realCostOfBuying,
      buyingWins: realCostOfBuying < rentPaid,
    });
  }

  return {
    price,
    rentAtPurchase,
    installment,
    monthlyCost,
    monthlyDifference: monthlyCost - rentAtPurchase,
    upfront: upfrontFor(a, price),
    rows,
    breakEvenYear: rows.find(r => r.buyingWins)?.year ?? null,
  };
}
