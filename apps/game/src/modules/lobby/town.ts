import * as THREE from "three";
import type { Box } from "./engine/world.js";

/**
 * O recinto.
 *
 * O primeiro lobby era um plano infinito com quatro caixotes, e o diagnóstico
 * do autor — «está horrível» — estava certo por três razões, nenhuma delas de
 * renderização:
 *
 * 1. **não havia nada para olhar**;
 * 2. **não havia silhueta vertical** — estava tudo ao nível do chão;
 * 3. **não havia recinto**, e sem fronteiras a câmara nunca enquadra nada.
 *
 * Isto resolve as três sem arte nenhuma. Quando os sprites chegarem, entram num
 * sítio que já funciona, em vez de serem a única coisa a segurar a cena.
 */

export const PLAZA = 26;

const PALETTE = {
  wall: 0x1e2130,
  wallWarm: 0x272133,
  roof: 0x14161f,
  windowLit: 0xffc06a,
  windowDark: 0x10131c,
  trim: 0xd4a73c,
};

interface Facade {
  /** Centro em x e z. */
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  /** Face virada para a praça, para as janelas irem do lado certo. */
  facing: "x" | "z";
  warm?: boolean;
}

/**
 * Os prédios ficam nos dois lados **afastados** da câmara.
 *
 * A câmara olha de `(+x, +y, +z)`, por isso um prédio em `+x` ou `+z` ficava à
 * frente de tudo e tapava a praça. Nos lados `−x` e `−z` fazem o contrário: são
 * o fundo contra o qual a figura se recorta.
 */
const FACADES: Facade[] = [
  { x: -15, z: -6, width: 5, depth: 7, height: 8, facing: "x" },
  { x: -15, z: 2, width: 5, depth: 8, height: 6, facing: "x", warm: true },
  { x: -15, z: 10, width: 5, depth: 6, height: 9, facing: "x" },
  { x: -7, z: -15, width: 7, depth: 5, height: 7, facing: "z", warm: true },
  { x: 1, z: -15, width: 6, depth: 5, height: 9.5, facing: "z" },
  { x: 9, z: -15, width: 7, depth: 5, height: 6.5, facing: "z" },
  // Silhueta distante: quase só nevoeiro, mas é o que dá fundo ao céu.
  { x: -24, z: -22, width: 8, depth: 8, height: 13, facing: "z" },
  { x: -10, z: -25, width: 9, depth: 7, height: 11, facing: "z" },
  { x: 8, z: -24, width: 7, depth: 8, height: 15, facing: "z" },
  { x: 20, z: -18, width: 9, depth: 9, height: 10, facing: "x" },
];

export interface Town {
  group: THREE.Group;
  /** Caixas de colisão, já no formato do motor. */
  obstacles: Box[];
  dispose(): void;
}

export function createTown(): Town {
  const group = new THREE.Group();
  const obstacles: Box[] = [];
  const disposables: { dispose(): void }[] = [];

  const box = new THREE.BoxGeometry(1, 1, 1);
  disposables.push(box);

  const wall = new THREE.MeshStandardMaterial({
    color: PALETTE.wall,
    roughness: 1,
  });
  const wallWarm = new THREE.MeshStandardMaterial({
    color: PALETTE.wallWarm,
    roughness: 1,
  });
  const roof = new THREE.MeshStandardMaterial({
    color: PALETTE.roof,
    roughness: 1,
  });
  const lit = new THREE.MeshBasicMaterial({ color: PALETTE.windowLit });
  const dark = new THREE.MeshBasicMaterial({ color: PALETTE.windowDark });
  const trim = new THREE.LineBasicMaterial({
    color: PALETTE.trim,
    transparent: true,
    opacity: 0.3,
  });
  disposables.push(wall, wallWarm, roof, lit, dark, trim);

  const edges = new THREE.EdgesGeometry(box);
  const windowGeometry = new THREE.PlaneGeometry(0.42, 0.55);
  disposables.push(edges, windowGeometry);

  /** Determinístico: a mesma janela acesa em todas as sessões. */
  const isLit = (seed: number): boolean => {
    const n = Math.sin(seed * 12.9898) * 43758.5453;
    return n - Math.floor(n) > 0.45;
  };

  // Índice clássico: o tsconfig do cliente tem um alvo que não itera o
  // iterador de `entries()`.
  for (let index = 0; index < FACADES.length; index++) {
    const facade = FACADES[index];
    const body = new THREE.Mesh(box, facade.warm ? wallWarm : wall);
    body.scale.set(facade.width, facade.height, facade.depth);
    body.position.set(facade.x, facade.height / 2, facade.z);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    // Um beiral mais escuro: é o que separa o prédio do céu quando os dois são
    // quase pretos, e é de graça.
    const eave = new THREE.Mesh(box, roof);
    eave.scale.set(facade.width + 0.5, 0.35, facade.depth + 0.5);
    eave.position.set(facade.x, facade.height + 0.17, facade.z);
    eave.castShadow = true;
    group.add(eave);

    const outline = new THREE.LineSegments(edges, trim);
    outline.scale.copy(body.scale);
    outline.position.copy(body.position);
    group.add(outline);

    obstacles.push({
      minX: facade.x - facade.width / 2,
      maxX: facade.x + facade.width / 2,
      minZ: facade.z - facade.depth / 2,
      maxZ: facade.z + facade.depth / 2,
    });

    // — janelas na face virada para a praça —
    const columns = Math.max(1, Math.floor(facade.width / 1.6));
    const rows = Math.max(1, Math.floor(facade.height / 2.2));
    const span = facade.facing === "x" ? facade.depth : facade.width;
    const perRow = Math.max(1, Math.floor(span / 1.6));

    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < perRow; column++) {
        const seed = index * 97 + row * 13 + column;
        const pane = new THREE.Mesh(windowGeometry, isLit(seed) ? lit : dark);

        const along = (column + 0.5) / perRow - 0.5;
        const y = 1.1 + row * 2.2;

        if (facade.facing === "x") {
          pane.position.set(
            facade.x + facade.width / 2 + 0.01,
            y,
            facade.z + along * facade.depth
          );
          pane.rotation.y = Math.PI / 2;
        } else {
          pane.position.set(
            facade.x + along * facade.width,
            y,
            facade.z + facade.depth / 2 + 0.01
          );
        }

        if (y < facade.height - 0.6) group.add(pane);
      }
    }

    void columns;
  }

  return {
    group,
    obstacles,
    dispose() {
      for (const item of disposables) item.dispose();
    },
  };
}

export interface Rain {
  points: THREE.Points;
  update(dt: number, centerX: number, centerZ: number): void;
  dispose(): void;
}

/**
 * Chuva fina.
 *
 * O truque mais barato que há para uma cena parada ter estado de espírito — e o
 * lo-fi da referência vive disto. São riscos verticais em vez de pontos, porque
 * um ponto parece poeira e um risco parece chuva; a diferença são dois vértices
 * por gota em `LineSegments`.
 */
export function createRain(count = 420, spread = 24): Rain {
  const positions = new Float32Array(count * 6);
  const speed = new Float32Array(count);

  const reset = (i: number, cx: number, cz: number): void => {
    const x = cx + (Math.random() - 0.5) * spread;
    const z = cz + (Math.random() - 0.5) * spread;
    const y = Math.random() * 14 + 2;
    const length = 0.28 + Math.random() * 0.22;

    positions[i * 6] = x;
    positions[i * 6 + 1] = y;
    positions[i * 6 + 2] = z;
    positions[i * 6 + 3] = x;
    positions[i * 6 + 4] = y - length;
    positions[i * 6 + 5] = z;
    speed[i] = 11 + Math.random() * 7;
  };

  for (let i = 0; i < count; i++) reset(i, 0, 0);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));

  const material = new THREE.LineBasicMaterial({
    color: 0x9fb4e8,
    transparent: true,
    opacity: 0.26,
  });

  const points = new THREE.LineSegments(geometry, material);
  points.frustumCulled = false;

  return {
    points: points as unknown as THREE.Points,
    update(dt, centerX, centerZ) {
      const attribute = geometry.getAttribute(
        "position"
      ) as THREE.BufferAttribute;
      const array = attribute.array as Float32Array;

      for (let i = 0; i < count; i++) {
        const fall = speed[i] * dt;
        array[i * 6 + 1] -= fall;
        array[i * 6 + 4] -= fall;
        if (array[i * 6 + 4] < 0) reset(i, centerX, centerZ);
      }

      attribute.needsUpdate = true;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
