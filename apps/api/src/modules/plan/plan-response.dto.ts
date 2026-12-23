import type { PlanStateResult } from "./plan.service.js";
import type {
  Assumptions,
  Overrides,
} from "../../../../../packages/engines/finance/types.js";

/**
 * Projeção pública do estado do plano.
 *
 * O estado já é JSON puro — números, mapas e listas — por isso o DTO não
 * converte nada. Existe para a forma do envelope ficar num sítio só, e para o
 * `ignored` ser parte do contrato e não um extra que o controlador decide
 * incluir: um evento que o fold não conseguiu aplicar tem de ser visível, ou é
 * uma perda silenciosa.
 */
export interface PlanStateResponseDto {
  state: {
    assumptions: Assumptions;
    overrides: Overrides;
    strategies: string[];
  };
  events: {
    count: number;
    lastSeq: number | null;
  };
  ignored: { seq: number; type: string; reason: string }[];
}

export function toPlanStateResponse(
  result: PlanStateResult
): PlanStateResponseDto {
  return {
    state: {
      assumptions: result.state.assumptions,
      overrides: result.state.overrides,
      strategies: result.state.strategies,
    },
    events: { count: result.count, lastSeq: result.lastSeq },
    ignored: result.ignored,
  };
}
