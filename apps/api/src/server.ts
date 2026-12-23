import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { logger } from "./logging/logger.js";

/**
 * Arranca o processo HTTP.
 *
 * A mesma app serve a API e o cliente compilado: é o que substitui o antigo
 * `server/index.ts`, que usava a sintaxe de rotas do Express 4 e deixou de ser
 * válida no 5.
 */
function start(): void {
  const app = createApp({ clientDir: env.clientDir });

  const server = app.listen(env.port, () => {
    logger.info({ port: env.port, env: env.nodeEnv }, "api listening");
  });

  const shutdown = (signal: string): void => {
    logger.info({ signal }, "shutting down");
    server.close(() => process.exit(0));
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

start();
