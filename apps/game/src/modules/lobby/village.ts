import * as THREE from "three";
import type { Box } from "./engine/world.js";
import { createGround } from "./ground.js";
import { criarLivrosNaTorre } from "./livros-na-torre.js";
import { FACE, loadKit, piece, disposeKit, type Placement } from "./kit.js";

/**
 * A vila.
 *
 * A receita vem de olhar para a referência em vez de a imaginar, e é o oposto
 * da primeira tentativa:
 *
 * - **os edifícios são geometria 3D**, com paredes e telhado de duas águas. É o
 *   volume que deixa a luz varrer as superfícies e dá as sombras compridas;
 * - **o chão é feito de tiles** do atlas, onde arte chata é exactamente o
 *   certo, porque o chão é chato;
 * - **só as personagens são sprites**.
 *
 * A tentativa anterior pôs tudo em cartões verticais — casas, árvores, barris —
 * e cartões chatos lêem-se como cartões chatos, por melhor que seja a arte
 * desenhada neles.
 */

/**
 * Os lugares onde o Magrathea faz alguma coisa, e o raio em que o aviso aparece.
 *
 * Vivem aqui, e não na cena, porque é aqui que os edifícios são construídos.
 * Um raio escrito à mão noutro ficheiro é a forma segura de o aviso de `E`
 * aparecer a dois metros da porta no dia em que o edifício se mexer — e agora
 * há dois clientes a precisar deles.
 *
 * O `z` não é o centro do edifício: é **à porta**. Entra-se por onde se entra.
 */
export interface Lugar {
  id: string;
  label: string;
  /**
   * O que se faz ali, escrito como se faz — «entrar no banco».
   *
   * O aviso à porta dizia só o nome: «E O banco». Todos os outros avisos da
   * vila são verbos — ver o correio, ler as notícias, falar com a sombra, dar
   * de comer ao gato — e os cinco lugares, que são a aplicação inteira, eram
   * os únicos substantivos soltos. Um nome não diz que há ali uma porta.
   *
   * Está escrito por extenso e não derivado do artigo do `label` porque
   * conjugar português a partir do prefixo de uma string é uma regra que se
   * parte no primeiro lugar que se chame «Os caminhos».
   */
  entrar: string;
  x: number;
  z: number;
  radius: number;
}

// Sozinha num ficheiro para o `escala.js` a poder ler sem puxar a vila toda.
export { MAP } from "./medidas.js";
import { MAP } from "./medidas.js";
const HALF = MAP / 2;

/**
 * Os três lugares, em coordenadas do mundo.
 *
 * Exportados porque a cena precisa deles para pôr os hotspots no sítio: um
 * hotspot com a coordenada escrita à mão num segundo ficheiro é a forma segura
 * de o aviso de `E` aparecer a um metro da porta no dia em que o edifício se
 * mexer.
 */
export const BANCO = { x: 0, z: -5.2 };
export const MERCADO = { x: -6.6, z: 0.4 };
export const TORRE = { x: 14, z: 1.6 };
/**
 * O cartório.
 *
 * O lugar das decisões de longo prazo — comprar, alugar contra comprar, o
 * empréstimo, os mestrados. São quatro páginas antigas que não cabiam no banco
 * sem o transformar num menu de oito abas, que é a aplicação financeira a
 * voltar pela porta das traseiras.
 *
 * De pedra como o banco, porque é da mesma família de assuntos, mas mais
 * pequeno e encostado ao lado da praça: é onde se vai uma vez, não todos os
 * meses.
 *
 * Recuado para noroeste depois de o ver no ecrã: no primeiro sítio o seu ponto
 * de entrada caía num bolso entre a sua própria parede e a caixa do mercado, e
 * chegava-se lá a custo. Uma porta que se alcança mal é uma porta fechada.
 */
export const CARTORIO = { x: -8.5, z: -4.6 };

/**
 * A casa.
 *
 * É onde se simulam os gastos fixos — o aluguel e os custos variáveis, que são
 * o que de facto drena a conta mês após mês. O banco responde a decisões
 * grandes e pontuais e o mercado lança um gasto; faltava o que sai sempre.
 *
 * Não é uma aba do banco porque mudar de aluguel não é uma decisão de
 * banqueiro: é uma decisão de onde se vive, e tem o seu sítio no mapa.
 *
 * Fica a leste da praça, do lado oposto ao cartório. Era uma das casas do anel
 * e passa a ter porta, lanternas e cerca — o que a distingue das outras é
 * exactamente isso: as outras são cenário, esta abre.
 */
export const CASA = { x: 11.5, z: 3.5 };

/**
 * Os lugares, com o ponto de entrada e o alcance do aviso.
 *
 * Estavam no `scene.ts`, que é a cena do cliente antigo. A vila corre agora em
 * dois clientes e os dois precisam de saber onde se entra — tê-los na cena
 * obrigava o outro a importar uma cena inteira para ler quatro coordenadas.
 */
export const LUGARES: Lugar[] = [
  {
    id: "banco",
    label: "O banco",
    entrar: "entrar no banco",
    x: BANCO.x,
    z: 1.3,
    radius: 2.2,
  },
  {
    id: "mercado",
    label: "O mercado",
    entrar: "entrar no mercado",
    x: MERCADO.x,
    z: MERCADO.z + 2.5,
    radius: 1.9,
  },
  {
    id: "cartorio",
    label: "O cartório",
    entrar: "entrar no cartório",
    x: CARTORIO.x,
    z: CARTORIO.z + 2.3,
    radius: 1.9,
  },
  {
    id: "casa",
    label: "A casa",
    entrar: "entrar em casa",
    x: CASA.x,
    z: CASA.z + 2.6,
    radius: 2.0,
  },
  {
    id: "torre",
    label: "A torre de Alexandria",
    entrar: "subir a torre",
    x: TORRE.x,
    z: TORRE.z + 3.1,
    radius: 2.2,
  },
];

/**
 * O nome do objecto que marca um lugar dentro do grupo da vila.
 *
 * As marcas existem porque o cliente copiado **escala e recentra a vila
 * inteira** ao carregá-la: mede-a e encolhe-a para 100 unidades de largura.
 * Uma coordenada daqui não significa nada lá dentro depois disso. Uma marca
 * viaja com o grupo, e `getWorldPosition` devolve onde ela ficou mesmo.
 */
export const marcaDe = (id: string): string => `atlas:lugar:${id}`;

/**
 * Aqui esteve a matemática da prateleira dos 66 frascos, e não volta.
 *
 * A ideia era pôr o plano na fachada do banco: um frasco por mês de Julho de
 * 2026 a Dezembro de 2031, seis fileiras de doze, acesos conforme o mês
 * poupasse ou queimasse. **Foi tentada duas vezes e retirada duas vezes** (o
 * `Ledger.tsx` diz o mesmo), e as funções de posição ficaram cá — exportadas,
 * documentadas e nunca chamadas por ninguém. Código morto que descreve uma
 * ideia viva é pior do que nada: parece uma peça por ligar em vez de uma
 * decisão já tomada.
 *
 * Porque é que não volta: um frasco por mês é um gráfico de barras disfarçado
 * de objecto. Não se lê — à distância da câmara são sessenta e seis manchas
 * de 0,3 unidades — e, mesmo que se lesse, responderia pior do que a tabela
 * que já existe lá dentro. A pergunta «quanto foi em Novembro?» quer um
 * número alinhado numa grelha, não um frasco mais cheio do que o do lado.
 *
 * O que fica no lugar dela: **entra-se no banco**. O aviso à porta passou a
 * dizê-lo, e lá dentro estão as quatro abas — o conselho, o livro-razão, os
 * caminhos e o aluguel contra o empréstimo. A fachada diz que há ali um
 * banco; os números estão onde se vai buscá-los.
 */

/**
 * Tirada das capturas da referência, não inventada.
 *
 * O que lá se vê: telhados grandes em azeitona, teal e castanho-vermelho,
 * paredes claras em creme, e o contraste todo entre a sombra azul-escura e as
 * poças quentes. A minha primeira paleta tinha paredes arroxeadas e telhados
 * ardósia — lia como pedra, e aquilo é uma vila de madeira.
 */
const PALETTE = {
  wall: 0xb8a380,
  wallWarm: 0xa98d66,
  roofA: 0x5c6b35,
  roofB: 0x2e4d4a,
  roofC: 0x7a3b32,
  windowLit: 0xffc06a,
  trunk: 0x3a2b1e,
  canopy: 0x3c5a3a,
  fence: 0x4a3f2c,
  stallWood: 0x6b4f2e,
  stallPost: 0x4a3620,
  awningA: 0xc24a3f,
  awningB: 0xe8dcc0,
  shelf: 0x5a4226,
  // O banco e a torre sao de pedra: a vila e de madeira, e e o contraste de
  // material que diz qual dos edificios e que importa.
  stone: 0x8d8574,
  stoneDark: 0x6a6356,
  slate: 0x3e4450,
  gold: 0xd9a443,
  rack: 0x7b705d,
  beacon: 0xffd27a,
};

function noise(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

export interface Village {
  group: THREE.Group;
  ground: THREE.Mesh;
  obstacles: Box[];
  /**
   * Resolve quando o kit chegou e a vila está montada.
   *
   * Existe porque o grupo está vazio no instante em que `createVillage()`
   * devolve — as peças vêm de ficheiros. Quem só a quer ver não precisa disto;
   * quem precisa de a **medir** precisa, e é esse o caso de qualquer código
   * que calcule a caixa do mundo ou a grelha de navegação a partir dela.
   */
  ready: Promise<void>;
  dispose(): void;
}

export function createVillage(): Village {
  // O chão.
  //
  // Antes era uma grelha de tiles do atlas 2D do «Tiny Town», com um plano de
  // recurso por baixo para o caso de o atlas não chegar, e a visibilidade
  // presa ao `onLoad`. Nada disso faz falta agora: não há textura para
  // carregar, por isso não há estado de carregamento, não há caso de falha e
  // não há chão de recurso. Três mecanismos desapareceram por a dependência
  // que os justificava ter desaparecido.
  const ground = createGround({
    size: MAP,
    plaza: { minX: -9, maxX: 7, minZ: -6, maxZ: 4 },
    paths: [
      // Da praça para a torre, a nascente.
      { minX: 7, maxX: TORRE.x + 2, minZ: -1, maxZ: 2 },
      // E para o casario, a norte.
      { minX: -1, maxX: 1, minZ: -12, maxZ: -6 },
    ],
  });

  // — o que tem volume —
  //
  // Tudo o que não é chão vem do kit CC0 do Kenney (`kit.ts`). A versão
  // anterior disto eram caixas e cones feitos à mão, com uma paleta copiada a
  // olho das capturas da referência — e nunca passou de caixas e cones. A
  // diferença entre o que tínhamos e o que a referência parece não era
  // técnica nem sprites: era ela ter uma cidade inteira modelada.
  const group = new THREE.Group();
  const obstacles: Box[] = [];
  const disposables: { dispose(): void }[] = [];

  /**
   * O miolo de um edifício: um bloco escuro dentro do anel de paredes.
   *
   * Sem ele vê-se através das janelas e por baixo do beiral para dentro de uma
   * casa oca, e um volume oco a 42° lê-se como uma mesa com pernas. Não é
   * interior nenhum — é a ausência de buraco.
   */
  const mioloMat = new THREE.MeshStandardMaterial({
    color: 0x2a2520,
    roughness: 1,
  });
  /** O pódio do banco: pedra, um tom abaixo das paredes. */
  const podioMat = new THREE.MeshStandardMaterial({
    color: 0x7d8495,
    roughness: 1,
  });
  const box = new THREE.BoxGeometry(1, 1, 1);
  disposables.push(mioloMat, podioMat, box);

  function por(nome: string, at: Placement, alvo: THREE.Group = group): void {
    const malha = piece(nome, at);
    if (malha) alvo.add(malha);
  }

  function bloquear(x: number, z: number, sx: number, sz: number): void {
    obstacles.push({
      minX: x - sx / 2,
      maxX: x + sx / 2,
      minZ: z - sz / 2,
      maxZ: z + sz / 2,
    });
  }

  /**
   * Uma casa de `w`×`d` módulos e `pisos` de altura, com telhado em bico.
   *
   * As paredes do kit são finas em X e ocupam 1×1 em Y e Z, portanto nascem
   * viradas para ±X; as faces de ±Z levam `rotY = π/2`. A origem está na base,
   * por isso empilhar um piso é somar 1 em Y e mais nada.
   *
   * O telhado é um `roof-high-point` escalado à planta, e não telhas montadas
   * peça a peça: o bico certo para uma planta de 3×2 exigiria saber a convenção
   * de orientação de nove peças diferentes, e um telhado mal montado estraga a
   * casa toda. Um bico escalado lê-se bem e nunca está errado.
   */
  function casa(
    cx: number,
    cz: number,
    w: number,
    d: number,
    pisos: number,
    madeira: boolean,
    telhado: number,
    porta: "sul" | "nenhuma" = "sul"
  ): void {
    /**
     * Cada casa num grupo seu, marcado como edifício.
     *
     * É o que permite à cena desvanecer uma casa **inteira** quando ela se põe
     * à frente da personagem. Sem o grupo, o raio da câmara só acerta na malha
     * que atravessa — o telhado — e as paredes à volta ficam opacas: o
     * resultado é um buraco no telhado de um bloco preto, que é pior do que
     * não ter nada.
     */
    /**
     * Cada casa num grupo seu, marcado como edifício.
     *
     * É o que permite à cena desvanecer uma casa **inteira** quando ela se põe
     * à frente da personagem. Sem o grupo, o raio da câmara só acerta na malha
     * que atravessa — o telhado — e as paredes à volta ficam opacas: o
     * resultado é um buraco no telhado de um bloco preto, que é pior do que
     * não ter nada.
     */
    const casaGrupo = new THREE.Group();
    casaGrupo.userData.building = true;
    group.add(casaGrupo);

    const parede = madeira ? "wall-wood" : "wall";
    const janela = madeira
      ? "wall-wood-window-shutters"
      : "wall-window-shutters";
    const entrada = madeira ? "wall-wood-door" : "wall-door";

    /**
     * Uma parede com vigas, às vezes.
     *
     * É daqui que vem a maior parte da diferença entre «bloco» e «casa». A
     * vila usava 29 das 167 peças do kit, e as 138 paradas eram quase todas
     * detalhe — vigas, chaminés, alpendres. Uma fachada de paredes lisas
     * lê-se como um prisma por melhor que seja a silhueta.
     *
     * Nem todas levam viga: uma casa inteira aos quadrados cansa a vista. O
     * ruído decide, e é determinístico — a mesma casa tem sempre as mesmas
     * vigas.
     */
    const vigada = (i: number, j: number): string => {
      if (!madeira)
        return noise(cx + i * 3, cz + j * 7) > 0.78
          ? "wall-detail-horizontal"
          : parede;
      const n = noise(cx + i * 5, cz + j * 11);
      if (n > 0.62) return "wall-wood-detail-cross";
      if (n > 0.4) return "wall-wood-detail-diagonal";
      return parede;
    };

    /** O centro da célula (i, j) da planta desta casa. */
    const celulaX = (i: number): number => cx - w / 2 + i + 0.5;
    const celulaZ = (j: number): number => cz - d / 2 + j + 0.5;

    for (let piso = 0; piso < pisos; piso++) {
      const y = piso;

      // As faces de ±X: a coluna de fora de cada lado, na aresta respectiva.
      for (let j = 0; j < d; j++) {
        const z = celulaZ(j);
        const abre = piso === 0 && noise(cx + j, cz) > 0.72;
        por(
          abre ? janela : vigada(w, j),
          { x: celulaX(w - 1), y, z, rotY: FACE.posX },
          casaGrupo
        );
        por(vigada(0, j), { x: celulaX(0), y, z, rotY: FACE.negX }, casaGrupo);
      }

      // As faces de ±Z. A porta vai no módulo do meio da face sul, que é a que
      // dá para a praça — a face que a câmara vê.
      for (let i = 0; i < w; i++) {
        const x = celulaX(i);
        const meio = i === Math.floor(w / 2);
        const frente =
          piso === 0 && meio && porta === "sul"
            ? entrada
            : piso === 0 && noise(cx + i, cz + 3) > 0.7
              ? janela
              : piso > 0 && meio
                ? janela
                : vigada(i, d);
        por(frente, { x, y, z: celulaZ(d - 1), rotY: FACE.posZ }, casaGrupo);
        por(vigada(i, 0), { x, y, z: celulaZ(0), rotY: FACE.negZ }, casaGrupo);

        // O alpendre sobre a porta: uma pala estreita que quebra a fachada.
        if (piso === 0 && meio && porta === "sul") {
          por(
            "overhang",
            { x, y: y + 1, z: celulaZ(d - 1), rotY: FACE.posZ },
            casaGrupo
          );
        }
      }
    }

    /**
     * O telhado, ajustado à planta.
     *
     * O modelo mede 1,10 por módulo, não 1,00 — escalá-lo por `w` dava-lhe
     * 1,10·w de largura, ou seja 5% de beiral de cada lado. Dividir por 1,10 e
     * voltar a somar o beiral que se quer torna isso explícito, e é a diferença
     * entre um telhado assente e um telhado pousado em cima.
     */
    const BEIRAL = 0.12;
    por(
      "roof-high-point",
      {
        x: cx,
        y: pisos,
        z: cz,
        scale: [(w + BEIRAL) / 1.1, Math.max(w, d) * 0.42, (d + BEIRAL) / 1.1],
        tint: telhado,
      },
      casaGrupo
    );

    /**
     * O miolo: um bloco escuro dentro do anel de paredes.
     *
     * Sem ele vê-se através das janelas e por baixo do beiral para dentro de
     * uma casa oca, e um volume oco a 42° lê-se como uma mesa com pernas. Não
     * é interior nenhum — é a ausência de buraco.
     */
    const miolo = new THREE.Mesh(box, mioloMat);
    miolo.scale.set(w - 0.12, pisos, d - 0.12);
    miolo.position.set(cx, pisos / 2, cz);
    miolo.castShadow = true;
    miolo.receiveShadow = true;
    casaGrupo.add(miolo);

    // A chaminé, de lado, apoiada no topo da parede. Não é decoração: é o
    // que diz que alguém mora lá dentro.
    if (noise(cx * 2, cz * 2) > 0.3) {
      por(
        "chimney",
        {
          x: celulaX(noise(cx, cz) > 0.5 ? 0 : w - 1),
          y: pisos,
          z: celulaZ(Math.floor(d / 2)),
          rotY: noise(cx, cz) > 0.5 ? FACE.negX : FACE.posX,
        },
        casaGrupo
      );
    }

    bloquear(cx, cz, w + 0.2, d + 0.2);
  }

  /**
   * As peças que a vila usa. Explícito e não deduzido do código: o carregador
   * tem de saber o que pedir antes de alguém pedir uma peça, e uma lista
   * gerada por varrimento do ficheiro partiria no primeiro nome construído.
   */
  const PECAS = [
    "wall",
    "wall-door",
    "wall-window-shutters",
    "wall-doorway-round",
    "wall-window-stone",
    "stairs-wide-stone",
    "lantern",
    "wall-wood",
    "wall-wood-door",
    "wall-wood-window-shutters",
    // Paredes com vigas. São substitutas directas das lisas — mesma aresta,
    // mesma célula — e é delas que vem quase toda a diferença: uma fachada
    // lisa lê-se como um bloco, uma com vigas lê-se como uma casa.
    "wall-wood-detail-cross",
    "wall-wood-detail-diagonal",
    "wall-detail-horizontal",
    "wall-window-round",
    "chimney",
    "overhang",
    "stall-bench",
    "cart-high",
    "hedge",
    "hedge-large",
    "poles",
    "rock-large",
    "tree-high-crooked",
    "windmill",
    "roof-high-point",
    "pillar-stone",
    "planks",
    "banner-red",
    "stall-red",
    "stall-green",
    "stall-bench",
    "stall-stool",
    "cart",
    "fountain-round",
    "fence",
    "fence-gate",
    "tree",
    "tree-high",
    "tree-crooked",
    "tree-high-round",
    "rock-small",
    "rock-wide",
  ];

  /**
   * A vila é construída depois de o kit chegar.
   *
   * Até lá o grupo está vazio e o chão já lá está — e isso é de propósito: a
   * cena arranca, anda-se, e a vila aparece. O contrário, esperar por tudo
   * antes de desenhar o primeiro frame, dá um ecrã preto de meio segundo que
   * se lê como uma avaria.
   */
  function construir(): void {
    // — a vila —
    //
    // Perto da praça. Com a câmara a 42° vêem-se duas ou três casas ao mesmo
    // tempo que a personagem, e são elas que fazem o sítio; uma praça com o
    // casario a doze unidades é um descampado.
    /**
     * Telhados, tirados da referência e não inventados: azeitona, teal e tijolo
     * sobre paredes claras. A minha primeira paleta era tudo tijolo, porque é a
     * cor com que o kit vem — e doze casas com o mesmo telhado lêem-se como
     * doze cópias da mesma casa.
     */
    const TELHADOS = [0x9fb05e, 0x5fa8a0, 0xd9765a, 0x7d9fd4];

    const CASAS: [number, number, number, number, number, boolean][] = [
      // Um anel justo à praça, não um horizonte. A praça vai de x −9 a 7 e de
      // z −6 a 4; as casas encostam-se por fora dela. Houve duas versões
      // erradas antes desta e por razões opostas: primeiro em cima da praça, a
      // tapar tudo; depois a doze unidades, e o ecrã ficou um descampado com
      // uma fonte ao meio. A moldura é o que faz um sítio.
      [-13, -9.5, 3, 3, 2, false],
      [-8, -10.5, 2, 3, 3, true],
      [8, -10.5, 3, 3, 2, false],
      [13, -9.5, 2, 3, 3, true],
      [-12.5, -2, 3, 3, 2, true],
      [-12.5, 3.5, 3, 2, 2, false],
      [11.5, -2.5, 2, 3, 3, false],
      [-7.5, 8.5, 3, 2, 2, false],
      [-1, 9.5, 3, 3, 3, true],
      [5.5, 8.5, 2, 2, 2, false],
      [15, 8, 2, 3, 2, true],
    ];
    for (let i = 0; i < CASAS.length; i++) {
      const [x, z, w, d, pisos, madeira] = CASAS[i];
      casa(x, z, w, d, pisos, madeira, TELHADOS[i % TELHADOS.length]);
    }

    // — o banco —
    //
    // De pedra, com pórtico de colunas e porta em arco. É o lugar do controlo
    // financeiro, e a pedra é o que o separa do casario de madeira: um sítio onde
    // se guarda dinheiro lê-se como um sítio onde se guarda dinheiro, sem
    // precisar de letreiro nem de um boneco de mercador a explicá-lo.
    const bancoL = 7;
    const bancoP = 4;
    const bancoX = (i: number): number => BANCO.x - bancoL / 2 + i + 0.5;
    const bancoZ = (j: number): number => BANCO.z - bancoP / 2 + j + 0.5;

    /**
     * O banco está **um degrau acima da praça**.
     *
     * É a diferença entre «casa grande de pedra» e «tesouraria». Um edifício
     * civil importante levanta-se do chão e obriga a subir para entrar, e esse
     * gesto diz mais sobre o que lá está dentro do que qualquer letreiro —
     * que é a mesma razão por que o banco é de pedra e o casario de madeira.
     */
    const bancoBase = 1;

    /** O beiral, o mesmo das casas: o telhado passa a parede e faz sombra nela. */
    const BEIRAL_BANCO = 0.12;

    // O pódio: um bloco maciço por baixo de tudo.
    const podio = new THREE.Mesh(box, podioMat);
    podio.scale.set(bancoL + 1.2, bancoBase, bancoP + 2.6);
    podio.position.set(BANCO.x, bancoBase / 2, BANCO.z + 0.7);
    podio.castShadow = true;
    podio.receiveShadow = true;
    group.add(podio);

    const bancoPisos = 3;
    for (let piso = 0; piso < bancoPisos; piso++) {
      const y = bancoBase + piso;
      for (let j = 0; j < bancoP; j++) {
        const z = bancoZ(j);
        por("wall", { x: bancoX(bancoL - 1), y, z, rotY: FACE.posX });
        por("wall", { x: bancoX(0), y, z, rotY: FACE.negX });
      }
      for (let i = 0; i < bancoL; i++) {
        const x = bancoX(i);
        const meio = i === Math.floor(bancoL / 2);
        const borda = i === 1 || i === bancoL - 2;
        por(
          piso === 0 && meio
            ? "wall-doorway-round"
            : piso > 0 && (meio || borda)
              ? "wall-window-stone"
              : "wall",
          { x, y, z: bancoZ(bancoP - 1), rotY: FACE.posZ }
        );
        por("wall", { x, y, z: bancoZ(0), rotY: FACE.negZ });
      }
    }

    // O miolo do banco, pela mesma razão das casas.
    const mioloBanco = new THREE.Mesh(box, mioloMat);
    mioloBanco.scale.set(bancoL - 0.12, bancoPisos, bancoP - 0.12);
    mioloBanco.position.set(BANCO.x, bancoBase + bancoPisos / 2, BANCO.z);
    mioloBanco.castShadow = true;
    mioloBanco.receiveShadow = true;
    group.add(mioloBanco);
    // O telhado assenta no topo das paredes, como o das casas: `y` é a base do
    // edifício mais os pisos, e não um número escrito à mão.
    //
    // Estava em `y: 2` com as paredes a subirem até 4, ou seja **enterrado
    // dentro do banco**. O que se via por cima era a tampa do miolo escuro —
    // uma laje preta no meio da vila, à luz do dia.
    por("roof-high-point", {
      x: BANCO.x,
      y: bancoBase + bancoPisos,
      z: BANCO.z,
      scale: [
        (bancoL + BEIRAL_BANCO) / 1.1,
        Math.max(bancoL, bancoP) * 0.42,
        (bancoP + BEIRAL_BANCO) / 1.1,
      ],
      // Ardósia: o banco é de pedra, e o telhado tem de o acompanhar. Com o
      // tijolo das casas lia-se como mais uma casa, só que maior.
      tint: 0x6b7a90,
    });

    // O pórtico: quatro colunas à frente, com a trave em cima.
    const porticoZ = BANCO.z + bancoP / 2 + 1.1;
    for (const dx of [-2.8, -1, 1, 2.8]) {
      for (let piso = 0; piso < bancoPisos - 1; piso++) {
        por("pillar-stone", {
          x: BANCO.x + dx,
          y: bancoBase + piso,
          z: porticoZ,
        });
      }
    }
    for (let i = 0; i < bancoL; i++) {
      por("planks", {
        x: BANCO.x - bancoL / 2 + i + 0.5,
        y: bancoBase + bancoPisos - 1,
        z: porticoZ,
        rotY: Math.PI / 2,
      });
    }

    // Bandeiras na fachada: a única cor saturada do edifício, e é por isso que o
    // olho vai lá parar primeiro.
    // Bandeiras na fachada e candeeiros a ladear a entrada: a única cor
    // saturada e a única luz própria do edifício, e é por isso que o olho vai
    // lá parar primeiro.
    for (const dx of [-1.9, 1.9]) {
      por("banner-red", {
        x: BANCO.x + dx,
        y: bancoBase + 1,
        z: bancoZ(bancoP - 1),
        rotY: FACE.posZ,
      });
      por("lantern", { x: BANCO.x + dx, y: bancoBase, z: porticoZ + 0.4 });
    }

    // A escadaria, ao meio, a subir da praça para o pórtico.
    for (const dx of [-1.5, -0.5, 0.5, 1.5]) {
      por("stairs-wide-stone", {
        x: BANCO.x + dx,
        y: 0,
        z: BANCO.z + bancoP / 2 + 1.9,
        rotY: Math.PI,
      });
    }

    bloquear(BANCO.x, BANCO.z + 0.4, bancoL + 1.4, bancoP + 2.8);

    // — o cartório —
    //
    // Pequeno e de pedra. O telhado em azul-ardósia liga-o ao banco sem o
    // confundir com ele, e a bandeira verde distingue-o à distância.
    casa(CARTORIO.x, CARTORIO.z, 3, 3, 2, false, 0x5f7a8c);
    por("banner-green", {
      x: CARTORIO.x,
      y: 1,
      z: CARTORIO.z + 1.5,
      rotY: FACE.posZ,
    });
    por("lantern", { x: CARTORIO.x + 1.6, z: CARTORIO.z + 1.8 });

    // — a casa —
    //
    // De madeira, com telhado verde-musgo. Verde porque nenhuma das outras o
    // tem: o banco é ardósia, o cartório azul, e o anel alterna entre quatro
    // cores que não incluem esta. Olhar para o mapa e saber qual é a nossa não
    // devia precisar de ler um letreiro.
    casa(CASA.x, CASA.z, 3, 3, 2, true, 0x6e8c4a);

    // As lanternas à porta e a cerca em volta do quintal. É o que distingue
    // uma casa habitada de uma casa de cenário — e as outras doze são cenário.
    for (const dx of [-1.3, 1.3]) {
      por("lantern", { x: CASA.x + dx, z: CASA.z + 1.8 });
    }
    for (let dx = -2; dx <= 2; dx += 1) {
      // O vão ao meio é o caminho para a porta: uma cerca fechada à frente da
      // entrada é uma casa que não se visita.
      if (dx === 0) continue;
      por("fence", { x: CASA.x + dx, z: CASA.z + 2.6, rotY: FACE.posZ });
    }
    for (const dz of [1.6, 2.4]) {
      por("fence", { x: CASA.x + 2.4, z: CASA.z + dz });
      por("fence", { x: CASA.x - 2.4, z: CASA.z + dz });
    }
    // Uma árvore e um banco no quintal.
    por("tree-high-round", { x: CASA.x + 1.9, z: CASA.z + 2.1, scale: 0.8 });
    por("stall-bench", {
      x: CASA.x - 1.7,
      z: CASA.z + 2.2,
      rotY: FACE.posZ,
      scale: 1.2,
    });

    // — o mercado —
    //
    // A barraca muda de papel: era o financeiro, passa a ser onde se simula o
    // gasto do mês. Comprar aqui lança uma despesa num mês do plano, e a estante
    // do banco muda de forma à frente de quem comprou.
    por("stall-red", { x: MERCADO.x - 1.1, z: MERCADO.z, scale: 1.7 });
    por("stall-green", { x: MERCADO.x + 1.1, z: MERCADO.z, scale: 1.7 });
    por("stall-bench", { x: MERCADO.x, z: MERCADO.z + 1.6, scale: 1.6 });
    por("stall-stool", { x: MERCADO.x + 2.2, z: MERCADO.z + 1.4, scale: 1.5 });
    por("cart", {
      x: MERCADO.x - 2.8,
      z: MERCADO.z + 1.2,
      rotY: 0.4,
      scale: 1.5,
    });
    bloquear(MERCADO.x, MERCADO.z, 4.6, 1.8);

    // — os adereços —
    //
    // É daqui que vem a densidade, e a densidade é metade do que separa uma
    // vila de um conjunto de prismas. A comparação com a referência tornou-o
    // óbvio: lá há bancos, carroças, placards, sebes e caixotes por todo o
    // lado; aqui havia uma fonte e três candeeiros.
    //
    // Ficam **à volta** da praça e fora dos caminhos. Um banco no meio de uma
    // passagem é um obstáculo, não um adereço, e nada irrita mais do que ter
    // de contornar mobília.

    // Bancos a ladear a praça, virados para dentro.
    for (const [x, z, rot] of [
      [-5.5, 3.2, 0],
      [-2.5, 3.2, 0],
      [3.5, 1.2, Math.PI / 2],
      [5.5, -1.5, Math.PI / 2],
    ] as const) {
      por("stall-bench", { x, z, rotY: rot, scale: 1.3 });
    }

    // Carroças encostadas, uma junto ao mercado e outra à entrada da praça.
    por("cart-high", {
      x: MERCADO.x - 3.2,
      z: MERCADO.z + 2.4,
      rotY: 0.5,
      scale: 1.3,
    });
    por("cart", { x: 6.2, z: 5.4, rotY: -0.8, scale: 1.3 });

    // Sebes a fechar os cantos da praça, onde a cerca não chega.
    for (let i = 0; i < 5; i++) {
      por("hedge-large", { x: -9.5, z: -2 + i, rotY: FACE.posX });
      por("hedge", { x: 7.5, z: -3 + i, rotY: FACE.negX });
    }

    // Postes e tábuas: o cenário de trabalho de uma praça que funciona.
    por("poles", { x: MERCADO.x + 2.8, z: MERCADO.z + 1.2, rotY: FACE.posZ });
    por("planks", { x: MERCADO.x - 2.4, z: MERCADO.z + 2.8, rotY: 0.3 });
    por("planks-half", { x: 4.6, z: 2.6, rotY: -0.4 });

    // Pedras grandes a marcar a transição da praça para a relva.
    for (const [x, z] of [
      [-10.5, 5.5],
      [8.8, 5.2],
      [-11, -7.5],
    ] as const) {
      por("rock-large", { x, z, rotY: noise(x, z) * Math.PI * 2, scale: 0.9 });
      bloquear(x, z, 1.4, 1.4);
    }

    // O moinho, ao longe. É o segundo marco da vila depois da torre, e é o que
    // dá fundo ao lado poente — a origem dele está ao meio, não na base, por
    // isso leva o meio da altura em Y.
    por("windmill", { x: -17, z: -9, y: 1.56, scale: 1.6 });
    bloquear(-17, -9, 3, 3);

    // — a torre de Alexandria —
    //
    // A biblioteca não é uma estante ao canto: é o marco mais alto da vila, com
    // o fogo no topo. Vê-se de qualquer ponto do mapa e puxa quem anda a
    // passear — é isso que faz dela um destino em vez de um botão com telhado.
    //
    // A primeira tentativa empilhou quatro `wall-curved` na mesma posição,
    // rodados de 90° em 90°, à espera de um cilindro. Não é o que aquela peça
    // faz: sobrepuseram-se todas e saiu um bloco chato e escuro, sem silhueta
    // nenhuma. Foi outra medida presumida em vez de lida.
    //
    // Agora é uma torre escalonada feita de paredes direitas, com a mesma
    // convenção de células das casas: uma base larga, um fuste estreito, e o
    // bico em cima. O degrau entre os dois é o que lhe dá silhueta, e a
    // silhueta é tudo o que se vê a esta distância.
    function anelDeParedes(
      cx: number,
      cz: number,
      lado: number,
      base: number,
      pisos: number,
      alvo: THREE.Group,
      comPorta = false
    ): void {
      const cel = (i: number, centro: number): number =>
        centro - lado / 2 + i + 0.5;

      for (let piso = 0; piso < pisos; piso++) {
        const y = base + piso;
        for (let j = 0; j < lado; j++) {
          const z = cel(j, cz);
          por("wall", { x: cel(lado - 1, cx), y, z, rotY: FACE.posX }, alvo);
          por("wall", { x: cel(0, cx), y, z, rotY: FACE.negX }, alvo);
        }
        for (let i = 0; i < lado; i++) {
          const x = cel(i, cx);
          const meio = i === Math.floor(lado / 2);
          const frente =
            comPorta && piso === 0 && meio
              ? "wall-doorway-round"
              : piso % 2 === 1 && meio
                ? "wall-window-stone"
                : "wall";
          por(frente, { x, y, z: cel(lado - 1, cz), rotY: FACE.posZ }, alvo);
          por("wall", { x, y, z: cel(0, cz), rotY: FACE.negZ }, alvo);
        }
      }
    }

    const torreGrupo = new THREE.Group();
    torreGrupo.userData.building = true;
    group.add(torreGrupo);

    const BASE_PISOS = 2;
    const FUSTE_PISOS = 4;

    anelDeParedes(TORRE.x, TORRE.z, 3, 0, BASE_PISOS, torreGrupo, true);
    anelDeParedes(TORRE.x, TORRE.z, 2, BASE_PISOS, FUSTE_PISOS, torreGrupo);

    // O miolo, em dois degraus, pela mesma razão das casas.
    for (const [lado, base, altura] of [
      [3, 0, BASE_PISOS],
      [2, BASE_PISOS, FUSTE_PISOS],
    ] as const) {
      const miolo = new THREE.Mesh(box, mioloMat);
      miolo.scale.set(lado - 0.12, altura, lado - 0.12);
      miolo.position.set(TORRE.x, base + altura / 2, TORRE.z);
      miolo.castShadow = true;
      miolo.receiveShadow = true;
      torreGrupo.add(miolo);
    }

    // A varanda no degrau: umas tábuas em consola a marcar onde a torre
    // estreita. É o pormenor que a separa de um prisma com um chapéu.
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) {
        if (i === 1 && j === 1) continue;
        por(
          "planks",
          {
            x: TORRE.x - 1.5 + i + 0.5,
            y: BASE_PISOS,
            z: TORRE.z - 1.5 + j + 0.5,
          },
          torreGrupo
        );
      }
    }

    const TOPO = BASE_PISOS + FUSTE_PISOS;
    por(
      "roof-high-point",
      {
        x: TORRE.x,
        y: TOPO,
        z: TORRE.z,
        scale: [(2 + 0.5) / 1.1, 1.8, (2 + 0.5) / 1.1],
        tint: 0x4f7fa8,
      },
      torreGrupo
    );

    // Os livros, na varanda, vistos da praça. O F4.5 quer os andares da torre
    // a mostrar o que lá está dentro; isto é a primeira metade.
    const livros = criarLivrosNaTorre(TORRE, BASE_PISOS + 0.06);
    torreGrupo.add(livros.group);
    disposables.push(livros);

    bloquear(TORRE.x, TORRE.z, 3.2, 3.2);

    // — o resto da vila —
    const ARVORES = [
      "tree",
      "tree-high",
      "tree-crooked",
      "tree-high-round",
      "tree-high-crooked",
    ];
    for (let i = 0; i < 70; i++) {
      const angulo = noise(i, 1) * Math.PI * 2;
      const raio = 11 + noise(i, 2) * 8;
      const x = Math.cos(angulo) * raio;
      const z = Math.sin(angulo) * raio * 0.85;
      if (Math.abs(x) < 13 && Math.abs(z) < 11) continue;
      if (Math.abs(x) > HALF - 3 || Math.abs(z) > HALF - 3) continue;
      // A torre precisa do seu largo: uma árvore encostada tapava-lhe a porta.
      if (Math.hypot(x - TORRE.x, z - TORRE.z) < 6) continue;

      por(ARVORES[i % ARVORES.length], {
        x,
        z,
        rotY: noise(i, 5) * Math.PI * 2,
        scale: 0.9 + noise(i, 4) * 0.5,
      });
      bloquear(x, z, 0.7, 0.7);
    }

    for (let i = 0; i < 10; i++) {
      const angulo = noise(i, 7) * Math.PI * 2;
      const raio = 9 + noise(i, 8) * 9;
      por(i % 2 === 0 ? "rock-small" : "rock-wide", {
        x: Math.cos(angulo) * raio,
        z: Math.sin(angulo) * raio * 0.8,
        rotY: noise(i, 9) * Math.PI * 2,
        scale: 0.8 + noise(i, 6),
      });
    }

    // A fonte no meio da praça, e os candeeiros à volta dela.
    por("fountain-round", { x: 3.5, z: 4.2, scale: 1.4 });
    bloquear(3.5, 4.2, 2.6, 2.6);

    // Cerca baixa a marcar a praça pelo lado aberto, com um vão para passar.
    for (let x = -7; x <= 7; x += 1) {
      if (Math.abs(x) <= 1) continue;
      por(x === -1 || x === 1 ? "fence-gate" : "fence", {
        x,
        z: 6.5,
        rotY: FACE.posZ,
      });
    }

    // — as marcas dos lugares —
    //
    // Objectos vazios à porta de cada edifício. Não se vêem e não custam nada
    // a desenhar; o que fazem é viajar com o grupo. O cliente copiado escala e
    // recentra a vila ao carregá-la, e depois disso a coordenada escrita aqui
    // em cima não diz onde o banco está — a marca diz.
    for (const lugar of LUGARES) {
      const marca = new THREE.Object3D();
      marca.name = marcaDe(lugar.id);
      marca.position.set(lugar.x, 0, lugar.z);
      // O raio viaja com ela: quem a ler precisa de saber a que distância o
      // aviso aparece, e tem de o converter para a escala em que a encontrou.
      marca.userData.radius = lugar.radius;
      marca.userData.label = lugar.label;
      marca.userData.entrar = lugar.entrar;
      group.add(marca);
    }
  }

  const ready = loadKit(PECAS).then(construir);

  return {
    group,
    ground: ground.mesh,
    obstacles,
    ready,
    dispose() {
      disposeKit();
      ground.dispose();
      for (const item of disposables) item.dispose();
    },
  };
}
