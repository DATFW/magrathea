import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { sql } from "drizzle-orm";
import { createApp } from "../../src/app.js";
import { DEFAULT_ASSUMPTIONS } from "../../../../packages/engines/finance/defaults.js";
import {
  closeTestDatabase,
  resetDatabase,
  testDatabase,
  type TestDatabase,
} from "../support/test-database.js";

/**
 * Cenários PS de `api/docs/specs/plan-state.md`.
 *
 * O fold está demonstrado em `shared/finance/fold.test.ts` e a migração em
 * `migration.spec.ts`, os dois sem base de dados. Aqui fica o que só a base
 * responde: a propriedade do registo, a ordem de `seq` vinda da sequência real,
 * e uma linha com um tipo que o fold não conhece.
 */
let db: TestDatabase;

function app() {
  return createApp({ database: db });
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

async function append(
  session: Session,
  type: string,
  payload: unknown,
  occurredAt = "2026-12-01T18:00:00.000Z"
): Promise<string> {
  const { body } = await request(app())
    .post("/api/v1/events")
    .set(session.headers)
    .send({ type, occurredAt, payload })
    .expect(201);
  return body.id;
}

function state(session: Session) {
  return request(app()).get("/api/v1/plan/state").set(session.headers);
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

describe("GET /api/v1/plan/state", () => {
  // PS-01
  it("sem eventos devolve os valores por omissão", async () => {
    const { body } = await state(alice).expect(200);

    expect(body.state.assumptions).toEqual(DEFAULT_ASSUMPTIONS);
    expect(body.state.overrides).toEqual({});
    expect(body.state.strategies).toEqual([]);
    expect(body.events).toEqual({ count: 0, lastSeq: null });
    expect(body.ignored).toEqual([]);
  });

  // PS-02
  it("dobra os eventos acrescentados", async () => {
    await append(alice, "assumption.changed", { key: "rent2026", value: 520 });
    await append(alice, "balance.observed", { month: 2, balance: 3700 });
    await append(alice, "expense.recorded", {
      month: 3,
      label: "Dentista",
      amount: 80,
    });

    const { body } = await state(alice).expect(200);

    expect(body.state.assumptions.rent2026).toBe(520);
    expect(body.state.overrides["2"]).toEqual({ balance: 3700 });
    expect(body.state.overrides["3"].entries).toHaveLength(1);
    expect(body.state.overrides["3"].entries[0].amount).toBe(-80);
    expect(body.events.count).toBe(3);
    expect(body.events.lastSeq).toBeGreaterThan(0);
  });

  it("o id da entrada é o id do evento que a criou", async () => {
    const id = await append(alice, "expense.recorded", {
      month: 3,
      label: "Dentista",
      amount: 80,
    });

    const { body } = await state(alice).expect(200);

    expect(body.state.overrides["3"].entries[0].id).toBe(id);
  });

  it("e é esse id que `entry.removed` aceita", async () => {
    // É o ciclo completo: a entrada criada por um evento é removida por outro
    // que a referencia pelo id que o primeiro gerou. Sem este encadeamento, o
    // `entry.removed` não teria nenhuma forma de nomear o que remove.
    const id = await append(alice, "expense.recorded", {
      month: 3,
      label: "Dentista",
      amount: 80,
    });
    await append(alice, "entry.removed", { entryId: id });

    const { body } = await state(alice).expect(200);

    expect(body.state.overrides).toEqual({});
    expect(body.ignored).toEqual([]);
  });

  // PS-03
  it("não dobra os eventos de outra pessoa", async () => {
    await append(bob, "assumption.changed", { key: "rent2026", value: 999 });
    await append(alice, "balance.observed", { month: 2, balance: 3700 });

    const { body } = await state(alice).expect(200);

    expect(body.state.assumptions.rent2026).toBe(DEFAULT_ASSUMPTIONS.rent2026);
    expect(body.events.count).toBe(1);
  });

  // PS-04
  it("sem sessão é 401", async () => {
    await request(app()).get("/api/v1/plan/state").expect(401);
  });

  it("não há escrita neste caminho, nem com sessão", async () => {
    // As escritas entram em POST /events. Um segundo escritor sem registo é o
    // que esta ausência existe para impedir.
    await request(app())
      .post("/api/v1/plan/state")
      .set(alice.headers)
      .send({})
      .expect(404);
  });

  // PS-05 — a razão de `seq` existir ao lado de `occurredAt`
  it("a correção mais recente ganha, mesmo sendo sobre um mês anterior", async () => {
    await append(
      alice,
      "balance.observed",
      { month: 2, balance: 3000 },
      "2026-08-31T23:00:00.000Z"
    );
    await append(
      alice,
      "expense.recorded",
      { month: 5, label: "Natal", amount: 200 },
      "2026-11-20T10:00:00.000Z"
    );
    // Lançado hoje, sobre agosto: o facto é antigo, o conhecimento é novo.
    await append(
      alice,
      "balance.observed",
      { month: 2, balance: 3700 },
      "2026-08-31T23:00:00.000Z"
    );

    const { body } = await state(alice).expect(200);

    // Se o fold ordenasse por `occurredAt`, os dois saldos de agosto estariam
    // empatados e o resultado seria arbitrário.
    expect(body.state.overrides["2"].balance).toBe(3700);
  });

  // PS-06
  it("uma linha com um tipo desconhecido é relatada, não um 500", async () => {
    await append(alice, "balance.observed", { month: 2, balance: 3700 });

    // Inserção directa: nenhuma rota aceita este tipo, e é esse o ponto — o
    // registo é imutável e pode sobreviver a um tipo que uma entrega removeu.
    await db.execute(sql`
      insert into plan_events (user_id, type, occurred_at, payload)
      select u.id, 'plano.inventado', now(), '{"o":"que"}'::jsonb
        from users u where u.email = 'alice@example.com'
    `);

    const { body } = await state(alice).expect(200);

    expect(body.state.overrides["2"].balance).toBe(3700);
    expect(body.events.count).toBe(2);
    expect(body.ignored).toHaveLength(1);
    expect(body.ignored[0].type).toBe("plano.inventado");
    expect(body.ignored[0].reason).toContain("unknown event type");
  });

  it("um payload gravado à mão com o mês fora do intervalo também é relatado", async () => {
    await db.execute(sql`
      insert into plan_events (user_id, type, occurred_at, payload)
      select u.id, 'balance.observed', now(), '{"month":99,"balance":1}'::jsonb
        from users u where u.email = 'alice@example.com'
    `);

    const { body } = await state(alice).expect(200);

    expect(body.state.overrides).toEqual({});
    expect(body.ignored).toHaveLength(1);
  });
});

describe("o ciclo completo: migrar e ler de volta", () => {
  it("os eventos da migração reconstroem o estado pela API", async () => {
    // O equivalente ao que o cliente fará no dia da migração: o estado local
    // vira eventos, os eventos vão para POST /events, e GET /plan/state devolve
    // o mesmo estado. A ida e volta pura está em `fold.test.ts`; esta é a
    // mesma propriedade com a base de dados e a sequência real no meio.
    const eventos = [
      { type: "assumption.changed", payload: { key: "rent2026", value: 520 } },
      { type: "assumption.changed", payload: { key: "btcMonthly", value: 0 } },
      { type: "balance.observed", payload: { month: 2, balance: 3700 } },
      { type: "balance.observed", payload: { month: 5, balance: 4300 } },
      { type: "salary.observed", payload: { month: 5, income: 2100 } },
      { type: "costs.observed", payload: { month: 5, fixedCosts: 870 } },
      { type: "bitcoin.skipped", payload: { month: 5, skipped: true } },
      {
        type: "expense.recorded",
        payload: { month: 5, label: "Dentista", amount: 80 },
      },
      {
        type: "strategy.toggled",
        payload: { strategyId: "br-loan", enabled: true },
      },
    ];

    for (const evento of eventos) {
      await append(alice, evento.type, evento.payload);
    }

    const { body } = await state(alice).expect(200);

    expect(body.ignored).toEqual([]);
    expect(body.events.count).toBe(eventos.length);
    expect(body.state.assumptions.rent2026).toBe(520);
    expect(body.state.assumptions.btcMonthly).toBe(0);
    expect(body.state.overrides["2"]).toEqual({ balance: 3700 });
    expect(body.state.overrides["5"]).toMatchObject({
      income: 2100,
      fixedCosts: 870,
      balance: 4300,
      skipBitcoin: true,
    });
    expect(body.state.overrides["5"].entries[0].amount).toBe(-80);
    expect(body.state.strategies).toEqual(["br-loan"]);
  });
});
