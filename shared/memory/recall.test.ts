import { describe, expect, it } from "vitest";
import type { Chain, ChainStep } from "../graph/chains.js";
import {
  HOP_DECAY,
  rankRecall,
  type EntityChains,
  type RecallSeed,
} from "./recall.js";

/**
 * Cenários RC de `api/docs/specs/recall.md`.
 *
 * Isto é a resposta à única pergunta que juntar as duas metades obriga a
 * decidir: quanto vale um salto por uma relação contra um ponto de cosseno. A
 * resposta é um número com nome, e estes testes são o que impede esse número de
 * mudar sem ninguém perceber o que ele significava.
 */
function step(entityId: string, weight = 1, kind = "leads-to"): ChainStep {
  return { relationId: `r-${entityId}`, kind, weight, entityId };
}

function chain(steps: ChainStep[]): Chain {
  return {
    steps,
    strength: steps.reduce((product, s) => product * s.weight, 1),
    stoppedBy: "end",
    loopsTo: null,
  };
}

function seed(
  similarity: number,
  entityId: string | null,
  chunkId = `c-${entityId ?? "solto"}`
): RecallSeed {
  return { chunkId, similarity, entityId };
}

describe("RC-01 a RC-03 sem nada a alcançar", () => {
  it("sem sementes não devolve nada", () => {
    expect(rankRecall([], [])).toEqual([]);
  });

  it("RC-02 uma semente sem entidade não rebenta e não alcança nada", () => {
    // Um documento pode não estar ligado a entidade nenhuma. Continua a ser um
    // match; simplesmente não tem por onde sair.
    expect(rankRecall([seed(0.9, null)], [])).toEqual([]);
  });

  it("RC-03 uma entidade sem cadeias não alcança nada", () => {
    expect(
      rankRecall([seed(0.9, "livro")], [{ entityId: "livro", chains: [] }])
    ).toEqual([]);
  });
});

describe("RC-04 a RC-07 a aritmética", () => {
  const chainsDe = (entityId: string, chains: Chain[]): EntityChains[] => [
    { entityId, chains },
  ];

  it("RC-04 similaridade 1, um salto, peso 1 → 0,7", () => {
    const [resultado] = rankRecall(
      [seed(1, "livro")],
      chainsDe("livro", [chain([step("nota")])])
    );

    expect(resultado.entityId).toBe("nota");
    expect(resultado.score).toBeCloseTo(0.7, 10);
    expect(resultado.hops).toBe(1);
  });

  it("RC-05 dois saltos → 0,49", () => {
    // O decaimento existe porque a força não cai com a distância: uma cadeia
    // de cinco arestas de peso 1 tem força 1, igual a uma de uma aresta. Peso é
    // confiança numa ligação; decaimento é a distância custar alguma coisa.
    const resultados = rankRecall(
      [seed(1, "livro")],
      chainsDe("livro", [chain([step("nota"), step("projeto")])])
    );

    // A nota vem à frente, a um salto: todo o passo da cadeia é um resultado.
    expect(resultados.map(r => r.entityId)).toEqual(["nota", "projeto"]);

    const projeto = resultados[1];
    expect(projeto.score).toBeCloseTo(0.49, 10);
    expect(projeto.hops).toBe(2);
    // E o primeiro salto já custou: 0,7, e não 1.
    expect(resultados[0].score).toBeCloseTo(0.7, 10);
  });

  it("RC-06 a similaridade entra no produto", () => {
    const [resultado] = rankRecall(
      [seed(0.5, "livro")],
      chainsDe("livro", [chain([step("nota")])])
    );

    expect(resultado.score).toBeCloseTo(0.35, 10);
  });

  it("RC-07 a força da cadeia também", () => {
    const [resultado] = rankRecall(
      [seed(1, "livro")],
      chainsDe("livro", [chain([step("nota", 0.5), step("projeto", 0.5)])])
    );

    // O primeiro resultado é a nota, a um salto: 1 × 0,5 × 0,7 = 0,35.
    expect(resultado.entityId).toBe("nota");
    expect(resultado.score).toBeCloseTo(0.35, 10);

    // E o projeto, a dois: 1 × 0,25 × 0,49 = 0,1225. A força e o decaimento
    // multiplicam-se os dois — são grandezas diferentes, não alternativas.
    const projeto = rankRecall(
      [seed(1, "livro")],
      chainsDe("livro", [chain([step("nota", 0.5), step("projeto", 0.5)])])
    ).find(r => r.entityId === "projeto");
    expect(projeto?.score).toBeCloseTo(0.1225, 10);
  });

  it("cada passo da cadeia é um resultado, não só a ponta", () => {
    // «Levou a quê?» inclui o que está pelo caminho: a nota é tão resultado
    // quanto o projeto a que ela levou.
    const resultados = rankRecall(
      [seed(1, "livro")],
      chainsDe("livro", [chain([step("nota"), step("projeto")])])
    );

    expect(resultados.map(r => r.entityId)).toEqual(["nota", "projeto"]);
  });
});

describe("RC-08 e RC-09 a calibração", () => {
  // Se alguém mudar o HOP_DECAY, são estes dois que falham — e dizem o que o
  // número queria dizer: um salto custa mais ou menos a diferença entre um
  // match forte e um medíocre.
  it("RC-08 um match directo de 0,5 ganha a um match perfeito a dois saltos", () => {
    const resultados = rankRecall(
      [seed(0.5, "directo"), seed(1, "longe")],
      [
        { entityId: "directo", chains: [chain([step("perto")])] },
        { entityId: "longe", chains: [chain([step("meio"), step("fundo")])] },
      ]
    );

    const perto = resultados.find(r => r.entityId === "perto");
    const fundo = resultados.find(r => r.entityId === "fundo");

    expect(perto?.score).toBeCloseTo(0.35, 10);
    expect(fundo?.score).toBeCloseTo(0.49, 10);
    // 0,49 > 0,35: o match perfeito a dois saltos ainda ganha a um match de
    // 0,5 a um salto — mas perde a um match directo de 0,5, que é RC-09.
    expect(fundo!.score).toBeGreaterThan(perto!.score);
  });

  it("RC-09 um match perfeito a um salto ganha a um medíocre a um salto", () => {
    const resultados = rankRecall(
      [seed(1, "forte"), seed(0.5, "fraco")],
      [
        { entityId: "forte", chains: [chain([step("a")])] },
        { entityId: "fraco", chains: [chain([step("b")])] },
      ]
    );

    expect(resultados.map(r => r.entityId)).toEqual(["a", "b"]);
    expect(resultados[0].score).toBeCloseTo(0.7, 10);
    expect(resultados[1].score).toBeCloseTo(0.35, 10);
  });

  it("aos três saltos, um match perfeito cai abaixo de um directo medíocre", () => {
    const [resultado] = rankRecall(
      [seed(1, "livro")],
      [
        {
          entityId: "livro",
          chains: [chain([step("a"), step("b"), step("c")])],
        },
      ]
    );

    const fundo = rankRecall(
      [seed(1, "livro")],
      [
        {
          entityId: "livro",
          chains: [chain([step("a"), step("b"), step("c")])],
        },
      ]
    ).find(r => r.entityId === "c");

    expect(resultado.score).toBeCloseTo(0.7, 10);
    expect(fundo?.score).toBeCloseTo(0.343, 10);
    expect(fundo!.score).toBeLessThan(0.5);
  });
});

describe("RC-10 a RC-12 agregação", () => {
  it("RC-10 uma entidade alcançada por duas sementes aparece uma vez, com a melhor", () => {
    const resultados = rankRecall(
      [seed(0.9, "livro", "c-livro"), seed(0.4, "nota", "c-nota")],
      [
        { entityId: "livro", chains: [chain([step("projeto")])] },
        { entityId: "nota", chains: [chain([step("projeto")])] },
      ]
    );

    expect(resultados).toHaveLength(1);
    expect(resultados[0].score).toBeCloseTo(0.63, 10);
    // E diz por onde: todo o resultado consegue explicar porque está ali.
    expect(resultados[0].via.seedEntityId).toBe("livro");
    expect(resultados[0].via.seedChunkId).toBe("c-livro");
  });

  it("RC-11 o melhor caminho ganha, e não a soma", () => {
    // Somar premiava o que está densamente ligado independentemente da
    // relevância — é assim que um nó central acaba no topo de todos os
    // resultados, com um sintoma que se lê como um defeito de origem incerta.
    const resultados = rankRecall(
      [seed(1, "livro")],
      [
        {
          entityId: "livro",
          chains: [
            chain([step("alvo")]),
            chain([step("a"), step("b"), step("alvo")]),
          ],
        },
      ]
    );

    const alvo = resultados.find(r => r.entityId === "alvo");

    expect(alvo?.score).toBeCloseTo(0.7, 10);
    expect(alvo?.hops).toBe(1);
    // A soma daria 0,7 + 0,343 = 1,043, acima de 1 — e deixava de ser
    // comparável com uma similaridade.
    expect(alvo!.score).toBeLessThanOrEqual(1);
  });

  it("RC-12 a própria semente nunca é um resultado", () => {
    // A nota sobre o livro é o que deu match; devolver o livro como descoberta
    // é circular. Ele aparece em `matches`, que é onde pertence.
    const resultados = rankRecall(
      [seed(1, "livro")],
      [
        {
          entityId: "livro",
          chains: [chain([step("nota"), step("livro")])],
        },
      ]
    );

    expect(resultados.map(r => r.entityId)).toEqual(["nota"]);
  });
});

describe("RC-13 a RC-17 forma e ordem", () => {
  it("RC-13 uma aresta de peso zero dá score zero, no fim, mas presente", () => {
    const resultados = rankRecall(
      [seed(1, "livro")],
      [
        {
          entityId: "livro",
          chains: [chain([step("morto", 0)]), chain([step("vivo", 0.2)])],
        },
      ]
    );

    expect(resultados.map(r => r.entityId)).toEqual(["vivo", "morto"]);
    expect(resultados[1].score).toBe(0);
  });

  it("RC-14 o limite é aplicado depois de ordenar", () => {
    // Antes de ordenar, o limite devolveria os primeiros que calhassem.
    const chains = [
      chain([step("a", 0.1)]),
      chain([step("b", 0.9)]),
      chain([step("c", 0.5)]),
    ];

    const resultados = rankRecall(
      [seed(1, "livro")],
      [{ entityId: "livro", chains }],
      { limit: 2 }
    );

    expect(resultados.map(r => r.entityId)).toEqual(["b", "c"]);
  });

  it("RC-15 todo o resultado traz saltos, força e os passos do melhor caminho", () => {
    const [resultado] = rankRecall(
      [seed(0.8, "livro", "c-1")],
      [
        {
          entityId: "livro",
          chains: [chain([step("nota", 0.5), step("projeto", 0.5)])],
        },
      ]
    );

    expect(resultado.hops).toBe(1);
    expect(resultado.via).toMatchObject({
      seedChunkId: "c-1",
      seedEntityId: "livro",
      similarity: 0.8,
    });
    expect(resultado.via.steps.map(s => s.entityId)).toEqual(["nota"]);
    expect(resultado.via.strength).toBeCloseTo(0.5, 10);
  });

  it("RC-16 a ordem da entrada não muda a saída", () => {
    const sementes = [seed(0.9, "livro"), seed(0.4, "nota")];
    const chains: EntityChains[] = [
      {
        entityId: "livro",
        chains: [chain([step("x")]), chain([step("y", 0.3)])],
      },
      { entityId: "nota", chains: [chain([step("z")])] },
    ];

    const direto = rankRecall(sementes, chains);
    const invertido = rankRecall(
      [...sementes].reverse(),
      [...chains].reverse()
    );

    expect(JSON.stringify(invertido)).toBe(JSON.stringify(direto));
  });

  it("empatado o score, menos saltos primeiro", () => {
    const resultados = rankRecall(
      [seed(1, "a"), seed(0.7, "b")],
      [
        { entityId: "a", chains: [chain([step("longe"), step("perto")])] },
        { entityId: "b", chains: [chain([step("curto")])] },
      ]
    );

    // a → perto: 1 × 1 × 0,49 = 0,49; b → curto: 0,7 × 1 × 0,7 = 0,49
    const empatados = resultados.filter(r => Math.abs(r.score - 0.49) < 1e-9);
    expect(empatados).toHaveLength(2);
    expect(empatados[0].hops).toBeLessThan(empatados[1].hops);
  });

  it("RC-17 o decaimento é uma constante com nome, e é 0,7", () => {
    expect(HOP_DECAY).toBe(0.7);
  });

  it("um decaimento diferente muda a aritmética de forma previsível", () => {
    const [resultado] = rankRecall(
      [seed(1, "livro")],
      [{ entityId: "livro", chains: [chain([step("a"), step("b")])] }],
      { decay: 0.5 }
    );

    expect(resultado.score).toBeCloseTo(0.5, 10);
  });

  it("um decaimento fora de (0, 1] é recusado", () => {
    // Acima de 1, a distância passaria a premiar. Zero ou negativo anulava
    // tudo o que não fosse directo.
    for (const decay of [0, -0.1, 1.5]) {
      expect(() =>
        rankRecall(
          [seed(1, "a")],
          [{ entityId: "a", chains: [chain([step("b")])] }],
          {
            decay,
          }
        )
      ).toThrow();
    }
  });
});
