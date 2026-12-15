/**
 * Movimento, colisão e enquadramento do lobby.
 *
 * Não importa `three`, de propósito: isto é aritmética, e aritmética testa-se
 * sem browser. O que fica na cena é só o que não existe sem GPU.
 */

/** Unidades por segundo. Uma unidade é mais ou menos um passo. */
export const WALK_SPEED = 3.2;
export const RUN_MULTIPLIER = 1.8;

/**
 * Tecto do `dt`, em segundos.
 *
 * Um separador em segundo plano devolve segundos no primeiro frame ao voltar, e
 * sem tecto a personagem atravessa uma parede sem lhe tocar — a colisão é
 * resolvida por passo, não por trajeto. O custo é ela ficar meio segundo para
 * trás, que ninguém vê.
 */
export const MAX_DELTA = 0.1;

export const ZOOM_MIN = 0.6;
export const ZOOM_MAX = 2.4;

/**
 * Maior avanço resolvido de uma vez, em unidades.
 *
 * A colisão é resolvida por posição e não por trajeto: um passo maior do que a
 * espessura de uma caixa passa de um lado ao outro sem nunca estar lá dentro, e
 * a personagem atravessa a parede. Com a velocidade e o `MAX_DELTA` actuais um
 * passo nunca passa de 0,58 — mas o `resolveMove` também serve destinos de
 * clique e teletransportes, e uma parede fina é uma decisão de cenário, não de
 * motor. Subdividir custa nada no caso normal (um só sub-passo) e remove a
 * classe inteira de defeitos.
 */
const MAX_SUBSTEP = 0.4;

/**
 * Quantas unidades do mundo cabem na altura do ecrã, com zoom 1.
 *
 * Desceu de 14 para 10 depois de comparar com a referência: lá a personagem
 * ocupa uma boa fatia do ecrã e vêem-se duas ou três casas, não uma vila
 * inteira. Enquadramento largo mostra mais e faz sentir menos.
 */
/**
 * 11, e não 15.
 *
 * Na referência duas casas enchem metade do ecrã e a personagem lê-se à
 * primeira. A 15 unidades via-se a vila toda ao mesmo tempo, e tudo era
 * pequeno — um mapa em vez de um sítio. Mostrar menos é o que faz parecer
 * maior.
 */
export const UNITS_PER_SCREEN_HEIGHT = 11;

export interface Vec2 {
  x: number;
  z: number;
}

export interface Keys {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
  run: boolean;
}

export interface Circle extends Vec2 {
  radius: number;
}

export interface Box {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/**
 * Direção a partir das teclas, **normalizada**.
 *
 * Somar as teclas e usar o resultado dá `√2` na diagonal — 41% de velocidade
 * extra, e nota-se logo, porque andar na diagonal passa a ser a forma rápida de
 * atravessar o mapa.
 */
export function directionFromKeys(keys: Keys): Vec2 {
  // Z negativo é «para cima» no plano do chão, que é como a câmara olha.
  const x = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  const z = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);

  if (x === 0 && z === 0) return { x: 0, z: 0 };

  const length = Math.hypot(x, z);
  return { x: x / length, z: z / length };
}

/** Corta o `dt`, e trata o inválido como zero em vez de o propagar. */
export function clampDelta(dt: number): number {
  if (!Number.isFinite(dt) || dt <= 0) return 0;
  return Math.min(dt, MAX_DELTA);
}

function speedOf(run: boolean): number {
  return WALK_SPEED * (run ? RUN_MULTIPLIER : 1);
}

export function stepFromKeys(keys: Keys, dt: number): Vec2 {
  const delta = clampDelta(dt);
  if (delta === 0) return { x: 0, z: 0 };

  const direction = directionFromKeys(keys);
  const distance = speedOf(keys.run) * delta;

  return { x: direction.x * distance, z: direction.z * distance };
}

/**
 * Passo na direção de um destino.
 *
 * Um destino a menos de um passo é alcançado exactamente: sem isso, a
 * personagem passa o destino e volta atrás todos os frames — treme no sítio
 * para sempre, e o sintoma lê-se como um defeito de renderização.
 */
export function stepToward(
  from: Vec2,
  target: Vec2,
  dt: number,
  run = false
): Vec2 {
  const delta = clampDelta(dt);
  if (delta === 0) return { x: 0, z: 0 };

  const dx = target.x - from.x;
  const dz = target.z - from.z;
  const distance = Math.hypot(dx, dz);
  if (distance === 0) return { x: 0, z: 0 };

  const reach = speedOf(run) * delta;
  if (distance <= reach) return { x: dx, z: dz };

  return { x: (dx / distance) * reach, z: (dz / distance) * reach };
}

function overlaps(body: Circle, box: Box, x: number, z: number): boolean {
  return (
    x + body.radius > box.minX &&
    x - body.radius < box.maxX &&
    z + body.radius > box.minZ &&
    z - body.radius < box.maxZ
  );
}

/**
 * Resolve o movimento de um corpo circular contra caixas, **por eixo**.
 *
 * Move em X e resolve a penetração, depois move em Z e resolve. É isso que dá o
 * deslizamento ao longo de uma parede de borla, sem código próprio para ele — e
 * encravar numa parede ao andar na diagonal é o que faz um espaço parecer
 * hostil.
 *
 * O corpo é tratado como um círculo e as caixas como AABB: a aproximação erra
 * nos cantos por uma fracção do raio, e em troca não há vetores de penetração
 * nem casos degenerados.
 *
 * O avanço é subdividido em `MAX_SUBSTEP` para um passo grande não atravessar
 * uma caixa fina. Ver a constante.
 */
export function resolveMove(body: Circle, desired: Vec2, boxes: Box[]): Vec2 {
  let x = body.x;
  let z = body.z;

  const push = (axis: "x" | "z"): void => {
    for (const box of boxes) {
      if (!overlaps(body, box, x, z)) continue;

      if (axis === "x") {
        // Empurra pelo lado mais próximo: um corpo que já esteja dentro sai por
        // onde entrou, e não para o outro extremo da caixa.
        const toLeft = Math.abs(x - (box.minX - body.radius));
        const toRight = Math.abs(box.maxX + body.radius - x);
        x = toLeft <= toRight ? box.minX - body.radius : box.maxX + body.radius;
      } else {
        const toTop = Math.abs(z - (box.minZ - body.radius));
        const toBottom = Math.abs(box.maxZ + body.radius - z);
        z = toTop <= toBottom ? box.minZ - body.radius : box.maxZ + body.radius;
      }
    }
  };

  const distance = Math.hypot(desired.x, desired.z);
  const substeps = Math.max(1, Math.ceil(distance / MAX_SUBSTEP));
  const dx = desired.x / substeps;
  const dz = desired.z / substeps;

  for (let i = 0; i < substeps; i++) {
    x += dx;
    push("x");

    z += dz;
    push("z");
  }

  return { x: x - body.x, z: z - body.z };
}

export function clampZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return 1;
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoom));
}

/**
 * Quão longe a câmara fica, em múltiplos do vector de desvio.
 *
 * **Lente comprida, câmara longe** — e não ortográfica. Isto é a correcção de
 * uma escolha errada: o lobby começou com uma câmara ortográfica a 65° de
 * inclinação e a 21 unidades, e lia-se achatado. Fui ler o código da
 * referência que serviu de modelo a este projeto e ela faz o contrário: uma
 * `PerspectiveCamera` de 30° de abertura, a 56 unidades, com o desvio
 * `(0, 38, 42)` — ou seja **42° de inclinação**.
 *
 * A diferença não é subtil. A 65° olha-se para os telhados; a 42° vêem-se as
 * fachadas, as silhuetas e as sombras a atravessar o ecrã. É quase toda a
 * distância entre o que tínhamos e o que a referência parece.
 *
 * A lente comprida é o resto: a 30° de abertura a perspectiva é fraquíssima,
 * por isso as proporções mantêm-se legíveis de um lado ao outro do ecrã (um
 * frasco da prateleira da esquerda tem o tamanho do da direita, que era a razão
 * de eu ter escolhido ortográfica) **e** ainda há perspectiva suficiente para o
 * sítio ter profundidade em vez de ser um decalque.
 *
 * @param visibleHeight altura do mundo que se quer ver, em unidades
 * @param fovDeg abertura vertical da lente, em graus
 * @param offsetLength comprimento do vector câmara→alvo
 */
export function perspectiveAway(
  visibleHeight: number,
  fovDeg: number,
  offsetLength: number
): number {
  const meiaAbertura = (fovDeg / 2) * (Math.PI / 180);
  const denominador = 2 * offsetLength * Math.tan(meiaAbertura);
  // Antes de o canvas ser medido estes valores podem chegar a zero; sem a
  // guarda a câmara vai para `NaN` e a cena desaparece sem erro nenhum.
  if (!(denominador > 0) || !Number.isFinite(visibleHeight)) return 1;
  return visibleHeight / denominador;
}

/**
 * A altura do mundo que se mostra, para um zoom.
 *
 * O zoom aproxima a câmara em vez de mudar a lente: mudar a abertura mudava a
 * força da perspectiva ao fazer zoom, e o mundo parecia esticar.
 */
export function visibleHeightAt(zoom: number): number {
  return UNITS_PER_SCREEN_HEIGHT / clampZoom(zoom);
}

/**
 * Suavização exponencial independente do frame-rate.
 *
 * `lerp(a, b, 0.1)` por frame dá uma câmara que segue duas vezes mais depressa a
 * 120fps do que a 60fps — e isso só se nota na máquina de outra pessoa.
 * `1 − e^(−k·dt)` dá o mesmo resultado para o mesmo tempo decorrido, qualquer
 * que seja o número de passos.
 */
export function followTarget(
  current: Vec2,
  target: Vec2,
  dt: number,
  smoothing = 6
): Vec2 {
  const delta = clampDelta(dt);
  if (delta === 0) return { x: current.x, z: current.z };

  const t = 1 - Math.exp(-smoothing * delta);

  return {
    x: current.x + (target.x - current.x) * t,
    z: current.z + (target.z - current.z) * t,
  };
}
