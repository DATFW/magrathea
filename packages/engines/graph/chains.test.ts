import { describe, expect, it } from "vitest";
import {
  buildChains,
  MAX_CHAINS,
  rankChains,
  type Chain,
  type GraphEdge,
} from "./chains.js";

/**
 * Cenários GR-01..GR-11 de `api/docs/specs/entities.md`.
 *
 * Isto é o motor puro: nenhuma base de dados, nenhum Express. A travessia
 * recursiva no Postgres responde «o que é alcançável»; este módulo responde
 * «que caminhos são esses, quanto valem, e qual deles fecha sobre si mesmo».
 * A regra do ciclo é precisamente a parte que tem de ser demonstrável, e é por
 * isso que vive onde os testes correm sem Docker.
 */
function edge(
  id: string,
  sourceId: string,
  targetId: string,
  weight = 1,
  kind = "leads-to"
): GraphEdge {
  return { id, sourceId, targetId, kind, weight };
}

/** Os ids das entidades por onde o caminho passa, para asserções legíveis. */
function trail(chain: Chain): string[] {
  return chain.steps.map(step => step.entityId);
}

describe("GR-01 raiz sem arestas", () => {
  it("não devolve cadeia nenhuma, nem uma cadeia vazia", () => {
    const result = buildChains([], "a", 3);

    expect(result.chains).toEqual([]);
    expect(result.truncated).toBe(false);
  });

  it("uma raiz isolada num grafo com arestas também não tem cadeias", () => {
    const result = buildChains([edge("r1", "x", "y")], "a", 3);

    expect(result.chains).toEqual([]);
  });
});

describe("GR-02 a força é o produto dos pesos", () => {
  it("duas arestas de 0,5 dão 0,25", () => {
    const result = buildChains(
      [edge("r1", "a", "b", 0.5), edge("r2", "b", "c", 0.5)],
      "a",
      3
    );

    expect(result.chains).toHaveLength(1);
    expect(trail(result.chains[0])).toEqual(["b", "c"]);
    expect(result.chains[0].strength).toBeCloseTo(0.25, 10);
    expect(result.chains[0].stoppedBy).toBe("end");
    expect(result.chains[0].loopsTo).toBeNull();
  });

  it("um caminho só de pesos 1 vale 1", () => {
    const result = buildChains(
      [edge("r1", "a", "b"), edge("r2", "b", "c")],
      "a",
      3
    );

    expect(result.chains[0].strength).toBe(1);
  });
});

describe("GR-03 ciclo imediato", () => {
  const edges = [edge("r1", "a", "b"), edge("r2", "b", "a")];

  it("termina", () => {
    const result = buildChains(edges, "a", 5);

    expect(result.chains).toHaveLength(1);
  });

  it("marca o ciclo e diz onde fecha, sem incluir a aresta que o fecha", () => {
    const [chain] = buildChains(edges, "a", 5).chains;

    expect(trail(chain)).toEqual(["b"]);
    expect(chain.stoppedBy).toBe("cycle");
    expect(chain.loopsTo).toBe("a");
    // A aresta de regresso não entra: o caminho continua a ser simples.
    expect(chain.steps.map(step => step.relationId)).not.toContain("r2");
  });
});

describe("GR-04 ciclo mais fundo", () => {
  it("deteta na segunda visita a `b`, não na primeira", () => {
    const result = buildChains(
      [edge("r1", "a", "b"), edge("r2", "b", "c"), edge("r3", "c", "b")],
      "a",
      5
    );

    expect(result.chains).toHaveLength(1);
    expect(trail(result.chains[0])).toEqual(["b", "c"]);
    expect(result.chains[0].stoppedBy).toBe("cycle");
    expect(result.chains[0].loopsTo).toBe("b");
  });
});

describe("GR-05 diamante", () => {
  it("o mesmo nó em duas cadeias diferentes não é um ciclo", () => {
    const result = buildChains(
      [
        edge("r1", "a", "b"),
        edge("r2", "a", "c"),
        edge("r3", "b", "d"),
        edge("r4", "c", "d"),
      ],
      "a",
      5
    );

    expect(result.chains).toHaveLength(2);
    expect(result.chains.every(chain => chain.stoppedBy === "end")).toBe(true);
    expect(result.chains.map(trail).sort()).toEqual([
      ["b", "d"],
      ["c", "d"],
    ]);
  });
});

describe("GR-06 limite de profundidade", () => {
  const path = [
    edge("r1", "a", "b"),
    edge("r2", "b", "c"),
    edge("r3", "c", "d"),
    edge("r4", "d", "e"),
  ];

  it("para aos dois passos e diz que foi o limite", () => {
    const result = buildChains(path, "a", 2);

    expect(result.chains).toHaveLength(1);
    expect(trail(result.chains[0])).toEqual(["b", "c"]);
    expect(result.chains[0].stoppedBy).toBe("depth");
  });

  it("com profundidade suficiente, o mesmo caminho termina em `end`", () => {
    const result = buildChains(path, "a", 4);

    expect(trail(result.chains[0])).toEqual(["b", "c", "d", "e"]);
    expect(result.chains[0].stoppedBy).toBe("end");
  });

  it("o fim do caminho é `end` mesmo quando coincide com o limite", () => {
    // Duas arestas, limite dois: o limite foi alcançado, mas não havia mais
    // para onde ir. Dizer «depth» aqui faria o leitor procurar o que não existe.
    const result = buildChains(
      [edge("r1", "a", "b"), edge("r2", "b", "c")],
      "a",
      2
    );

    expect(result.chains[0].stoppedBy).toBe("end");
  });
});

describe("GR-07 o limite não é negociável", () => {
  const invalidos: [string, number][] = [
    ["zero", 0],
    ["negativo", -1],
    ["acima do máximo", 6],
    ["fraccionário", 2.5],
    ["NaN", Number.NaN],
    ["infinito", Number.POSITIVE_INFINITY],
  ];

  for (const [nome, valor] of invalidos) {
    it(`${nome} rebenta em vez de ser corrigido em silêncio`, () => {
      expect(() => buildChains([edge("r1", "a", "b")], "a", valor)).toThrow();
    });
  }
});

describe("GR-08 determinismo", () => {
  it("a ordem das arestas à entrada não muda a saída", () => {
    const edges = [
      edge("r1", "a", "b", 0.9),
      edge("r2", "a", "c", 0.4),
      edge("r3", "c", "d", 1),
      edge("r4", "b", "d", 0.5),
    ];

    const direto = buildChains(edges, "a", 4);
    const invertido = buildChains([...edges].reverse(), "a", 4);

    expect(JSON.stringify(invertido)).toBe(JSON.stringify(direto));
  });
});

describe("GR-09 tecto de cadeias", () => {
  it("uma ramificação que explode devolve o tecto e diz que foi truncada", () => {
    // 6 filhos por nó, três níveis: 216 folhas, acima do tecto de 200.
    const edges: GraphEdge[] = [];
    const children = (node: string): string[] =>
      Array.from({ length: 6 }, (_, i) => `${node}${i}`);

    for (const first of children("a")) {
      edges.push(edge(`e-${first}`, "a", first));
      for (const second of children(first)) {
        edges.push(edge(`e-${second}`, first, second));
        for (const third of children(second)) {
          edges.push(edge(`e-${third}`, second, third));
        }
      }
    }

    const result = buildChains(edges, "a", 3);

    expect(result.chains).toHaveLength(MAX_CHAINS);
    expect(result.truncated).toBe(true);
  });

  it("abaixo do tecto, `truncated` é falso", () => {
    const result = buildChains(
      [edge("r1", "a", "b"), edge("r2", "a", "c")],
      "a",
      3
    );

    expect(result.chains).toHaveLength(2);
    expect(result.truncated).toBe(false);
  });
});

describe("GR-10 aresta de peso zero", () => {
  it("anula a cadeia inteira e manda-a para o fim", () => {
    const result = buildChains(
      [
        edge("r1", "a", "b", 0),
        edge("r2", "b", "c", 1),
        edge("r3", "a", "d", 0.1),
      ],
      "a",
      3
    );

    expect(result.chains).toHaveLength(2);
    const [primeira, ultima] = result.chains;
    expect(trail(primeira)).toEqual(["d"]);
    expect(ultima.strength).toBe(0);
    expect(trail(ultima)).toEqual(["b", "c"]);
  });
});

describe("GR-11 ciclo parcial", () => {
  it("uma volta atrás não impede a continuação, e não gera cadeia própria", () => {
    // `b` volta a `a` e também segue para `c`. A travessia responde «levou a
    // quê?», e um regresso não é um destino: a aresta de volta vê-se em
    // /relations, não aqui.
    const result = buildChains(
      [edge("r1", "a", "b"), edge("r2", "b", "a"), edge("r3", "b", "c")],
      "a",
      5
    );

    expect(result.chains).toHaveLength(1);
    expect(trail(result.chains[0])).toEqual(["b", "c"]);
    expect(result.chains[0].stoppedBy).toBe("end");
  });
});

describe("ordenação", () => {
  it("a força manda, e o comprimento não", () => {
    // Cenário CH-07: uma cadeia curta e forte à frente de uma longa e fraca.
    const result = buildChains(
      [
        edge("r1", "a", "b", 0.9),
        edge("r2", "a", "c", 0.4),
        edge("r3", "c", "d", 1),
      ],
      "a",
      3
    );

    expect(result.chains.map(trail)).toEqual([["b"], ["c", "d"]]);
  });

  it("empatada a força, a cadeia mais curta vem primeiro", () => {
    const curta: Chain = {
      steps: [{ relationId: "r1", kind: "k", weight: 1, entityId: "b" }],
      strength: 0.5,
      stoppedBy: "end",
      loopsTo: null,
    };
    const longa: Chain = {
      steps: [
        { relationId: "r2", kind: "k", weight: 1, entityId: "c" },
        { relationId: "r3", kind: "k", weight: 0.5, entityId: "d" },
      ],
      strength: 0.5,
      stoppedBy: "end",
      loopsTo: null,
    };

    expect(rankChains([longa, curta])).toEqual([curta, longa]);
  });

  it("`rankChains` não altera a lista que recebe", () => {
    const chains: Chain[] = [
      {
        steps: [{ relationId: "r1", kind: "k", weight: 0.2, entityId: "b" }],
        strength: 0.2,
        stoppedBy: "end",
        loopsTo: null,
      },
      {
        steps: [{ relationId: "r2", kind: "k", weight: 0.8, entityId: "c" }],
        strength: 0.8,
        stoppedBy: "end",
        loopsTo: null,
      },
    ];
    const antes = chains.map(chain => chain.strength);

    rankChains(chains);

    expect(chains.map(chain => chain.strength)).toEqual(antes);
  });
});
