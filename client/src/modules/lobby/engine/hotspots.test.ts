import { describe, expect, it } from "vitest";
import { nearestHotspot, type Hotspot } from "./hotspots.js";

/**
 * O que decide se o aviso «E» aparece, e sobre qual lugar.
 *
 * É aritmética, e é a peça de que depende tudo o que o lobby faz: sem ela o
 * espaço é só um sítio onde se anda. Daí estar aqui, fora da cena, com testes.
 */
const barraca: Hotspot = {
  id: "financeiro",
  label: "Livro-razão",
  x: 0,
  z: 0,
  radius: 2,
};

const estante: Hotspot = {
  id: "memoria",
  label: "Estante",
  x: 6,
  z: 0,
  radius: 2,
};

describe("HS-01 nada por perto", () => {
  it("sem lugares, não há nada", () => {
    expect(nearestHotspot({ x: 0, z: 0 }, [])).toBeNull();
  });

  it("longe de todos, não há nada", () => {
    expect(nearestHotspot({ x: 20, z: 20 }, [barraca, estante])).toBeNull();
  });
});

describe("HS-02 dentro do raio", () => {
  it("em cima do ponto", () => {
    expect(nearestHotspot({ x: 0, z: 0 }, [barraca])?.id).toBe("financeiro");
  });

  it("à distância do raio conta como dentro", () => {
    // A fronteira pertence ao lugar: um passo que pára exactamente na linha
    // tem de abrir o aviso, senão o jogador vê-o a piscar e não percebe porquê.
    expect(nearestHotspot({ x: 2, z: 0 }, [barraca])?.id).toBe("financeiro");
  });

  it("um pouco para lá do raio, já não", () => {
    expect(nearestHotspot({ x: 2.01, z: 0 }, [barraca])).toBeNull();
  });

  it("a distância é em duas dimensões, não por eixo", () => {
    // (1,5; 1,5) dá 2,12 de distância: está fora, apesar de cada eixo estar
    // dentro. Comparar os eixos à parte dava uma zona quadrada, não redonda.
    expect(nearestHotspot({ x: 1.5, z: 1.5 }, [barraca])).toBeNull();
    expect(nearestHotspot({ x: 1.4, z: 1.4 }, [barraca])?.id).toBe(
      "financeiro"
    );
  });
});

describe("HS-03 entre dois", () => {
  const juntos: Hotspot[] = [
    { ...barraca, x: 0 },
    { ...estante, x: 3 },
  ];

  it("ganha o mais próximo", () => {
    expect(nearestHotspot({ x: 1, z: 0 }, juntos)?.id).toBe("financeiro");
    expect(nearestHotspot({ x: 2, z: 0 }, juntos)?.id).toBe("memoria");
  });

  it("empatados, ganha o id mais baixo", () => {
    // Sem desempate, dois lugares à mesma distância trocavam de aviso a cada
    // frame pela ordem da lista.
    const resultado = nearestHotspot({ x: 1.5, z: 0 }, juntos);
    expect(resultado?.id).toBe("financeiro");
    expect(nearestHotspot({ x: 1.5, z: 0 }, [...juntos].reverse())?.id).toBe(
      "financeiro"
    );
  });
});

describe("HS-04 raios diferentes", () => {
  it("um lugar com raio maior alcança mais longe", () => {
    const largo: Hotspot = { ...estante, x: 0, z: 5, radius: 6 };
    const apertado: Hotspot = { ...barraca, x: 0, z: 0, radius: 1 };

    // A 3 de distância do apertado (fora) e a 2 do largo (dentro).
    expect(nearestHotspot({ x: 0, z: 3 }, [apertado, largo])?.id).toBe(
      "memoria"
    );
  });

  it("a proximidade é a distância, não a sobra de raio", () => {
    // Um lugar enorme cuja borda está mesmo ao lado não deve ganhar a um lugar
    // pequeno em que se está praticamente em cima.
    const enorme: Hotspot = { id: "a", label: "A", x: 10, z: 0, radius: 11 };
    const pequeno: Hotspot = { id: "b", label: "B", x: 0, z: 0, radius: 1 };

    expect(nearestHotspot({ x: 0.2, z: 0 }, [enorme, pequeno])?.id).toBe("b");
  });
});

describe("HS-05 determinismo", () => {
  it("a ordem da lista não muda o resultado", () => {
    const lugares = [barraca, estante, { ...barraca, id: "terceiro", x: -6 }];
    const corpo = { x: 0.5, z: 0.5 };

    expect(nearestHotspot(corpo, lugares)?.id).toBe(
      nearestHotspot(corpo, [...lugares].reverse())?.id
    );
  });
});

describe("HS-06 entradas degeneradas", () => {
  it("raio zero só responde em cima do ponto", () => {
    const ponto: Hotspot = { ...barraca, radius: 0 };

    expect(nearestHotspot({ x: 0, z: 0 }, [ponto])?.id).toBe("financeiro");
    expect(nearestHotspot({ x: 0.01, z: 0 }, [ponto])).toBeNull();
  });

  it("coordenadas inválidas não devolvem um lugar", () => {
    expect(nearestHotspot({ x: Number.NaN, z: 0 }, [barraca])).toBeNull();
  });
});
