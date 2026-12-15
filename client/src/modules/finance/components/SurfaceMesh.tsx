import { useMemo } from "react";
import * as THREE from "three";
import type { Surface } from "@shared/finance/surface";

/** Lado do tabuleiro em unidades de cena. Os dois eixos partilham a escala. */
const BOARD = 10;
/** Altura máxima, em unidades de cena, do maior desvio face a zero. */
const HEIGHT = 3.6;

export interface SurfaceGeometry {
  /** Converte um saldo em altura de cena. Zero continua a ser zero. */
  toHeight: (balance: number) => number;
  /** Converte um índice de aluguel na coordenada x. */
  toX: (index: number) => number;
  /** Converte um índice de empréstimo na coordenada z. */
  toZ: (index: number) => number;
}

export function surfaceGeometry(surface: Surface): SurfaceGeometry {
  // A escala é simétrica à volta de zero para que o plano de viabilidade fique
  // mesmo no meio: sem isso, a altura do plano dependeria da amplitude dos
  // dados e deixaria de significar «zero euros».
  const extent = Math.max(
    Math.abs(surface.lowest),
    Math.abs(surface.highest),
    1
  );
  const rents = surface.rents.values.length;
  const loans = surface.loans.values.length;

  return {
    toHeight: balance => (balance / extent) * HEIGHT,
    toX: index => (index / Math.max(rents - 1, 1) - 0.5) * BOARD,
    toZ: index => (index / Math.max(loans - 1, 1) - 0.5) * BOARD,
  };
}

/** Vermelho abaixo de zero, dourado acima. A cor repete o que a altura diz. */
function colorFor(balance: number): THREE.Color {
  if (balance < 0) {
    // Quanto mais fundo o buraco, mais saturado o vermelho.
    const depth = Math.min(Math.abs(balance) / 4000, 1);
    return new THREE.Color().lerpColors(
      new THREE.Color("#8a2b3c"),
      new THREE.Color("#ff4d6d"),
      depth
    );
  }
  const height = Math.min(balance / 4000, 1);
  return new THREE.Color().lerpColors(
    new THREE.Color("#4a3f00"),
    new THREE.Color("#ffd400"),
    height
  );
}

/**
 * A malha da superfície.
 *
 * Construída à mão e não com `PlaneGeometry` porque os vértices têm de cair
 * exatamente nos pontos calculados: interpolar a grelha esconderia a dobra
 * onde a superfície muda de inclinação, que é precisamente o que se quer ver.
 */
export default function SurfaceMesh({ surface }: { surface: Surface }) {
  const geometry = useMemo(() => {
    const { toHeight, toX, toZ } = surfaceGeometry(surface);
    const rows = surface.rents.values.length;
    const cols = surface.loans.values.length;

    const positions = new Float32Array(rows * cols * 3);
    const colors = new Float32Array(rows * cols * 3);

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = (r * cols + c) * 3;
        const point = surface.grid[r][c];
        positions[i] = toX(r);
        positions[i + 1] = toHeight(point.lowestBalance);
        positions[i + 2] = toZ(c);

        const color = colorFor(point.lowestBalance);
        colors[i] = color.r;
        colors[i + 1] = color.g;
        colors[i + 2] = color.b;
      }
    }

    const indices: number[] = [];
    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < cols - 1; c++) {
        const a = r * cols + c;
        const b = a + 1;
        const d = (r + 1) * cols + c;
        const e = d + 1;
        indices.push(a, d, b, b, d, e);
      }
    }

    const result = new THREE.BufferGeometry();
    result.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    result.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    result.setIndex(indices);
    result.computeVertexNormals();
    return result;
  }, [surface]);

  return (
    <mesh geometry={geometry}>
      <meshStandardMaterial
        vertexColors
        side={THREE.DoubleSide}
        roughness={0.62}
        metalness={0.04}
        flatShading={false}
      />
    </mesh>
  );
}
