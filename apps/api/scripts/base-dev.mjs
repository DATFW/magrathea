#!/usr/bin/env node
/**
 * A base de dados de desenvolvimento, sem instalar nada.
 *
 *   node api/scripts/base-dev.mjs
 *
 * Fica a atender até se lhe fazer Ctrl+C. Aplica as migrações no arranque e
 * guarda os dados em disco, por isso o que se escreveu ontem continua lá hoje.
 *
 * ## Porque é que não é a mesma coisa que o gate
 *
 * O `pglite.mjs` levanta uma base **descartável**: em memória, morre com o
 * processo, e é truncada antes de cada teste. Isso é exactamente o que um gate
 * precisa e exactamente o que o desenvolvimento não pode ter — uma base que se
 * apaga ao fechar o terminal não deixa experimentar nada que demore mais do
 * que uma sessão.
 *
 * Partilham o motor e mais nada. E a diferença mais importante é o porto:
 *
 * | | gate | desenvolvimento |
 * | --- | --- | --- |
 * | porto | 55432 | **55433** |
 * | onde vive | memória | `.dados/dev`, em disco |
 * | ao arrancar | migra | migra |
 * | entre testes | truncada | nunca |
 *
 * Os portos são diferentes **porque a guarda os distingue**. O
 * `api/src/db/test-target.ts` recusa qualquer alvo que não esteja no 55432, e
 * é isso que impede uma corrida de testes de truncar a base onde está o
 * trabalho de uma semana. Se os dois partilhassem o porto, a única coisa entre
 * o `pnpm test:integration` e o apagar de tudo seria a ordem por que alguém
 * arrancou os dois processos.
 *
 * ## As migrações
 *
 * Aplicadas pelo migrador do `drizzle-orm` e não pelo `drizzle-kit`, para não
 * haver um ficheiro de configuração que aponte a migração a um URL do
 * ambiente — que é o que a norma proíbe, e com razão. O URL aqui não vem do
 * ambiente: é o da base que este processo acabou de levantar, três linhas
 * acima, e não há outra que ele possa alcançar.
 */
import { mkdirSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

const raiz = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  ".."
);

/** Não é o 55432. Ver o cabeçalho: é a única coisa que separa isto dos testes. */
const PORTO = 55433;

/**
 * Onde os dados ficam.
 *
 * Dentro do repositório e ignorados pelo git. Fora do repositório seria mais
 * limpo e é pior: uma base de desenvolvimento que vive num sítio que o projeto
 * não nomeia é uma base que ninguém encontra para apagar quando ela ficar
 * estranha. Apagar esta pasta é a forma de recomeçar do zero, e está escrita.
 */
const DADOS = path.join(raiz, ".dados", "dev");

/** O que se põe no `.env`. O nome e o utilizador são decoração: o PGlite só tem uma base. */
const URL_DEV = `postgresql://atlas:atlas@127.0.0.1:${PORTO}/atlas_dev`;

async function principal() {
  // O PGlite cria a pasta da base, mas não a pasta-mãe: o `mkdir` dele não é
  // recursivo. Na primeira corrida, `.dados` ainda não existe.
  mkdirSync(path.dirname(DADOS), { recursive: true });

  const db = await PGlite.create(`file://${DADOS}`, {
    extensions: { vector },
  });

  // As migrações antes de abrir o porto: quem se ligar encontra o schema
  // pronto, em vez de uma base vazia que parece corrompida.
  const pool = new pg.Pool({ connectionString: URL_DEV, max: 1 });
  const servidor = new PGLiteSocketServer({
    db,
    port: PORTO,
    host: "127.0.0.1",
    maxConnections: 16,
  });
  await servidor.start();

  try {
    await migrate(drizzle(pool), {
      migrationsFolder: path.join(raiz, "apps", "api", "drizzle"),
    });
  } catch (erro) {
    await servidor.stop();
    await db.close();
    throw erro;
  }
  await pool.end();

  console.log(`PGlite a atender em 127.0.0.1:${PORTO}`);
  console.log(`dados em ${DADOS}`);
  console.log("");
  console.log("põe isto no .env e arranca a API com `pnpm api:dev`:");
  console.log(`  DATABASE_URL=${URL_DEV}`);
  console.log("");
  console.log("Ctrl+C para parar. Os dados ficam.");

  const parar = async () => {
    console.log("\na fechar; os dados ficam em disco");
    await servidor.stop();
    await db.close();
    process.exit(0);
  };
  process.on("SIGINT", parar);
  process.on("SIGTERM", parar);
}

principal().catch(erro => {
  console.error(erro);
  process.exit(1);
});
