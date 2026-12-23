import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

/**
 * A personagem — Kenney «Mini Characters», CC0 1.0.
 *
 * Isto substitui um sprite de 11×22 pixels. O sprite era pixel-art plana num
 * mundo de modelos 3D de faces chapadas, e lia-se exactamente como isso: um
 * autocolante a deslizar por cima da vila. É a mesma lição que já tinha sido
 * aprendida com os edifícios, aplicada tarde de mais à personagem.
 *
 * O ganho não é só a forma. Cada modelo traz **32 animações** — `idle`, `walk`,
 * `sprint`, `sit`, `emote-yes` — e é o passo a bater no chão que faz um mundo
 * parecer 3D, mais do que qualquer modelo parado.
 *
 * A troca entre animações é por mistura e não por corte: um corte seco lê-se
 * como um salto, e a personagem parece teleportar-se entre poses.
 */

const CHARS = "/assets/chars";

/**
 * As vinte personagens do kit, com nome legível.
 *
 * A lista é escrita e não deduzida da pasta: o browser não lê directórios, e
 * uma lista gerada no arranque seria mais um pedido antes de se poder andar.
 *
 * A ordem é a de quem escolhe, não a alfabética do ficheiro — o cavaleiro
 * primeiro, porque é o que pertence a esta vila.
 */
export interface CharacterChoice {
  id: string;
  label: string;
}

export const CHARACTERS: CharacterChoice[] = [
  { id: "character-knight", label: "Cavaleiro" },
  { id: "character-male-a", label: "Aldeão" },
  { id: "character-male-b", label: "Mercador" },
  { id: "character-male-c", label: "Ferreiro" },
  { id: "character-male-d", label: "Escriba" },
  { id: "character-male-e", label: "Lenhador" },
  { id: "character-male-f", label: "Pescador" },
  { id: "character-male-g", label: "Peregrino" },
  { id: "character-female-a", label: "Aldeã" },
  { id: "character-female-b", label: "Mercadora" },
  { id: "character-female-c", label: "Ferreira" },
  { id: "character-female-d", label: "Escriba" },
  { id: "character-female-e", label: "Curandeira" },
  { id: "character-female-f", label: "Peregrina" },
  { id: "character-worker", label: "Trabalhador" },
  { id: "character-soldier", label: "Soldado" },
  { id: "character-raider", label: "Salteador" },
  { id: "character-robot", label: "Autómato" },
  { id: "character-alien", label: "Forasteiro" },
  { id: "character-zombie", label: "Morto-vivo" },
];

/** A escolha por omissão, e a que se usa se a guardada já não existir. */
export const DEFAULT_CHARACTER = "character-knight";

export function isCharacter(id: string): boolean {
  return CHARACTERS.some(c => c.id === id);
}



/** Quanto tempo demora a mistura entre duas animações. */
const FADE = 0.18;
/** Acima disto anda; acima do dobro, corre. Em unidades por segundo. */
const WALK_THRESHOLD = 0.35;
const SPRINT_THRESHOLD = 4.4;

export type Pose = "idle" | "walk" | "sprint";

export interface Character {
  object: THREE.Object3D;
  /** Altura da malha, para assentar e para apontar a câmara. */
  height: number;
  /** Põe a personagem no sítio e vira-a para onde anda. */
  place(x: number, z: number, speed: number, dx: number, dz: number): void;
  update(dt: number): void;
  dispose(): void;
}

export async function loadCharacter(name: string): Promise<Character> {
  const loader = new GLTFLoader();
  const gltf = await loader.loadAsync(`${CHARS}/${name}.glb`);
  const object = gltf.scene;

  object.traverse(node => {
    if (!(node instanceof THREE.Mesh)) return;
    node.castShadow = true;
    // Não recebe: uma figura pequena a apanhar a sombra da própria geometria
    // fica suja, e a 42° quase não se vê o que ela receberia.
    node.receiveShadow = false;

    const material = node.material as THREE.MeshStandardMaterial;
    if (material?.map) {
      material.map.magFilter = THREE.NearestFilter;
      material.map.minFilter = THREE.NearestFilter;
      material.map.generateMipmaps = false;
      material.map.needsUpdate = true;
    }
  });

  const caixa = new THREE.Box3().setFromObject(object);
  const height = caixa.max.y - caixa.min.y;

  const mixer = new THREE.AnimationMixer(object);
  const acoes = new Map<Pose, THREE.AnimationAction>();

  for (const [pose, nome] of [
    ["idle", "idle"],
    ["walk", "walk"],
    ["sprint", "sprint"],
  ] as const) {
    const clip = THREE.AnimationClip.findByName(gltf.animations, nome);
    // Uma animação em falta não derruba a personagem: ela fica na que tiver.
    // Um modelo sem `sprint` é uma peça de arte diferente, não um erro de
    // programação, e rebentar aqui tirava o jogo todo do ar por causa disso.
    if (clip) acoes.set(pose, mixer.clipAction(clip));
  }

  let actual: Pose | null = null;

  function setPose(pose: Pose): void {
    if (pose === actual) return;
    const seguinte = acoes.get(pose);
    if (!seguinte) return;

    const anterior = actual ? acoes.get(actual) : undefined;
    seguinte.reset().play();
    if (anterior) anterior.crossFadeTo(seguinte, FADE, false);
    actual = pose;
  }

  setPose("idle");

  // A direcção para onde a personagem olha, suavizada. Virar de repente
  // lê-se como um estremeção; virar devagar lê-se como uma pessoa.
  let angulo = 0;

  return {
    object,
    height,

    place(x, z, speed, dx, dz) {
      object.position.set(x, 0, z);

      setPose(
        speed < WALK_THRESHOLD
          ? "idle"
          : speed < SPRINT_THRESHOLD
            ? "walk"
            : "sprint"
      );

      if (speed >= WALK_THRESHOLD) {
        // `atan2(dx, dz)` e não `atan2(dz, dx)`: o modelo nasce virado para
        // +Z, e é dessa convenção que sai a troca dos argumentos.
        const alvo = Math.atan2(dx, dz);
        let delta = alvo - angulo;
        // Pelo caminho curto: sem isto, ir de 179° para −179° dá uma volta
        // inteira em vez de dois graus.
        while (delta > Math.PI) delta -= Math.PI * 2;
        while (delta < -Math.PI) delta += Math.PI * 2;
        angulo += delta * 0.25;
        object.rotation.y = angulo;
      }
    },

    update(dt) {
      mixer.update(dt);
    },

    dispose() {
      mixer.stopAllAction();
      object.traverse(node => {
        if (node instanceof THREE.Mesh) node.geometry.dispose();
      });
    },
  };
}
