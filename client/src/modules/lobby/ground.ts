import * as THREE from "three";

/**
 * O chão.
 *
 * Isto substitui um chão feito de tiles do atlas 2D do Kenney «Tiny Town». O
 * atlas era pixel-art e os edifícios passaram a ser modelos 3D de faces
 * chapadas: eram duas estéticas no mesmo ecrã, e via-se — o empedrado da praça
 * lia-se como um autocolante debaixo de peças com volume.
 *
 * Sem textura nenhuma, de propósito. As cores saem da **própria paleta do
 * kit**, lidas do `Textures/colormap.png` em vez de escolhidas a olho: a relva
 * é o verde que as árvores usam, a praça é a pedra das paredes, o caminho é a
 * areia da madeira clara. É isso que faz o chão pertencer à vila em vez de
 * ficar por baixo dela.
 *
 * A variação por quadrícula é o que impede um plano de cor única de se ler
 * como papel. É pequena (±7%) e determinística: a mesma quadrícula tem sempre
 * a mesma cor, senão a relva cintila quando a câmara se mexe.
 */

/**
 * Relva, da paleta do kit (`#51b985`).
 *
 * Exportada porque a moldura — o que há para lá da vila — tem de ser
 * exactamente este verde. Duas constantes com o mesmo valor em dois ficheiros
 * dão uma costura visível no dia em que uma delas mudar.
 */
export const GRASS = new THREE.Color(0x51b985);
/** Pedra da praça (`#a0a8c9`), o tom claro da paleta e não o escuro. */
const STONE = new THREE.Color(0xa0a8c9);
/** Areia do caminho (`#f2bf99`), a mesma cor quente dos caminhos da referência. */
const SAND = new THREE.Color(0xf2bf99);

export interface GroundArea {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface GroundOptions {
  size: number;
  /** A praça empedrada. */
  plaza: GroundArea;
  /** Caminhos de areia, em coordenadas do mundo. */
  paths: GroundArea[];
}

export interface Ground {
  mesh: THREE.Mesh;
  dispose(): void;
}

function noise(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

/**
 * Dentro da área, com a última fila gasta.
 *
 * Uma praça com a aresta exacta lê-se como uma laje pousada em cima da relva.
 * Mas a correcção tem de ser pequena: a primeira tentativa deixava a pertença
 * ao acaso numa faixa de duas quadrículas para cada lado, e o resultado foi um
 * xadrez de relva e pedra à volta da praça inteira — que se lê como avaria e
 * não como desgaste.
 *
 * Agora só a fila de fora, e só uma em cada três sai. A praça nunca cresce
 * para fora; apenas se desgasta para dentro.
 */
function inside(area: GroundArea, x: number, z: number): boolean {
  if (x < area.minX || x > area.maxX) return false;
  if (z < area.minZ || z > area.maxZ) return false;

  const fila =
    Math.min(x - area.minX, area.maxX - x, z - area.minZ, area.maxZ - z) < 1;

  return fila ? noise(x * 3.7, z * 5.1) > 0.33 : true;
}

export function createGround({ size, plaza, paths }: GroundOptions): Ground {
  const half = size / 2;
  const quads = size * size;

  const positions = new Float32Array(quads * 6 * 3);
  const normals = new Float32Array(quads * 6 * 3);
  const colors = new Float32Array(quads * 6 * 3);

  const cor = new THREE.Color();
  let v = 0;

  for (let linha = 0; linha < size; linha++) {
    for (let coluna = 0; coluna < size; coluna++) {
      const x0 = coluna - half;
      const z0 = linha - half;
      const x1 = x0 + 1;
      const z1 = z0 + 1;
      const cx = x0 + 0.5;
      const cz = z0 + 0.5;

      // O grão não é o mesmo para os três.
      //
      // A pedra é feita de pedras e quer variação forte — sem ela a praça é um
      // rectângulo cinzento. A relva é um tapete: com a mesma variação fica
      // manchada, como se estivesse suja. Um valor só para os dois servia mal
      // qualquer um deles, e foi o que aconteceu à primeira.
      let grao: number;
      if (inside(plaza, cx, cz)) {
        cor.copy(STONE);
        grao = 0.2;
      } else if (paths.some(p => inside(p, cx, cz))) {
        cor.copy(SAND);
        grao = 0.14;
      } else {
        cor.copy(GRASS);
        grao = 0.08;
      }

      cor.multiplyScalar(1 - grao / 2 + noise(coluna, linha) * grao);

      // Dois triângulos, no sentido anti-horário visto de cima, para a normal
      // apontar para cima sem ser preciso calculá-la.
      const cantos: [number, number][] = [
        [x0, z1],
        [x1, z1],
        [x1, z0],
        [x0, z1],
        [x1, z0],
        [x0, z0],
      ];

      for (const [x, z] of cantos) {
        positions[v * 3] = x;
        positions[v * 3 + 1] = 0;
        positions[v * 3 + 2] = z;
        normals[v * 3] = 0;
        normals[v * 3 + 1] = 1;
        normals[v * 3 + 2] = 0;
        colors[v * 3] = cor.r;
        colors[v * 3 + 1] = cor.g;
        colors[v * 3 + 2] = cor.b;
        v++;
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));

  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 1,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;

  return {
    mesh,
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
