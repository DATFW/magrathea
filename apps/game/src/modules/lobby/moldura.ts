import * as THREE from "three";
import { GRASS } from "./ground";

/**
 * A moldura: o que há para lá da vila.
 *
 * Sem isto o mundo tem fim, e vê-se. O chão acaba numa aresta recta e a seguir
 * é céu — a pessoa anda para norte e encontra o bordo do mapa como quem chega
 * ao fim de uma mesa.
 *
 * A cópia do `lofi-lobby` resolvia isto com o `frameTown()`, e esse continua
 * lá e continua a correr. O que ele faz é procurar nas malhas da cidade uma
 * chamada `ground_grass` e outra chamada `tree`, e com elas construir as
 * bordas. Não as encontra na nossa: as nossas peças vêm do kit do Kenney e
 * têm outros nomes. Ele desiste com um comentário que diz exactamente o que
 * fazer — *«another town: it brings its own edges»*. Isto são as nossas.
 *
 * ## Porque é que isto não pode viver dentro da vila
 *
 * A tentação óbvia é fazer o chão maior em `village.ts` e acabou. Não
 * funciona, e a razão está no `prepareTown` do cliente: ele mede a vila toda e
 * escala-a para **100 unidades de largura**. Um chão três vezes maior não dá
 * um mundo maior — dá a mesma vila a um terço do tamanho, com a câmara, a
 * velocidade de passo e os raios dos lugares todos errados.
 *
 * Por isso a moldura entra **depois** da escala, em coordenadas do mundo, tal
 * como a da referência.
 */

/** Até onde vai a relva. O nevoeiro acaba aos 140; isto passa-o com folga. */
const ALCANCE = 190;

/** Quantas filas de árvores cercam a vila. */
const FILAS = 5;

/** Espaço entre árvores, em unidades do mundo depois da escala. */
const PASSO = 7.5;

/** Buracos na floresta. Sem isto é uma sebe. */
const DENSIDADE = 0.66;

function ruido(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

export interface Moldura {
  group: THREE.Group;
  /** Quantas árvores ficaram à volta. Só para quem quiser medir. */
  arvores: number;
  dispose(): void;
}

/** Uma peça do kit, reduzida ao que é preciso para a repetir. */
interface Modelo {
  /** As malhas folha, com a matriz de cada uma relativa à raiz da árvore. */
  partes: { geometria: THREE.BufferGeometry; material: THREE.Material; local: THREE.Matrix4 }[];
}

/**
 * As árvores que a vila já tem, prontas a repetir.
 *
 * **O detalhe que custou a encontrar:** o `mergeTown()` deste cliente funde as
 * malhas da vila numa só e deixa as originais com `visible = false` — ficam no
 * grafo para os raios, mas não se desenham. Um `clone()` feito depois disso
 * herda o `visible = false` e a floresta existe sem aparecer. Aqui não se
 * clonam objectos: tira-se a geometria e o material, que o `mergeTown` não
 * toca, e monta-se malhas novas.
 */
function lerModelos(dentro: THREE.Object3D): Modelo[] {
  const nomes: string[] = [];
  const raizes: THREE.Object3D[] = [];

  dentro.traverse(o => {
    // Só as raízes: `tree-crooked` e não `tree-crooked_1`, que é a folha lá
    // dentro e viria duas vezes.
    if (!o.name.startsWith("tree") || o.name.includes("_")) return;
    if (nomes.indexOf(o.name) >= 0) return;
    nomes.push(o.name);
    raizes.push(o);
  });

  const modelos: Modelo[] = [];
  const inversa = new THREE.Matrix4();

  for (const raiz of raizes) {
    raiz.updateWorldMatrix(true, true);
    inversa.copy(raiz.matrixWorld).invert();

    const partes: Modelo["partes"] = [];
    raiz.traverse((o: THREE.Object3D) => {
      const malha = o as THREE.Mesh;
      if (!malha.isMesh || Array.isArray(malha.material)) return;
      partes.push({
        geometria: malha.geometry,
        material: malha.material,
        local: new THREE.Matrix4().multiplyMatrices(inversa, malha.matrixWorld),
      });
    });

    if (partes.length) modelos.push({ partes });
  }

  return modelos;
}

/** Onde vai estar cada árvore. */
interface Pouso {
  x: number;
  z: number;
  rotacao: number;
  escala: number;
}

function espalhar(caixa: THREE.Box3, escalaBase: number): Pouso[] {
  const { min, max } = caixa;
  const pousos: Pouso[] = [];

  for (let fila = 0; fila < FILAS; fila++) {
    // Cada fila mais afastada e mais espaçada: uma grelha regular a perder de
    // vista lê-se como um pomar, e isto é para ler como floresta.
    const recuo = (fila + 1) * PASSO * (1 + fila * 0.35);
    const passo = PASSO * (1 + fila * 0.3);

    for (let x = min.x - recuo; x <= max.x + recuo; x += passo) {
      for (let z = min.z - recuo; z <= max.z + recuo; z += passo) {
        // Só o anel desta fila: o interior já está cheio de vila, ou de
        // árvores das filas anteriores.
        const dentroDoAnel =
          x > min.x - recuo + passo &&
          x < max.x + recuo - passo &&
          z > min.z - recuo + passo &&
          z < max.z + recuo - passo;
        if (dentroDoAnel) continue;

        // Determinístico, para a floresta não mudar de forma quando a página
        // recarrega.
        if (ruido(x, z) > DENSIDADE) continue;

        pousos.push({
          x: x + (ruido(x, z + 1) - 0.5) * passo * 0.8,
          z: z + (ruido(x + 1, z) - 0.5) * passo * 0.8,
          rotacao: ruido(x, z + 2) * Math.PI * 2,
          escala: escalaBase * (0.9 + ruido(x + 2, z) * 0.6),
        });
      }
    }
  }

  return pousos;
}

/**
 * Constrói a moldura para uma vila já colocada e escalada.
 *
 * Mede-se pelo **chão** e não pela caixa da vila, e isso não é um detalhe: a
 * caixa da vila desce abaixo do chão — o `prepareTown` assenta o ponto mais
 * baixo de tudo em y = 0, e o ponto mais baixo não é a relva, é a peça que
 * mais mergulha. Medido no mundo a correr: a caixa começa em y = 0 e o chão
 * está a y = 2,1.
 *
 * A primeira versão usava a caixa, e o resultado via-se: uma **faixa de céu**
 * a atravessar o mundo. Era o vão entre a aresta do chão e a relva dois metros
 * abaixo, visto de uma câmara a 42°. A moldura nasce onde o chão acaba, e é
 * por isso que recebe o chão.
 *
 * @param chaoDaVila O chão já colocado e escalado.
 * @param dentro     Onde ir buscar as árvores — o grupo da vila.
 * @param escala     A escala que o `prepareTown` aplicou.
 */
export function criarMoldura(
  chaoDaVila: THREE.Object3D,
  dentro: THREE.Object3D,
  escala: number
): Moldura {
  const group = new THREE.Group();
  group.name = "AtlasMoldura";
  const disposables: { dispose(): void }[] = [];

  chaoDaVila.updateWorldMatrix(true, true);
  const caixa = new THREE.Box3().setFromObject(chaoDaVila);
  const chao = caixa.max.y;

  // — a relva —
  //
  // Quatro rectângulos à volta do chão, e não um plano grande por baixo: um
  // plano por baixo sobrepõe-se ao chão a sério e à mesma altura as duas
  // superfícies disputam o mesmo píxel. Quatro peças que encostam não têm
  // esse problema nenhum.
  const relvaMat = new THREE.MeshLambertMaterial({ color: GRASS });
  // Fora do `see-through`: a relva nunca está entre a câmara e ninguém, e um
  // `discard` por píxel em quatro planos deste tamanho custa de graça.
  relvaMat.userData.noSeeThrough = true;
  disposables.push(relvaMat);

  const faixa = (minX: number, maxX: number, minZ: number, maxZ: number): void => {
    const largura = maxX - minX;
    const fundo = maxZ - minZ;
    if (largura <= 0 || fundo <= 0) return;
    const geo = new THREE.PlaneGeometry(largura, fundo);
    disposables.push(geo);
    const malha = new THREE.Mesh(geo, relvaMat);
    malha.rotation.x = -Math.PI / 2;
    malha.position.set(minX + largura / 2, chao, minZ + fundo / 2);
    malha.receiveShadow = true;
    group.add(malha);
  };

  const { min, max } = caixa;
  faixa(min.x - ALCANCE, max.x + ALCANCE, min.z - ALCANCE, min.z); // norte
  faixa(min.x - ALCANCE, max.x + ALCANCE, max.z, max.z + ALCANCE); // sul
  faixa(min.x - ALCANCE, min.x, min.z, max.z); // poente
  faixa(max.x, max.x + ALCANCE, min.z, max.z); // nascente

  // — a floresta —
  //
  // Instanciada, e não uma árvore de cada vez. São perto de trezentas: soltas
  // seriam trezentas chamadas de desenho para encher um horizonte que ninguém
  // vai olhar de perto, e isso nota-se numa máquina fraca muito antes de se
  // notar a floresta.
  const modelos = lerModelos(dentro);
  const pousos = espalhar(caixa, escala);

  if (modelos.length) {
    const matriz = new THREE.Matrix4();
    const colocacao = new THREE.Matrix4();
    const quaternion = new THREE.Quaternion();
    const posicao = new THREE.Vector3();
    const tamanho = new THREE.Vector3();

    for (let m = 0; m < modelos.length; m++) {
      const meus = pousos.filter((_, i) => i % modelos.length === m);
      if (!meus.length) continue;

      for (const parte of modelos[m].partes) {
        const instancias = new THREE.InstancedMesh(
          parte.geometria,
          parte.material,
          meus.length
        );
        instancias.name = "MolduraArvores";
        // A floresta de fundo não projecta sombra: está para lá de onde a
        // câmara da luz alcança, e pedir-lho era render um mapa de sombras
        // maior para nada.
        instancias.castShadow = false;
        instancias.receiveShadow = false;

        meus.forEach((pouso, i) => {
          posicao.set(pouso.x, chao, pouso.z);
          quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), pouso.rotacao);
          tamanho.setScalar(pouso.escala);
          colocacao.compose(posicao, quaternion, tamanho);
          matriz.multiplyMatrices(colocacao, parte.local);
          instancias.setMatrixAt(i, matriz);
        });

        instancias.instanceMatrix.needsUpdate = true;
        instancias.computeBoundingSphere();
        group.add(instancias);
        disposables.push(instancias);
      }
    }
  }

  return {
    group,
    arvores: modelos.length ? pousos.length : 0,
    dispose() {
      for (const item of disposables) item.dispose();
      group.clear();
    },
  };
}
