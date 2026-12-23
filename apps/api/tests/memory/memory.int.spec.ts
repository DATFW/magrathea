import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { sql } from "drizzle-orm";
import { createApp } from "../../src/app.js";
import type { LanguageModel } from "../../src/intelligence/language-model.js";
import { fakeModel, fakeVector } from "../support/fake-model.js";
import {
  closeTestDatabase,
  resetDatabase,
  testDatabase,
  type TestDatabase,
} from "../support/test-database.js";

/**
 * Cenários MM de `api/docs/specs/memory.md`.
 *
 * O chunker está demonstrado em `shared/memory/chunk.test.ts` e a fronteira do
 * modelo em `language-model.spec.ts`, os dois sem dependências. Aqui fica o que
 * só a base de dados responde: a propriedade, a transação, a constraint do
 * conteúdo e o predicado do `model`.
 */
let db: TestDatabase;

function app(model: LanguageModel = fakeModel()) {
  return createApp({ database: db, languageModel: model });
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

async function ingest(
  session: Session,
  title: string,
  content: string,
  extra: Record<string, unknown> = {},
  model?: LanguageModel
): Promise<{ id: string; chunks: number }> {
  const { body } = await request(app(model))
    .post("/api/v1/documents")
    .set(session.headers)
    .send({ title, content, ...extra })
    .expect(201);
  return { id: body.document.id, chunks: body.chunks };
}

async function count(table: "documents" | "chunks"): Promise<number> {
  const result = await db.execute<{ count: string }>(
    sql`select count(*)::text as count from ${sql.identifier(table)}`
  );
  return Number(result.rows[0].count);
}

const SOBRE_DUNE =
  "Li o Dune em março e o que ficou foi a ideia de ecologia como política. " +
  "A areia, a água e o poder são a mesma coisa naquele livro.";
const SOBRE_HIPOTECA =
  "A prestação da hipoteca não pode passar de um terço da renda mensal. " +
  "O resto é colchão, e o colchão é o que evita vender em pânico.";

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

describe("POST /api/v1/documents", () => {
  // MM-01
  it("grava o documento e os pedaços, e diz quantos", async () => {
    const response = await request(app())
      .post("/api/v1/documents")
      .set(alice.headers)
      .send({ title: "Dune", content: SOBRE_DUNE });

    expect(response.status).toBe(201);
    expect(response.body.document.title).toBe("Dune");
    expect(response.body.document.source).toBe("paste");
    expect(response.body.chunks).toBeGreaterThan(0);
    expect(response.body.model).toBe("fake-embed");
    expect(response.body.document).not.toHaveProperty("userId");
    expect(await count("documents")).toBe(1);
    expect(await count("chunks")).toBe(response.body.chunks);
  });

  it("o conteúdo gravado é a forma normalizada", async () => {
    const { id } = await ingest(alice, "Dune", "Um.\r\n\r\n\r\nDois.  ");

    const { body } = await request(app())
      .get(`/api/v1/documents/${id}`)
      .set(alice.headers)
      .expect(200);

    expect(body.document.content).toBe("Um.\n\nDois.");
  });

  // MM-02
  it("o mesmo conteúdo outra vez é 409, e não um segundo conjunto de vetores", async () => {
    const primeiro = await ingest(alice, "Dune", SOBRE_DUNE);

    const segundo = await request(app())
      .post("/api/v1/documents")
      .set(alice.headers)
      .send({ title: "Outro título", content: SOBRE_DUNE });

    expect(segundo.status).toBe(409);
    expect(segundo.body.error.code).toBe("CONFLICT");
    expect(await count("documents")).toBe(1);
    // Gerar embeddings é a operação cara: pagá-la duas vezes pelos mesmos
    // bytes é o desperdício mais fácil de evitar e o mais difícil de notar.
    expect(await count("chunks")).toBe(primeiro.chunks);
  });

  // MM-03
  it("o hash é sobre o texto normalizado: fins de linha não fazem outro documento", async () => {
    await ingest(alice, "Um", "Linha um.\n\nLinha dois.");

    const segundo = await request(app())
      .post("/api/v1/documents")
      .set(alice.headers)
      .send({ title: "Dois", content: "Linha um.\r\n\r\nLinha dois." });

    expect(segundo.status).toBe(409);
  });

  it("o mesmo conteúdo de outra pessoa não colide", async () => {
    // A unicidade é por dono: duas pessoas podem ler o mesmo livro.
    await ingest(alice, "Dune", SOBRE_DUNE);
    await ingest(bob, "Dune", SOBRE_DUNE);

    expect(await count("documents")).toBe(2);
  });

  // MM-04
  it("uma entidade de outra pessoa é 404 e não escreve nada", async () => {
    const { body } = await request(app())
      .post("/api/v1/entities")
      .set(bob.headers)
      .send({ kind: "book", title: "do Bob" })
      .expect(201);

    const response = await request(app())
      .post("/api/v1/documents")
      .set(alice.headers)
      .send({ title: "Dune", content: SOBRE_DUNE, entityId: body.entity.id });

    expect(response.status).toBe(404);
    expect(await count("documents")).toBe(0);
    expect(await count("chunks")).toBe(0);
  });

  // MM-05 e MM-11
  it("liga-se a uma entidade própria, e sobrevive a ela", async () => {
    const entidade = await request(app())
      .post("/api/v1/entities")
      .set(alice.headers)
      .send({ kind: "book", title: "Dune" })
      .expect(201);

    const { id } = await ingest(alice, "Notas sobre Dune", SOBRE_DUNE, {
      entityId: entidade.body.entity.id,
    });

    const ligado = await request(app())
      .get(`/api/v1/documents/${id}`)
      .set(alice.headers)
      .expect(200);
    expect(ligado.body.document.entityId).toBe(entidade.body.entity.id);

    await request(app())
      .delete(`/api/v1/entities/${entidade.body.entity.id}`)
      .set(alice.headers)
      .expect(204);

    // `set null` e não `cascade`: apagar o livro não apaga as notas sobre ele.
    const depois = await request(app())
      .get(`/api/v1/documents/${id}`)
      .set(alice.headers)
      .expect(200);
    expect(depois.body.document.entityId).toBeNull();
    expect(await count("chunks")).toBeGreaterThan(0);
  });

  // MM-06 — a fronteira da transação
  it("um modelo que devolve menos vetores deixa a base exactamente como estava", async () => {
    const response = await request(app(fakeModel({ dropVectors: 1 })))
      .post("/api/v1/documents")
      .set(alice.headers)
      .send({ title: "Dune", content: SOBRE_DUNE });

    expect(response.status).toBe(500);
    expect(response.body.error.code).toBe("INTERNAL_ERROR");
    // O modelo falha depois da divisão e antes da escrita: nada na base.
    expect(await count("documents")).toBe(0);
    expect(await count("chunks")).toBe(0);
  });

  it("um corpo inválido é 400 e não chega ao modelo", async () => {
    const response = await request(app())
      .post("/api/v1/documents")
      .set(alice.headers)
      .send({ title: "", content: SOBRE_DUNE });

    expect(response.status).toBe(400);
    expect(await count("documents")).toBe(0);
  });
});

describe("GET e DELETE /api/v1/documents", () => {
  // MM-07 e MM-08
  it("lista só os do dono, e sem o conteúdo", async () => {
    await ingest(bob, "do Bob", SOBRE_HIPOTECA);
    await ingest(alice, "Dune", SOBRE_DUNE);

    const { body } = await request(app())
      .get("/api/v1/documents")
      .set(alice.headers)
      .expect(200);

    expect(body.items).toHaveLength(1);
    expect(body.items[0].title).toBe("Dune");
    // Vinte documentos de duzentos mil caracteres não são uma página.
    expect(body.items[0]).not.toHaveProperty("content");
    expect(body.items[0].characters).toBe(SOBRE_DUNE.length);
    expect(body.items[0].chunkCount).toBeGreaterThan(0);
  });

  it("a leitura de um documento traz o conteúdo, mas nunca o vetor", async () => {
    const { id } = await ingest(alice, "Dune", SOBRE_DUNE);

    const { body } = await request(app())
      .get(`/api/v1/documents/${id}`)
      .set(alice.headers)
      .expect(200);

    expect(body.document.content).toBe(SOBRE_DUNE);
    expect(JSON.stringify(body)).not.toContain("embedding");
  });

  // MM-09
  it("um documento de outra pessoa é 404", async () => {
    const { id } = await ingest(bob, "do Bob", SOBRE_HIPOTECA);

    await request(app())
      .get(`/api/v1/documents/${id}`)
      .set(alice.headers)
      .expect(404);

    await request(app())
      .delete(`/api/v1/documents/${id}`)
      .set(alice.headers)
      .expect(404);

    expect(await count("documents")).toBe(1);
  });

  // MM-10
  it("apagar um documento leva os seus pedaços", async () => {
    const { id } = await ingest(alice, "Dune", SOBRE_DUNE);
    await ingest(alice, "Hipoteca", SOBRE_HIPOTECA);

    await request(app())
      .delete(`/api/v1/documents/${id}`)
      .set(alice.headers)
      .expect(204);

    const restantes = await db.execute<{ count: string }>(
      sql`select count(*)::text as count from chunks where document_id = ${id}::uuid`
    );
    expect(Number(restantes.rows[0].count)).toBe(0);
    expect(await count("documents")).toBe(1);
    expect(await count("chunks")).toBeGreaterThan(0);
  });
});

describe("GET /api/v1/memory/search", () => {
  beforeEach(async () => {
    await ingest(alice, "Dune", SOBRE_DUNE);
    await ingest(alice, "Hipoteca", SOBRE_HIPOTECA);
  });

  // MM-12
  it("ordena por similaridade e diz em que espaço ordenou", async () => {
    const { body } = await request(app())
      .get("/api/v1/memory/search?q=" + encodeURIComponent("ecologia política"))
      .set(alice.headers)
      .expect(200);

    expect(body.model).toBe("fake-embed");
    expect(body.results.length).toBeGreaterThan(0);
    expect(body.results[0].document.title).toBe("Dune");

    const similaridades = body.results.map(
      (hit: { similarity: number }) => hit.similarity
    );
    expect(similaridades).toEqual([...similaridades].sort((a, b) => b - a));
  });

  it("a pergunta sobre a hipoteca traz o outro documento", async () => {
    const { body } = await request(app())
      .get("/api/v1/memory/search?q=" + encodeURIComponent("prestação colchão"))
      .set(alice.headers)
      .expect(200);

    expect(body.results[0].document.title).toBe("Hipoteca");
  });

  it("o resultado traz o pedaço e o documento, e nunca o vetor", async () => {
    const { body } = await request(app())
      .get("/api/v1/memory/search?q=areia")
      .set(alice.headers)
      .expect(200);

    expect(body.results[0].chunk.content.length).toBeGreaterThan(0);
    expect(body.results[0].chunk.position).toBe(0);
    expect(JSON.stringify(body)).not.toContain("embedding");
  });

  it("respeita o limite", async () => {
    const { body } = await request(app())
      .get("/api/v1/memory/search?q=livro&limit=1")
      .set(alice.headers)
      .expect(200);

    expect(body.results).toHaveLength(1);
  });

  // MM-13 — o predicado do `model`
  it("não devolve pedaços escritos por outro modelo", async () => {
    // Vetores de modelos diferentes não são comparáveis. Sem o filtro, trocar o
    // EMBEDDING_MODEL corromperia a recuperação em silêncio: os resultados
    // continuariam a aparecer, ordenados e plausíveis, porque a distância
    // cosseno entre dois espaços sem relação é um número como qualquer outro.
    const antes = await request(app())
      .get("/api/v1/memory/search?q=ecologia")
      .set(alice.headers)
      .expect(200);
    expect(antes.body.results.length).toBeGreaterThan(0);

    await db.execute(sql`update chunks set model = 'modelo-antigo'`);

    const depois = await request(app())
      .get("/api/v1/memory/search?q=ecologia")
      .set(alice.headers)
      .expect(200);

    // Deixam de ser encontrados, o que se vê — e reingerir é o passo óbvio.
    expect(depois.body.results).toEqual([]);
  });

  it("o modelo que faz a pergunta é o que filtra", async () => {
    const outro = await request(app(fakeModel({ name: "outro-modelo" })))
      .get("/api/v1/memory/search?q=ecologia")
      .set(alice.headers)
      .expect(200);

    expect(outro.body.model).toBe("outro-modelo");
    expect(outro.body.results).toEqual([]);
  });

  // MM-14
  it("não devolve pedaços de outra pessoa", async () => {
    await ingest(bob, "do Bob", SOBRE_DUNE.replace("março", "abril"));

    const { body } = await request(app())
      .get("/api/v1/memory/search?q=ecologia")
      .set(alice.headers)
      .expect(200);

    const titulos = body.results.map(
      (hit: { document: { title: string } }) => hit.document.title
    );
    expect(titulos).not.toContain("do Bob");
  });

  it("uma memória vazia devolve uma lista vazia, não um erro", async () => {
    await db.execute(sql`delete from documents`);

    const { body } = await request(app())
      .get("/api/v1/memory/search?q=ecologia")
      .set(alice.headers)
      .expect(200);

    expect(body.results).toEqual([]);
  });

  // MM-15
  it("sem sessão é 401", async () => {
    await request(app()).get("/api/v1/memory/search?q=x").expect(401);
  });

  it("o vetor da pergunta é o do modelo, não um valor fixo", async () => {
    // Guarda contra um falso positivo: se o modelo de teste devolvesse sempre
    // o mesmo vetor, todos os testes de ordenação acima passariam por acidente.
    expect(fakeVector("ecologia política")).not.toEqual(
      fakeVector("prestação colchão")
    );
  });
});
