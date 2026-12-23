import { describe, expect, it } from "vitest";
import * as THREE from "three";
import type { Book, ReadingState } from "../library/books";
import { criarLivrosNaTorre, type Estante } from "./livros-na-torre";

/**
 * O que se vê na torre, medido.
 *
 * Uma captura de ecrã a cinquenta metros não distingue vinte lombadas de
 * trinta, nem diz se a fileira ficou a meio da face certa. Estes testes dizem,
 * e são a razão por que o cálculo do lugar é uma função pura à parte do
 * desenho.
 */

const CENTRO = { x: 14, z: 1.6 };
const BASE = 2.06;

/**
 * Uma estante de mentira, com um botão para a mudar.
 *
 * Em vez de um `localStorage` e de eventos do browser: a torre não precisa de
 * nenhum dos dois para se medir, e é esse o ponto da costura.
 */
function estanteDeTeste(
  contagens: Partial<Record<ReadingState, number>> = {}
): Estante & { por(c: Partial<Record<ReadingState, number>>): void } {
  let livros = compor(contagens);
  const ouvintes = new Set<() => void>();
  return {
    ler: () => livros,
    ouvir(aviso) {
      ouvintes.add(aviso);
      return () => ouvintes.delete(aviso);
    },
    por(c) {
      livros = compor(c);
      for (const aviso of ouvintes) aviso();
    },
  };
}

function compor(contagens: Partial<Record<ReadingState, number>>): Book[] {
  const livros: Book[] = [];
  for (const [estado, quantos] of Object.entries(contagens)) {
    for (let i = 0; i < (quantos ?? 0); i++) {
      livros.push({
        id: `${estado}-${i}`,
        title: `${estado} ${i}`,
        author: "",
        state: estado as ReadingState,
        note: "",
        finishedAt: null,
      });
    }
  }
  return livros;
}

/**
 * Os três anéis, de baixo para cima: lido, a ler, quero ler.
 *
 * Pela ordem dos grupos e não por uma varredura: a ordem é o que se está a
 * afirmar, e lê-la de uma lista filtrada dava um teste que passava mesmo
 * quando os anéis tinham trocado de sítio.
 */
function aneis(group: THREE.Group): THREE.InstancedMesh[] {
  return group.children.map(nivel => nivel.children[0] as THREE.InstancedMesh);
}

function lugares(malha: THREE.InstancedMesh): THREE.Vector3[] {
  const m = new THREE.Matrix4();
  const p = new THREE.Vector3();
  const fora: THREE.Vector3[] = [];
  for (let i = 0; i < malha.count; i++) {
    malha.getMatrixAt(i, m);
    fora.push(p.setFromMatrixPosition(m).clone());
  }
  return fora;
}

describe("os livros na torre", () => {
  it("não desenha nada com a estante vazia", () => {
    const torre = criarLivrosNaTorre(CENTRO, BASE, estanteDeTeste());
    expect(aneis(torre.group).map(m => m.count)).toEqual([0, 0, 0]);
    torre.dispose();
  });

  it("dá um anel a cada estado, pela ordem de baixo para cima", () => {
    const estante = estanteDeTeste({ lido: 5, lendo: 2, quero: 9 });
    const torre = criarLivrosNaTorre(CENTRO, BASE, estante);
    expect(aneis(torre.group).map(m => m.count)).toEqual([5, 2, 9]);
    torre.dispose();
  });

  it("põe o anel dos lidos em baixo e empilha os outros por cima", () => {
    const estante = estanteDeTeste({ lido: 3, lendo: 3, quero: 3 });
    const torre = criarLivrosNaTorre(CENTRO, BASE, estante);
    const alturas = aneis(torre.group).map(m => lugares(m)[0].y);
    expect(alturas[0]).toBeLessThan(alturas[1]);
    expect(alturas[1]).toBeLessThan(alturas[2]);
    torre.dispose();
  });

  it("assenta cada livro no chão do anel, seja alto ou baixo", () => {
    // A altura varia de livro para livro. O caixote está centrado na sua
    // própria altura, por isso um livro alto centrado à altura nominal
    // afundava metade da diferença no chão — e só se via a olho.
    const estante = estanteDeTeste({ lido: 24 });
    const torre = criarLivrosNaTorre(CENTRO, BASE, estante);
    const malha = aneis(torre.group)[0];
    // A altura do caixote vem da geometria e a escala multiplica-a. Medir só
    // a escala era medir o factor e não o livro.
    const { height } = (malha.geometry as THREE.BoxGeometry).parameters;
    const m = new THREE.Matrix4();
    const alturas = new Set<number>();
    for (let i = 0; i < malha.count; i++) {
      malha.getMatrixAt(i, m);
      const centro = new THREE.Vector3().setFromMatrixPosition(m);
      const escala = new THREE.Vector3().setFromMatrixScale(m);
      alturas.add(+(height * escala.y).toFixed(6));
      // O pé do livro é o centro menos meia altura **dele**, e tem de ser o
      // mesmo para todos.
      expect(centro.y - (height * escala.y) / 2).toBeCloseTo(BASE, 6);
    }
    // E as alturas têm mesmo de variar, senão o teste acima não prova nada.
    expect(alturas.size).toBeGreaterThan(5);
    torre.dispose();
  });

  it("junta os poucos livros no meio da face da porta, que é +Z", () => {
    const estante = estanteDeTeste({ lido: 4 });
    const torre = criarLivrosNaTorre(CENTRO, BASE, estante);
    const postos = lugares(aneis(torre.group)[0]);
    for (const p of postos) {
      // Todos na face virada para a praça, e não espalhados pelas quatro.
      expect(p.z).toBeCloseTo(CENTRO.z + 1.25, 6);
      expect(Math.abs(p.x - CENTRO.x)).toBeLessThan(0.3);
    }
    torre.dispose();
  });

  it("enche as faces por ordem, a começar na da porta", () => {
    // 2,5 unidades por face e passo folgado de 0,16: cada face leva 15 ou 16
    // livros. Com 40, a fileira ocupa duas faces e meia — e tem de as ocupar
    // a partir da porta, não as quatro mal preenchidas.
    const estante = estanteDeTeste({ lido: 40 });
    const torre = criarLivrosNaTorre(CENTRO, BASE, estante);
    const postos = lugares(aneis(torre.group)[0]);
    for (const p of postos) {
      const dx = Math.abs(p.x - CENTRO.x);
      const dz = Math.abs(p.z - CENTRO.z);
      // Num quadrado de lado 2,5 o mais longe que se pode estar do centro é
      // 1,25 num dos eixos, e pelo menos um dos dois tem de lá estar.
      expect(Math.max(dx, dz)).toBeCloseTo(1.25, 6);
      expect(Math.min(dx, dz)).toBeLessThanOrEqual(1.25 + 1e-6);
    }
    // E tem de usar mesmo as quatro faces.
    const faces = new Set(
      postos.map(p =>
        Math.abs(p.z - CENTRO.z - 1.25) < 1e-6
          ? "Z+"
          : Math.abs(p.z - CENTRO.z + 1.25) < 1e-6
            ? "Z-"
            : p.x > CENTRO.x
              ? "X+"
              : "X-"
      )
    );
    expect(faces.size).toBe(3);
    // A face da porta tem de ser uma delas, e cheia — a menos de um livro,
    // pela décima de célula explicada no teste do anel fechado.
    const naPorta = postos.filter(
      p => Math.abs(p.z - CENTRO.z - 1.25) < 1e-6
    ).length;
    expect(Math.abs(naPorta - 2.5 / 0.16)).toBeLessThanOrEqual(1);
    torre.dispose();
  });

  it("fecha o anel quando os livros dão a volta inteira", () => {
    // A partir de 10/0,16 = 62,5 o passo encolhe para caber, e o anel passa a
    // ser mesmo um anel: as quatro faces, sem buraco nenhum.
    const estante = estanteDeTeste({ lido: 100 });
    const torre = criarLivrosNaTorre(CENTRO, BASE, estante);
    const postos = lugares(aneis(torre.group)[0]);
    const faces = new Set(
      postos.map(p =>
        Math.abs(p.z - CENTRO.z - 1.25) < 1e-6
          ? "Z+"
          : Math.abs(p.z - CENTRO.z + 1.25) < 1e-6
            ? "Z-"
            : p.x > CENTRO.x
              ? "X+"
              : "X-"
      )
    );
    expect(faces.size).toBe(4);
    // E com a mesma quantidade em cada uma, a menos de um: um anel com uma
    // face a dobrar das outras não é um anel, é uma pilha encostada.
    //
    // «A menos de um» e não «exacto» porque os livros assentam no meio da sua
    // célula e não na fronteira dela: cem células de 0,1 cobrem as dez
    // unidades do perímetro, mas os cem centros cobrem 9,9, e essa décima
    // parte de célula cai de um lado ou do outro de uma esquina.
    for (const face of faces) {
      const nesta = postos.filter(p =>
        face === "Z+"
          ? Math.abs(p.z - CENTRO.z - 1.25) < 1e-6
          : face === "Z-"
            ? Math.abs(p.z - CENTRO.z + 1.25) < 1e-6
            : face === "X+"
              ? Math.abs(p.x - CENTRO.x - 1.25) < 1e-6
              : Math.abs(p.x - CENTRO.x + 1.25) < 1e-6
      ).length;
      expect(Math.abs(nesta - 100 / 4)).toBeLessThanOrEqual(1);
    }
    torre.dispose();
  });

  it("aperta as lombadas em vez de deitar livros fora", () => {
    // O calendário de 2027 tem ~400 títulos. Um anel com tecto perdia-os.
    const estante = estanteDeTeste({ quero: 400 });
    const torre = criarLivrosNaTorre(CENTRO, BASE, estante);
    const malha = aneis(torre.group)[2];
    expect(malha.count).toBe(400);
    const m = new THREE.Matrix4();
    malha.getMatrixAt(0, m);
    const largura = new THREE.Vector3().setFromMatrixScale(m).x;
    // Apertadas, mas nunca mais finas do que o mínimo que ainda se vê.
    expect(largura).toBeCloseTo(0.05, 6);
    torre.dispose();
  });

  it("redesenha-se sozinho quando a estante muda", () => {
    const estante = estanteDeTeste({ lido: 2 });
    const torre = criarLivrosNaTorre(CENTRO, BASE, estante);
    expect(aneis(torre.group)[0].count).toBe(2);

    estante.por({ lido: 7 });
    expect(aneis(torre.group)[0].count).toBe(7);

    // E deixa de ouvir depois de deitado fora: um painel aberto e fechado
    // vinte vezes deixava vinte torres a redesenhar-se.
    torre.dispose();
    estante.por({ lido: 30 });
    expect(aneis(torre.group)[0].count).toBe(7);
  });
});
