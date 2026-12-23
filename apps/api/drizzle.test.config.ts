import { defineConfig } from "drizzle-kit";
import { resolveTestDatabaseUrl } from "./src/db/test-target";

/**
 * Configuração de migração exclusiva dos testes.
 *
 * Separada da de desenvolvimento de propósito: a norma proíbe apontar a
 * migração de desenvolvimento a um URL ambiente. O alvo passa pela mesma
 * validação que o runner usa, por isso é impossível migrar a base da aplicação
 * a partir daqui.
 */
export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: { url: resolveTestDatabaseUrl() },
});
