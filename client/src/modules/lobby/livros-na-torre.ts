import * as THREE from "three";
import {
  BOOKS_EVENT,
  loadBooks,
  type Book,
  type ReadingState,
} from "../library/books.js";

/**
 * Os livros, na torre, vistos de fora.
 *
 * O F4.5 pede que os andares da torre mostrem as áreas e que os livros as
 * ocupem. Isto é a primeira metade: a estante deixa de viver só dentro de um
 * painel e passa a ser uma coisa que se vê da praça.
 *
 * ## Porque é que não são livros
 *
 * Porque a esta distância não se vê um livro. A câmara está a cinquenta metros
 * e abrange vinte e seis de largura num ecrã de setecentos píxeis: trinta e
 * sete píxeis por metro. Um livro de vinte centímetros de alto são sete
 * píxeis, e a lombada, um. Modelar capas, páginas e títulos seria trabalho
 * para uma coisa que nunca chega ao olho.
 *
 * O que **se** vê a sete píxeis é uma fileira. Por isso o que se desenha é a
 * fileira: uma tira de lombadas à volta da varanda, que cresce à medida que a
 * estante cresce. Não se conta quantos livros são — vê-se quanto da torre
 * está ocupado, que é a pergunta que alguém faz de longe.
 *
 * ## Três anéis, um por estado
 *
 * | anel | estado | como se lê |
 * | --- | --- | --- |
 * | o de baixo | lido | aceso: é o que já está feito |
 * | o do meio | a ler | quente mas apagado |
 * | o de cima | quero ler | escuro: ainda é só intenção |
 *
 * O aceso em baixo e não em cima é deliberado. Uma torre que brilha na base e
 * escurece para o topo lê-se como alicerce; ao contrário, lê-se como uma
 * promessa por cumprir a pesar sobre o que se fez.
 *
 * ## Quando o anel enche
 *
 * O passo encolhe até as lombadas se encostarem, e depois sobreporem-se um
 * pouco. Não há transbordo, não há tecto e não há contagem escondida: uma
 * prateleira apinhada é exactamente o que se vê numa prateleira apinhada, e
 * uma torre cheia de cor é a resposta certa para uma estante cheia.
 *
 * O calendário de 2027 tem 34 títulos por mês. Com os doze meses postos são
 * quatrocentos livros, e é por isso que esta decisão importa: um anel com
 * tecto mentia a partir de Fevereiro.
 */

/** Onde o anel assenta, medido do centro da torre, em unidades do kit. */
const RAIO = 1.25;

/**
 * Altura de uma lombada, e o espaço entre anéis.
 *
 * 0,34 unidades do kit são 68 cm — um livro que na vida não existe. A primeira
 * versão usou 0,22, que dá 44 cm e é um livro grande a sério, e da praça não
 * se via nada: com uma estante de cinquenta livros a fileira era uma linha de
 * três píxeis que desaparecia no degrau da torre. Só com seiscentos livros é
 * que se lia, e uma coisa que só se vê quando está cheia não serve para dizer
 * quanto está cheia.
 *
 * O exagero não é novo nem é meu: o gato da vila mede 80 cm e a rã mede 80 cm.
 * A regra da vila é que as coisas pequenas crescem até ao tamanho a que se
 * lêem, e o tecto é não passarem o que estão em cima de. Três anéis a 0,40 de
 * intervalo somam 1,2 unidades — menos de um terço do fuste, que tem quatro.
 */
const ALTURA = 0.34;
const ENTRE_ANEIS = 0.4;

/**
 * A espessura de uma lombada quando há espaço de sobra.
 *
 * 0,16 contra os 0,30 de um frasco na prateleira do banco. Um livro tem de ler
 * como mais fino do que um frasco — é uma lombada — mas não como um risco.
 */
const PASSO_FOLGADO = 0.16;

/**
 * A lombada mais fina que ainda se vê.
 *
 * Abaixo disto uma lombada mede menos de um píxel e cintila quando a câmara se
 * mexe — pior do que não estar lá. Quando o anel aperta tanto que o passo fica
 * menor do que isto, as lombadas sobrepõem-se, que é o que fazem num
 * prateleira cheia.
 */
const LOMBADA_MINIMA = 0.05;

/** A profundidade: o quanto cada livro entra para dentro da varanda. */
const FUNDO = 0.22;

/**
 * A ordem dos anéis, de baixo para cima, e a cor de cada um.
 *
 * As cores saem da paleta da vila e não de um gosto: o aceso é o mesmo
 * `windowLit` das janelas, para a torre de noite ler como um edifício com
 * gente lá dentro e não como um objecto iluminado à parte.
 */
const ANEIS: { estado: ReadingState; cor: number; brilho: number }[] = [
  { estado: "lido", cor: 0xffc06a, brilho: 0.55 },
  { estado: "lendo", cor: 0xc08a4a, brilho: 0.12 },
  { estado: "quero", cor: 0x6a5a44, brilho: 0 },
];

export interface LivrosNaTorre {
  group: THREE.Group;
  /** Relê a estante e redesenha. Chamada sozinha quando a estante muda. */
  atualizar(): void;
  dispose(): void;
}

/**
 * De onde vêm os livros, e como se sabe que mudaram.
 *
 * Isto é uma costura e não cerimónia. A primeira versão chamava `loadBooks()`
 * e `window.addEventListener` aqui dentro, e o módulo que desenha uma torre
 * passava a precisar de um browser para existir — não se conseguia medir uma
 * fileira sem um DOM. O que a torre precisa de saber é «quais são os livros» e
 * «avisa-me quando mudarem»; onde isso está guardado é problema de quem a
 * constrói.
 */
export interface Estante {
  ler(): Book[];
  /** Regista o aviso e devolve como deixar de o ouvir. */
  ouvir(aviso: () => void): () => void;
}

/**
 * A estante como ela é na aplicação: `localStorage`, avisada pelo `saveBooks`.
 *
 * O `saveBooks` é o único sítio por onde a estante se escreve, por isso é o
 * único sítio que precisa de avisar. A alternativa — a torre importar o painel
 * ou o painel importar a torre — ligava o que se vê ao que se guarda, e eram
 * dois módulos que passavam a não poder existir um sem o outro.
 */
export const ESTANTE_DO_BROWSER: Estante = {
  ler: loadBooks,
  ouvir(aviso) {
    if (typeof window === "undefined") return () => {};
    window.addEventListener(BOOKS_EVENT, aviso);
    return () => window.removeEventListener(BOOKS_EVENT, aviso);
  },
};

/** Onde assenta a lombada número `i` de `n`, num anel à volta da torre. */
function assento(
  i: number,
  n: number
): { x: number; z: number; rotY: number; passo: number } {
  // O anel é um quadrado e não um círculo, porque a torre é quadrada: um
  // círculo de livros à volta de um prisma deixa quatro buracos nos cantos.
  const perimetro = 8 * RAIO;
  const passo = Math.min(PASSO_FOLGADO, perimetro / Math.max(1, n));
  // Centrado na face da porta, e não em qualquer uma: com poucos livros ficam
  // juntos a meio de uma face em vez de espalhados pelas quatro, que leria
  // como quatro estantes vazias — e a face que importa é a que se vê ao
  // chegar. A porta da torre dá para +Z (a marca do lugar está em `TORRE.z +
  // 3.1`), e o meio dessa face é um oitavo do perímetro.
  const ao_longo = (i - (n - 1) / 2) * passo + perimetro / 8;
  const t = ((ao_longo % perimetro) + perimetro) % perimetro;

  const lado = Math.floor(t / (2 * RAIO));
  const dentro = t - lado * 2 * RAIO - RAIO;
  const faces = [
    { x: dentro, z: RAIO, rotY: 0 },
    { x: RAIO, z: -dentro, rotY: Math.PI / 2 },
    { x: -dentro, z: -RAIO, rotY: Math.PI },
    { x: -RAIO, z: dentro, rotY: -Math.PI / 2 },
  ];
  return { ...faces[lado % 4], passo };
}

/**
 * Põe os livros na torre.
 *
 * `centro` e `base` são em unidades do kit, no espaço da vila — antes do
 * cliente a escalar. É aí que a torre é construída e é aí que isto tem de
 * falar, senão as duas coisas deixam de se encontrar na primeira vez que a
 * vila mudar de tamanho.
 */
export function criarLivrosNaTorre(
  centro: { x: number; z: number },
  base: number,
  estante: Estante = ESTANTE_DO_BROWSER
): LivrosNaTorre {
  const group = new THREE.Group();
  group.name = "atlas:livros-na-torre";

  const geo = new THREE.BoxGeometry(1, ALTURA, FUNDO);
  const materiais = ANEIS.map(
    anel =>
      new THREE.MeshLambertMaterial({
        color: anel.cor,
        emissive: anel.cor,
        emissiveIntensity: anel.brilho,
      })
  );
  // Uma malha por anel e não uma só com cores por instância: o aceso precisa
  // de `emissive`, que é do material e não da instância. Três materiais é o
  // preço de os lidos brilharem.
  //
  // Cada uma vive dentro do seu próprio grupo, e não solta aqui. Uma
  // `InstancedMesh` não cresce, por isso uma que encha tem de ser trocada — e
  // uma troca feita com `remove` e `add` punha a nova no fim da lista. Ao
  // terceiro livro acrescentado, a ordem dos anéis no grupo já não era lido,
  // a ler, quero ler: era a ordem por que tinham enchido. Com um grupo por
  // anel, a lista é a mesma do princípio ao fim e a troca acontece lá dentro.
  const niveis = ANEIS.map(anel => {
    const n = new THREE.Group();
    n.name = `atlas:livros:${anel.estado}`;
    group.add(n);
    return n;
  });

  const malhas = ANEIS.map((_, i) => {
    const m = new THREE.InstancedMesh(geo, materiais[i], 0);
    m.castShadow = true;
    m.receiveShadow = true;
    m.frustumCulled = false;
    niveis[i].add(m);
    return m;
  });

  const _m = new THREE.Matrix4();
  const _p = new THREE.Vector3();
  const _q = new THREE.Quaternion();
  const _s = new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0);

  function atualizar(): void {
    const livros = estante.ler();

    ANEIS.forEach((anel, nivel) => {
      const deste = livros.filter(l => l.state === anel.estado);
      const n = deste.length;
      let malha = malhas[nivel];

      // O `count` de uma InstancedMesh não cresce: quando a estante passa o
      // que estava reservado, troca-se a malha. Redimensionar a cada mudança
      // seria mais simples e descartava a geometria a cada tecla.
      if (n > malha.instanceMatrix.count) {
        niveis[nivel].remove(malha);
        malha.dispose();
        // Com folga: acrescentar livros um a um não pode custar uma malha
        // nova de cada vez.
        malha = new THREE.InstancedMesh(geo, materiais[nivel], n + 32);
        malha.castShadow = true;
        malha.receiveShadow = true;
        malha.frustumCulled = false;
        niveis[nivel].add(malha);
        malhas[nivel] = malha;
      }

      const chao = base + nivel * ENTRE_ANEIS;
      for (let i = 0; i < n; i++) {
        const { x, z, rotY, passo } = assento(i, n);
        // A altura varia um pouco de livro para livro. Uma fileira de
        // lombadas todas à mesma altura lê-se como uma régua pintada; o
        // desencontro é o que a faz ler como livros.
        const alto = 0.8 + ((i * 7919) % 41) / 100;
        // O caixote está centrado na sua própria altura, por isso é meia
        // altura **deste** livro que o levanta e não meia altura nominal: com
        // a nominal, os altos afundavam no chão e os baixos flutuavam.
        _p.set(centro.x + x, chao + (ALTURA * alto) / 2, centro.z + z);
        _q.setFromAxisAngle(UP, rotY);
        _s.set(Math.max(LOMBADA_MINIMA, passo * 0.8), alto, 1);
        malha.setMatrixAt(i, _m.compose(_p, _q, _s));
      }
      malha.count = n;
      malha.instanceMatrix.needsUpdate = true;
      malha.computeBoundingSphere();
    });
  }

  atualizar();
  const calar = estante.ouvir(atualizar);

  return {
    group,
    atualizar,
    dispose() {
      calar();
      for (const m of malhas) m.dispose();
      for (const m of materiais) m.dispose();
      geo.dispose();
    },
  };
}
