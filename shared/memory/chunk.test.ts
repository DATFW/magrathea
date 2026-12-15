import { describe, expect, it } from "vitest";
import {
  chunkDocument,
  CHUNK_OVERLAP,
  CHUNK_TARGET,
  normalizeDocument,
} from "./chunk.js";

/**
 * Cenários CK de `api/docs/specs/memory.md`.
 *
 * Um chunker que perde um parágrafo produz uma memória com um buraco, e o
 * buraco é invisível: a busca simplesmente nunca devolve aquele texto, e não há
 * nada contra o que comparar. É por isso que a cobertura aqui é de propriedades
 * e não de exemplos.
 */
function paragraph(words: number, word = "palavra"): string {
  return Array.from({ length: words }, () => word).join(" ");
}

function words(text: string): string[] {
  return text.split(/\s+/).filter(token => token.length > 0);
}

describe("CK-01 e CK-02 casos mínimos", () => {
  for (const vazio of ["", "   ", "\n\n", "\t \n  \r\n"]) {
    it(`«${JSON.stringify(vazio)}» não dá pedaço nenhum`, () => {
      expect(chunkDocument(vazio)).toEqual([]);
    });
  }

  it("um parágrafo curto dá um pedaço, aparado", () => {
    const chunks = chunkDocument("  Li o Dune em março.  ");

    expect(chunks).toEqual([{ position: 0, content: "Li o Dune em março." }]);
  });
});

describe("CK-03 e CK-05 fronteiras de parágrafo", () => {
  it("três parágrafos curtos cabem num pedaço, juntos por linha vazia", () => {
    const chunks = chunkDocument("Um.\n\nDois.\n\nTrês.");

    expect(chunks).toHaveLength(1);
    expect(chunks[0].content).toBe("Um.\n\nDois.\n\nTrês.");
  });

  it("linhas vazias a mais colapsam numa só", () => {
    const chunks = chunkDocument("Um.\n\n\n\n\nDois.");

    expect(chunks[0].content).toBe("Um.\n\nDois.");
  });

  it("CK-05 não há sobreposição entre pedaços que caem em fronteiras", () => {
    // A linha vazia é uma fronteira real: o autor pô-la ali. Repetir texto
    // entre pedaços que nada cortaram só diluía os dois embeddings.
    const umParagrafo = paragraph(100);
    const texto = Array.from({ length: 6 }, () => umParagrafo).join("\n\n");

    const chunks = chunkDocument(texto);

    expect(chunks.length).toBeGreaterThan(1);
    for (let i = 1; i < chunks.length; i++) {
      const fimAnterior = chunks[i - 1].content.slice(-40);
      expect(chunks[i].content.startsWith(fimAnterior)).toBe(false);
    }
  });
});

describe("CK-04 e CK-06 o alvo é respeitado", () => {
  it("vários parágrafos dão vários pedaços, todos dentro do alvo", () => {
    const texto = Array.from(
      { length: 10 },
      (_, i) => `${i} ${paragraph(60)}`
    ).join("\n\n");

    const chunks = chunkDocument(texto);

    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      expect(chunk.content.length).toBeLessThanOrEqual(CHUNK_TARGET);
    }
  });

  it("um parágrafo maior que o alvo é cortado em pedaços dentro do alvo", () => {
    const chunks = chunkDocument(paragraph(600));

    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      expect(chunk.content.length).toBeLessThanOrEqual(CHUNK_TARGET);
    }
  });
});

describe("CK-07 a sobreposição existe para reparar um corte", () => {
  it("pedaços consecutivos de um parágrafo cortado partilham texto", () => {
    // Onde se cortou, a frase ficou estragada nos dois lados: uma pergunta que
    // a mencionasse não encontrava nenhum. A sobreposição garante que pelo
    // menos um dos pedaços a contém inteira.
    const chunks = chunkDocument(paragraph(600));

    expect(chunks.length).toBeGreaterThan(1);
    const fimDoPrimeiro = chunks[0].content.slice(-CHUNK_OVERLAP / 2);
    expect(chunks[1].content).toContain(fimDoPrimeiro.trim().split(" ")[1]);
  });

  it("a sobreposição é da ordem do configurado, não do pedaço inteiro", () => {
    // Tokens distintos: num texto de palavras repetidas, `endsWith` é
    // verdadeiro por acidente — o padrão repete-se e a medição mediria o
    // padrão em vez da sobreposição.
    const texto = Array.from(
      { length: 600 },
      (_, i) => `p${String(i).padStart(3, "0")}`
    ).join(" ");
    const chunks = chunkDocument(texto);
    const anterior = chunks[0].content;
    const seguinte = chunks[1].content;

    // Quanto do início do seguinte já estava no anterior.
    let partilhado = 0;
    for (let n = 1; n <= seguinte.length; n++) {
      if (anterior.endsWith(seguinte.slice(0, n))) partilhado = n;
    }

    expect(partilhado).toBeGreaterThan(0);
    expect(partilhado).toBeLessThanOrEqual(CHUNK_OVERLAP + 20);
  });
});

describe("CK-08 a CK-10 onde o corte cai", () => {
  it("CK-08 num parágrafo com frases, o corte cai no fim de uma", () => {
    const frase = "Isto é uma frase com algum comprimento razoável. ";
    const chunks = chunkDocument(frase.repeat(60));

    expect(chunks.length).toBeGreaterThan(1);
    // O primeiro pedaço acaba numa frase fechada.
    expect(chunks[0].content.trimEnd().endsWith(".")).toBe(true);
  });

  it("CK-09 sem fim de frase, o corte cai numa fronteira de palavra", () => {
    const chunks = chunkDocument(paragraph(600));

    for (const chunk of chunks) {
      // Nenhum pedaço começa ou acaba a meio de uma palavra do texto original.
      expect(chunk.content).not.toMatch(/^\S*palavr\b/);
      expect(chunk.content.trimEnd()).not.toMatch(/\bpalavr$/);
    }
  });

  it("CK-10 texto sem espaços é cortado à força, sem ciclo infinito", () => {
    const chunks = chunkDocument("a".repeat(3000));

    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      expect(chunk.content.length).toBeLessThanOrEqual(CHUNK_TARGET);
    }

    // Um texto que é uma só palavra gigante é o único caso onde as
    // propriedades de palavra não se aplicam — qualquer corte inventa tokens,
    // e é por isso que este caso está aqui e não na lista de propriedades. O
    // que ainda tem de valer é não se perderem caracteres.
    const total = chunks.map(chunk => chunk.content).join("").length;
    expect(total).toBeGreaterThanOrEqual(3000);
  });
});

describe("CK-11 normalização", () => {
  it("`\\r\\n` dá o mesmo que `\\n`", () => {
    const comCrlf = "Um.\r\n\r\nDois.\r\n\r\nTrês.";
    const comLf = "Um.\n\nDois.\n\nTrês.";

    expect(chunkDocument(comCrlf)).toEqual(chunkDocument(comLf));
  });

  it("`normalizeDocument` é idempotente", () => {
    // É o mesmo texto que o hash do documento usa: se não fosse idempotente,
    // o mesmo conteúdo podia dar dois hashes e passar a constraint de unicidade.
    const texto = "  Um.\r\n\r\n\r\nDois.  \n";
    const uma = normalizeDocument(texto);

    expect(normalizeDocument(uma)).toBe(uma);
    expect(uma).toBe("Um.\n\nDois.");
  });
});

describe("CK-12 a CK-15 propriedades", () => {
  const casos: [string, string][] = [
    ["um parágrafo", paragraph(50)],
    [
      "muitos parágrafos",
      Array.from({ length: 12 }, () => paragraph(80)).join("\n\n"),
    ],
    ["um parágrafo enorme", paragraph(900)],
    ["frases longas", "Frase com algum comprimento. ".repeat(80)],
    ["misturado", `${paragraph(20)}\n\n${paragraph(700)}\n\n${paragraph(20)}`],
  ];

  for (const [nome, texto] of casos) {
    describe(nome, () => {
      const chunks = chunkDocument(texto);

      it("CK-12 as posições são 0-indexadas e contíguas", () => {
        expect(chunks.map(chunk => chunk.position)).toEqual(
          chunks.map((_, index) => index)
        );
      });

      it("CK-13 a mesma entrada dá a mesma saída", () => {
        expect(chunkDocument(texto)).toEqual(chunks);
      });

      it("CK-14 nenhum pedaço é vazio", () => {
        for (const chunk of chunks) {
          expect(chunk.content.trim().length).toBeGreaterThan(0);
        }
      });

      it("CK-15 nenhuma palavra do original se perde", () => {
        const originais = words(texto);
        const presentes = new Set(words(chunks.map(c => c.content).join(" ")));

        for (const palavra of originais) {
          expect(presentes.has(palavra)).toBe(true);
        }
      });

      it("CK-15 nenhuma palavra é inventada", () => {
        // A gémea da anterior. Juntas dizem que os pedaços contêm exactamente
        // as palavras do original: nenhuma perdida, nenhuma cortada ao meio.
        const originais = new Set(words(texto));

        for (const chunk of chunks) {
          for (const palavra of words(chunk.content)) {
            expect(originais.has(palavra), `«${palavra}»`).toBe(true);
          }
        }
      });

      it("CK-15 e a ordem das palavras é preservada", () => {
        // A propriedade mais forte: a concatenação dos pedaços, descontando a
        // sobreposição, tem de conter as palavras do original na mesma ordem.
        const originais = words(texto);
        const concatenadas = words(chunks.map(c => c.content).join(" "));

        let cursor = 0;
        for (const palavra of originais) {
          const encontrado = concatenadas.indexOf(palavra, cursor);
          expect(encontrado).toBeGreaterThanOrEqual(cursor);
          cursor = encontrado + 1;
        }
      });
    });
  }
});

describe("opções", () => {
  it("um alvo menor dá mais pedaços", () => {
    const texto = Array.from({ length: 10 }, () => paragraph(40)).join("\n\n");

    const grandes = chunkDocument(texto, { target: 2000 });
    const pequenos = chunkDocument(texto, { target: 300 });

    expect(pequenos.length).toBeGreaterThan(grandes.length);
  });

  it("uma sobreposição maior do que o alvo é recusada", () => {
    // Sem esta guarda, cada pedaço começava antes do fim do anterior e a
    // travessia nunca avançava.
    expect(() =>
      chunkDocument(paragraph(600), { target: 100, overlap: 100 })
    ).toThrow();
    expect(() =>
      chunkDocument(paragraph(600), { target: 100, overlap: 200 })
    ).toThrow();
  });

  it("um alvo de zero ou negativo é recusado", () => {
    expect(() => chunkDocument("texto", { target: 0 })).toThrow();
    expect(() => chunkDocument("texto", { target: -1 })).toThrow();
  });
});
