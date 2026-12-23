import path from "node:path";
import { defineConfig } from "vitest/config";

/**
 * Configuração de testes independente do servidor de desenvolvimento.
 *
 * O `vite.config.ts` tem `root: client`, o que esconderia os testes do motor
 * agora que ele vive em `shared/`. Esta configuração olha para a raiz do
 * repositório e cobre tanto o motor partilhado como a API.
 */
export default defineConfig({
  resolve: {
    alias: {
      "@shared": path.resolve(import.meta.dirname, "packages", "engines"),
      "@": path.resolve(import.meta.dirname, "apps", "game", "src"),
    },
  },
  test: {
    // O motor usa `.test.ts`; os testes da API seguem o `.spec.ts` da norma.
    //
    // `client/**/*.test.ts` existe por causa do lobby: o seu motor de
    // movimento, colisão e câmara é puro e testável, mas não pertence a
    // `shared/` — `shared/` é o que os dois lados usam, e a API não anda num
    // mundo 3D. Alargar o include é a mentira mais pequena do que alargar o
    // significado de `shared/`.
    include: [
      "packages/engines/**/*.test.ts",
      "apps/game/src/**/*.test.ts",
      "apps/api/tests/**/*.spec.ts",
    ],
    exclude: ["**/node_modules/**", "**/dist/**", "apps/api/tests/**/*.int.spec.ts"],
  },
});
