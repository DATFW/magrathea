import type { Request } from "express";
import { getDatabase, type Database } from "./client.js";

/**
 * A base de dados que este pedido deve usar.
 *
 * `createApp` aceita uma instância na fronteira de composição e guarda-a em
 * `app.locals`; é assim que os testes de integração ligam a app à instância
 * Docker isolada sem variáveis de ambiente globais. Sem injeção, cai no pool
 * preguiçoso do processo.
 */
export function databaseFor(req: Request): Database {
  const injected = req.app.locals.db as Database | undefined;
  return injected ?? getDatabase();
}
