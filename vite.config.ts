import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "apps", "game", "src"),
      "@shared": path.resolve(import.meta.dirname, "packages", "engines"),
    },
  },
  /**
   * Declaradas no arranque em vez de descobertas à primeira utilização.
   *
   * O `three` e o `@react-three/fiber` só entram por um `import()` tardio,
   * dentro da página de sensibilidade. Descobertos a meio, obrigam o Vite a
   * reotimizar e o pedido em curso morre com «504 Outdated Optimize Dep» — e o
   * `React.lazy` traduz isso num ecrã de erro em vez de carregar a cena.
   */
  optimizeDeps: {
    include: ["three", "@react-three/fiber"],
  },
  envDir: path.resolve(import.meta.dirname),
  root: path.resolve(import.meta.dirname, "apps", "game"),
  build: {
    outDir: path.resolve(import.meta.dirname, "dist/public"),
    emptyOutDir: true,
    rollupOptions: {
      /**
       * Duas entradas, e a ordem diz qual delas e o Magrathea.
       *
       * `index.html` e a copia do cliente da referencia: e **esse** o mundo
       * que se edita, e e por isso que esta na raiz. `antigo.html` e a
       * aplicacao React anterior, com os paineis do banco, do cartorio e da
       * biblioteca ainda por absorver — fica servida enquanto esses paineis
       * nao tiverem lugar dentro da vila, e sai no dia em que tiverem.
       */
      input: {
        index: path.resolve(import.meta.dirname, "apps/game/index.html"),
        antigo: path.resolve(import.meta.dirname, "apps/game/antigo.html"),
        painel: path.resolve(import.meta.dirname, "apps/game/painel.html"),
      },
    },
  },
  server: {
    port: 3000,
    strictPort: false,
    host: true,
    fs: {
      strict: true,
      deny: ["**/.*"],
    },
  },
});
