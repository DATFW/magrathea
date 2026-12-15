import { sql } from "drizzle-orm";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "../../src/db/schema.js";
import { resolveTestDatabaseUrl } from "../../src/db/test-target.js";

export type TestDatabase = NodePgDatabase<typeof schema>;

let pool: Pool | null = null;

/**
 * Liga à instância PostgreSQL descartável do `compose.test.yaml`.
 *
 * O URL passa pela mesma guarda que a migração usa, por isso é impossível um
 * teste apontar à base da aplicação: o porto e o nome são verificados antes de
 * se abrir a ligação.
 */
export function testDatabase(): TestDatabase {
  if (!pool) {
    pool = new Pool({ connectionString: resolveTestDatabaseUrl(), max: 4 });
  }
  return drizzle(pool, { schema });
}

export async function closeTestDatabase(): Promise<void> {
  await pool?.end();
  pool = null;
}

/**
 * Esvazia as tabelas e reinicia as sequências.
 *
 * `RESTART IDENTITY` é necessário porque os testes do cursor afirmam números de
 * sequência; sem isso, passavam ou falhavam dependendo da ordem dos ficheiros.
 * `CASCADE` trata das chaves estrangeiras, e `users` arrasta sessões, eventos,
 * entidades, relações, documentos e pedaços.
 * Só toca em dados desta corrida — a guarda do alvo já o garantiu.
 */
export async function resetDatabase(db: TestDatabase): Promise<void> {
  await db.execute(
    sql`truncate table chunks, documents, plan_events, relations, entities, sessions, users restart identity cascade`
  );
}
