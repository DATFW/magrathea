import { describe, expect, it } from "vitest";
import {
  decodeCursor,
  encodeCursor,
} from "../../src/modules/entities/cursor.js";

/**
 * O cursor da listagem, sem base de dados.
 *
 * É um módulo puro, e é o tipo de código onde um erro não dá erro nenhum — dá
 * uma página que salta linhas em silêncio.
 */
describe("ida e volta", () => {
  it("devolve o mesmo instante e o mesmo id", () => {
    const row = {
      createdAt: new Date("2026-12-01T18:30:00.000Z"),
      id: "6f2b7f1e-9c4a-4d3b-8e5f-1a2b3c4d5e6f",
    };

    const decoded = decodeCursor(encodeCursor(row));

    expect(decoded).not.toBeNull();
    expect(decoded?.id).toBe(row.id);
    expect(decoded?.createdAt.toISOString()).toBe(row.createdAt.toISOString());
  });

  it("não expõe o instante nem o id no texto do cursor", () => {
    // Opaco não é segurança, é contrato: um cursor legível convida a
    // aritmética do lado do cliente, e é essa aritmética que parte.
    const cursor = encodeCursor({
      createdAt: new Date("2026-12-01T18:30:00.000Z"),
      id: "6f2b7f1e-9c4a-4d3b-8e5f-1a2b3c4d5e6f",
    });

    expect(cursor).not.toContain("2026");
    expect(cursor).not.toContain("6f2b7f1e");
  });
});

describe("cursores que não servem", () => {
  const maus: [string, string][] = [
    ["texto que não é base64url", "não-é-um-cursor!!"],
    ["base64url de lixo", Buffer.from("lixo", "utf8").toString("base64url")],
    [
      "sem separador",
      Buffer.from("2026-12-01T18:30:00.000Z", "utf8").toString("base64url"),
    ],
    [
      "três partes",
      Buffer.from("2026-12-01T18:30:00.000Z|a|b", "utf8").toString("base64url"),
    ],
    [
      "id que não é uuid",
      Buffer.from("2026-12-01T18:30:00.000Z|abc", "utf8").toString("base64url"),
    ],
    [
      "instante inválido",
      Buffer.from(
        "não-é-data|6f2b7f1e-9c4a-4d3b-8e5f-1a2b3c4d5e6f",
        "utf8"
      ).toString("base64url"),
    ],
    [
      "ano solto em vez de instante",
      Buffer.from("2026|6f2b7f1e-9c4a-4d3b-8e5f-1a2b3c4d5e6f", "utf8").toString(
        "base64url"
      ),
    ],
    [
      "data legível por `new Date` mas não ISO",
      Buffer.from(
        "Dec 1 2026|6f2b7f1e-9c4a-4d3b-8e5f-1a2b3c4d5e6f",
        "utf8"
      ).toString("base64url"),
    ],
    ["vazio", ""],
  ];

  for (const [nome, valor] of maus) {
    it(`${nome} → null`, () => {
      expect(decodeCursor(valor)).toBeNull();
    });
  }

  it("nunca rebenta: devolve null em vez de lançar", () => {
    for (const [, valor] of maus) {
      expect(() => decodeCursor(valor)).not.toThrow();
    }
  });
});
