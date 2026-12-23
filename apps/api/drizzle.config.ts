import { defineConfig } from "drizzle-kit";

/**
 * Configuração só para gerar SQL a partir do schema. Sem credenciais de
 * propósito: gerar uma migração nunca precisa de tocar numa base de dados, e
 * uma configuração sem URL não consegue apontar à base errada.
 */
export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
});
