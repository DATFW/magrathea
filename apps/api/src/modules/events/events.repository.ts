import { and, asc, eq, gt } from "drizzle-orm";
import type { Database } from "../../db/client.js";
import { planEvents, type PlanEventRow } from "../../db/schema.js";
import { FOLD_EVENT_CAP } from "../../../../../packages/engines/finance/fold.js";

export interface AppendEventParams {
  userId: string;
  type: string;
  occurredAt: Date;
  payload: unknown;
}

export interface ListEventsParams {
  userId: string;
  limit: number;
  after?: number;
}

/**
 * Acesso a `plan_events`.
 *
 * Nenhuma função aqui lê ou escreve sem `userId` no predicado — é o que torna
 * a fatia de autenticação uma substituição de middleware e não uma reescrita
 * de SQL. A base de dados entra por argumento para os testes poderem passar a
 * instância Docker isolada.
 */
export async function appendEvent(
  db: Database,
  params: AppendEventParams
): Promise<PlanEventRow> {
  const [row] = await db
    .insert(planEvents)
    .values({
      userId: params.userId,
      type: params.type,
      occurredAt: params.occurredAt,
      payload: params.payload,
    })
    .returning();

  // O insert devolve sempre uma linha; se não devolvesse, era um erro de
  // driver e não um caso de domínio a tratar com silêncio.
  if (!row) throw new Error("insert into plan_events returned no row");
  return row;
}

export async function listEvents(
  db: Database,
  params: ListEventsParams
): Promise<PlanEventRow[]> {
  const scoped = eq(planEvents.userId, params.userId);

  return db
    .select()
    .from(planEvents)
    .where(
      params.after === undefined
        ? scoped
        : and(scoped, gt(planEvents.seq, params.after))
    )
    .orderBy(asc(planEvents.seq))
    .limit(params.limit);
}

/**
 * Todo o registo do dono, por ordem de gravação.
 *
 * É o único caminho de leitura sem página, porque um fold precisa do registo
 * inteiro — meia história dá um estado que não corresponde a momento nenhum.
 *
 * O tecto é verificado buscando uma linha a mais e rebentando: uma falha
 * ruidosa nomeia o trabalho que falta (o snapshot), enquanto um `limit` calado
 * daria um plano truncado com boa aparência.
 */
export async function listAllEvents(
  db: Database,
  userId: string
): Promise<PlanEventRow[]> {
  const rows = await db
    .select()
    .from(planEvents)
    .where(eq(planEvents.userId, userId))
    .orderBy(asc(planEvents.seq))
    .limit(FOLD_EVENT_CAP + 1);

  if (rows.length > FOLD_EVENT_CAP) {
    throw new Error(
      `plan_events for this owner exceeds FOLD_EVENT_CAP (${FOLD_EVENT_CAP}); the projection needs a snapshot`
    );
  }

  return rows;
}
