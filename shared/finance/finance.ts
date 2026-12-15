/** Funções financeiras básicas, equivalentes às do Excel usado no plano. */

/** Converte taxa anual efetiva em taxa mensal equivalente: (1+i)^(1/12)-1. */
export function annualToMonthly(annualRate: number): number {
  return Math.pow(1 + annualRate, 1 / 12) - 1;
}

/**
 * Prestação constante de um empréstimo (PMT do Excel, sinal positivo).
 * `rate` é a taxa por período.
 */
export function pmt(rate: number, periods: number, principal: number): number {
  if (periods <= 0) return 0;
  if (rate === 0) return principal / periods;
  return (principal * rate) / (1 - Math.pow(1 + rate, -periods));
}

/**
 * Taxa por período embutida numa prestação — o que o Excel faz com RATE.
 *
 * Serve para auditar propostas: se a parcela anunciada não bate com a taxa
 * anunciada, a diferença são encargos que não foram ditos (IOF, tarifa de
 * cadastro, seguro embutido). Resolvido por bisseção, que é estável onde o
 * método de Newton oscila.
 */
export function impliedMonthlyRate(
  principal: number,
  instalment: number,
  periods: number
): number {
  if (principal <= 0 || periods <= 0) return 0;
  // Sem juros, ou a parcela nem cobre o capital: não há taxa a extrair.
  if (instalment * periods <= principal) return 0;

  let low = 0;
  let high = 1;
  for (let i = 0; i < 200; i++) {
    const mid = (low + high) / 2;
    if (pmt(mid, periods, principal) > instalment) high = mid;
    else low = mid;
  }
  return (low + high) / 2;
}

/** Saldo devedor restante após `paid` prestações. */
export function remainingBalance(
  rate: number,
  periods: number,
  principal: number,
  paid: number
): number {
  if (rate === 0) return principal * (1 - paid / periods);
  const installment = pmt(rate, periods, principal);
  return (
    principal * Math.pow(1 + rate, paid) -
    installment * ((Math.pow(1 + rate, paid) - 1) / rate)
  );
}

/**
 * Juros acumulados entre as prestações `start` e `end` (inclusive), como o
 * CUMIPMT do Excel — devolvido positivo.
 */
export function cumulativeInterest(
  rate: number,
  periods: number,
  principal: number,
  start: number,
  end: number
): number {
  const installment = pmt(rate, periods, principal);
  let interest = 0;
  let balance = remainingBalance(rate, periods, principal, start - 1);
  for (let period = start; period <= end; period++) {
    const periodInterest = balance * rate;
    interest += periodInterest;
    balance -= installment - periodInterest;
  }
  return interest;
}

const MONTH_NAMES = [
  "Jan",
  "Fev",
  "Mar",
  "Abr",
  "Mai",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Out",
  "Nov",
  "Dez",
];

/** Ano civil do mês `month` (1-indexado) da projeção. */
export function yearOf(
  month: number,
  startYear: number,
  startMonth: number
): number {
  return startYear + Math.floor((startMonth - 1 + month - 1) / 12);
}

/** Rótulo do mês, ex.: "Out 2026". */
export function labelOf(
  month: number,
  startYear: number,
  startMonth: number
): string {
  const zeroBased = startMonth - 1 + month - 1;
  const year = startYear + Math.floor(zeroBased / 12);
  return `${MONTH_NAMES[zeroBased % 12]} ${year}`;
}
