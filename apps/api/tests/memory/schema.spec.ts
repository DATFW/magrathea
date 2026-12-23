import { describe, expect, it } from "vitest";
import { chunks } from "../../src/db/schema.js";
import { EMBEDDING_DIMENSIONS } from "../../src/intelligence/language-model.js";

/**
 * A duplicação do 768, presa.
 *
 * O `drizzle-kit` carrega o schema com um loader CJS que não resolve imports
 * relativos com extensão `.js`, por isso a coluna não pode importar
 * `EMBEDDING_DIMENSIONS` — importá-la impede a geração de migrações. O número
 * fica em literal e este teste é o que impede as duas metades de divergirem:
 * uma coluna de 768 com uma guarda de 1024 aceitaria vetores que a base recusa,
 * e o contrário gravaria vetores que nunca seriam comparáveis.
 */
describe("a dimensão do vetor", () => {
  it("é a mesma na coluna e na fronteira do modelo", () => {
    expect(chunks.embedding.getSQLType()).toBe(
      `vector(${EMBEDDING_DIMENSIONS})`
    );
  });

  it("e é 768, como a spec e a migração dizem", () => {
    expect(EMBEDDING_DIMENSIONS).toBe(768);
    expect(chunks.embedding.getSQLType()).toBe("vector(768)");
  });
});
