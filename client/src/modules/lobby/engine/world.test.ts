import { describe, expect, it } from "vitest";
import {
  clampDelta,
  clampZoom,
  directionFromKeys,
  followTarget,
  perspectiveAway,
  resolveMove,
  stepFromKeys,
  stepToward,
  MAX_DELTA,
  RUN_MULTIPLIER,
  UNITS_PER_SCREEN_HEIGHT,
  visibleHeightAt,
  WALK_SPEED,
  ZOOM_MAX,
  ZOOM_MIN,
  type Box,
  type Keys,
} from "./world.js";

/**
 * Cenários L1 de `client/src/modules/lobby/lobby.md`.
 *
 * O motor do lobby é aritmética: movimento, colisão e enquadramento. Não
 * importa `three` e não precisa de um browser — o que fica na cena é só o que
 * só existe com GPU. As três armadilhas que isto apanha (a diagonal mais
 * rápida, o `dt` de um separador em segundo plano, a câmara dependente do
 * frame-rate) são todas do género que funciona na máquina de quem escreveu.
 */
const PARADO: Keys = {
  up: false,
  down: false,
  left: false,
  right: false,
  run: false,
};

const teclas = (patch: Partial<Keys>): Keys => ({ ...PARADO, ...patch });

function magnitude(vector: { x: number; z: number }): number {
  return Math.hypot(vector.x, vector.z);
}

describe("L1-01 a L1-05 direção", () => {
  it("L1-01 sem teclas, direção nula", () => {
    expect(directionFromKeys(PARADO)).toEqual({ x: 0, z: 0 });
  });

  it("L1-02 uma tecla dá um vetor unitário no eixo certo", () => {
    // Z negativo é «para cima» no plano do chão, como a câmara olha.
    expect(directionFromKeys(teclas({ up: true }))).toEqual({ x: 0, z: -1 });
    expect(directionFromKeys(teclas({ down: true }))).toEqual({ x: 0, z: 1 });
    expect(directionFromKeys(teclas({ left: true }))).toEqual({ x: -1, z: 0 });
    expect(directionFromKeys(teclas({ right: true }))).toEqual({ x: 1, z: 0 });
  });

  it("L1-03 a diagonal tem módulo 1, não √2", () => {
    // Somar as teclas sem normalizar dá 41% de velocidade extra na diagonal, e
    // nota-se logo: andar na diagonal passa a ser a forma rápida de atravessar.
    const diagonal = directionFromKeys(teclas({ up: true, right: true }));

    expect(magnitude(diagonal)).toBeCloseTo(1, 10);
    expect(diagonal.x).toBeCloseTo(Math.SQRT1_2, 10);
    expect(diagonal.z).toBeCloseTo(-Math.SQRT1_2, 10);
  });

  it("L1-04 teclas opostas anulam-se", () => {
    expect(directionFromKeys(teclas({ up: true, down: true }))).toEqual({
      x: 0,
      z: 0,
    });
    expect(
      directionFromKeys(teclas({ left: true, right: true, up: true })).x
    ).toBe(0);
  });

  it("L1-05 `run` multiplica a velocidade, não a direção", () => {
    const direcao = directionFromKeys(teclas({ right: true, run: true }));
    expect(magnitude(direcao)).toBeCloseTo(1, 10);

    // `MAX_DELTA` como `dt`: um segundo inteiro seria cortado, e o teste
    // passaria a medir o corte em vez da corrida.
    const passo = stepFromKeys(teclas({ right: true }), MAX_DELTA);
    const corrida = stepFromKeys(teclas({ right: true, run: true }), MAX_DELTA);

    expect(passo.x).toBeCloseTo(WALK_SPEED * MAX_DELTA, 10);
    expect(corrida.x).toBeCloseTo(WALK_SPEED * RUN_MULTIPLIER * MAX_DELTA, 10);
  });
});

describe("L1-06 e L1-07 o tempo", () => {
  it("L1-06 um `dt` enorme é cortado", () => {
    // Um separador em segundo plano devolve segundos no primeiro frame ao
    // voltar, e a personagem atravessa uma parede sem lhe tocar.
    expect(clampDelta(3)).toBe(MAX_DELTA);
    expect(clampDelta(0.016)).toBeCloseTo(0.016, 10);

    const salto = stepFromKeys(teclas({ right: true }), 3);
    expect(salto.x).toBeCloseTo(WALK_SPEED * MAX_DELTA, 10);
  });

  for (const mau of [-1, Number.NaN, Number.POSITIVE_INFINITY]) {
    it(`L1-07 \`dt\` de ${mau} dá um passo nulo em vez de rebentar`, () => {
      expect(clampDelta(mau)).toBe(0);
      expect(stepFromKeys(teclas({ right: true }), mau)).toEqual({
        x: 0,
        z: 0,
      });
    });
  }
});

describe("L1-08 andar até um destino", () => {
  it("anda na direção do destino", () => {
    const passo = stepToward({ x: 0, z: 0 }, { x: 10, z: 0 }, MAX_DELTA);

    expect(passo.x).toBeCloseTo(WALK_SPEED * MAX_DELTA, 10);
    expect(passo.z).toBeCloseTo(0, 10);
  });

  it("a diagonal até um destino também tem módulo certo", () => {
    const passo = stepToward({ x: 0, z: 0 }, { x: 10, z: 10 }, MAX_DELTA);

    expect(magnitude(passo)).toBeCloseTo(WALK_SPEED * MAX_DELTA, 10);
  });

  it("um destino a menos de um passo é alcançado exactamente", () => {
    // Sem isto, a personagem passa o destino e volta atrás, todos os frames:
    // treme no sítio para sempre.
    const passo = stepToward({ x: 0, z: 0 }, { x: 0.01, z: 0 }, 1);

    expect(passo.x).toBeCloseTo(0.01, 10);
    expect(passo.z).toBe(0);
  });

  it("já no destino, não dá passo nenhum", () => {
    expect(stepToward({ x: 5, z: 5 }, { x: 5, z: 5 }, 1)).toEqual({
      x: 0,
      z: 0,
    });
  });
});

describe("L1-09 a L1-14 colisão", () => {
  const corpo = { x: 0, z: 0, radius: 0.4 };
  /** Uma parede à direita, começando em x = 2. */
  const parede: Box = { minX: 2, maxX: 3, minZ: -10, maxZ: 10 };

  it("L1-09 sem obstáculos, move o passo pedido", () => {
    expect(resolveMove(corpo, { x: 1, z: 0.5 }, [])).toEqual({ x: 1, z: 0.5 });
  });

  it("L1-10 de frente para uma caixa, para na face sem penetrar", () => {
    const movimento = resolveMove(corpo, { x: 5, z: 0 }, [parede]);
    const fim = corpo.x + movimento.x;

    expect(fim).toBeLessThanOrEqual(parede.minX - corpo.radius + 1e-9);
    expect(fim).toBeCloseTo(parede.minX - corpo.radius, 6);
  });

  it("L1-11 em diagonal contra a caixa, desliza: o tangencial sobrevive", () => {
    // Encravar numa parede ao andar na diagonal é o que faz um espaço parecer
    // hostil. A resolução por eixo é o que dá o deslizamento de borla.
    const movimento = resolveMove(corpo, { x: 5, z: 1 }, [parede]);

    expect(movimento.z).toBeCloseTo(1, 10);
    expect(corpo.x + movimento.x).toBeCloseTo(parede.minX - corpo.radius, 6);
  });

  it("L1-12 um corpo dentro da caixa é empurrado para fora pelo lado mais próximo", () => {
    const dentro = { x: 2.1, z: 0, radius: 0.4 };
    const movimento = resolveMove(dentro, { x: 0, z: 0 }, [parede]);

    expect(dentro.x + movimento.x).toBeCloseTo(parede.minX - dentro.radius, 6);
  });

  it("L1-13 num canto de duas caixas, não atravessa nenhuma", () => {
    const chao: Box = { minX: -10, maxX: 10, minZ: 2, maxZ: 3 };
    const movimento = resolveMove(corpo, { x: 5, z: 5 }, [parede, chao]);

    expect(corpo.x + movimento.x).toBeLessThanOrEqual(
      parede.minX - corpo.radius + 1e-6
    );
    expect(corpo.z + movimento.z).toBeLessThanOrEqual(
      chao.minZ - corpo.radius + 1e-6
    );
  });

  it("L1-14 aproximar-se pelo outro lado também para", () => {
    const direita = { x: 5, z: 0, radius: 0.4 };
    const movimento = resolveMove(direita, { x: -5, z: 0 }, [parede]);

    expect(direita.x + movimento.x).toBeCloseTo(
      parede.maxX + direita.radius,
      6
    );
  });

  it("um passo grande não atravessa uma caixa fina", () => {
    // A colisão é resolvida por posição e não por trajeto. Sem subdivisão, um
    // avanço maior do que a espessura da caixa passa de um lado ao outro sem
    // nunca estar lá dentro.
    const fina: Box = { minX: 2, maxX: 2.2, minZ: -10, maxZ: 10 };
    const movimento = resolveMove(corpo, { x: 8, z: 0 }, [fina]);

    expect(corpo.x + movimento.x).toBeCloseTo(fina.minX - corpo.radius, 6);
  });

  it("um passo nulo continua nulo", () => {
    expect(resolveMove(corpo, { x: 0, z: 0 }, [parede])).toEqual({
      x: 0,
      z: 0,
    });
  });
});

describe("L1-15 e L1-16 a câmara ortográfica", () => {
  it("L1-15 o zoom fica preso ao intervalo", () => {
    expect(clampZoom(0.1)).toBe(ZOOM_MIN);
    expect(clampZoom(99)).toBe(ZOOM_MAX);
    expect(clampZoom(1.2)).toBe(1.2);
    expect(clampZoom(Number.NaN)).toBe(1);
  });

  it("L1-16 a câmara fica à distância que mostra a altura pedida", () => {
    const desvio = Math.hypot(38, 42);
    const away = perspectiveAway(UNITS_PER_SCREEN_HEIGHT, 30, desvio);

    // A altura visível a essa distância tem de ser a que se pediu: é esta
    // igualdade que mantém a composição igual em qualquer janela.
    const distancia = desvio * away;
    const altura = 2 * distancia * Math.tan((30 / 2) * (Math.PI / 180));
    expect(altura).toBeCloseTo(UNITS_PER_SCREEN_HEIGHT, 10);
  });

  it("a inclinação do desvio da referência é de 42°, não de 65°", () => {
    // A constante que explica quase toda a diferença de aspecto. Presa num
    // teste porque foi mudada duas vezes por engano antes de eu ir ler a
    // referência, e das duas vezes a cena ficou achatada sem ninguém saber porquê.
    const graus = Math.atan2(38, 42) * (180 / Math.PI);

    expect(graus).toBeGreaterThan(40);
    expect(graus).toBeLessThan(44);
  });

  it("o zoom aproxima a câmara, e mostra menos mundo", () => {
    expect(visibleHeightAt(2)).toBeCloseTo(UNITS_PER_SCREEN_HEIGHT / 2, 10);
    expect(visibleHeightAt(1)).toBeCloseTo(UNITS_PER_SCREEN_HEIGHT, 10);
    expect(visibleHeightAt(2)).toBeLessThan(visibleHeightAt(1));
  });

  it("uma lente degenerada não rebenta", () => {
    expect(Number.isFinite(perspectiveAway(15, 0, 56))).toBe(true);
    expect(Number.isFinite(perspectiveAway(15, 30, 0))).toBe(true);
    expect(Number.isFinite(perspectiveAway(Number.NaN, 30, 56))).toBe(true);
  });
});

describe("L1-17 e L1-18 seguir o alvo", () => {
  it("L1-17 o mesmo tempo decorrido dá o mesmo resultado, em 1 passo ou em 10", () => {
    // `lerp(a, b, 0.1)` por frame dá uma câmara que segue duas vezes mais
    // depressa a 120fps do que a 60fps — e isso só se nota na máquina de outra
    // pessoa.
    // Dentro do `MAX_DELTA` nos dois casos: o corte é outra propriedade e tem
    // o seu próprio teste. Misturá-los mediria o corte, não a independência.
    const alvo = { x: 10, z: 10 };

    const umPasso = followTarget({ x: 0, z: 0 }, alvo, 0.1);

    let dezPassos = { x: 0, z: 0 };
    for (let i = 0; i < 10; i++) {
      dezPassos = followTarget(dezPassos, alvo, 0.01);
    }

    expect(dezPassos.x).toBeCloseTo(umPasso.x, 6);
    expect(dezPassos.z).toBeCloseTo(umPasso.z, 6);
  });

  it("L1-18 converge para o alvo e não o ultrapassa", () => {
    let camara = { x: 0, z: 0 };
    for (let i = 0; i < 200; i++) {
      camara = followTarget(camara, { x: 10, z: 0 }, 0.016);
    }

    expect(camara.x).toBeCloseTo(10, 3);
    expect(camara.x).toBeLessThanOrEqual(10);
  });

  it("com `dt` cortado, não salta", () => {
    const camara = followTarget({ x: 0, z: 0 }, { x: 100, z: 0 }, 3);

    expect(camara.x).toBeLessThan(100);
  });

  it("já no alvo, fica parada", () => {
    const camara = followTarget({ x: 7, z: 7 }, { x: 7, z: 7 }, 0.016);

    expect(camara).toEqual({ x: 7, z: 7 });
  });
});
