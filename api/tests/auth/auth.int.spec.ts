import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { eq, sql } from "drizzle-orm";
import { createApp } from "../../src/app.js";
import { sessions } from "../../src/db/schema.js";
import { hashToken } from "../../src/modules/auth/credentials.js";
import {
  closeTestDatabase,
  resetDatabase,
  testDatabase,
  type TestDatabase,
} from "../support/test-database.js";

let db: TestDatabase;

function app() {
  return createApp({ database: db });
}

const ALICE = {
  email: "alice@example.com",
  password: "palavra-passe-boa",
  name: "Alice",
};

async function countSessions(): Promise<number> {
  const result = await db.execute<{ count: string }>(
    sql`select count(*)::text as count from sessions`
  );
  return Number(result.rows[0].count);
}

async function countUsers(): Promise<number> {
  const result = await db.execute<{ count: string }>(
    sql`select count(*)::text as count from users`
  );
  return Number(result.rows[0].count);
}

beforeAll(() => {
  db = testDatabase();
});

beforeEach(async () => {
  await resetDatabase(db);
});

afterAll(async () => {
  await closeTestDatabase();
});

describe("POST /api/v1/auth/register", () => {
  // AU-01
  it("cria a conta, emite uma sessão e nunca devolve o hash", async () => {
    const response = await request(app())
      .post("/api/v1/auth/register")
      .send(ALICE);

    expect(response.status).toBe(201);
    expect(response.body.token).toMatch(/^[0-9a-f]{64}$/);
    expect(response.body.user).toMatchObject({
      email: "alice@example.com",
      name: "Alice",
    });
    expect(response.body.user.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(response.body.user).not.toHaveProperty("passwordHash");
    expect(JSON.stringify(response.body)).not.toContain(ALICE.password);
    expect(await countUsers()).toBe(1);
    expect(await countSessions()).toBe(1);
  });

  // AU-11
  it("guarda o resumo do token, nunca o token", async () => {
    const { body } = await request(app())
      .post("/api/v1/auth/register")
      .send(ALICE)
      .expect(201);

    const rows = await db.select().from(sessions);
    expect(rows).toHaveLength(1);
    expect(rows[0].tokenHash).not.toBe(body.token);
    expect(rows[0].tokenHash).toBe(hashToken(body.token));

    // E o token em claro não existe em lado nenhum da tabela.
    const raw = await db.execute<{ hit: string }>(
      sql`select count(*)::text as hit from sessions where token_hash = ${body.token}`
    );
    expect(Number(raw.rows[0].hit)).toBe(0);
  });

  // AU-02
  it("recusa o mesmo email duas vezes e não cria segunda conta", async () => {
    await request(app()).post("/api/v1/auth/register").send(ALICE).expect(201);

    const second = await request(app())
      .post("/api/v1/auth/register")
      .send({ ...ALICE, name: "Outra" });

    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe("CONFLICT");
    expect(await countUsers()).toBe(1);
  });

  it("trata o email como insensível a maiúsculas e a espaços", async () => {
    await request(app()).post("/api/v1/auth/register").send(ALICE).expect(201);

    const second = await request(app())
      .post("/api/v1/auth/register")
      .send({ ...ALICE, email: "  ALICE@Example.COM  " });

    expect(second.status).toBe(409);
    expect(await countUsers()).toBe(1);
  });

  // AU-06
  it("recusa uma palavra-passe acima de 72 bytes sem a truncar", async () => {
    const response = await request(app())
      .post("/api/v1/auth/register")
      .send({ ...ALICE, password: "a".repeat(73) });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
    expect(await countUsers()).toBe(0);
  });

  it("conta a palavra-passe em bytes: 37 acentos são 74 bytes", async () => {
    const response = await request(app())
      .post("/api/v1/auth/register")
      .send({ ...ALICE, password: "ã".repeat(37) });

    expect(response.status).toBe(400);
    expect(await countUsers()).toBe(0);
  });

  it("recusa uma palavra-passe curta e um email malformado", async () => {
    await request(app())
      .post("/api/v1/auth/register")
      .send({ ...ALICE, password: "1234567" })
      .expect(400);

    await request(app())
      .post("/api/v1/auth/register")
      .send({ ...ALICE, email: "nao-e-email" })
      .expect(400);

    expect(await countUsers()).toBe(0);
  });
});

describe("POST /api/v1/auth/login", () => {
  beforeEach(async () => {
    await request(app()).post("/api/v1/auth/register").send(ALICE).expect(201);
  });

  // AU-03
  it("emite uma sessão nova, diferente da do registo", async () => {
    const before = await db.select().from(sessions);

    const response = await request(app())
      .post("/api/v1/auth/login")
      .send({ email: ALICE.email, password: ALICE.password });

    expect(response.status).toBe(200);
    expect(response.body.token).toMatch(/^[0-9a-f]{64}$/);
    // A sessão do registo continua válida: a mesma pessoa usa dois aparelhos.
    expect(await countSessions()).toBe(2);
    expect(response.body.token).not.toBe(before[0].tokenHash);
  });

  // AU-04
  it("recusa a palavra-passe errada sem criar sessão", async () => {
    const response = await request(app())
      .post("/api/v1/auth/login")
      .send({ email: ALICE.email, password: "palavra-passe-errada" });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHORIZED");
    expect(await countSessions()).toBe(1);
  });

  // AU-05
  it("dá a mesma resposta para email desconhecido e palavra-passe errada", async () => {
    const desconhecido = await request(app())
      .post("/api/v1/auth/login")
      .send({ email: "ninguem@example.com", password: ALICE.password });

    const errada = await request(app())
      .post("/api/v1/auth/login")
      .send({ email: ALICE.email, password: "palavra-passe-errada" });

    expect(desconhecido.status).toBe(errada.status);
    expect(desconhecido.body).toEqual(errada.body);
    // Nenhuma das respostas diz se a conta existe.
    expect(JSON.stringify(desconhecido.body)).not.toMatch(/not found|unknown/i);
    expect(await countSessions()).toBe(1);
  });
});

describe("GET /api/v1/auth/me", () => {
  let token: string;

  beforeEach(async () => {
    const { body } = await request(app())
      .post("/api/v1/auth/register")
      .send(ALICE)
      .expect(201);
    token = body.token;
  });

  // AU-07
  it("devolve a conta com um token válido", async () => {
    const response = await request(app())
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.user.email).toBe("alice@example.com");
    expect(response.body.user).not.toHaveProperty("passwordHash");
  });

  // AU-08
  it("recusa sem cabeçalho, com cabeçalho malformado, ou com token desconhecido", async () => {
    const casos: [string, string | null][] = [
      ["sem cabeçalho", null],
      ["sem Bearer", token],
      ["Basic", `Basic ${token}`],
      ["minúsculas", `bearer ${token}`],
      ["vazio", "Bearer "],
      ["dois segmentos", `Bearer ${token} extra`],
      ["desconhecido", `Bearer ${"f".repeat(64)}`],
    ];

    for (const [nome, header] of casos) {
      const pedido = request(app()).get("/api/v1/auth/me");
      if (header !== null) pedido.set("Authorization", header);
      const response = await pedido;

      expect(response.status, nome).toBe(401);
      expect(response.body.error.code, nome).toBe("UNAUTHORIZED");
    }
  });

  // AU-09
  it("recusa uma sessão expirada", async () => {
    await db
      .update(sessions)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(sessions.tokenHash, hashToken(token)));

    const response = await request(app())
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(401);
  });
});

describe("DELETE /api/v1/auth/session", () => {
  // AU-10
  it("revoga a sessão; o mesmo token deixa de servir", async () => {
    const { body } = await request(app())
      .post("/api/v1/auth/register")
      .send(ALICE)
      .expect(201);

    await request(app())
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${body.token}`)
      .expect(200);

    await request(app())
      .delete("/api/v1/auth/session")
      .set("Authorization", `Bearer ${body.token}`)
      .expect(204);

    expect(await countSessions()).toBe(0);

    await request(app())
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${body.token}`)
      .expect(401);
  });

  it("não revoga as outras sessões da mesma conta", async () => {
    const primeira = await request(app())
      .post("/api/v1/auth/register")
      .send(ALICE)
      .expect(201);

    const segunda = await request(app())
      .post("/api/v1/auth/login")
      .send({ email: ALICE.email, password: ALICE.password })
      .expect(200);

    await request(app())
      .delete("/api/v1/auth/session")
      .set("Authorization", `Bearer ${primeira.body.token}`)
      .expect(204);

    await request(app())
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${segunda.body.token}`)
      .expect(200);
  });
});
