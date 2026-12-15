import type { BrLoanOffer } from "./brLoan.js";
import { runCashflow } from "./engine.js";
import {
  actualsAsOverrides,
  applyStrategies,
  buildLoan,
  mergeOverrides,
} from "./strategies.js";
import type { Assumptions } from "./types.js";

/**
 * A superfície de decisão: aluguel × empréstimo → saldo mínimo.
 *
 * É a única leitura deste plano que é genuinamente tridimensional. Duas
 * entradas independentes — quanto custa o piso, quanto se pede emprestado —
 * produzem uma saída, o ponto mais apertado dos 66 meses. Um gráfico de linhas
 * mostraria uma fatia de cada vez; a superfície mostra a inclinação, que é o
 * que responde à pergunta que interessa: qual das duas variáveis dói mais.
 *
 * O plano z = 0 é a fronteira da viabilidade. Onde a superfície o atravessa
 * está o empréstimo mínimo para cada nível de aluguel.
 */

export interface SurfacePoint {
  rent: number;
  loan: number;
  /** Saldo mínimo nos 66 meses. Negativo significa que o plano fura. */
  lowestBalance: number;
  finalNetWorth: number;
  /** Prestação mensal do empréstimo deste ponto. */
  instalment: number;
}

export interface SurfaceAxis {
  values: number[];
  min: number;
  max: number;
}

export interface Surface {
  rents: SurfaceAxis;
  loans: SurfaceAxis;
  /** Indexado por `[índice do aluguel][índice do empréstimo]`. */
  grid: SurfacePoint[][];
  lowest: number;
  highest: number;
  /**
   * Empréstimo mínimo viável para cada aluguel, ou `null` quando nem o teto da
   * grelha chega. É a linha onde a superfície corta o plano z = 0.
   */
  breakEven: { rent: number; loan: number | null }[];
}

export interface SurfaceOptions {
  rents?: number[];
  loans?: number[];
  balances?: Record<number, number>;
  /** Alavancas ligadas, aplicadas a todos os pontos. */
  strategies?: string[];
  /** A proposta em moeda estrangeira. Omitida, usa a da semente. */
  brOffer?: BrLoanOffer;
}

function axisFrom(from: number, to: number, step: number): number[] {
  const values: number[] = [];
  for (let value = from; value <= to; value += step) values.push(value);
  return values;
}

/** The market band for rent, plus the step below it. */
export const DEFAULT_RENTS = axisFrom(400, 1200, 50);
export const DEFAULT_LOANS = axisFrom(0, 15000, 1000);

export function buildSurface(
  base: Assumptions,
  options: SurfaceOptions = {}
): Surface {
  const rents = options.rents ?? DEFAULT_RENTS;
  const loans = options.loans ?? DEFAULT_LOANS;
  const actuals = actualsAsOverrides(options.balances);
  const applied = applyStrategies(
    base,
    options.strategies ?? [],
    options.brOffer
  );

  let lowest = Number.POSITIVE_INFINITY;
  let highest = Number.NEGATIVE_INFINITY;

  const grid = rents.map(rent => {
    const assumptions: Assumptions = {
      ...applied.assumptions,
      newRent: rent,
      // Sem mês de mudança não há aluguel novo, e a linha seria plana.
      moveMonth: applied.assumptions.moveMonth || 7,
    };

    return loans.map(loan => {
      // O empréstimo entra no mês da saída: é o aperto que ele existe para cobrir.
      const plan = buildLoan(assumptions, loan, assumptions.octoberOutflowMonth);
      const cashflow = runCashflow(
        assumptions,
        mergeOverrides(actuals, applied.overrides, plan.overrides)
      );
      const point: SurfacePoint = {
        rent,
        loan,
        lowestBalance: cashflow.lowestBalance.balance,
        finalNetWorth: cashflow.finalNetWorth,
        instalment: plan.instalment,
      };

      if (point.lowestBalance < lowest) lowest = point.lowestBalance;
      if (point.lowestBalance > highest) highest = point.lowestBalance;
      return point;
    });
  });

  const breakEven = grid.map((row, index) => ({
    rent: rents[index],
    loan: row.find(point => point.lowestBalance >= 0)?.loan ?? null,
  }));

  return {
    rents: { values: rents, min: rents[0], max: rents[rents.length - 1] },
    loans: { values: loans, min: loans[0], max: loans[loans.length - 1] },
    grid,
    lowest,
    highest,
    breakEven,
  };
}
