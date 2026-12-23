import { describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../../src/app.js";

/**
 * O endpoint do estado do plano sem base de dados.
 *
 * A app é criada sem base nenhuma: se o `requireSession` deixasse de ser a
 * primeira coisa a acontecer, o teste rebentava com «DATABASE_URL is not set»
 * em vez de devolver 401.
 */
const app = () => createApp();

describe("GET /api/v1/plan/state", () => {
  it("sem sessão é 401", async () => {
    const response = await request(app()).get("/api/v1/plan/state");

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHORIZED");
  });

  for (const header of ["Basic abc", "bearer abc", "Bearer", "Bearer "]) {
    it(`cabeçalho «${header}» é 401`, async () => {
      const response = await request(app())
        .get("/api/v1/plan/state")
        .set("Authorization", header);

      expect(response.status).toBe(401);
    });
  }

  it("um POST sem sessão também é 401, e não 404", async () => {
    // O `requireSession` está montado em `/plan` e corre antes do 404. É a
    // ordem certa: um 404 aqui diria a quem não está autenticado quais os
    // métodos que existem neste caminho e quais não.
    //
    // Que a escrita não existe prova-se com sessão, em `plan.int.spec.ts`.
    const response = await request(app()).post("/api/v1/plan/state").send({});

    expect(response.status).toBe(401);
  });
});
