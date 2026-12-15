import type { Database } from "../../db/client.js";
import type { PlanEventRow } from "../../db/schema.js";
import type { Actor } from "../../middlewares/require-session.js";
import {
  appendEvent,
  listEvents as listEventRows,
} from "./events.repository.js";
import type { CreateEventInput, ListEventsQuery } from "./events.schemas.js";

/**
 * Política do registo de eventos.
 *
 * Um evento é imutável: uma correção é um evento novo, nunca um UPDATE. Daí
 * não haver aqui `update` nem `delete` — a ausência é a regra, e é por isso
 * que está escrita.
 */
export async function recordEvent(
  db: Database,
  actor: Actor,
  input: CreateEventInput
): Promise<PlanEventRow> {
  return appendEvent(db, {
    userId: actor.userId,
    type: input.type,
    occurredAt: new Date(input.occurredAt),
    payload: input.payload,
  });
}

export async function getEvents(
  db: Database,
  actor: Actor,
  query: ListEventsQuery
): Promise<PlanEventRow[]> {
  return listEventRows(db, {
    userId: actor.userId,
    limit: query.limit,
    after: query.after,
  });
}
