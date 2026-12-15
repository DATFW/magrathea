/**
 * Modelo de domínio do plano financeiro · Julho/2026 → Dezembro/2031 (66 meses).
 *
 * Convenções:
 * - Valores monetários em EUR, salvo onde o campo indica BRL.
 * - Taxas anuais em decimal (0.03 = 3% a.a.).
 * - `month` é 1-indexado: mês 1 = Julho/2026, mês 66 = Dezembro/2031.
 */

export const PLAN_START_YEAR = 2026;
/** Julho. */
export const PLAN_START_MONTH = 7;
export const PLAN_HORIZON_MONTHS = 66;

/** 1 = residente, 2 = não-residente, 3 = a empresa paga. */
export type TuitionScenario = 1 | 2 | 3;

export interface Assumptions {
  // Ponto de partida
  /** Saldo bruto em conta hoje. */
  startingBalance: number;
  /** Compromissos já assumidos que saem no primeiro mês. */
  pendingOutflow: number;

  // Renda
  salary2026: number;
  salary2027: number;
  /** Entrada única (não recorrente). */
  freelanceOneOff: number;
  freelanceMonth: number;
  /** Reajuste anual da renda, aplicado a partir de 2028. */
  incomeGrowth: number;
  /** Salto salarial após o 2º mestrado. */
  postMasterRaise: number;
  postMasterRaiseYear: number;

  // Custos fixos
  rent2026: number;
  rentGrowth: number;
  /**
   * Mês da mudança de casa (1 = Jul/2026); 0 = sem mudança planeada.
   * A partir dele o aluguel passa a ser `newRent`.
   */
  moveMonth: number;
  /** Meses de aluguel pagos adiantados na assinatura (fiança + garantia + 1º mês). */
  moveAdvanceMonths: number;
  /** Aluguel do novo sítio, a preços de 2026. */
  newRent: number;
  /** Mobília e instalação pagas no mês da mudança (cama, armário, mudança). */
  moveSetupCost: number;
  variableCosts: number;
  costGrowth: number;

  // Eventos de 2026
  graduationCost: number;
  tripCost: number;
  /** Mês do pagamento da viagem (1 = jul/2026). */
  tripPaymentMonth: number;
  octoberOutflow: number;
  octoberOutflowMonth: number;

  // Bitcoin DCA
  btcMonthly: number;
  btcStartMonth: number;

  // 2º mestrado
  tuitionScenario: TuitionScenario;
  tuitionResident: number;
  tuitionNonResident: number;
  masterStartYear: number;
  masterYears: number;

  // Hipoteca
  /** Teto prudente da prestação como fração da renda mensal. */
  maxInstallmentRatio: number;
  mortgageRate: number;
  mortgageYears: number;
  /** ITP Catalunha para jovem <35 anos. */
  itpRate: number;
  /** Notário, registo, gestoria, tasación. */
  purchaseCostsRate: number;
  /** Meses de colchão a manter depois da escritura. */
  cushionMonths: number;

  // Custos de ter casa
  communityMonthly: number;
  ibiAnnual: number;
  homeInsuranceAnnual: number;
  /** Provisão anual de manutenção como % do valor do imóvel. */
  maintenanceRate: number;
  appreciationRate: number;
  /** Imobiliária + mais-valia municipal na venda. */
  sellingCostRate: number;

  // Empréstimo BR vs ES
  loanAmount: number;
  loanMonths: number;
  /** TAE anual na Espanha. */
  loanRateES: number;
  /** Taxa AO MÊS no Brasil. */
  loanRateBRMonthly: number;
  fxToday: number;
  fxFuture: number;
}

/** Entrada ou saída lançada à mão num mês. Positivo entra, negativo sai. */
export interface MonthEntry {
  id: string;
  label: string;
  amount: number;
}

/**
 * Ajustes de um mês específico. O que não for preenchido continua a vir da
 * projeção — um override é uma correção pontual, não um mês paralelo.
 */
export interface MonthOverride {
  /** Renda real recebida, substitui o salário projetado. */
  income?: number;
  /** Custos fixos reais (valor positivo), substitui aluguel + variáveis. */
  fixedCosts?: number;
  /** Não aportar em BTC neste mês. */
  skipBitcoin?: boolean;
  /**
   * Saldo real em conta no fim do mês. Reconcilia a projeção com o extrato:
   * a diferença não se propaga como erro, os meses seguintes partem daqui.
   */
  balance?: number;
  /** Lançamentos manuais deste mês. */
  entries?: MonthEntry[];
}

/** Overrides indexados pelo número do mês (1 = Jul/2026). */
export type Overrides = Record<number, MonthOverride>;

/** Uma linha do detalhe do mês, para explicar de onde vem cada valor. */
export interface MonthLine {
  label: string;
  amount: number;
  /** Lançado à mão (dá para apagar) ou vindo da projeção. */
  manual?: boolean;
  /** Id da entrada manual, quando aplicável. */
  entryId?: string;
}

export interface MonthRow {
  month: number;
  /** Ex.: "Jul 2026". */
  label: string;
  year: number;
  /** Salário do mês (sem entradas pontuais). */
  income: number;
  /** Negativo: aluguel + custos variáveis. */
  fixedCosts: number;
  /** Eventos pontuais líquidos: os do plano mais os lançamentos manuais. */
  events: number;
  /** Negativo: propina mensalizada do 2º mestrado. */
  masters: number;
  /** Negativo: aporte em BTC (sai da conta, vira património). */
  bitcoin: number;
  /** Poupança do mês = soma das colunas acima. */
  savings: number;
  /** Saldo em conta ao fim do mês. */
  balance: number;
  /** Total investido em BTC até o mês (a valor de aporte, não valorizado). */
  btcInvested: number;
  /** Saldo + BTC investido. */
  netWorth: number;

  // — contexto para a UI de edição —
  /** Valor projetado da renda, antes de qualquer override. */
  baseIncome: number;
  /** Custos fixos projetados (positivo), antes de qualquer override. */
  baseFixedCosts: number;
  /** Detalhe do que compõe o mês. */
  lines: MonthLine[];
  /** Lançamentos manuais deste mês. */
  entries: MonthEntry[];
  /** Tem algum ajuste manual. */
  hasOverride: boolean;
  /** O saldo foi fixado à mão (reconciliação com o extrato). */
  reconciled: boolean;
  /** Diferença entre o saldo informado e o projetado, quando reconciliado. */
  reconciliationDelta: number;
}

export interface YearRow {
  year: number;
  /** Nº de meses do ano dentro do horizonte (2026 tem 6). */
  monthCount: number;
  /** Algum mês do ano tem ajuste manual. */
  hasOverride: boolean;
  income: number;
  fixedCosts: number;
  events: number;
  masters: number;
  bitcoin: number;
  savings: number;
  endBalance: number;
  btcInvested: number;
  netWorth: number;
  averageMonthlyIncome: number;
}

export interface CashflowResult {
  months: MonthRow[];
  years: YearRow[];
  /** Mês de menor saldo — o ponto de aperto do plano. */
  lowestBalance: MonthRow;
  /** Primeiro mês com saldo negativo, se houver. */
  firstNegativeMonth: MonthRow | null;
  finalBalance: number;
  finalNetWorth: number;
  totalSaved: number;
  /** Renda mensal média do ano em que ocorre o salto salarial. */
  incomeAtRaiseYear: number;
}

export interface HouseScenario {
  price: number;
  /** Entrada (20%) + ITP + gastos de compra. */
  upfront: number;
  /** Prestação mensal (capital + juros). */
  installment: number;
  /** Prestação + comunidade + IBI + seguro + provisão de manutenção. */
  monthlyCost: number;
  /** Poupança necessária antes de assinar, já com o colchão. */
  savingsNeeded: number;
  /** Mês em que o saldo cobre a poupança necessária; null se não ocorre. */
  reachedMonth: MonthRow | null;
  /** Prestação cabe no limite de % da renda? */
  affordable: boolean;
  /** Juros totais pagos ao longo do prazo. */
  totalInterest: number;
}

export interface RentVsBuyRow {
  year: number;
  rentPaid: number;
  ownershipCost: number;
  appreciation: number;
  transactionCosts: number;
  realCostOfBuying: number;
  buyingWins: boolean;
}

export interface RentVsBuyResult {
  price: number;
  rentAtPurchase: number;
  installment: number;
  monthlyCost: number;
  monthlyDifference: number;
  upfront: number;
  rows: RentVsBuyRow[];
  /** Primeiro ano em que comprar passa a compensar; null se nunca no horizonte. */
  breakEvenYear: number | null;
}

export interface LoanComparison {
  es: {
    principal: number;
    monthlyRate: number;
    installment: number;
    totalPaid: number;
    totalPaidEur: number;
    interestEur: number;
    interestRatio: number;
  };
  br: {
    principalBrl: number;
    monthlyRate: number;
    installmentBrl: number;
    totalPaidBrl: number;
    totalPaidEur: number;
    interestEur: number;
    interestRatio: number;
  };
  /** Câmbio BRL/EUR que faria o Brasil empatar com a Espanha. */
  breakEvenFx: number;
  /** Desvalorização do real necessária para empatar (decimal). */
  requiredDevaluation: number;
}
