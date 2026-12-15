import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema.js";

export type Database = NodePgDatabase<typeof schema>;

let pool: Pool | null = null;
let database: Database | null = null;

/**
 * Pool único por processo, criado na primeira utilização.
 *
 * É preguiçoso de propósito: os testes que não tocam a base de dados — e o
 * arranque em si — não devem abrir ligações nem falhar por falta de
 * `DATABASE_URL`.
 */
export function getDatabase(connectionString?: string): Database {
  if (database) return database;

  const url = connectionString ?? process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not set");
  }

  pool = new Pool({ connectionString: url });
  database = drizzle(pool, { schema });
  return database;
}

/** Fecha o pool. Os testes precisam disto para o processo poder terminar. */
export async function closeDatabase(): Promise<void> {
  await pool?.end();
  pool = null;
  database = null;
}
