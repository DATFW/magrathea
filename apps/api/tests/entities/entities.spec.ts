import { describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../../src/app.js";
import {
  chainsQuerySchema,
  createEntitySchema,
  createRelationSchema,
  edgesQuerySchema,
  listEntitiesSchema,
  renameEntitySchema,
} from "../../src/modules/entities/entities.schemas.js";

/**
 * Contrato do núcleo de entidades sem base de dados.
 *
 * Duas metades, por razões diferentes:
 *
 * Os **schemas** são exercidos directamente. Ao contrário da autenticação, aqui
 * não há rota pública: sem sessão, um corpo inválido é 401 e não 400, por isso
 * a validação não é alcançável por HTTP sem uma base de dados onde exista uma
 * sessão. Testá-la como unidade é o que a mantém coberta no `pnpm test`.
 *
 * As **rotas** são exercidas com a app criada sem base nenhuma. Se alguma
 * passasse a tocar a persistência antes de exigir a sessão, o teste rebentava
 * com «DATABASE_URL is not set» — é também uma guarda contra uma ordem de
 * middleware que mude sem ninguém notar.
 */
const app = () => createApp();

describe("EN-02 o `kind` é um slug", () => {
  const maus = [
    "Book",
    "my book",
    "",
    "1book",
    "book_note",
    "livro!",
    "a".repeat(41),
  ];

  for (const kind of maus) {
    it(`«${kind}» é recusado`, () => {
      expect(
        createEntitySchema.safeParse({ kind, title: "Dune" }).success
      ).toBe(false);
    });
  }

  const bons = ["book", "b", "project-note", "a1", "investment"];

  for (const kind of bons) {
    it(`«${kind}» passa`, () => {
      expect(
        createEntitySchema.safeParse({ kind, title: "Dune" }).success
      ).toBe(true);
    });
  }

  it("um espaço à cola é aparado, não recusado", () => {
    const parsed = createEntitySchema.safeParse({
      kind: " book ",
      title: "Dune",
    });

    expect(parsed.success).toBe(true);
    expect(parsed.success && parsed.data.kind).toBe("book");
  });
});

describe("EN-03 e EN-04 o título", () => {
  it("201 caracteres são recusados", () => {
    expect(
      createEntitySchema.safeParse({ kind: "book", title: "a".repeat(201) })
        .success
    ).toBe(false);
  });

  it("200 passam", () => {
    expect(
      createEntitySchema.safeParse({ kind: "book", title: "a".repeat(200) })
        .success
    ).toBe(true);
  });

  it("é aparado nas pontas", () => {
    const parsed = createEntitySchema.safeParse({
      kind: "book",
      title: "  Dune  ",
    });

    expect(parsed.success && parsed.data.title).toBe("Dune");
  });

  it("só espaços é vazio, e vazio é recusado", () => {
    expect(
      createEntitySchema.safeParse({ kind: "book", title: "   " }).success
    ).toBe(false);
  });
});

describe("EN-11 campos desconhecidos", () => {
  it("o PATCH aceita o título e mais nada", () => {
    expect(renameEntitySchema.safeParse({ title: "Outro" }).success).toBe(true);
    // Mudar o `kind` reclassificaria uma linha para a qual outros domínios já
    // podem apontar. Isso é uma entidade nova, não uma edição.
    expect(
      renameEntitySchema.safeParse({ title: "Outro", kind: "note" }).success
    ).toBe(false);
  });

  it("a criação recusa um campo a mais", () => {
    expect(
      createEntitySchema.safeParse({
        kind: "book",
        title: "Dune",
        userId: "outro",
      }).success
    ).toBe(false);
  });
});

describe("RL-04, RL-06 e RL-07 a relação", () => {
  const a = "6f2b7f1e-9c4a-4d3b-8e5f-1a2b3c4d5e6f";
  const b = "7a3c8e2f-1d5b-4c6a-9f8e-2b3c4d5e6f70";

  it("o peso é 1 por omissão", () => {
    const parsed = createRelationSchema.safeParse({
      sourceId: a,
      targetId: b,
      kind: "inspired",
    });

    expect(parsed.success && parsed.data.weight).toBe(1);
  });

  it("peso zero passa: é uma aresta registada que não transporta nada", () => {
    expect(
      createRelationSchema.safeParse({
        sourceId: a,
        targetId: b,
        kind: "inspired",
        weight: 0,
      }).success
    ).toBe(true);
  });

  for (const weight of [1.5, -0.1, Number.NaN, Number.POSITIVE_INFINITY]) {
    it(`peso ${weight} é recusado`, () => {
      expect(
        createRelationSchema.safeParse({
          sourceId: a,
          targetId: b,
          kind: "inspired",
          weight,
        }).success
      ).toBe(false);
    });
  }

  it("uma aresta para si mesma é recusada, e diz onde", () => {
    const parsed = createRelationSchema.safeParse({
      sourceId: a,
      targetId: a,
      kind: "inspired",
    });

    expect(parsed.success).toBe(false);
    expect(parsed.success === false && parsed.error.issues[0].path).toEqual([
      "targetId",
    ]);
  });

  it("um id que não é uuid é recusado", () => {
    expect(
      createRelationSchema.safeParse({
        sourceId: "a",
        targetId: b,
        kind: "inspired",
      }).success
    ).toBe(false);
  });
});

describe("CH-05 a profundidade", () => {
  it("3 por omissão", () => {
    const parsed = chainsQuerySchema.safeParse({});
    expect(parsed.success && parsed.data.depth).toBe(3);
  });

  for (const depth of ["1", "5", 2]) {
    it(`${depth} passa`, () => {
      expect(chainsQuerySchema.safeParse({ depth }).success).toBe(true);
    });
  }

  for (const depth of ["0", "6", "abc", "2.5", "-1", ""]) {
    it(`«${depth}» é recusado em vez de ser corrigido`, () => {
      expect(chainsQuerySchema.safeParse({ depth }).success).toBe(false);
    });
  }
});

describe("a listagem e as arestas", () => {
  it("o limite é 50 por omissão e tem tecto em 200", () => {
    expect(listEntitiesSchema.safeParse({}).success).toBe(true);
    const parsed = listEntitiesSchema.safeParse({});
    expect(parsed.success && parsed.data.limit).toBe(50);
    expect(listEntitiesSchema.safeParse({ limit: "201" }).success).toBe(false);
    expect(listEntitiesSchema.safeParse({ limit: "0" }).success).toBe(false);
  });

  it("o filtro de tipo é um slug exacto, não texto livre", () => {
    expect(listEntitiesSchema.safeParse({ kind: "book" }).success).toBe(true);
    expect(listEntitiesSchema.safeParse({ kind: "Book%" }).success).toBe(false);
  });

  it("a direcção é `out` por omissão e só aceita as três", () => {
    const parsed = edgesQuerySchema.safeParse({});
    expect(parsed.success && parsed.data.direction).toBe("out");
    expect(edgesQuerySchema.safeParse({ direction: "both" }).success).toBe(
      true
    );
    expect(edgesQuerySchema.safeParse({ direction: "outward" }).success).toBe(
      false
    );
  });
});

describe("todas as rotas do núcleo exigem sessão", () => {
  const id = "6f2b7f1e-9c4a-4d3b-8e5f-1a2b3c4d5e6f";
  const rotas: [string, "get" | "post" | "patch" | "delete", string][] = [
    ["entities.create", "post", "/api/v1/entities"],
    ["entities.list", "get", "/api/v1/entities"],
    ["entities.get", "get", `/api/v1/entities/${id}`],
    ["entities.rename", "patch", `/api/v1/entities/${id}`],
    ["entities.delete", "delete", `/api/v1/entities/${id}`],
    ["entities.relations", "get", `/api/v1/entities/${id}/relations`],
    ["entities.chains", "get", `/api/v1/entities/${id}/chains`],
    ["relations.create", "post", "/api/v1/relations"],
    ["relations.delete", "delete", `/api/v1/relations/${id}`],
  ];

  for (const [nome, metodo, caminho] of rotas) {
    it(`${nome}: sem cabeçalho → 401`, async () => {
      const response = await request(app())[metodo](caminho);

      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe("UNAUTHORIZED");
    });
  }

  for (const header of [
    "Basic abc",
    "bearer abc",
    "Bearer",
    "Bearer ",
    "abc",
  ]) {
    it(`cabeçalho «${header}» → 401`, async () => {
      const response = await request(app())
        .get("/api/v1/entities")
        .set("Authorization", header);

      expect(response.status).toBe(401);
    });
  }

  /**
   * A ordem importa: a sessão antes do corpo e antes dos parâmetros. Um 400
   * diria a quem não está autenticado que a rota existe e que forma espera.
   */
  it("corpo inválido sem sessão é 401, não 400", async () => {
    const response = await request(app())
      .post("/api/v1/entities")
      .send({ kind: "NÃO É SLUG" });

    expect(response.status).toBe(401);
  });

  it("id inválido no caminho sem sessão é 401, não 400", async () => {
    const response = await request(app()).get("/api/v1/entities/nao-e-uuid");

    expect(response.status).toBe(401);
  });

  it("uma rota que não existe continua a ser 404", async () => {
    const response = await request(app()).get("/api/v1/entidades");

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("NOT_FOUND");
  });
});
