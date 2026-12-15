import { describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../../src/app.js";
import {
  createDocumentSchema,
  listDocumentsSchema,
  MAX_DOCUMENT_CHARS,
  recallSchema,
  searchSchema,
} from "../../src/modules/memory/memory.schemas.js";

/**
 * Contrato da memória sem base de dados e sem modelo.
 *
 * A app é criada sem os dois. Se alguma rota tocasse a persistência ou o
 * modelo antes de exigir a sessão, o teste rebentava com «DATABASE_URL is not
 * set» ou «OLLAMA_URL is not set» em vez de devolver 401 — o que faz destes
 * testes também uma guarda contra a ordem dos middlewares mudar.
 */
const app = () => createApp();

const UUID = "6f2b7f1e-9c4a-4d3b-8e5f-1a2b3c4d5e6f";

describe("o schema da ingestão", () => {
  const valido = { title: "Dune", content: "Li o Dune em março." };

  it("a origem é `paste` por omissão", () => {
    const parsed = createDocumentSchema.safeParse(valido);

    expect(parsed.success && parsed.data.source).toBe("paste");
  });

  it("a origem é um slug, não texto livre", () => {
    expect(
      createDocumentSchema.safeParse({ ...valido, source: "url" }).success
    ).toBe(true);
    expect(
      createDocumentSchema.safeParse({ ...valido, source: "Ficheiro PDF" })
        .success
    ).toBe(false);
  });

  it("conteúdo vazio ou só espaços é recusado", () => {
    for (const content of ["", "   ", "\n\n"]) {
      expect(
        createDocumentSchema.safeParse({ ...valido, content }).success
      ).toBe(false);
    }
  });

  it("o limite do documento é na entrada, e é legível", () => {
    // Uma fronteira na entrada é um 400 que o chamador consegue ler; uma
    // fronteira dentro do chunker é um documento truncado sem aviso.
    expect(
      createDocumentSchema.safeParse({
        ...valido,
        content: "a".repeat(MAX_DOCUMENT_CHARS),
      }).success
    ).toBe(true);
    expect(
      createDocumentSchema.safeParse({
        ...valido,
        content: "a".repeat(MAX_DOCUMENT_CHARS + 1),
      }).success
    ).toBe(false);
  });

  it("a entidade ligada tem de ser um uuid, e é opcional", () => {
    expect(createDocumentSchema.safeParse(valido).success).toBe(true);
    expect(
      createDocumentSchema.safeParse({ ...valido, entityId: UUID }).success
    ).toBe(true);
    expect(
      createDocumentSchema.safeParse({ ...valido, entityId: "abc" }).success
    ).toBe(false);
  });

  it("um campo desconhecido é recusado", () => {
    expect(
      createDocumentSchema.safeParse({ ...valido, embedding: [1, 2] }).success
    ).toBe(false);
  });
});

describe("o schema da busca", () => {
  it("a pergunta é obrigatória e aparada", () => {
    expect(searchSchema.safeParse({}).success).toBe(false);
    expect(searchSchema.safeParse({ q: "   " }).success).toBe(false);

    const parsed = searchSchema.safeParse({ q: "  o livro de março  " });
    expect(parsed.success && parsed.data.q).toBe("o livro de março");
  });

  it("o limite é 10 por omissão e tem tecto em 50", () => {
    const parsed = searchSchema.safeParse({ q: "x" });
    expect(parsed.success && parsed.data.limit).toBe(10);

    expect(searchSchema.safeParse({ q: "x", limit: "50" }).success).toBe(true);
    // Cinquenta pedaços são sessenta mil caracteres numa resposta que alguém
    // tem de ler, ou dar a um modelo com janela finita.
    expect(searchSchema.safeParse({ q: "x", limit: "51" }).success).toBe(false);
    expect(searchSchema.safeParse({ q: "x", limit: "0" }).success).toBe(false);
  });

  it("uma pergunta de mil e um caracteres é recusada", () => {
    expect(searchSchema.safeParse({ q: "a".repeat(1000) }).success).toBe(true);
    expect(searchSchema.safeParse({ q: "a".repeat(1001) }).success).toBe(false);
  });

  it("a listagem tem limite com tecto e cursor opcional", () => {
    const parsed = listDocumentsSchema.safeParse({});
    expect(parsed.success && parsed.data.limit).toBe(50);
    expect(listDocumentsSchema.safeParse({ limit: "201" }).success).toBe(false);
  });
});

describe("todas as rotas da memória exigem sessão", () => {
  const rotas: [string, "get" | "post" | "delete", string][] = [
    ["documents.create", "post", "/api/v1/documents"],
    ["documents.list", "get", "/api/v1/documents"],
    ["documents.get", "get", `/api/v1/documents/${UUID}`],
    ["documents.delete", "delete", `/api/v1/documents/${UUID}`],
    ["memory.search", "get", "/api/v1/memory/search?q=livro"],
  ];

  for (const [nome, metodo, caminho] of rotas) {
    it(`${nome}: sem cabeçalho → 401`, async () => {
      const response = await request(app())[metodo](caminho);

      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe("UNAUTHORIZED");
    });
  }

  it("um corpo válido sem sessão não chega ao modelo", async () => {
    // Se chegasse, rebentava com «OLLAMA_URL is not set» e isto seria 500.
    const response = await request(app())
      .post("/api/v1/documents")
      .send({ title: "Dune", content: "texto suficiente para um pedaço" });

    expect(response.status).toBe(401);
  });

  it("uma pergunta sem sessão não chega ao modelo", async () => {
    const response = await request(app()).get("/api/v1/memory/search?q=livro");

    expect(response.status).toBe(401);
  });
});

describe("o schema do recall", () => {
  it("as omissões são 3 de profundidade, 10 de limite, 5 sementes", () => {
    const parsed = recallSchema.safeParse({ q: "o livro de março" });

    expect(parsed.success && parsed.data).toMatchObject({
      depth: 3,
      limit: 10,
      seeds: 5,
    });
  });

  it("a profundidade tem o mesmo tecto do motor do grafo", () => {
    expect(recallSchema.safeParse({ q: "x", depth: "5" }).success).toBe(true);
    // Importado e não copiado: duas constantes com o mesmo significado
    // divergem na primeira vez que uma delas muda.
    expect(recallSchema.safeParse({ q: "x", depth: "6" }).success).toBe(false);
    expect(recallSchema.safeParse({ q: "x", depth: "0" }).success).toBe(false);
  });

  it("as sementes têm tecto baixo: cada uma é uma raiz de travessia", () => {
    expect(recallSchema.safeParse({ q: "x", seeds: "20" }).success).toBe(true);
    expect(recallSchema.safeParse({ q: "x", seeds: "21" }).success).toBe(false);
  });

  it("sem pergunta é recusado", () => {
    expect(recallSchema.safeParse({}).success).toBe(false);
    expect(recallSchema.safeParse({ q: "  " }).success).toBe(false);
  });
});

describe("o recall exige sessão", () => {
  it("sem cabeçalho → 401, e não chega ao modelo", async () => {
    const response = await request(app()).get("/api/v1/memory/recall?q=livro");

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHORIZED");
  });
});
