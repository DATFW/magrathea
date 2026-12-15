import { and, eq, gt } from "drizzle-orm";
import type { Database } from "../../db/client.js";
import { sessions, users, type SessionRow, type UserRow } from "../../db/schema.js";

/** Nome da constraint de unicidade do email, para mapear o 409 pelo nome. */
export const EMAIL_UNIQUE_CONSTRAINT = "users_email_unique";

export async function insertUser(
  db: Database,
  values: { email: string; passwordHash: string; name?: string }
): Promise<UserRow> {
  const [row] = await db
    .insert(users)
    .values({
      email: values.email,
      passwordHash: values.passwordHash,
      name: values.name ?? null,
    })
    .returning();
  if (!row) throw new Error("insert into users returned no row");
  return row;
}

export async function findUserByEmail(
  db: Database,
  email: string
): Promise<UserRow | null> {
  const [row] = await db.select().from(users).where(eq(users.email, email));
  return row ?? null;
}

export async function insertSession(
  db: Database,
  values: { userId: string; tokenHash: string; expiresAt: Date }
): Promise<SessionRow> {
  const [row] = await db.insert(sessions).values(values).returning();
  if (!row) throw new Error("insert into sessions returned no row");
  return row;
}

export interface SessionWithUser {
  session: SessionRow;
  user: UserRow;
}

/**
 * Procura a sessão pelo resumo do token, já filtrada pela validade.
 *
 * A expiração entra no predicado em vez de ser verificada depois: uma sessão
 * expirada não deve sequer ser lida como existente, e assim não há caminho em
 * que alguém se esqueça de a comparar com o relógio.
 */
export async function findLiveSession(
  db: Database,
  tokenHash: string,
  now: Date = new Date()
): Promise<SessionWithUser | null> {
  const [row] = await db
    .select({ session: sessions, user: users })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, now)));
  return row ?? null;
}

export async function touchSession(
  db: Database,
  sessionId: string,
  at: Date = new Date()
): Promise<void> {
  await db
    .update(sessions)
    .set({ lastUsedAt: at })
    .where(eq(sessions.id, sessionId));
}

export async function deleteSession(
  db: Database,
  sessionId: string
): Promise<void> {
  await db.delete(sessions).where(eq(sessions.id, sessionId));
}
