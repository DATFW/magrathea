import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { sql } from "drizzle-orm";
import { createApp } from "../../src/app.js";
import {
  closeTestDatabase,
  resetDatabase,
  testDatabase,
  type TestDatabase,
} from "../support/test-database.js";

/**
 * Cenários EN, RL e CH de `api/docs/specs/entities.md` que dependem de linhas
 * reais: propriedade, constraints, cascata e a travessia recursiva.
 *
 * O que é demonstrável sem base de dados está em `entities.spec.ts` e em
 * `cursor.spec.ts`; a composição de caminhos está em
 * `shared/graph/chains.test.ts`. Aqui fica o que só a base de dados responde.
 */
let db: TestDatabase;

function app() {
  return createApp({ database: db });
}

interface Session {
  token: string;
  headers: { Authorization: string };
}

async function signUp(email: string): Promise<Session> {
  const { body } = await request(app())
    .post("/api/v1/auth/register")
    .send({ email, password: "palavra-passe-boa" })
    .expect(201);
  return {
    token: body.token,
    headers: { Authorization: `Bearer ${body.token}` },
  };
}

async function makeEntity(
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
): Promise<string> {
  const { body } = await request(app())
    .post("/api/v1/relations")
    .set(session.headers)
    .send({ sourceId, targetId, kind, weight })
    .expect(201);
  return body.relation.id;
}

async function count(table: "entities" | "relations"): Promise<number> {
  const result = await db.execute<{ count: string }>(
    sql`select count(*)::text as count from ${sql.identifier(table)}`
  );
  return Number(result.rows[0].count);
}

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

describe("POST /api/v1/entities", () => {
  // EN-01
  it("cria a entidade e não devolve o dono", async () => {
    const response = await request(app())
      .post("/api/v1/entities")
      .set(alice.headers)
      .send({ kind: "book", title: "Dune" });

    expect(response.status).toBe(201);
    expect(response.body.entity).toMatchObject({ kind: "book", title: "Dune" });
    expect(response.body.entity.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(response.body.entity.createdAt).toBe(response.body.entity.updatedAt);
    expect(response.body.entity).not.toHaveProperty("userId");
  });

  // EN-02 e EN-03 pela fronteira HTTP; a cobertura fina está em entities.spec.ts
  it("recusa um `kind` que não é slug e um título demasiado longo", async () => {
    for (const corpo of [
      { kind: "Book", title: "Dune" },
      { kind: "book", title: "a".repeat(201) },
    ]) {
      const response = await request(app())
        .post("/api/v1/entities")
        .set(alice.headers)
        .send(corpo);

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe("VALIDATION_ERROR");
    }

    expect(await count("entities")).toBe(0);
  });
});

describe("GET /api/v1/entities", () => {
  // EN-05
  it("filtra por tipo e devolve da mais recente para a mais antiga", async () => {
    await makeEntity(alice, "book", "Dune");
    await makeEntity(alice, "project", "Magrathea");
    await makeEntity(alice, "book", "Solaris");

    const { body } = await request(app())
      .get("/api/v1/entities?kind=book")
      .set(alice.headers)
      .expect(200);

    expect(body.items).toHaveLength(2);
    expect(
      body.items.every((item: { kind: string }) => item.kind === "book")
    ).toBe(true);
    // Ordenação afirmada como monotonia, não como uma sequência fixa: duas
    // linhas no mesmo instante são possíveis e o desempate é o id.
    const instants = body.items.map((item: { createdAt: string }) =>
      Date.parse(item.createdAt)
    );
    expect(instants).toEqual([...instants].sort((a, b) => b - a));
  });

  it("não devolve as entidades de outra pessoa", async () => {
    await makeEntity(bob, "book", "O livro do Bob");
    await makeEntity(alice, "book", "Dune");

    const { body } = await request(app())
      .get("/api/v1/entities")
      .set(alice.headers)
      .expect(200);

    expect(body.items).toHaveLength(1);
    expect(body.items[0].title).toBe("Dune");
  });

  // EN-06
  it("pagina sem repetir nem saltar linhas", async () => {
    for (const title of ["um", "dois", "três", "quatro", "cinco"]) {
      await makeEntity(alice, "book", title);
    }

    const visto: string[] = [];
    let cursor: string | null = null;

    for (let page = 0; page < 4; page++) {
      const query: string = cursor
        ? `/api/v1/entities?limit=2&cursor=${encodeURIComponent(cursor)}`
        : "/api/v1/entities?limit=2";
      const { body } = await request(app())
        .get(query)
        .set(alice.headers)
        .expect(200);

      visto.push(...body.items.map((item: { id: string }) => item.id));
      cursor = body.nextCursor;
      if (!cursor) break;
    }

    expect(cursor).toBeNull();
    expect(visto).toHaveLength(5);
    expect(new Set(visto).size).toBe(5);
  });

  // EN-07
  it("uma página cheia que é também a última dá uma página vazia a seguir", async () => {
    await makeEntity(alice, "book", "um");
    await makeEntity(alice, "book", "dois");

    const primeira = await request(app())
      .get("/api/v1/entities?limit=2")
      .set(alice.headers)
      .expect(200);

    expect(primeira.body.items).toHaveLength(2);
    // A página veio cheia, por isso há cursor: do lado do servidor não há
    // forma de saber que acabou sem olhar para a página seguinte.
    expect(primeira.body.nextCursor).not.toBeNull();

    const segunda = await request(app())
      .get(
        `/api/v1/entities?limit=2&cursor=${encodeURIComponent(primeira.body.nextCursor)}`
      )
      .set(alice.headers)
      .expect(200);

    expect(segunda.body.items).toEqual([]);
    expect(segunda.body.nextCursor).toBeNull();
  });

  // EN-08
  it("um cursor malformado é 400", async () => {
    const response = await request(app())
      .get("/api/v1/entities?cursor=nao-e-um-cursor")
      .set(alice.headers);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });
});

describe("GET, PATCH e DELETE /api/v1/entities/{id}", () => {
  // EN-09
  it("uma entidade de outra pessoa é 404, não 403", async () => {
    const doBob = await makeEntity(bob, "book", "O livro do Bob");

    const response = await request(app())
      .get(`/api/v1/entities/${doBob}`)
      .set(alice.headers);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("NOT_FOUND");
    // Nem a mensagem distingue «não existe» de «não é tua».
    expect(JSON.stringify(response.body)).not.toMatch(/forbidden|owner|bob/i);
  });

  // EN-14
  it("um id que não é uuid é 400", async () => {
    const response = await request(app())
      .get("/api/v1/entities/nao-e-uuid")
      .set(alice.headers);

    expect(response.status).toBe(400);
  });

  // EN-10
  it("o PATCH muda o título e mexe só no `updatedAt`", async () => {
    const id = await makeEntity(alice, "book", "Dune");
    const antes = await request(app())
      .get(`/api/v1/entities/${id}`)
      .set(alice.headers)
      .expect(200);

    const depois = await request(app())
      .patch(`/api/v1/entities/${id}`)
      .set(alice.headers)
      .send({ title: "Duna" })
      .expect(200);

    expect(depois.body.entity.title).toBe("Duna");
    expect(depois.body.entity.createdAt).toBe(antes.body.entity.createdAt);
    expect(Date.parse(depois.body.entity.updatedAt)).toBeGreaterThanOrEqual(
      Date.parse(antes.body.entity.updatedAt)
    );
    expect(depois.body.entity.updatedAt).not.toBe(antes.body.entity.createdAt);
  });

  it("o PATCH de uma entidade de outra pessoa é 404 e não altera nada", async () => {
    const doBob = await makeEntity(bob, "book", "O livro do Bob");

    await request(app())
      .patch(`/api/v1/entities/${doBob}`)
      .set(alice.headers)
      .send({ title: "roubado" })
      .expect(404);

    const intacto = await request(app())
      .get(`/api/v1/entities/${doBob}`)
      .set(bob.headers)
      .expect(200);

    expect(intacto.body.entity.title).toBe("O livro do Bob");
  });

  // EN-12
  it("o DELETE leva as arestas dos dois sentidos", async () => {
    const a = await makeEntity(alice, "book", "Dune");
    const b = await makeEntity(alice, "note", "nota");
    const c = await makeEntity(alice, "project", "Magrathea");
    await link(alice, a, b);
    await link(alice, c, a);

    expect(await count("relations")).toBe(2);

    await request(app())
      .delete(`/api/v1/entities/${a}`)
      .set(alice.headers)
      .expect(204);

    // Uma aresta órfã faria qualquer travessia que passasse por ela falhar
    // numa linha ausente.
    expect(await count("relations")).toBe(0);
    expect(await count("entities")).toBe(2);
    await request(app())
      .get(`/api/v1/entities/${a}`)
      .set(alice.headers)
      .expect(404);
  });

  // EN-13
  it("o DELETE de uma entidade de outra pessoa é 404 e a linha sobrevive", async () => {
    const doBob = await makeEntity(bob, "book", "O livro do Bob");

    await request(app())
      .delete(`/api/v1/entities/${doBob}`)
      .set(alice.headers)
      .expect(404);

    expect(await count("entities")).toBe(1);
  });
});

describe("POST /api/v1/relations", () => {
  let a: string;
  let b: string;

  beforeEach(async () => {
    a = await makeEntity(alice, "book", "Dune");
    b = await makeEntity(alice, "note", "nota");
  });

  // RL-01
  it("cria a aresta com peso 1 por omissão", async () => {
    const response = await request(app())
      .post("/api/v1/relations")
      .set(alice.headers)
      .send({ sourceId: a, targetId: b, kind: "inspired" });

    expect(response.status).toBe(201);
    expect(response.body.relation).toMatchObject({
      sourceId: a,
      targetId: b,
      kind: "inspired",
      weight: 1,
    });
  });

  // RL-02
  it("o mesmo triplo duas vezes é 409 e continua a haver uma aresta", async () => {
    await request(app())
      .post("/api/v1/relations")
      .set(alice.headers)
      .send({ sourceId: a, targetId: b, kind: "inspired" })
      .expect(201);

    const segunda = await request(app())
      .post("/api/v1/relations")
      .set(alice.headers)
      .send({ sourceId: a, targetId: b, kind: "inspired", weight: 0.5 });

    expect(segunda.status).toBe(409);
    expect(segunda.body.error.code).toBe("CONFLICT");
    expect(await count("relations")).toBe(1);
  });

  // RL-03
  it("o mesmo par com outro tipo é uma aresta nova", async () => {
    await link(alice, a, b, 1, "inspired");
    await link(alice, a, b, 1, "funded");

    expect(await count("relations")).toBe(2);
  });

  // RL-04 pela fronteira: a constraint e o Zod dizem o mesmo
  it("uma aresta para si mesma é 400", async () => {
    const response = await request(app())
      .post("/api/v1/relations")
      .set(alice.headers)
      .send({ sourceId: a, targetId: a, kind: "inspired" });

    expect(response.status).toBe(400);
    expect(await count("relations")).toBe(0);
  });

  // RL-05 — o cenário que a chave estrangeira não apanha
  it("uma ponta de outra pessoa é 404 e não escreve nada", async () => {
    const doBob = await makeEntity(bob, "book", "O livro do Bob");

    for (const corpo of [
      { sourceId: a, targetId: doBob, kind: "inspired" },
      { sourceId: doBob, targetId: a, kind: "inspired" },
    ]) {
      const response = await request(app())
        .post("/api/v1/relations")
        .set(alice.headers)
        .send(corpo);

      // A chave estrangeira passaria: a linha existe. O dono no predicado é a
      // única coisa entre as duas, e é isto que o prova.
      expect(response.status).toBe(404);
      expect(response.body.error.code).toBe("NOT_FOUND");
    }

    expect(await count("relations")).toBe(0);
  });

  // RL-07
  it("peso zero é guardado como aresta válida", async () => {
    const response = await request(app())
      .post("/api/v1/relations")
      .set(alice.headers)
      .send({ sourceId: a, targetId: b, kind: "inspired", weight: 0 });

    expect(response.status).toBe(201);
    expect(response.body.relation.weight).toBe(0);
  });

  // RL-10
  it("apagar uma relação de outra pessoa é 404 e a linha sobrevive", async () => {
    const x = await makeEntity(bob, "book", "x");
    const y = await makeEntity(bob, "note", "y");
    const doBob = await link(bob, x, y);

    await request(app())
      .delete(`/api/v1/relations/${doBob}`)
      .set(alice.headers)
      .expect(404);

    expect(await count("relations")).toBe(1);
  });

  it("apagar a própria relação é 204 e não leva as entidades", async () => {
    const id = await link(alice, a, b);

    await request(app())
      .delete(`/api/v1/relations/${id}`)
      .set(alice.headers)
      .expect(204);

    expect(await count("relations")).toBe(0);
    expect(await count("entities")).toBe(2);
  });
});

describe("GET /api/v1/entities/{id}/relations", () => {
  // RL-08 e RL-09
  it("resolve a entidade da outra ponta e marca o sentido", async () => {
    const a = await makeEntity(alice, "book", "Dune");
    const b = await makeEntity(alice, "note", "nota");
    const c = await makeEntity(alice, "project", "Magrathea");
    await link(alice, a, b);
    await link(alice, c, a);

    const saida = await request(app())
      .get(`/api/v1/entities/${a}/relations`)
      .set(alice.headers)
      .expect(200);

    expect(saida.body.items).toHaveLength(1);
    expect(saida.body.items[0].direction).toBe("out");
    expect(saida.body.items[0].entity.id).toBe(b);
    expect(saida.body.items[0].entity.title).toBe("nota");

    const entrada = await request(app())
      .get(`/api/v1/entities/${a}/relations?direction=in`)
      .set(alice.headers)
      .expect(200);

    expect(entrada.body.items).toHaveLength(1);
    expect(entrada.body.items[0].direction).toBe("in");
    expect(entrada.body.items[0].entity.id).toBe(c);

    const ambos = await request(app())
      .get(`/api/v1/entities/${a}/relations?direction=both`)
      .set(alice.headers)
      .expect(200);

    expect(ambos.body.items).toHaveLength(2);
    expect(
      ambos.body.items
        .map((item: { direction: string }) => item.direction)
        .sort()
    ).toEqual(["in", "out"]);
  });

  it("uma entidade sem arestas dá uma lista vazia, e uma de outra pessoa dá 404", async () => {
    const sozinha = await makeEntity(alice, "book", "sozinha");
    const doBob = await makeEntity(bob, "book", "do Bob");

    const vazia = await request(app())
      .get(`/api/v1/entities/${sozinha}/relations`)
      .set(alice.headers)
      .expect(200);

    expect(vazia.body.items).toEqual([]);

    // As duas respostas têm de ser distinguíveis: sem o 404, um id de outra
    // pessoa daria uma lista vazia, indistinguível de uma entidade isolada.
    await request(app())
      .get(`/api/v1/entities/${doBob}/relations`)
      .set(alice.headers)
      .expect(404);
  });
});

describe("GET /api/v1/entities/{id}/chains", () => {
  // CH-01
  it("compõe o caminho e multiplica os pesos", async () => {
    const a = await makeEntity(alice, "book", "Dune");
    const b = await makeEntity(alice, "note", "nota");
    const c = await makeEntity(alice, "project", "Magrathea");
    await link(alice, a, b, 1);
    await link(alice, b, c, 0.5);

    const { body } = await request(app())
      .get(`/api/v1/entities/${a}/chains`)
      .set(alice.headers)
      .expect(200);

    expect(body.root.id).toBe(a);
    expect(body.maxDepth).toBe(3);
    expect(body.truncated).toBe(false);
    expect(body.chains).toHaveLength(1);
    expect(body.chains[0].strength).toBeCloseTo(0.5, 6);
    expect(body.chains[0].stoppedBy).toBe("end");
    expect(
      body.chains[0].steps.map(
        (step: { entity: { id: string } }) => step.entity.id
      )
    ).toEqual([b, c]);
    // Cada passo traz a entidade resolvida: a alternativa é um N+1 inscrito
    // no contrato.
    expect(body.chains[0].steps[1].entity.title).toBe("Magrathea");
  });

  // CH-02
  it("uma bifurcação dá duas cadeias", async () => {
    const a = await makeEntity(alice, "book", "Dune");
    const b = await makeEntity(alice, "note", "b");
    const c = await makeEntity(alice, "note", "c");
    await link(alice, a, b);
    await link(alice, a, c);

    const { body } = await request(app())
      .get(`/api/v1/entities/${a}/chains`)
      .set(alice.headers)
      .expect(200);

    expect(body.chains).toHaveLength(2);
  });

  // CH-03 — o cenário que justifica o limite na recursão
  it("um ciclo termina e é marcado", async () => {
    const a = await makeEntity(alice, "book", "a");
    const b = await makeEntity(alice, "note", "b");
    await link(alice, a, b);
    await link(alice, b, a);

    const { body } = await request(app())
      .get(`/api/v1/entities/${a}/chains?depth=5`)
      .set(alice.headers)
      .expect(200);

    expect(body.chains).toHaveLength(1);
    expect(body.chains[0].stoppedBy).toBe("cycle");
    expect(body.chains[0].loopsTo).toBe(a);
  });

  // CH-04
  it("o limite de profundidade corta e diz que cortou", async () => {
    const ids: string[] = [];
    for (let i = 0; i < 7; i++) {
      ids.push(await makeEntity(alice, "note", `n${i}`));
    }
    for (let i = 0; i < 6; i++) {
      await link(alice, ids[i], ids[i + 1]);
    }

    const { body } = await request(app())
      .get(`/api/v1/entities/${ids[0]}/chains?depth=3`)
      .set(alice.headers)
      .expect(200);

    expect(body.chains).toHaveLength(1);
    expect(body.chains[0].steps).toHaveLength(3);
    expect(body.chains[0].stoppedBy).toBe("depth");
  });

  // CH-05
  it("uma profundidade fora do intervalo é 400", async () => {
    const a = await makeEntity(alice, "book", "a");

    for (const depth of ["0", "6", "abc"]) {
      await request(app())
        .get(`/api/v1/entities/${a}/chains?depth=${depth}`)
        .set(alice.headers)
        .expect(400);
    }
  });

  // CH-06
  it("uma entidade isolada não tem cadeias", async () => {
    const a = await makeEntity(alice, "book", "sozinha");

    const { body } = await request(app())
      .get(`/api/v1/entities/${a}/chains`)
      .set(alice.headers)
      .expect(200);

    expect(body.chains).toEqual([]);
    expect(body.root.id).toBe(a);
  });

  // CH-07
  it("a força manda à frente do comprimento", async () => {
    const a = await makeEntity(alice, "book", "a");
    const b = await makeEntity(alice, "note", "b");
    const c = await makeEntity(alice, "note", "c");
    const d = await makeEntity(alice, "note", "d");
    await link(alice, a, b, 0.9);
    await link(alice, a, c, 0.4);
    await link(alice, c, d, 1);

    const { body } = await request(app())
      .get(`/api/v1/entities/${a}/chains`)
      .set(alice.headers)
      .expect(200);

    expect(body.chains).toHaveLength(2);
    expect(body.chains[0].steps[0].entity.id).toBe(b);
    expect(body.chains[0].strength).toBeCloseTo(0.9, 6);
  });

  // CH-08
  it("a partir de uma entidade de outra pessoa é 404", async () => {
    const doBob = await makeEntity(bob, "book", "do Bob");

    await request(app())
      .get(`/api/v1/entities/${doBob}/chains`)
      .set(alice.headers)
      .expect(404);
  });

  // CH-09 — o dono está no predicado da parte recursiva, não só na âncora
  it("não atravessa arestas de outra pessoa", async () => {
    const a = await makeEntity(alice, "book", "a");
    const b = await makeEntity(alice, "note", "b");
    const c = await makeEntity(alice, "note", "c");
    await link(alice, a, b);

    // Uma aresta do Bob entre entidades da Alice é impossível pela API — este
    // é o insert directo que prova que a travessia não a seguiria de qualquer
    // forma, mesmo que uma rota futura a deixasse entrar.
    const bobId = await db.execute<{ id: string }>(
      sql`select user_id as id from entities where id = ${c}::uuid`
    );
    expect(bobId.rows).toHaveLength(1);

    await db.execute(sql`
      insert into relations (user_id, source_id, target_id, kind, weight)
      select u.id, ${b}::uuid, ${c}::uuid, 'intruso', 1
        from users u where u.email = 'bob@example.com'
    `);

    const { body } = await request(app())
      .get(`/api/v1/entities/${a}/chains?depth=5`)
      .set(alice.headers)
      .expect(200);

    expect(body.chains).toHaveLength(1);
    expect(body.chains[0].steps).toHaveLength(1);
    expect(body.chains[0].steps[0].entity.id).toBe(b);
  });
});
