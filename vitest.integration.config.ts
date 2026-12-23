import path from "node:path";
import { defineConfig } from "vitest/config";

/**
 * Corrida de integração: só os testes que falam com o PostgreSQL do Docker.
 *
 * Fica à parte da configuração principal porque estes testes têm uma
 * dependência externa. Misturá-los faria o `pnpm test` falhar sem Docker, o que
 * mascararia a diferença entre «o código está errado» e «a base não está a
 * correr» — e é essa diferença que a norma exige que se saiba distinguir.
 */
export default defineConfig({
  resolve: {
    alias: {
      "@shared": path.resolve(import.meta.dirname, "packages", "engines"),
      "@": path.resolve(import.meta.dirname, "apps", "game", "src"),
    },
  },
  test: {
    include: ["apps/api/tests/**/*.int.spec.ts"],
    // Partilham uma base de dados: em série, como a norma manda enquanto não
    // houver isolamento por schema.
    fileParallelism: false,
    hookTimeout: 20_000,
  },
});
