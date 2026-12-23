import type { Database } from "../../db/client.js";
import type { Actor } from "../../middlewares/require-session.js";
import {
  foldPlanEvents,
  type FoldableEvent,
  type IgnoredEvent,
  type PlanState,
} from "../../../../../packages/engines/finance/fold.js";
import { listAllEvents } from "../events/events.repository.js";

/**
 * O estado do plano, derivado do registo.
 *
 * Este módulo lê o repositório do módulo de eventos. Num sentido só, e de
 * propósito: uma projeção lê o registo, e o registo não sabe nada de projeções.
 * O import ao contrário é o que tornaria os dois módulos impossíveis de
 * construir sozinhos.
 *
 * Não há escrita aqui. O cliente acrescenta factos em `POST /events` e lê o
 * estado dobrado — um escritor, um leitor, e nenhum caminho que mude o estado
 * sem deixar um facto atrás.
 */
export interface PlanStateResult {
  state: PlanState;
  ignored: IgnoredEvent[];
  count: number;
  /** `seq` do último evento, ou `null` quando o registo está vazio. */
  lastSeq: number | null;
}

export async function planState(
  db: Database,
  actor: Actor
): Promise<PlanStateResult> {
  const rows = await listAllEvents(db, actor.userId);

  const events: FoldableEvent[] = rows.map(row => ({
    id: row.id,
    seq: Number(row.seq),
    type: row.type,
    payload: row.payload,
  }));

  const { state, ignored } = foldPlanEvents(events);

  return {
    state,
    ignored,
    count: events.length,
    // O `count` é publicado para o momento em que o registo deixa de ser
    // pequeno ser visível, em vez de adivinhado.
    lastSeq: events.length > 0 ? events[events.length - 1].seq : null,
  };
}
