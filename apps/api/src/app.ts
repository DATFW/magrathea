import path from "node:path";
import express, { type Express } from "express";
import pinoHttp from "pino-http";
import { errorHandler, notFoundHandler } from "./errors/error-handler.js";
import type { Database } from "./db/client.js";
import type { LanguageModel } from "./intelligence/language-model.js";
import { logger } from "./logging/logger.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { entitiesRouter } from "./modules/entities/entities.routes.js";
import { eventsRouter } from "./modules/events/events.routes.js";
import { healthRouter } from "./modules/health/health.routes.js";
import { intelligenceRouter } from "./modules/intelligence/intelligence.routes.js";
import { memoryRouter } from "./modules/memory/memory.routes.js";
import { planRouter } from "./modules/plan/plan.routes.js";

export interface AppOptions {
  /**
   * Pasta do cliente compilado. Quando presente, os ficheiros estáticos são
   * servidos pela mesma aplicação.
   */
  clientDir?: string;
  /**
   * Base de dados a usar. Injetada na fronteira de composição para os testes
   * de integração poderem ligar a app à instância Docker isolada; sem ela, os
   * controladores caem no pool preguiçoso do processo.
   */
  database?: Database;
  /**
   * Modelo de linguagem. Injetado pela mesma razão: os testes passam um modelo
   * determinístico, e sem injeção cai na instância preguiçosa do processo, que
   * rebenta sem `OLLAMA_URL`.
   */
  languageModel?: LanguageModel;
}

/**
 * Compõe a aplicação Express sem a pôr à escuta.
 *
 * Separar isto de `server.ts` é o que permite aos testes criarem a app em
 * memória com Supertest, sem abrir portas nem arrancar workers.
 *
 * A ordem importa e é a que a norma fixa: contexto de log primeiro, depois os
 * parsers, as rotas e o estático, depois o adaptador de rota desconhecida, e
 * por fim o handler de erros de quatro argumentos. O estático tem de ficar
 * antes do 404 — montá-lo depois torna-o inalcançável.
 */
export function createApp(options: AppOptions = {}): Express {
  const app = express();

  app.use(pinoHttp({ logger }));
  app.use(express.json());

  if (options.database) {
    app.locals.db = options.database;
  }

  if (options.languageModel) {
    app.locals.languageModel = options.languageModel;
  }

  app.use("/api/v1", healthRouter);
  app.use("/api/v1", authRouter);
  app.use("/api/v1", entitiesRouter);
  app.use("/api/v1", eventsRouter);
  app.use("/api/v1", intelligenceRouter);
  app.use("/api/v1", memoryRouter);
  app.use("/api/v1", planRouter);

  if (options.clientDir) {
    app.use(express.static(path.resolve(process.cwd(), options.clientDir)));
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
