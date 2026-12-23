#!/usr/bin/env node
/**
 * O gate de integração sem Docker nenhum.
 *
 *   node api/scripts/pglite.mjs            migra e corre todos os testes
 *   node api/scripts/pglite.mjs <ficheiro> migra e corre só esse
 *
 * ## Porque é que isto existe
 *
 * O `compose.test.yaml` continua a ser o caminho de referência e não se vai
 * embora: é um PostgreSQL verdadeiro, da mesma família que a produção um dia
 * terá. Mas o gate não pode depender de o motor do Docker estar de pé nesta
 * máquina, e durante dias não esteve — a dívida 1 não era código, era um
 * serviço avariado, e o custo foi todos os testes que falam com a base
 * ficarem por correr.
 *
 * O PGlite é o PostgreSQL compilado para WASM. Corre dentro deste processo,
 * em memória, sem imagem, sem rede e sem privilégios. O
 * `@electric-sql/pglite-socket` põe-lhe um socket à frente que fala o
 * protocolo do PostgreSQL, e a partir daí o `pg`, o `drizzle-kit` e os testes
 * não sabem — nem têm de saber — que do outro lado não está um servidor.
 *
 * ## Porquê o porto 55432
 *
 * Porque é esse que a guarda do `api/src/db/test-target.ts` exige, e a guarda
 * não se toca. Ela existe para garantir que o alvo é descartável: porto
 * 55432, base `plano_financeiro_test`, `NODE_ENV=test`, `DATABASE_URL_TEST`
 * posta. Uma base em memória que morre com o processo é o alvo mais
 * descartável que há — mas a prova de que é descartável tem de continuar a ser
 * a mesma para os dois caminhos, senão passam a ser duas regras e uma delas
 * acaba por ser esquecida.
 *
 * O nome da base no URL é ignorado pelo PGlite, que só tem uma. Isso não
 * enfraquece nada: a guarda corre do lado de cá e recusa qualquer outro nome
 * antes de se abrir a ligação.
 *
 * ## Porque é que os filhos são o `integration.mjs`
 *
 * Para não haver duas cópias da decisão de qual é o URL e o que entra no
 * ambiente. Este ficheiro levanta a base e delega; o `integration.mjs`
 * continua a ser o único sítio onde se diz o que o gate corre e com que
 * ambiente. Ele usa `spawnSync`, que bloqueia o laço de eventos — e o servidor
 * precisa do laço para atender. Por isso são processos filhos e não funções.
 */
import { spawn } from "node:child_process";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

const raiz = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  ".."
);

const PORTO = 55432;

/**
 * Quantas ligações o servidor aceita ao mesmo tempo.
 *
 * O `pg` abre até quatro (o `max` do `test-database.ts`) e o `drizzle-kit`
 * abre a sua. Oito dá folga sem esconder uma fuga: se um dia faltar, é porque
 * alguém deixou um `Pool` por fechar, e é isso que se quer ver.
 */
const LIGACOES = 8;

/** Corre um comando e resolve com o código de saída. */
function correr(comando, argumentos) {
  return new Promise(resolve => {
    const filho = spawn(comando, argumentos, {
      cwd: raiz,
      stdio: "inherit",
      shell: true,
    });
    filho.on("close", codigo => resolve(codigo ?? 1));
  });
}

const gate = path.join("apps", "api", "scripts", "integration.mjs");

async function principal() {
  // `memory://` é o que o PGlite faz por omissão, mas escrevê-lo é a diferença
  // entre uma base que morre com o processo e uma que fica num directório.
  const db = await PGlite.create("memory://", { extensions: { vector } });
  const servidor = new PGLiteSocketServer({
    db,
    port: PORTO,
    host: "127.0.0.1",
    maxConnections: LIGACOES,
  });

  await servidor.start();
  console.log(`PGlite a atender em 127.0.0.1:${PORTO} (em memória)`);

  let codigo = 1;
  try {
    codigo = await correr("node", [gate, "migrate"]);
    if (codigo === 0) {
      codigo = await correr("node", [gate, "test", ...process.argv.slice(2)]);
    } else {
      console.error("as migrações falharam: os testes não correram");
    }
  } finally {
    await servidor.stop();
    await db.close();
  }

  process.exit(codigo);
}

principal().catch(erro => {
  console.error(erro);
  process.exit(1);
});
