import { describe, expect, it } from "vitest";
import { driverError } from "../../src/errors/driver-error.js";

/**
 * Este módulo nasceu de um defeito real e o teste existe para o prender.
 *
 * O `drizzle-orm` embrulha o erro do `pg` num `DrizzleQueryError` e põe o
 * original em `cause`. Quatro rotas reconheciam a violação de unicidade por
 * `error.code` e, a partir dessa versão, davam 500 onde o contrato diz 409 —
 * sem nada nos registos, porque `undefined === "23505"` não é um erro, é
 * apenas falso. O caso que importa é o segundo: um erro embrulhado.
 */

/** Imita o que o drizzle atira: a consulta à superfície, o driver em baixo. */
class ErroEmbrulhado extends Error {
  constructor(
    public query: string,
    cause: unknown
  ) {
    super("Failed query", { cause });
  }
}

const violacao = () =>
  Object.assign(
    new Error(
      'duplicate key value violates unique constraint "users_email_unique"'
    ),
    {
      code: "23505",
      constraint: "users_email_unique",
    }
  );

describe("driverError", () => {
  it("lê o código à superfície", () => {
    expect(driverError(violacao())).toEqual({
      code: "23505",
      constraint: "users_email_unique",
    });
  });

  it("encontra o código por baixo do embrulho do ORM", () => {
    const embrulhado = new ErroEmbrulhado("insert into users ...", violacao());

    expect(driverError(embrulhado)).toEqual({
      code: "23505",
      constraint: "users_email_unique",
    });
  });

  it("desce mais do que um nível", () => {
    const fundo = new ErroEmbrulhado("x", new ErroEmbrulhado("y", violacao()));

    expect(driverError(fundo).code).toBe("23505");
  });

  it("devolve vazio quando não há código, e não rebenta", () => {
    expect(driverError(new Error("sem código"))).toEqual({});
    expect(driverError("uma string")).toEqual({});
    expect(driverError(null)).toEqual({});
    expect(driverError(undefined)).toEqual({});
  });

  it("não fica preso numa cadeia circular", () => {
    const a = new Error("a");
    const b = new Error("b", { cause: a });
    (a as { cause?: unknown }).cause = b;

    expect(driverError(a)).toEqual({});
  });

  it("ignora um código que não é texto", () => {
    // O `pg` dá sempre texto. Um número aqui é um objecto que passou por
    // serialização, e tratá-lo como código seria adivinhar.
    expect(driverError(Object.assign(new Error("x"), { code: 23505 }))).toEqual(
      {}
    );
  });
});
