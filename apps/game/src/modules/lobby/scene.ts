import * as THREE from "three";
import {
  visibleHeightAt,
  clampDelta,
  clampZoom,
  followTarget,
  perspectiveAway,
  resolveMove,
  stepFromKeys,
  stepToward,
  type Box,
  type Keys,
} from "./engine/world.js";
import { nearestHotspot, type Hotspot } from "./engine/hotspots.js";
import {
  DEFAULT_CHARACTER,
  loadCharacter,
  type Character,
} from "./character.js";
import { DAY_SECONDS, lookAt } from "./daynight.js";
import { createLamp, createMotes } from "./textures.js";
import { createRain } from "./town.js";
import { BANCO, LUGARES, TORRE, createVillage, MAP } from "./village.js";

/**
 * A cena do lobby.
 *
 * `three` imperativo, e não `@react-three/fiber`: isto é um ciclo de jogo e não
 * uma árvore declarativa — e o ecossistema do fiber já custou a este projeto um
 * «504 Outdated Optimize Dep» quando o `drei` obrigava o Vite a reotimizar a
 * meio. O React fica com o HUD, que é onde é bom.
 *
 * Tudo o que é aritmética vive em `engine/` e tem testes. Aqui fica o que só
 * existe com GPU.
 */

/**
 * A cena é desenhada à resolução do ecrã.
 *
 * Esteve a **metade** da resolução, e isso era uma decisão tomada para outro
 * mundo: quando tudo eram sprites pixel-art, desenhar a meio e ampliar com
 * vizinho mais próximo fazia os pixels serem pixels. Com modelos 3D faz o
 * contrário — não há pixels de arte para preservar, só arestas de geometria a
 * perder, e o resultado é uma papa. A referência desenha a `setPixelRatio(1)`,
 * nítido, e é metade da razão de aquilo parecer bem e isto não.
 */
const RENDER_SCALE = 1;
const BODY_RADIUS = 0.4;
/**
 * O desvio da câmara, copiado da referência: **42° de inclinação**.
 *
 * Isto substitui uma câmara ortográfica a 65°, e a troca é a correcção do erro
 * que mais custou ao aspecto deste projeto. Eu tinha derivado o enquadramento
 * das capturas de ecrã da referência em vez de ler o código dela, e errei por
 * 23 graus.
 *
 * A 65° a câmara olha para os telhados: as casas viram manchas, as sombras
 * caem por baixo dos objectos e o mundo lê-se como um mapa. A 42° vêem-se as
 * fachadas e as silhuetas, e as sombras atravessam o ecrã — que é precisamente
 * o que torna a referência bonita.
 *
 * O comprimento não importa: a distância é calculada a partir dele e da altura
 * de mundo que se quer ver (`perspectiveAway`), por isso o que este vector fixa
 * é só a **direcção**.
 */
const CAMERA_OFFSET = new THREE.Vector3(0, 38, 42);
const CAMERA_FOV = 30;
const CAMERA_OFFSET_LENGTH = CAMERA_OFFSET.length();

/**
 * Noite fria, dourado nas fontes de luz.
 *
 * A primeira tentativa pintou tudo de castanho-dourado e o resultado foi lama:
 * aplicar «dourado em destaque» a *tudo* é o mesmo que não ter destaque nenhum.
 * Num espaço, a identidade lê-se assim — o chão e a luz-chave são frios (luar),
 * o dourado é dos candeeiros e das poças que eles fazem no chão.
 *
 * Escuro, mas nunca preto: uma sombra sobre preto não é uma sombra, é nada. Foi
 * assim que a L1 quase passou por boa — a sombra estava lá e não se via.
 */
const PALETTE = {
  night: 0x070a14,
  /** Luar: faz a sombra dura, e é a única luz que a projeta. */
  key: 0xaec4ff,
  /** Enchimento, fraco de propósito: é o ambiente forte que mata o contraste. */
  fill: 0x24324f,
  ground: 0x0d0b07,
};

/**
 * Paredes do mundo, como caixas por fora do chão.
 *
 * O limite é colisão e não um `clamp` à parte: assim há um só sítio onde o
 * movimento é decidido, e a personagem desliza ao longo da borda em vez de
 * encravar nela.
 */
function worldBounds(): Box[] {
  const half = MAP / 2 - 1;
  const thickness = 2;
  return [
    { minX: -half - thickness, maxX: -half, minZ: -half, maxZ: half },
    { minX: half, maxX: half + thickness, minZ: -half, maxZ: half },
    { minX: -half, maxX: half, minZ: -half - thickness, maxZ: -half },
    { minX: -half, maxX: half, minZ: half, maxZ: half + thickness },
  ];
}

/**
 * Os lugares do lobby.
 *
 * Três, e cada um faz uma coisa diferente — é isso que os torna lugares em vez
 * de botões com telhado:
 *
 * - **o banco** guarda o plano: os 66 meses, o livro-razão, o assistente;
 * - **o mercado** gasta: lançar uma despesa num mês;
 * - **o cartório** assina: as decisões de longo prazo, que se tomam uma vez;
 * - **a torre** lembra: a lista de livros, e a memória quando ela tiver cara.
 *
 * As coordenadas vêm de `village.ts`, onde os edifícios são construídos. Um
 * hotspot com a posição escrita à mão aqui é a forma segura de o aviso de `E`
 * aparecer a dois metros da porta no dia em que o edifício se mexer.
 */
/**
 * Os lugares, vindos da vila.
 *
 * Estavam escritos aqui com as coordenadas copiadas de lá. Mudaram-se para a
 * vila quando um segundo cliente passou a precisar deles: importar uma cena
 * inteira para ler quatro coordenadas não se faz.
 */
export const HOTSPOTS: Hotspot[] = LUGARES;

export interface LobbyOptions {
  /** Chamado quando o lugar mais próximo muda, e com `null` ao sair dele. */
  onNear?(hotspot: Hotspot | null): void;
  /** Chamado ao carregar em E dentro de um lugar. */
  onEnter?(hotspot: Hotspot): void;
}

export interface LobbyScene {
  /**
   * Troca a personagem sem reconstruir o mundo.
   *
   * Reconstruir punha a figura de volta no meio da praça e repunha a câmara —
   * escolher outra roupa não é razão para ser teleportado.
   */
  setCharacter(name: string): void;
  dispose(): void;
}

export function createLobbyScene(
  canvas: HTMLCanvasElement,
  options: LobbyOptions = {}
): LobbyScene {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    // Sem antialias de propósito: a estética é de pixels, e suavizar as arestas
    // é trabalhar contra ela.
    antialias: false,
  });
  /**
   * Meia resolução, ampliada com vizinho mais próximo.
   *
   * Serve as duas coisas de uma vez. Estética: os pixels passam a ser pixels,
   * que é o ponto de tudo isto — a meio caminho, a cena era pixel-art renderizada
   * com suavidade, que é o pior dos dois mundos.
   *
   * Não é por desempenho. Medi 30fps, atribuí-os a *fill rate*, e estava
   * errado: o `requestAnimationFrame` deste painel dispara 30 vezes por segundo
   * com mediana de 33,3ms e 0,7ms entre o mínimo e o máximo — um metrónomo, que
   * é a assinatura da cadência do ambiente e não de carga. A cena são 750
   * triângulos num buffer de 364×234.
   *
   * O `image-rendering: pixelated` está no CSS do canvas; sem ele, o browser
   * amplia com interpolação e volta tudo ao borrado.
   */
  renderer.setPixelRatio(RENDER_SCALE);
  renderer.shadowMap.enabled = true;
  // Sombras duras, como o resto da identidade.
  // `BasicShadowMap` e não PCF: um teste de profundidade por pixel em vez das
  // amostras filtradas do PCF. A aresta sai dura, o que serve a estética de
  // pixels, e a referência faz o mesmo pela mesma razão.
  renderer.shadowMap.type = THREE.BasicShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(PALETTE.night);
  // O nevoeiro é o que dá fundo ao sítio: sem ele a vila acaba numa borda seca
  // e vê-se o fim do mapa. Os limites acompanham a distância da câmara no
  // `tick`, senão fazer zoom out empurrava a vila toda para dentro dele.
  const fog = new THREE.Fog(PALETTE.night, 20, 52);
  scene.fog = fog;

  const camera = new THREE.PerspectiveCamera(CAMERA_FOV, 1, 0.5, 200);

  // — a vila —
  //
  // Chão, casas, árvores, cercas e adereços, todos do mesmo atlas e fundidos em
  // duas geometrias: uma deitada e uma de pé. O que estava aqui antes — um
  // plano com textura procedimental e caixas de geometria — foi substituído,
  // porque o problema nunca foi a fidelidade, era não haver nada para olhar.
  const village = createVillage();
  scene.add(village.ground);
  scene.add(village.group);

  // — luz —
  // Hemisférico em vez de ambiente puro: dá ao chão uma cor diferente da do
  // céu, e é essa diferença que diz onde é em cima sem custar uma luz a mais.
  // Enchimento quase nulo. **O contraste é o que faz a cena.** Com ambiente
  // confortável, as poças dos candeeiros desaparecem e tudo fica uniforme —
  // foi assim que esta vila ficou lavada. Sombras quase pretas e luz quente
  // concentrada é o que a referência faz, e o que a torna bonita.
  // 0,26 e não 0,16: com a câmara deitada a 42° vê-se muito mais mundo de uma
  // vez, e a 0,16 metade dele era um buraco negro. A referência usa 0,35; aqui
  // fica mais baixo porque o nosso mapa é menor e as poças dos candeeiros têm
  // de continuar a ser o assunto.
  // 0,38, perto do 0,35 da referência. Subiu duas vezes: 0,16 servia caixas
  // pintadas à mão, que não têm detalhe para perder na sombra. Os modelos do
  // kit têm, e a 0,16 metade da vila era silhueta preta.
  const ambient = new THREE.HemisphereLight(PALETTE.fill, PALETTE.ground, 0.38);
  scene.add(ambient);

  // Luar: fraco, só para o chão não ser um buraco e as sombras existirem.
  const key = new THREE.DirectionalLight(PALETTE.key, 0.62);
  // No quadrante **oposto** ao da câmara, e esta é a decisão que faz a técnica
  // funcionar. Com a luz do mesmo lado que a câmara, cada sombra cai atrás do
  // seu objeto e fica escondida por ele: as sombras existem, o render está
  // certo, e não se vê nenhuma. A câmara olha de (+x, +y, +z), por isso a luz
  // vem de (−x, +y, −z) e as sombras estendem-se na direção de quem vê.
  key.position.set(-9, 15, -7);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  const reach = 22;
  key.shadow.camera.left = -reach;
  key.shadow.camera.right = reach;
  key.shadow.camera.top = reach;
  key.shadow.camera.bottom = -reach;
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 60;
  // `normalBias` em vez de `bias`: sem nenhum, uma superfície iluminada quase
  // de raspão projeta sombra sobre si mesma e aparecem riscas (shadow acne, que
  // se lê como um problema de textura). Um `bias` negativo resolve isso
  // afastando a sombra do objeto, o que desliga a sombra de contacto — e a
  // sombra de contacto é precisamente o que prende a figura ao chão.
  key.shadow.normalBias = 0.03;
  scene.add(key);

  /**
   * A hora do mundo, em fracções de dia.
   *
   * Começa às 2 da manhã (`2/24`) e não à meia-noite: a noite cerrada é o
   * aspecto que este lobby teve desde o início, e quem abre pela primeira vez
   * deve ver isso — o nascer do sol é a surpresa, não a abertura.
   */
  let hora = 2 / 24;

  /** Aplica o aspecto de uma hora do dia a tudo o que depende dela. */
  function aplicarHora(): void {
    const look = lookAt(hora);

    scene.background = look.background;
    fog.color.copy(look.background);

    ambient.color.copy(look.skyTop);
    ambient.groundColor.copy(look.skyGround);
    ambient.intensity = look.skyIntensity;

    key.color.copy(look.sunColor);
    key.intensity = look.sunIntensity;

    for (const lamp of lamps) {
      lamp.light.intensity = look.lampIntensity;
      lamp.light.color.copy(look.lantern);
      // O globo acompanha: um candeeiro apagado com o vidro a brilhar lê-se
      // como um erro, e em pleno dia é o que se vê primeiro.
      (lamp.globe.material as THREE.MeshBasicMaterial).color
        .copy(look.lantern)
        .multiplyScalar(0.35 + 0.65 * (1 - look.daylight));
    }

    // O farol e a luz do banco seguem os candeeiros: de dia não se acende
    // nada, de noite acendem-se todos.
    const aceso = 1 - look.daylight;
    beacon.intensity = 2.6 * aceso;
    hall.intensity = 3.2 * aceso;

    // A chuva fecha o nevoeiro de noite; de dia abre. Os limites continuam a
    // acompanhar a distância da câmara no `tick`.
    rain.points.visible = true;
  }

  // — chuva —
  const rain = createRain();
  scene.add(rain.points);

  // — candeeiros —
  // Em volta da praça e não no meio dela: as poças de luz desenham o recinto, e
  // o meio fica livre para a barraca da L2.
  // Três e não quatro: cada luz de ponto é avaliada em cada pixel do chão, e o
  // quarto candeeiro custava mais do que acrescentava.
  const lamps = [createLamp(-8, -1.5), createLamp(6.5, 5), createLamp(-2, -9)];
  for (const lamp of lamps) scene.add(lamp.group);

  // O fogo no topo da torre. Uma luz de ponto a mais custa, e esta paga-se: é
  // o que faz da torre um destino visível do outro lado do mapa em vez de uma
  // silhueta escura ao fundo.
  const beacon = new THREE.PointLight(0xffd27a, 2.6, 26, 1.6);
  beacon.position.set(TORRE.x, 8.4, TORRE.z);
  scene.add(beacon);

  // Debaixo do pórtico do banco. A pedra lá dentro não apanhava nem a luz-chave
  // nem os candeeiros, e um edifício de pedra sem luz nenhuma lê-se como um
  // bloco castanho — que foi exactamente o que aconteceu à primeira.
  // Dentro do vão da porta, não no meio do edifício: a luz que sai por uma
  // porta é o que diz que está alguém lá dentro, e é o sinal mais forte que um
  // edifício fechado pode dar à noite.
  const hall = new THREE.PointLight(0xffc27a, 3.2, 12, 1.6);
  hall.position.set(BANCO.x, 2.2, BANCO.z + 2.1);
  scene.add(hall);

  // — poeira —
  const motes = createMotes();
  scene.add(motes.points);

  // — os lugares —
  //
  // Um pilar de luz e uma marca no chão. Não é arte: é o que diz «aqui
  // acontece alguma coisa» sem precisar de nenhuma, e sai quando a barraca
  // tiver forma.
  const markerGeometry = new THREE.CylinderGeometry(
    0.42,
    0.42,
    2.6,
    8,
    1,
    true
  );
  const markerMaterial = new THREE.MeshBasicMaterial({
    color: 0xffc06a,
    transparent: true,
    opacity: 0.16,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const padGeometry = new THREE.RingGeometry(0.75, 1.0, 20);
  const padMaterial = new THREE.MeshBasicMaterial({
    color: 0xffc06a,
    transparent: true,
    opacity: 0.4,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  for (const hotspot of HOTSPOTS) {
    const pad = new THREE.Mesh(padGeometry, padMaterial);
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(hotspot.x, 0.02, hotspot.z);
    scene.add(pad);
  }

  let near: Hotspot | null = null;

  // — ver através do que está à frente —
  //
  // A 42° de inclinação a câmara olha por cima do ombro, e tudo o que esteja
  // entre ela e a personagem tapa-a: um telhado da fileira da frente chega para
  // esconder quem anda. A referência tem um ADR só para isto (o 027 deles), e é
  // obrigatório — sem isto o jogo é injogável de costas para a vila.
  //
  // Um material fantasma por material original, e trocado só na malha afectada:
  // os materiais são partilhados por todas as peças da mesma cor, por isso
  // mexer na opacidade do original desvanecia a vila inteira de uma vez.
  const ghosts = new Map<THREE.Material, THREE.Material>();
  const faded: THREE.Mesh[] = [];
  const seeRay = new THREE.Raycaster();
  const toPlayer = new THREE.Vector3();
  const playerHead = new THREE.Vector3();

  function ghostOf(material: THREE.Material): THREE.Material {
    const existente = ghosts.get(material);
    if (existente) return existente;

    const copia = material.clone();
    copia.transparent = true;
    // 0,13 e não 0,25: a 0,25 a casa desvanecida continuava a ser uma mancha
    // escura, porque o que está atrás dela é mais casa escura. O que se quer
    // não é uma casa translúcida — é um buraco por onde se vê a personagem.
    copia.opacity = 0.13;
    // Um fio de luz própria para a silhueta não desaparecer de todo: sem isto
    // a casa some-se e a vila pisca a cada passo.
    const padrao = copia as THREE.MeshStandardMaterial;
    if (padrao.emissive) padrao.emissive.setHex(0x2d3a52);
    // Sem profundidade escrita: dois telhados transparentes em fila davam uma
    // aresta dura entre eles, que se lê como um erro e não como vidro.
    copia.depthWrite = false;
    ghosts.set(material, copia);
    return copia;
  }

  function seeThrough(): void {
    for (const malha of faded) {
      const real = malha.userData.realMaterial as THREE.Material | undefined;
      if (real) malha.material = real;
      delete malha.userData.realMaterial;
    }
    faded.length = 0;

    playerHead.set(body.x, 1.2, body.z);
    toPlayer.copy(playerHead).sub(camera.position);
    const distancia = toPlayer.length();
    seeRay.set(camera.position, toPlayer.normalize());
    seeRay.far = distancia;

    for (const hit of seeRay.intersectObjects(village.group.children, true)) {
      // Sobe até ao grupo do edifício, se houver: desvanecer só a malha que o
      // raio atravessa abre um buraco no telhado e deixa as paredes opacas.
      let alvo: THREE.Object3D = hit.object;
      while (alvo.parent && !alvo.userData.building && alvo.parent !== scene) {
        if (alvo.parent === village.group) break;
        alvo = alvo.parent;
      }

      alvo.traverse(node => {
        if (!(node instanceof THREE.Mesh)) return;
        if (Array.isArray(node.material)) return;
        if (node.userData.realMaterial) return;

        node.userData.realMaterial = node.material;
        node.material = ghostOf(node.material);
        faded.push(node);
      });
    }
  }

  // — a personagem —
  //
  // Um modelo 3D animado, não um sprite. O sprite era pixel-art plana num mundo
  // de modelos de faces chapadas e lia-se como um autocolante a deslizar por
  // cima da vila — a mesma lição dos edifícios, aplicada tarde de mais aqui.
  //
  // Chega depois da cena arrancar, como o kit. Até lá anda-se na mesma: o corpo
  // que colide é `body`, e não o que se vê.
  let character: Character | null = null;
  /**
   * Quem está a ser carregado agora.
   *
   * Trocar de personagem duas vezes depressa lançava dois carregamentos, e o
   * que chegasse em segundo lugar ficava — mesmo que fosse o primeiro a ser
   * pedido. O símbolo diz qual é o pedido válido quando a resposta chega.
   */
  let pedidoActual = Symbol("inicial");

  function useCharacter(name: string): void {
    const pedido = Symbol(name);
    pedidoActual = pedido;

    void loadCharacter(name).then(carregado => {
      if (pedidoActual !== pedido) {
        // Chegou tarde: outro pedido ganhou. Deitar fora em vez de o pôr na
        // cena, senão ficavam duas personagens no mesmo sítio.
        carregado.dispose();
        return;
      }

      if (character) {
        scene.remove(character.object);
        character.dispose();
      }
      character = carregado;
      scene.add(carregado.object);
    });
  }

  useCharacter(DEFAULT_CHARACTER);

  const body = { x: 0, z: 4, radius: BODY_RADIUS };
  /** Onde o corpo estava no frame anterior, para saber a que velocidade anda. */
  const previous = { x: body.x, z: body.z };

  // O **mesmo** array da vila, não uma cópia.
  //
  // A vila só se constrói depois de o kit 3D chegar, por isso no momento em que
  // a cena arranca a lista está vazia. Com uma cópia, as casas carregavam e
  // atravessavam-se todas — e o sintoma (andar através de uma parede) não
  // aponta para a linha que o causa.
  const obstacles = village.obstacles;
  obstacles.push(...worldBounds());

  // — entrada —
  const keys: Keys = {
    up: false,
    down: false,
    left: false,
    right: false,
    run: false,
  };
  let zoom = 1;
  let walkTarget: { x: number; z: number } | null = null;

  const KEY_MAP: Record<string, keyof Keys> = {
    KeyW: "up",
    ArrowUp: "up",
    KeyS: "down",
    ArrowDown: "down",
    KeyA: "left",
    ArrowLeft: "left",
    KeyD: "right",
    ArrowRight: "right",
  };

  function setKey(event: KeyboardEvent, pressed: boolean): void {
    if (event.code === "KeyE") {
      if (pressed && near) options.onEnter?.(near);
      event.preventDefault();
      return;
    }

    if (event.code === "ShiftLeft" || event.code === "ShiftRight") {
      keys.run = pressed;
      return;
    }
    const mapped = KEY_MAP[event.code];
    if (!mapped) return;
    keys[mapped] = pressed;
    // Teclado cancela o destino do clique: quem pega no teclado quer conduzir.
    if (pressed) walkTarget = null;
    event.preventDefault();
  }

  const onKeyDown = (event: KeyboardEvent) => setKey(event, true);
  const onKeyUp = (event: KeyboardEvent) => setKey(event, false);

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();

  function onPointerDown(event: PointerEvent): void {
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(pointer, camera);
    // Contra os dois: enquanto o atlas não chegou, o chão visível é o de
    // recurso, e um clique que não acertasse em nada deixava a personagem
    // parada sem explicação.
    const [hit] = raycaster.intersectObjects([
      village.ground,
    ]);
    if (hit) walkTarget = { x: hit.point.x, z: hit.point.z };
  }

  function onWheel(event: WheelEvent): void {
    zoom = clampZoom(zoom * (event.deltaY > 0 ? 0.9 : 1.1));
    resize();
    event.preventDefault();
  }

  // — enquadramento —
  function resize(): void {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (width === 0 || height === 0) return;

    renderer.setSize(width, height, false);

    camera.aspect = width / height;
    camera.updateProjectionMatrix();

  }

  const observer = new ResizeObserver(() => resize());
  observer.observe(canvas);

  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("wheel", onWheel, { passive: false });
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);

  // — ciclo —
  const clock = new THREE.Clock();
  const focus = { x: body.x, z: body.z };
  let frame = 0;

  function tick(): void {
    frame = requestAnimationFrame(tick);
    const dt = clampDelta(clock.getDelta());

    const keyboard = stepFromKeys(keys, dt);
    const desired =
      keyboard.x !== 0 || keyboard.z !== 0
        ? keyboard
        : walkTarget
          ? stepToward(body, walkTarget, dt, keys.run)
          : { x: 0, z: 0 };

    if (desired.x !== 0 || desired.z !== 0) {
      const moved = resolveMove(body, desired, obstacles);
      body.x += moved.x;
      body.z += moved.z;

      // Chegou, ou está encravado contra alguma coisa a caminho do destino: nos
      // dois casos insistir é tremer no sítio.
      if (walkTarget && Math.hypot(moved.x, moved.z) < 1e-4) walkTarget = null;
      if (
        walkTarget &&
        Math.hypot(walkTarget.x - body.x, walkTarget.z - body.z) < 0.05
      ) {
        walkTarget = null;
      }
    }

    const current = nearestHotspot(body, HOTSPOTS);
    if (current?.id !== near?.id) {
      near = current;
      // Só na mudança: chamar todos os frames punha o React a redesenhar a
      // sessenta vezes por segundo por causa de um aviso que não mudou.
      options.onNear?.(near);
    }

    motes.update(dt, focus.x, focus.z);
    rain.update(dt, focus.x, focus.z);

    // A pose sai do movimento medido e não das teclas: assim o andar por
    // clique anima tal como o andar por WASD, sem um segundo caminho que
    // divergisse no primeiro ajuste.
    if (character) {
      const dx = body.x - previous.x;
      const dz = body.z - previous.z;
      const speed = dt > 0 ? Math.hypot(dx, dz) / dt : 0;
      character.place(body.x, body.z, speed, dx, dz);
      character.update(dt);
    }
    previous.x = body.x;
    previous.z = body.z;

    seeThrough();

    const next = followTarget(focus, body, dt);
    focus.x = next.x;
    focus.z = next.z;

    // A distância sai da altura de mundo que se quer ver, não de um número
    // escrito à mão: assim o zoom e a forma da janela não desenquadram nada.
    const away = perspectiveAway(
      visibleHeightAt(zoom),
      CAMERA_FOV,
      CAMERA_OFFSET_LENGTH
    );
    camera.position.set(
      focus.x + CAMERA_OFFSET.x * away,
      CAMERA_OFFSET.y * away,
      focus.z + CAMERA_OFFSET.z * away
    );
    camera.lookAt(focus.x, 1.0, focus.z);

    const distancia = CAMERA_OFFSET_LENGTH * away;
    fog.near = distancia * 0.75;
    fog.far = distancia * 2.1;

    // O tempo passa.
    hora += dt / DAY_SECONDS;
    const look = lookAt(hora);
    aplicarHora();

    // A luz segue a pessoa **e** o sol: a direcção vem da hora, a origem vem
    // de onde a pessoa está. Um alvo fixo punha metade do chão fora do mapa de
    // sombra quando ela se afastasse do centro.
    key.position.set(
      focus.x + look.sunPos.x,
      look.sunPos.y,
      focus.z + look.sunPos.z
    );
    key.target.position.set(focus.x, 0, focus.z);
    key.target.updateMatrixWorld();

    renderer.render(scene, camera);
  }

  if (import.meta.env.DEV) {
    // Ponto de inspeção do desenvolvimento: a sombra recortada é o critério da
    // L1, e inspecionar é mais barato do que adivinhar.
    (window as unknown as Record<string, unknown>).__lobby = {
      renderer,
      scene,
      camera,
      key,
      character: () => character?.object,
      /**
       * Saltar a hora, para ver o ciclo sem esperar 24 minutos.
       *
       *     __lobby.setHour(0.5)   // meio-dia
       *     __lobby.setHour(0.78)  // pôr-do-sol
       */
      setHour(p: number) {
        hora = p;
        aplicarHora();
      },
      getHour: () => hora,
    };
  }

  resize();
  tick();

  return {
    setCharacter: useCharacter,
    dispose() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);

      character?.dispose();
      markerGeometry.dispose();
      markerMaterial.dispose();
      padGeometry.dispose();
      padMaterial.dispose();
      village.dispose();
      ghosts.forEach(material => material.dispose());
      ghosts.clear();
      beacon.dispose();
      hall.dispose();
      rain.dispose();
      motes.dispose();
      for (const lamp of lamps) lamp.dispose();
      renderer.dispose();
    },
  };
}
