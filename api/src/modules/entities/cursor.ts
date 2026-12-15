/**
 * Cursor de paginação por chave para a listagem de entidades.
 *
 * `created_at` sozinho não serve: dois registos no mesmo instante — e um
 * `INSERT` em lote dá-os — fariam uma página repetir ou saltar linhas. O par
 * `(created_at, id)` é uma ordem total, e é também o índice que existe para a
 * sustentar.
 *
 * O cursor é opaco de propósito: um `?offset=` convida a aritmética do lado do
 * cliente, e um offset numa lista que cresce pela frente devolve a página
 * errada em silêncio.
 *
 * Módulo puro — sem base de dados e sem Express, por isso os seus testes
 * correm no `pnpm test`.
 */

export interface EntityCursor {
  createdAt: Date;
  id: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function encodeCursor(row: EntityCursor): string {
  const raw = `${row.createdAt.toISOString()}|${row.id}`;
  return Buffer.from(raw, "utf8").toString("base64url");
}

/**
 * Descodifica, ou devolve `null`.
 *
 * `null` e não um cursor vazio: tratar um cursor ilegível como «começa do
 * princípio» serviria a página errada sem ninguém saber. O chamador transforma
 * este `null` num 400.
 */
export function decodeCursor(raw: string): EntityCursor | null {
  let decoded: string;
  try {
    decoded = Buffer.from(raw, "base64url").toString("utf8");
  } catch {
    return null;
  }

  const parts = decoded.split("|");
  if (parts.length !== 2) return null;

  const [instant, id] = parts;
  if (!UUID.test(id)) return null;

  const createdAt = new Date(instant);
  if (Number.isNaN(createdAt.getTime())) return null;
  // `new Date` aceita muito mais do que ISO 8601 — «2026» ou «Dec 1 2026»
  // passariam e dariam uma fronteira de página que não corresponde a linha
  // nenhuma. A ida e volta é o que prova que o texto era mesmo um instante.
  if (createdAt.toISOString() !== instant) return null;

  return { createdAt, id };
}
