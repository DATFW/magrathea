import * as THREE from "three";

/**
 * O ciclo dia/noite.
 *
 * Adaptado de `lofi-lobby` (MIT, Yudi Ganeko) — o aviso está em
 * `LICENSES/lofi-lobby-MIT.txt`. Os instantes-chave e as cores são os deles,
 * medidos e afinados num jogo que corre há meses; refazê-los do zero seria
 * repetir trabalho que já está feito e feito bem. O que muda é a ligação: eles
 * têm água, lanternas e uma cidade; nós temos três candeeiros, um farol e uma
 * luz de pórtico.
 *
 * **Porque é que isto vale a pena.** O mundo estava sempre de noite, e um
 * mundo com uma hora só não tem hora nenhuma — a noite só se lê como noite
 * quando há um dia do outro lado. É também o que faz um sítio parecer habitado
 * em vez de montado.
 *
 * ## Dois pormenores que não são óbvios
 *
 * **A posição do sol repete-se em dois instantes seguidos**, em `0.185` e em
 * `0.815`, com a intensidade a zero. É de propósito: é aí que a luz passa de
 * lua a sol e vice-versa, e sem o salto feito às escuras as sombras varriam o
 * chão para trás à vista de toda a gente.
 *
 * **A interpolação de cor é feita em linear**, que é o espaço em que o three
 * trabalha. Interpolar em sRGB dá um meio-tom lamacento entre duas cores
 * saturadas — o pôr-do-sol passaria de laranja a azul através de cinzento.
 */

export interface Look {
  p: number;
  /** 0 de noite, 1 de dia. É o que diz quanto da paleta diurna se aplica. */
  daylight: number;
  background: THREE.Color;
  skyTop: THREE.Color;
  skyGround: THREE.Color;
  skyIntensity: number;
  sunColor: THREE.Color;
  sunIntensity: number;
  sunPos: THREE.Vector3;
  /** Intensidade dos candeeiros. Zero em pleno dia. */
  lampIntensity: number;
  lantern: THREE.Color;
}

interface Spec {
  p: number;
  daylight: number;
  background: string;
  skyTop: string;
  skyGround: string;
  skyIntensity: number;
  sunColor: string;
  sunIntensity: number;
  sunPos: [number, number, number];
  lampIntensity: number;
  lantern: string;
}

/** A nossa noite: a que o lobby já tinha, mantida como estava. */
const NOITE: Spec = {
  p: 0,
  daylight: 0,
  background: "#070a14",
  skyTop: "#24324f",
  skyGround: "#0d0b07",
  skyIntensity: 0.38,
  sunColor: "#aec4ff",
  sunIntensity: 0.62,
  sunPos: [-9, 15, -7],
  lampIntensity: 40,
  lantern: "#ffb259",
};

const DIA: Spec = {
  p: 0,
  daylight: 1,
  background: "#9fcdf2",
  skyTop: "#d6ecff",
  skyGround: "#5c6a44",
  skyIntensity: 1.1,
  sunColor: "#fff1d8",
  sunIntensity: 1.9,
  sunPos: [9, 16, 7],
  lampIntensity: 0,
  lantern: "#d8cfa8",
};

const CREPUSCULO: Spec = {
  p: 0,
  daylight: 0.1,
  background: "#201c40",
  skyTop: "#b59ee6",
  skyGround: "#2c2445",
  skyIntensity: 0.72,
  sunColor: "#9c7eb8",
  sunIntensity: 0,
  sunPos: [-11, 9, -6],
  lampIntensity: 38,
  lantern: "#ffdf7a",
};

const CICLO: Spec[] = [
  { ...NOITE, p: 0 },
  { ...NOITE, p: 0.15, sunPos: [-7, 16, -7] },
  { ...CREPUSCULO, p: 0.185, daylight: 0.08, sunPos: [-11, 9, -6] },
  // O salto: mesma fracção, posição do outro lado, com o sol ainda apagado.
  { ...CREPUSCULO, p: 0.185, daylight: 0.08, sunPos: [12, 9, 6] },
  {
    ...DIA,
    p: 0.23,
    daylight: 0.3,
    background: "#5e4b73",
    skyTop: "#a888b0",
    skyGround: "#362b3d",
    skyIntensity: 0.74,
    sunColor: "#f2a494",
    sunIntensity: 0.55,
    sunPos: [12, 10, 6],
    lampIntensity: 28,
    lantern: "#ffdf7a",
  },
  {
    ...DIA,
    p: 0.28,
    daylight: 0.68,
    background: "#f2bfa0",
    skyTop: "#ffdec4",
    skyGround: "#665848",
    skyIntensity: 0.9,
    sunColor: "#ffd099",
    sunIntensity: 1.38,
    sunPos: [11, 13, 6],
    lampIntensity: 6,
    lantern: "#ebd7aa",
  },
  { ...DIA, p: 0.35 },
  { ...DIA, p: 0.65, sunPos: [-4, 16, 7] },
  {
    ...DIA,
    p: 0.72,
    daylight: 0.72,
    background: "#f0a975",
    skyTop: "#ffd099",
    skyGround: "#664d3b",
    skyIntensity: 0.92,
    sunColor: "#ffb86b",
    sunIntensity: 1.45,
    sunPos: [-8, 13, 6],
    lampIntensity: 10,
    lantern: "#f2d896",
  },
  {
    ...DIA,
    p: 0.78,
    daylight: 0.35,
    background: "#c96862",
    skyTop: "#e88a78",
    skyGround: "#3b2434",
    skyIntensity: 0.76,
    sunColor: "#ff7e52",
    sunIntensity: 0.72,
    sunPos: [-11, 10, 6],
    lampIntensity: 30,
    lantern: "#ffdf7a",
  },
  { ...CREPUSCULO, p: 0.815 },
  { ...CREPUSCULO, p: 0.815, sunPos: [11, 15, -7] },
  { ...NOITE, p: 0.85, sunPos: [11, 15, -7] },
  { ...NOITE, p: 1 },
];

function paraLook(spec: Spec): Look {
  return {
    p: spec.p,
    daylight: spec.daylight,
    background: new THREE.Color(spec.background),
    skyTop: new THREE.Color(spec.skyTop),
    skyGround: new THREE.Color(spec.skyGround),
    skyIntensity: spec.skyIntensity,
    sunColor: new THREE.Color(spec.sunColor),
    sunIntensity: spec.sunIntensity,
    sunPos: new THREE.Vector3(...spec.sunPos),
    lampIntensity: spec.lampIntensity,
    lantern: new THREE.Color(spec.lantern),
  };
}

const LOOKS = CICLO.map(paraLook);

/**
 * O aspecto numa fracção do dia, entre 0 e 1.
 *
 * `0` é meia-noite, `0.35` a `0.65` é pleno dia. Fora de [0,1] enrola, para
 * quem chamar com um tempo que cresce sem fim não ter de fazer a conta.
 */
export function lookAt(p: number): Look {
  const t = ((p % 1) + 1) % 1;

  let a = LOOKS[0];
  let b = LOOKS[LOOKS.length - 1];
  for (let i = 0; i < LOOKS.length - 1; i++) {
    if (t >= LOOKS[i].p && t <= LOOKS[i + 1].p) {
      a = LOOKS[i];
      b = LOOKS[i + 1];
      break;
    }
  }

  const vao = b.p - a.p;
  // Dois instantes na mesma fracção: é o salto da lua para o sol, e aí não há
  // nada a interpolar — fica-se com o segundo.
  const k = vao <= 0 ? 1 : (t - a.p) / vao;

  return {
    p: t,
    daylight: a.daylight + (b.daylight - a.daylight) * k,
    background: a.background.clone().lerp(b.background, k),
    skyTop: a.skyTop.clone().lerp(b.skyTop, k),
    skyGround: a.skyGround.clone().lerp(b.skyGround, k),
    skyIntensity: a.skyIntensity + (b.skyIntensity - a.skyIntensity) * k,
    sunColor: a.sunColor.clone().lerp(b.sunColor, k),
    sunIntensity: a.sunIntensity + (b.sunIntensity - a.sunIntensity) * k,
    sunPos: a.sunPos.clone().lerp(b.sunPos, k),
    lampIntensity: a.lampIntensity + (b.lampIntensity - a.lampIntensity) * k,
    lantern: a.lantern.clone().lerp(b.lantern, k),
  };
}

/** Quanto tempo real dura um dia inteiro do lobby, em segundos. */
export const DAY_SECONDS = 24 * 60;
