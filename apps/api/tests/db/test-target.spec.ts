import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resolveTestDatabaseUrl } from "../../src/db/test-target.js";

/**
 * Testes de caracterização da guarda do alvo de testes.
 *
 * A implementação já existia quando estes testes foram escritos, por isso não
 * há Red a provar aqui — a norma manda caracterizar em vez de fabricar uma
 * falha. O que estes testes seguram é a propriedade que torna o gate seguro:
 * nenhuma base de dados que não seja o contentor descartável consegue passar.
 */

const VALID =
  "postgresql://plano_test:plano_test@127.0.0.1:55432/plano_financeiro_test";

let saved: Record<string, string | undefined>;

beforeEach(() => {
  saved = {
    NODE_ENV: process.env.NODE_ENV,
    DATABASE_URL_TEST: process.env.DATABASE_URL_TEST,
  };
  process.env.NODE_ENV = "test";
  process.env.DATABASE_URL_TEST = VALID;
});

afterEach(() => {
  for (const [key, value] of Object.entries(saved)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

describe("resolveTestDatabaseUrl", () => {
  it("accepts the Docker test service", () => {
    expect(resolveTestDatabaseUrl()).toBe(VALID);
  });

  it("refuses to resolve anything outside NODE_ENV=test", () => {
    process.env.NODE_ENV = "production";
    expect(() => resolveTestDatabaseUrl()).toThrow(/NODE_ENV/);
  });

  it("refuses a missing DATABASE_URL_TEST instead of falling back", () => {
    delete process.env.DATABASE_URL_TEST;
    expect(() => resolveTestDatabaseUrl()).toThrow(/DATABASE_URL_TEST/);
  });

  it("refuses a host PostgreSQL on the default port", () => {
    process.env.DATABASE_URL_TEST =
      "postgresql://plano_test:plano_test@127.0.0.1:5432/plano_financeiro_test";
    expect(() => resolveTestDatabaseUrl()).toThrow(/port 55432/);
  });

  // Esta é a razão de a guarda existir: o sufixo `_test` no nome não é prova de
  // nada. Uma base de produção chamada assim passaria por qualquer verificação
  // que se limitasse ao sufixo — e seria truncada pelos testes.
  it("refuses a database whose name merely ends in _test", () => {
    process.env.DATABASE_URL_TEST =
      "postgresql://app:app@127.0.0.1:55432/producao_test";
    expect(() => resolveTestDatabaseUrl()).toThrow(
      /Refusing to use database "producao_test"/
    );
  });

  it("refuses a malformed URL", () => {
    process.env.DATABASE_URL_TEST = "not a url";
    expect(() => resolveTestDatabaseUrl()).toThrow(/valid URL/);
  });
});
