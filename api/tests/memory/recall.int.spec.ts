import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { sql } from "drizzle-orm";
import { createApp } from "../../src/app.js";
import { fakeModel } from "../support/fake-model.js";
import {
  closeTestDatabase,
  resetDatabase,
  testDatabase,
  type TestDatabase,
} from "../support/test-database.js";

/**
 * Cenários RE de `api/docs/specs/recall.md`.
 *
 * A aritmética está demonstrada em `shared/memory/recall.test.ts`, sem base de
 * dados. Aqui fica o que só a base responde: a propriedade na parte recursiva
 * do CTE, o corte à profundidade, e o facto de a travessia multi-raiz devolver
 * as arestas certas por raiz.
 */
let db: TestDatabase;

function app() {
  return createApp({ database: db, languageModel: fakeModel() });
}

interface Session {
  headers: { Authorization: string };
}

async function signUp(email: string): Promise<Session> {
  const { body } = await request(app())
    .post("/api/v1/auth/register")
    .send({ email, password: "palavra-passe-boa" })
    .expect(201);
  return { headers: { Authorization: `Bearer ${body.token}` } };
}

async function entity(
  session: Session,
  kind: string,
  title: string
): Promise<string> {
  const { body } = await request(app())
    .post("/api/v1/entities")
    .set(session.headers)
    .send({ kind, title })
    .expect(201);
  return body.entity.id;
}

async function link(
  session: Session,
  sourceId: string,
  targetId: string,
  weight = 1,
  kind = "leads-to"
): Promise<void> {
  await request(app())
    .post("/api/v1/relations")
    .set(session.headers)
    .send({ sourceId, targetId, kind, weight })
    .expect(201);
}

async function ingest(
  session: Session,
  title: string,
  content: string,
  entityId?: string
): Promise<void> {
  await request(app())
    .post("/api/v1/documents")
    .set(session.headers)
    .send({ title, content, ...(entityId ? { entityId } : {}) })
    .expect(201);
}

function recall(session: Session, query: string, extra = "") {
  return request(app())
    .get(`/api/v1/memory/recall?q=${encodeURIComponent(query)}${extra}`)
    .set(session.headers);
}

const NOTA_DUNE =
  "Li o Dune em março e o que ficou foi a ideia de ecologia como política. " +
  "A areia, a água e o poder são a mesma coisa naquele livro.";

let alice: Session;
let bob: Session;

beforeAll(() => {
  db = testDatabase();
});

beforeEach(async () => {
  await resetDatabase(db);
  alice = await signUp("alice@example.com");
  bob = await signUp("bob@example.com");
});

afterAll(async () => {
  await closeTestDatabase();
});

describe("GET /api/v1/memory/recall", () => {
  // RE-01 — a cadeia do PRD, ponta a ponta
  it("a pergunta encontra a porta e o grafo diz para onde foi", async () => {
    const livro = await entity(alice, "book", "Dune");
    const projeto = await entity(alice, "project", "Horta urbana");
    const investimento = await entity(alice, "investment", "Painéis solares");

    await link(alice, livro, projeto, 1, "inspired");
    await link(alice, projeto, investimento, 1, "funded");
    await ingest(alice, "Notas sobre Dune", NOTA_DUNE, livro);

    const { body } = await recall(alice, "ecologia política").expect(200);

    expect(body.matches.length).toBeGreaterThan(0);
    expect(body.matches[0].document.title).toBe("Notas sobre Dune");

    const titulos = body.reached.map(
      (hit: { entity: { title: string } }) => hit.entity.title
    );
    expect(titulos).toEqual(["Horta urbana", "Painéis solares"]);

    // Todo o resultado explica porque está ali.
    expect(body.reached[0].via.seedEntity.title).toBe("Dune");
    expect(body.reached[0].hops).toBe(1);
    expect(body.reached[0].score).toBeGreaterThan(body.reached[1].score);
    expect(
      body.reached[1].via.steps.map(
        (s: { entity: { title: string } }) => s.entity.title
      )
    ).toEqual(["Horta urbana", "Painéis solares"]);
  });

  it("o livro que deu o match não é devolvido como descoberta", async () => {
    // Seria circular: a nota sobre o livro é o que encontrou, e o livro está em
    // `matches` através do documento.
    const livro = await entity(alice, "book", "Dune");
    const projeto = await entity(alice, "project", "Horta");
    await link(alice, livro, projeto);
    await link(alice, projeto, livro, 1, "cited-in");
    await ingest(alice, "Notas", NOTA_DUNE, livro);

    const { body } = await recall(alice, "ecologia").expect(200);

    const ids = body.reached.map(
      (hit: { entity: { id: string } }) => hit.entity.id
    );
    expect(ids).not.toContain(livro);
  });

  // RE-02
  it("um documento sem entidade dá matches e não alcança nada", async () => {
    await ingest(alice, "Notas soltas", NOTA_DUNE);

    const { body } = await recall(alice, "ecologia").expect(200);

    expect(body.matches.length).toBeGreaterThan(0);
    expect(body.reached).toEqual([]);
  });

  // RE-03
  it("corta à profundidade pedida", async () => {
    const ids = [
      await entity(alice, "book", "Dune"),
      await entity(alice, "note", "n1"),
      await entity(alice, "note", "n2"),
      await entity(alice, "note", "n3"),
      await entity(alice, "note", "n4"),
    ];
    for (let i = 0; i < ids.length - 1; i++)
      await link(alice, ids[i], ids[i + 1]);
    await ingest(alice, "Notas", NOTA_DUNE, ids[0]);

    const raso = await recall(alice, "ecologia", "&depth=1").expect(200);
    expect(raso.body.reached).toHaveLength(1);

    const fundo = await recall(alice, "ecologia", "&depth=4").expect(200);
    expect(fundo.body.reached).toHaveLength(4);
  });

  // RE-04 — o dono na parte recursiva do CTE, não só na âncora
  it("não atravessa arestas de outra pessoa a partir do segundo salto", async () => {
    const livro = await entity(alice, "book", "Dune");
    const meio = await entity(alice, "note", "meio");
    const fim = await entity(alice, "project", "fim");
    await link(alice, livro, meio);
    await ingest(alice, "Notas", NOTA_DUNE, livro);

    // Uma aresta do Bob entre entidades da Alice é impossível pela API. Este
    // insert directo prova que a travessia não a seguiria mesmo que uma rota
    // futura a deixasse entrar — e o segundo salto é onde um `user_id` posto
    // só na âncora deixaria passar.
    await db.execute(sql`
      insert into relations (user_id, source_id, target_id, kind, weight)
      select u.id, ${meio}::uuid, ${fim}::uuid, 'intruso', 1
        from users u where u.email = 'bob@example.com'
    `);

    const { body } = await recall(alice, "ecologia", "&depth=5").expect(200);

    const titulos = body.reached.map(
      (hit: { entity: { title: string } }) => hit.entity.title
    );
    expect(titulos).toEqual(["meio"]);
  });

  // RE-05
  it("pedaços de outro modelo não são encontrados nem seguidos", async () => {
    const livro = await entity(alice, "book", "Dune");
    const projeto = await entity(alice, "project", "Horta");
    await link(alice, livro, projeto);
    await ingest(alice, "Notas", NOTA_DUNE, livro);

    await db.execute(sql`update chunks set model = 'modelo-antigo'`);

    const { body } = await recall(alice, "ecologia").expect(200);

    expect(body.matches).toEqual([]);
    // Sem semente não há raiz, logo não há travessia: o filtro do modelo
    // protege as duas metades com um predicado só.
    expect(body.reached).toEqual([]);
  });

  // RE-06
  it("duas sementes que chegam à mesma entidade dão um resultado", async () => {
    const livro = await entity(alice, "book", "Dune");
    const artigo = await entity(alice, "note", "Artigo");
    const alvo = await entity(alice, "project", "Horta");
    await link(alice, livro, alvo);
    await link(alice, artigo, alvo);

    await ingest(alice, "Notas sobre Dune", NOTA_DUNE, livro);
    await ingest(
      alice,
      "Artigo sobre ecologia",
      "Ecologia política e água: outro texto sobre o mesmo assunto, com areia.",
      artigo
    );

    const { body } = await recall(alice, "ecologia areia").expect(200);

    const alvos = body.reached.filter(
      (hit: { entity: { id: string } }) => hit.entity.id === alvo
    );
    expect(alvos).toHaveLength(1);
  });

  // RE-07
  it("sem sessão é 401", async () => {
    await request(app()).get("/api/v1/memory/recall?q=livro").expect(401);
  });

  // RE-08
  it("sem nada que corresponda, dois vazios e um 200", async () => {
    // «Não encontrei nada» é uma resposta à pergunta, não uma falha do pedido.
    const { body } = await recall(alice, "assunto que ninguém escreveu").expect(
      200
    );

    expect(body.matches).toEqual([]);
    expect(body.reached).toEqual([]);
    expect(body.model).toBe("fake-embed");
  });

  it("uma profundidade fora do intervalo é 400", async () => {
    for (const depth of ["0", "6", "abc"]) {
      await recall(alice, "ecologia", `&depth=${depth}`).expect(400);
    }
  });

  it("não devolve o vetor em lado nenhum", async () => {
    const livro = await entity(alice, "book", "Dune");
    await ingest(alice, "Notas", NOTA_DUNE, livro);

    const { body } = await recall(alice, "ecologia").expect(200);

    expect(JSON.stringify(body)).not.toContain("embedding");
  });
});
