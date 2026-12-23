#!/usr/bin/env node
/**
 * Lançador do gate de integração.
 *
 * Existe em vez de `NODE_ENV=test pnpm ...` porque essa atribuição é sintaxe
 * POSIX e não funciona no PowerShell, que é a shell desta máquina. Põe o modo
 * de teste e o URL do serviço Docker no ambiente do processo filho, nunca num
 * ficheiro `.env` que a aplicação possa ler por acidente.
 *
 * Uso:
 *   node api/scripts/integration.mjs generate           gera SQL do schema
 *   node api/scripts/integration.mjs migrate            aplica as migrações
 *   node api/scripts/integration.mjs test [ficheiro...]  corre os testes
 */
import { spawnSync } from "node:child_process";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const repositoryRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  ".."
);

/**
 * Os binarios locais entram no PATH em vez de serem invocados por nome.
 *
 * Chamados por nome, dependem de o npm ter montado o PATH do pacote — o que
 * nao acontece quando este script corre com `node` diretamente, e a falha e um
 * "comando nao reconhecido" que nao diz nada sobre a causa.
 */
const localBin = path.join(repositoryRoot, "node_modules", ".bin");

/** O que o `compose.test.yaml` publica. O porto não é o 5432 de propósito. */
const TEST_DATABASE_URL =
  "postgresql://plano_test:plano_test@127.0.0.1:55432/plano_financeiro_test";

const env = {
  ...process.env,
  PATH: `${localBin}${path.delimiter}${process.env.PATH ?? ""}`,
  NODE_ENV: "test",
  DATABASE_URL_TEST: process.env.DATABASE_URL_TEST ?? TEST_DATABASE_URL,
  // Evita que uma `DATABASE_URL` da aplicação exista neste processo: a guarda
  // já a recusa, mas não deixar entrar é mais simples do que confiar na guarda.
  DATABASE_URL: undefined,
};

const [command, ...rest] = process.argv.slice(2);

const plans = {
  // Gerar SQL não toca em base de dados nenhuma; usa a configuração sem URL.
  generate: [
    "drizzle-kit",
    ["generate", "--config=drizzle.config.ts"],
    path.join(repositoryRoot, "apps", "api"),
  ],
  migrate: [
    "drizzle-kit",
    ["migrate", "--config=drizzle.test.config.ts"],
    path.join(repositoryRoot, "apps", "api"),
  ],
  test: [
    "vitest",
    ["run", "--config", "vitest.integration.config.ts", ...rest],
    repositoryRoot,
  ],
};

const plan = plans[command];
if (!plan) {
  console.error(
    `unknown command "${command ?? ""}"; expected generate, migrate or test`
  );
  process.exit(2);
}

const [binary, args, cwd] = plan;
const result = spawnSync(binary, args, {
  cwd,
  env,
  stdio: "inherit",
  shell: true,
});

process.exit(result.status ?? 1);
