import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";

describe("GET /api/v1/health", () => {
  it("devolve 200 com o estado do serviço", async () => {
    const response = await request(createApp()).get("/api/v1/health");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      status: "ok",
      uptimeSeconds: expect.any(Number),
    });
  });
});

describe("contrato de erros", () => {
  it("devolve 404 com a forma do contrato numa rota desconhecida", async () => {
    const response = await request(createApp()).get("/api/v1/nao-existe");

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: { code: "NOT_FOUND", message: "Unknown route" },
    });
  });

  it("devolve 400 quando o JSON do corpo está malformado", async () => {
    const response = await request(createApp())
      .post("/api/v1/health")
      .set("Content-Type", "application/json")
      .send("{isto nao e json");

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("não expõe pilha nem detalhes internos numa falha inesperada", async () => {
    const app = createApp();
    const response = await request(app).get("/api/v1/explode");

    expect(response.body.error).not.toHaveProperty("stack");
    expect(JSON.stringify(response.body)).not.toMatch(/at .*\.ts:/);
  });
});

describe("servir o cliente compilado", () => {
  it("serve ficheiros estáticos antes de dar 404", async () => {
    const app = createApp({ clientDir: "apps/api/tests/fixtures/client" });
    const response = await request(app).get("/index.html");

    expect(response.status).toBe(200);
    expect(response.text).toContain("plano");
  });

  it("mantém a API a responder quando o estático está montado", async () => {
    const app = createApp({ clientDir: "apps/api/tests/fixtures/client" });

    expect((await request(app).get("/api/v1/health")).status).toBe(200);
    expect((await request(app).get("/api/v1/nada")).status).toBe(404);
  });
});
