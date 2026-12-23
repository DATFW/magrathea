import * as THREE from "three";

/**
 * Texturas geradas em código.
 *
 * O mesmo princípio do sprite: a L1 não deve ficar bloqueada num pipeline de
 * assets antes de haver algo para andar lá dentro. Quando houver arte, isto
 * passa a ser o que se desenha quando ela não carrega.
 */

/** Ruído determinístico: a mesma pedra no mesmo sítio em todas as sessões. */
function hash(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

export interface Motes {
  points: THREE.Points;
  update(dt: number, centerX: number, centerZ: number): void;
  dispose(): void;
}

/**
 * Poeira suspensa.
 *
 * Quatrocentos pontos aditivos. É o truque mais barato que existe para um
 * espaço parado parecer ar em vez de vácuo — e sem nada no ar, um chão plano
 * com três caixotes lê-se como uma maquete.
 *
 * Move-se em volta de quem anda e dá a volta quando sai da caixa, por isso são
 * sempre os mesmos quatrocentos: não há alocação por frame.
 */
export function createMotes(spread = 18, count = 400): Motes {
  const positions = new Float32Array(count * 3);
  const drift = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * spread;
    positions[i * 3 + 1] = Math.random() * 4.5 + 0.2;
    positions[i * 3 + 2] = (Math.random() - 0.5) * spread;
    drift[i] = 0.12 + Math.random() * 0.26;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));

  const material = new THREE.PointsMaterial({
    color: 0xffc981,
    size: 0.055,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.5,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;

  return {
    points,
    update(dt, centerX, centerZ) {
      const attribute = geometry.getAttribute(
        "position"
      ) as THREE.BufferAttribute;
      const array = attribute.array as Float32Array;

      for (let i = 0; i < count; i++) {
        const y = i * 3 + 1;
        array[y] += drift[i] * dt;
        if (array[y] > 5) {
          array[y] = 0.2;
          array[i * 3] = centerX + (Math.random() - 0.5) * spread;
          array[i * 3 + 2] = centerZ + (Math.random() - 0.5) * spread;
        }
      }

      attribute.needsUpdate = true;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}

export interface Lamp {
  group: THREE.Group;
  /** A luz, exposta para o ciclo dia/noite a poder apagar ao nascer do sol. */
  light: THREE.PointLight;
  /** O globo: acompanha a luz, senão fica a brilhar sozinho em pleno dia. */
  globe: THREE.Mesh;
  dispose(): void;
}

/**
 * Um candeeiro: o poste, o globo que brilha, e a luz quente.
 *
 * É aqui que o dourado da identidade vive. O chão é frio e a luz-chave é luar;
 * o dourado entra só nas fontes de luz e nas poças que elas fazem no chão — que
 * é o que «dourado só em destaque» quer dizer num espaço, e o que impede a cena
 * inteira de virar lama castanha.
 *
 * As luzes não projetam sombra: três mapas de sombra por frame custam mais do
 * que valem, e a sombra que conta é a do luar.
 */
export function createLamp(x: number, z: number): Lamp {
  const group = new THREE.Group();
  group.position.set(x, 0, z);

  const postGeometry = new THREE.CylinderGeometry(0.07, 0.1, 3.2, 6);
  const postMaterial = new THREE.MeshStandardMaterial({
    color: 0x14161d,
    roughness: 1,
  });
  const post = new THREE.Mesh(postGeometry, postMaterial);
  post.position.y = 1.6;
  post.castShadow = true;
  group.add(post);

  const globeGeometry = new THREE.SphereGeometry(0.2, 10, 8);
  const globeMaterial = new THREE.MeshBasicMaterial({ color: 0xffd79a });
  const globe = new THREE.Mesh(globeGeometry, globeMaterial);
  globe.position.y = 3.3;
  group.add(globe);

  // Forte e com alcance curto: é a poça de luz no chão que desenha o espaço,
  // e uma luz fraca e larga só levanta o nível geral sem desenhar nada.
  // Alcance 17 e não 13: as poças eram pequenas de mais para se tocarem, e uma
  // praça com três manchas isoladas lê-se como três erros em vez de iluminação.
  const light = new THREE.PointLight(0xffb259, 40, 15, 2);
  light.position.y = 3.3;
  group.add(light);

  return {
    group,
    light,
    globe,
    dispose() {
      postGeometry.dispose();
      postMaterial.dispose();
      globeGeometry.dispose();
      globeMaterial.dispose();
    },
  };
}
