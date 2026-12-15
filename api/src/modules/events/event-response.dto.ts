import type { PlanEventRow } from "../../db/schema.js";

/**
 * Projeção pública de um evento.
 *
 * `userId` não entra: quem chama só consegue ver os seus próprios eventos, por
 * isso o campo não transporta informação e expõe o identificador.
 */
export interface EventResponseDto {
  id: string;
  seq: number;
  type: string;
  occurredAt: string;
  recordedAt: string;
  payload: unknown;
}

export interface EventListResponseDto {
  items: EventResponseDto[];
  /** `seq` do último item, ou `null` quando a página esgotou o registo. */
  nextCursor: number | null;
}

export function toEventResponse(row: PlanEventRow): EventResponseDto {
  return {
    id: row.id,
    seq: Number(row.seq),
    type: row.type,
    occurredAt: row.occurredAt.toISOString(),
    recordedAt: row.recordedAt.toISOString(),
    payload: row.payload,
  };
}

export function toEventListResponse(
  rows: PlanEventRow[],
  limit: number
): EventListResponseDto {
  const items = rows.map(toEventResponse);
  // Só há cursor quando a página veio cheia: uma página curta já é o fim.
  const nextCursor =
    items.length === limit && items.length > 0
      ? items[items.length - 1].seq
      : null;
  return { items, nextCursor };
}
