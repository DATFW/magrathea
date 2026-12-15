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

let db: TestDatabase;
/** Token do dono dos eventos, renovado a cada teste. */
let token: string;
/** Id de outra conta, para inserir linhas que não são do dono. */
let otherOwnerId: string;

function app() {
  return createApp({ database: db });
}

/** Cria uma conta e devolve o token e o id. */
async function signUp(email: string): Promise<{ token: string; id: string }> {
  const { body } = await request(app())
    .post("/api/v1/auth/register")
    .send({ email, password: "palavra-passe-boa" })
    .expect(201);
  return { token: body.token, id: body.user.id };
}

/** Pedido já autenticado como o dono. */
function asOwner(method: "get" | "post", path: string) {
  return request(app())[method](path).set("Authorization", `Bearer ${token}`);
}

async function countEvents(): Promise<number> {
  const result = await db.execute<{ count: string }>(
    sql`select count(*)::text as count from plan_events`
  );
  return Number(result.rows[0].count);
}

beforeAll(() => {
  db = testDatabase();
});

beforeEach(async () => {
  await resetDatabase(db);
  token = (await signUp("owner@example.com")).token;
  otherOwnerId = (await signUp("outro@example.com")).id;
});

afterAll(async () => {
  await closeTestDatabase();
});

describe("POST /api/v1/events", () => {
  // EV-01
  it("stores a balance observation and returns it with a sequence", async () => {
    const response = await asOwner("post", "/api/v1/events").send({
      type: "balance.observed",
      occurredAt: "2026-11-30T10:00:00.000Z",
      payload: { month: 5, balance: 4300 },
    });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      seq: 1,
      type: "balance.observed",
      occurredAt: "2026-11-30T10:00:00.000Z",
      payload: { month: 5, balance: 4300 },
    });
    expect(response.body.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(typeof response.body.recordedAt).toBe("string");
    // O identificador do dono não é projetado.
    expect(response.body).not.toHaveProperty("userId");
    expect(await countEvents()).toBe(1);
  });

  // EV-02
  it("rejects an unknown type and writes no row", async () => {
    const response = await asOwner("post", "/api/v1/events").send({
      type: "balance.guessed",
      occurredAt: "2026-11-30T10:00:00.000Z",
      payload: { month: 5, balance: 4300 },
    });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
    expect(await countEvents()).toBe(0);
  });

  // EV-03
  it("rejects a month outside the 66-month plan and writes no row", async () => {
    for (const month of [0, 67]) {
      const response = await asOwner("post", "/api/v1/events").send({
        type: "balance.observed",
        occurredAt: "2026-11-30T10:00:00.000Z",
        payload: { month, balance: 4300 },
      });

      expect(response.status, `month ${month}`).toBe(400);
    }
    expect(await countEvents()).toBe(0);
  });

  // EV-04
  it("rejects a negative expense amount and writes no row", async () => {
    const response = await asOwner("post", "/api/v1/events").send({
      type: "expense.recorded",
      occurredAt: "2026-11-30T10:00:00.000Z",
      payload: { month: 6, label: "mobília", amount: -600 },
    });

    expect(response.status).toBe(400);
    expect(response.body.error.details).toBeDefined();
    expect(await countEvents()).toBe(0);
  });

  // EV-08
  it("rejects an unknown payload field and writes no row", async () => {
    const response = await asOwner("post", "/api/v1/events").send({
      type: "balance.observed",
      occurredAt: "2026-11-30T10:00:00.000Z",
      payload: { month: 5, balance: 4300, currency: "EUR" },
    });

    expect(response.status).toBe(400);
    expect(await countEvents()).toBe(0);
  });

  // EV-07 / AU-12
  it("refuses an unknown token and writes no row", async () => {
    const response = await request(app())
      .post("/api/v1/events")
      .set("Authorization", `Bearer ${"f".repeat(64)}`)
      .send({
        type: "balance.observed",
        occurredAt: "2026-11-30T10:00:00.000Z",
        payload: { month: 5, balance: 4300 },
      });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHORIZED");
    expect(await countEvents()).toBe(0);
  });
});

describe("GET /api/v1/events", () => {
  async function seed(): Promise<void> {
    for (const month of [1, 2, 3]) {
      await asOwner("post", "/api/v1/events")
        .send({
          type: "balance.observed",
          occurredAt: `2026-0${month}-01T00:00:00.000Z`,
          payload: { month, balance: month * 100 },
        })
        .expect(201);
    }
  }

  // EV-05
  it("returns only the actor's events, in sequence order", async () => {
    await seed();

    // Um evento de outro dono, inserido por fora para não depender do ator.
    await db.execute(sql`
      insert into plan_events (user_id, type, occurred_at, payload)
      values (${otherOwnerId}, 'balance.observed', now(), '{"month":9,"balance":1}')
    `);

    const response = await asOwner("get", "/api/v1/events");

    expect(response.status).toBe(200);
    expect(response.body.items).toHaveLength(3);
    expect(response.body.items.map((e: { seq: number }) => e.seq)).toEqual([
      1, 2, 3,
    ]);
    expect(
      response.body.items.map(
        (e: { payload: { month: number } }) => e.payload.month
      )
    ).toEqual([1, 2, 3]);
    expect(response.body.nextCursor).toBeNull();
  });

  // EV-06
  it("honours limit and after, and reports the next cursor", async () => {
    await seed();

    const first = await asOwner("get", "/api/v1/events?limit=2");
    expect(first.status).toBe(200);
    expect(first.body.items.map((e: { seq: number }) => e.seq)).toEqual([1, 2]);
    expect(first.body.nextCursor).toBe(2);

    const second = await asOwner(
      "get",
      `/api/v1/events?limit=2&after=${first.body.nextCursor}`
    );
    expect(second.body.items.map((e: { seq: number }) => e.seq)).toEqual([3]);
    // Página curta: o registo esgotou, não há cursor seguinte.
    expect(second.body.nextCursor).toBeNull();
  });

  // AU-13
  it("não mostra os eventos de outra conta", async () => {
    await seed();

    const outro = await request(app())
      .post("/api/v1/auth/login")
      .send({ email: "outro@example.com", password: "palavra-passe-boa" })
      .expect(200);

    const resposta = await request(app())
      .get("/api/v1/events")
      .set("Authorization", `Bearer ${outro.body.token}`);

    expect(resposta.status).toBe(200);
    expect(resposta.body.items).toEqual([]);
    // E os três eventos do dono continuam lá.
    expect(await countEvents()).toBe(3);
  });

  it("rejects a limit above the contract ceiling", async () => {
    const response = await asOwner("get", "/api/v1/events?limit=201");

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });
});
