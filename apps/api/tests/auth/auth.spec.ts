import { describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../../src/app.js";

/**
 * Contrato da autenticação sem base de dados.
 *
 * A app é criada sem injectar base nenhuma. Tudo o que estes testes exercem é
 * recusado **antes** de a persistência ser tocada: o Zod corre antes do
 * `databaseFor`, e o `requireSession` falha no cabeçalho antes de procurar a
 * sessão. Se algum destes caminhos passasse a ir à base, o teste rebentaria com
 * «DATABASE_URL is not set» — o que o torna também uma guarda contra uma
 * validação que deixe de ser a primeira coisa a acontecer.
 *
 * O resto da autenticação — o que depende de linhas reais — está em
 * `auth.int.spec.ts` e precisa do PostgreSQL em Docker.
 */
const app = () => createApp();

describe("entrada recusada antes da base de dados", () => {
  const casos: [string, Record<string, unknown>][] = [
    ["email malformado", { email: "nao-e-email", password: "palavra-passe" }],
    ["email em falta", { password: "palavra-passe" }],
    ["palavra-passe em falta", { email: "a@example.com" }],
    ["palavra-passe curta", { email: "a@example.com", password: "1234567" }],
    [
      "palavra-passe acima de 72 bytes",
      { email: "a@example.com", password: "a".repeat(73) },
    ],
    [
      "72 bytes em acentos",
      { email: "a@example.com", password: "ã".repeat(37) },
    ],
    [
      "campo desconhecido",
      { email: "a@example.com", password: "palavra-passe", admin: true },
    ],
  ];

  for (const [nome, corpo] of casos) {
    it(`register: ${nome} → 400`, async () => {
      const response = await request(app())
        .post("/api/v1/auth/register")
        .send(corpo);

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe("VALIDATION_ERROR");
      expect(response.body.error.details).toBeDefined();
    });
  }

  it("login: corpo malformado é 400, não 401", async () => {
    // A forma do pedido estar errada não diz nada sobre credenciais.
    const response = await request(app())
      .post("/api/v1/auth/login")
      .send({ email: "nao-e-email" });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("nenhuma resposta de erro devolve a palavra-passe enviada", async () => {
    const response = await request(app())
      .post("/api/v1/auth/register")
      .send({ email: "nao-e-email", password: "segredo-que-nao-pode-voltar" });

    expect(JSON.stringify(response.body)).not.toContain(
      "segredo-que-nao-pode-voltar"
    );
  });
});

describe("rotas protegidas sem sessão", () => {
  const protegidas: [string, "get" | "post" | "delete", string][] = [
    ["auth.me", "get", "/api/v1/auth/me"],
    ["auth.session", "delete", "/api/v1/auth/session"],
    ["events.list", "get", "/api/v1/events"],
    ["events.create", "post", "/api/v1/events"],
  ];

  for (const [nome, metodo, caminho] of protegidas) {
    it(`${nome}: sem cabeçalho → 401`, async () => {
      const response = await request(app())[metodo](caminho);

      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe("UNAUTHORIZED");
    });
  }

  const malformados = [
    "Basic abc",
    "bearer abc",
    "Bearer",
    "Bearer ",
    "Bearer a b",
    "abc",
  ];

  for (const header of malformados) {
    it(`cabeçalho «${header}» → 401`, async () => {
      const response = await request(app())
        .get("/api/v1/auth/me")
        .set("Authorization", header);

      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe("UNAUTHORIZED");
    });
  }

  /**
   * AU-12. A ordem importa: a sessão é verificada antes do corpo. Um pedido sem
   * sessão com um corpo inválido tem de ser 401 e não 400 — senão o 400 diria a
   * quem não está autenticado que a rota existe e que forma espera.
   */
  it("events: sem sessão e com corpo inválido é 401, não 400", async () => {
    const response = await request(app())
      .post("/api/v1/events")
      .send({ type: "nao-existe" });

    expect(response.status).toBe(401);
  });
});

describe("rotas públicas", () => {
  it("health continua pública", async () => {
    await request(app()).get("/api/v1/health").expect(200);
  });

  it("um token num pedido público não o faz falhar", async () => {
    // A norma pede que credenciais inválidas sejam recusadas em rotas opcionais;
    // numa rota pública, o cabeçalho é simplesmente ignorado.
    await request(app())
      .get("/api/v1/health")
      .set("Authorization", `Bearer ${"f".repeat(64)}`)
      .expect(200);
  });
});
