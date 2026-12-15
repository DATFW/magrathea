import { DEFAULT_ASSUMPTIONS } from "./defaults.js";
import { runCashflow } from "./engine.js";
import {
  actualsAsOverrides,
  applyStrategies,
  mergeOverrides,
} from "./strategies.js";
import type {
  Assumptions,
  CashflowResult,
  Overrides,
} from "./types.js";

/**
 * O plano tal como está guardado: o que a pessoa escreveu, e mais nada.
 *
 * São exactamente as três chaves que o `PlanContext` persiste. Vive aqui, e
 * não lá, porque deixou de haver um só leitor: a sombra anda no mundo, fora do
 * React, e precisa do mesmo plano sem montar a aplicação inteira à volta dele.
 */
export interface PlanoGuardado {
  assumptions: Assumptions;
  overrides: Overrides;
  strategies: string[];
}

/** O plano depois de passar pelo motor. */
export interface PlanoCorrido {
  /** Os pressupostos **com as alavancas aplicadas** — o que se simula. */
  effectiveAssumptions: Assumptions;
  /** Saldos reais, lançamentos das alavancas e ajustes da pessoa, fundidos. */
  effectiveOverrides: Overrides;
  cashflow: CashflowResult;
  /** As alavancas ligadas, tal como vieram. */
  strategies: string[];
}

/**
 * Corre o plano guardado.
 *
 * A ordem não é negociável e é por isso que está num sítio só: as alavancas
 * primeiro, porque mudam os pressupostos e acrescentam lançamentos; depois os
 * saldos reais do extrato como base; e por fim os ajustes da pessoa, que
 * ganham, para ela poder testar hipóteses sobre o que já aconteceu.
 *
 * Quem duplicasse estas quatro linhas teria dois planos a divergir na primeira
 * correcção feita só num deles — e a sombra a citar números que a aplicação
 * não mostra é pior do que uma sombra calada.
 */
export function correrPlano(guardado: PlanoGuardado): PlanoCorrido {
  const alavancas = applyStrategies(
    guardado.assumptions,
    guardado.strategies
  );
  const effectiveOverrides = mergeOverrides(
    actualsAsOverrides(),
    alavancas.overrides,
    guardado.overrides
  );
  return {
    effectiveAssumptions: alavancas.assumptions,
    effectiveOverrides,
    cashflow: runCashflow(alavancas.assumptions, effectiveOverrides),
    strategies: guardado.strategies,
  };
}

/** O plano por omissão, sem ajustes nem alavancas. */
export const PLANO_VAZIO: PlanoGuardado = {
  assumptions: DEFAULT_ASSUMPTIONS,
  overrides: {},
  strategies: [],
};
