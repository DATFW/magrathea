import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

/**
 * O kit 3D da vila — Kenney «Fantasy Town Kit», CC0 1.0.
 *
 * Isto substitui a geometria feita à mão (caixas e cones) que construía as
 * casas, a barraca e a torre. A razão está em `docs/atlas/lobby.md`: fui ler o
 * código da referência e o que a torna bonita é a cidade inteira vir de um
 * modelo 3D, não de sprites nem de técnica. Gerar peça a peça nunca lá chegava
 * — não por a ferramenta de geração ser má, mas por ser a ferramenta errada
 * para o problema.
 *
 * O que **não** se copia da referência é o modelo dela: é arte de terceiros de
 * licença duvidosa. Este kit é CC0, está em `client/public/assets/kit/` com a
 * licença ao lado, e dá o mesmo tipo de resultado com direito a usá-lo.
 *
 * ## A grelha, e a convenção que eu tinha percebido mal
 *
 * Os módulos medem **1 unidade** e a origem está na base. Mas uma parede
 * **não** está centrada nos outros dois eixos: ocupa `x ∈ [0,40; 0,50]`, isto
 * é, a **aresta** da sua célula.
 *
 * A convenção do kit é: põe-se a peça no **centro da célula** a que pertence, e
 * a rotação escolhe em que aresta dessa célula ela se desenha.
 *
 * | aresta | `rotY` |
 * | --- | --- |
 * | +X | `0` |
 * | −X | `Math.PI` |
 * | +Z | `-Math.PI / 2` |
 * | −Z | `Math.PI / 2` |
 *
 * Eu tinha presumido que as peças eram centradas e colocava-as na fronteira do
 * anel. O resultado foi um anel desviado 0,45 do telhado — que é o que se via
 * como «as casas flutuam»: o telhado pairava fora de sítio por cima das
 * paredes, e o olho lê isso como uma coisa pousada no ar.
 *
 * Foi presunção e não leitura: a medida estava a um comando de distância e eu
 * não a tirei. Está agora presa em `KIT_EDGE_X`.
 *
 * ## Um só material
 *
 * Os 167 modelos partilham a mesma textura (`Textures/colormap.png`), mas cada
 * `.glb` referencia-a pelo seu lado — carregados ingenuamente, davam 167
 * texturas iguais na memória e 167 materiais que o renderer não pode agrupar.
 * O primeiro modelo a chegar cede o material a todos os outros.
 */

const BASE = "/assets/kit";

/**
 * Onde uma peça de aresta se desenha, dentro da sua célula.
 *
 * Medido, não presumido: `wall.glb` ocupa `x ∈ [0,40; 0,50]`. Quem precisar de
 * encostar outra coisa a uma parede usa isto em vez de adivinhar meio módulo.
 */
export const KIT_EDGE_X = 0.45;

/** A rotação que põe uma peça de aresta em cada lado da célula. */
export const FACE = {
  posX: 0,
  negX: Math.PI,
  posZ: -Math.PI / 2,
  negZ: Math.PI / 2,
} as const;

/** Peças carregadas, por nome. Clonar daqui é barato; carregar outra vez não. */
const cache = new Map<string, THREE.Object3D>();
let shared: THREE.Material | null = null;
/** Um material por cor pedida, partilhado por todas as peças dessa cor. */
const tinted = new Map<number, THREE.Material>();

function tintedMaterial(color: number): THREE.Material | null {
  const existente = tinted.get(color);
  if (existente) return existente;
  if (!shared) return null;

  const copia = shared.clone();
  (copia as THREE.MeshStandardMaterial).color.setHex(color);
  tinted.set(color, copia);
  return copia;
}

export interface Placement {
  x: number;
  y?: number;
  z?: number;
  /** Rotação em torno do eixo vertical, em radianos. */
  rotY?: number;
  /**
   * Uniforme, ou `[x, y, z]`.
   *
   * O eixo separado existe por causa dos telhados: um bico que cobre uma casa
   * de três módulos tem de ter três de largura, mas **não** três de altura —
   * escalado uniformemente vira um cone que engole a casa. Foi exactamente o
   * que aconteceu à primeira vila montada com este kit.
   */
  scale?: number | [number, number, number];
  /**
   * Cor multiplicada por cima da textura.
   *
   * O kit tem **um** telhado em bico e ele é vermelho. Doze casas com o mesmo
   * telhado vermelho lêem-se como doze cópias da mesma casa — e a referência
   * faz o contrário: telhados em azeitona, teal e tijolo, e é a variedade de
   * cor que faz aquilo parecer uma vila e não um molde.
   *
   * Tingir custa um material por cor, que é o preço certo: quatro materiais em
   * vez de um, e não 167.
   */
  tint?: number;
}

function adopt(root: THREE.Object3D): THREE.Object3D {
  root.traverse(node => {
    if (!(node instanceof THREE.Mesh)) return;

    node.castShadow = true;
    node.receiveShadow = true;

    const material = node.material;
    if (Array.isArray(material)) return;

    if (shared === null) {
      const mapa = (material as THREE.MeshStandardMaterial).map;
      if (mapa) {
        // Vizinho mais próximo: a textura é um atlas de cores chapadas e a
        // estética é de pixels. Com filtragem linear as arestas entre cores do
        // atlas sangram umas para as outras e aparece uma franja em cada peça.
        mapa.magFilter = THREE.NearestFilter;
        mapa.minFilter = THREE.NearestFilter;
        mapa.generateMipmaps = false;
        mapa.needsUpdate = true;
      }
      shared = material;
    } else {
      node.material = shared;
    }
  });

  return root;
}

/**
 * Carrega as peças pedidas. Resolve com as que chegaram.
 *
 * Uma peça que falhe não derruba as outras: a vila fica sem aquele adereço e
 * continua a existir, que é o comportamento certo para arte. O contrário —
 * rejeitar o conjunto — dava um mundo vazio por causa de um ficheiro.
 */
export async function loadKit(names: string[]): Promise<void> {
  const loader = new GLTFLoader();
  const porCarregar = names.filter(nome => !cache.has(nome));

  // Em série e não em paralelo: o primeiro modelo a chegar é o que define o
  // material partilhado, e em paralelo haveria uma corrida por essa posição —
  // o sintoma seria uma parte da vila com a textura filtrada e outra não.
  for (const nome of porCarregar) {
    try {
      const gltf = await loader.loadAsync(`${BASE}/${nome}.glb`);
      cache.set(nome, adopt(gltf.scene));
    } catch {
      console.warn(`[kit] a peça "${nome}" não carregou`);
    }
  }
}

/**
 * Uma cópia da peça, posta no sítio.
 *
 * Devolve `null` se a peça não existe no cache — quem chama decide se isso é
 * um buraco aceitável (um adereço) ou não (uma parede).
 */
export function piece(name: string, at: Placement): THREE.Object3D | null {
  const original = cache.get(name);
  if (!original) return null;

  const copia = original.clone(true);
  copia.position.set(at.x, at.y ?? 0, at.z ?? 0);
  if (at.rotY) copia.rotation.y = at.rotY;
  if (typeof at.scale === "number") copia.scale.setScalar(at.scale);
  else if (at.scale) copia.scale.set(...at.scale);

  if (at.tint !== undefined) {
    const material = tintedMaterial(at.tint);
    if (material) {
      copia.traverse(node => {
        if (node instanceof THREE.Mesh) node.material = material;
      });
    }
  }

  return copia;
}

/** Para o `dispose` da cena: a geometria e o material são partilhados por todas as cópias. */
export function disposeKit(): void {
  cache.forEach(root => {
    root.traverse(node => {
      if (node instanceof THREE.Mesh) node.geometry.dispose();
    });
  });
  cache.clear();
  tinted.forEach(material => material.dispose());
  tinted.clear();
  shared?.dispose();
  shared = null;
}
