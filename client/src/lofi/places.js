// Lugares: as partes de uma cena que dizem o nome no ecrã quando se entra nelas, como nos jogos
// antigos vistos de cima. Não há three.js aqui, por isso os testes leem o mesmo plano que o jogo.
//
// Para acrescentar um lugar:
// - Uma cena nova (src/lofi/scenes.js) não precisa de nada aqui: uma cena sem lista é um lugar só,
//   com o nome da cena (o Lago).
// - Uma parte de uma cena: uma linha na lista dela, com uma caixa nas coordenadas dessa cena
//   (unidades do mundo, o z cresce para sul). Um lado deixado de fora fica aberto, por isso
//   { z0: 60 } é tudo o que está a sul de 60. Ganha o primeiro lugar cuja caixa nos contém: o lugar
//   pequeno vem antes do grande à volta dele. O último lugar não tem caixa: é o resto da cena.
// - Um id é único no jogo todo (um lugar mostrado há menos de um minuto fica calado, pelo id).
//
// ## Porque é que a vila não tem partes
//
// Tinha, e eram da referência: a *Main Street*, *The Pond* e o *Lofi Park*, três caixas medidas na
// cidade FBX dela. A nossa vila é outro modelo, e as caixas ficaram a apontar para sítio nenhum: o
// parque começava a sul de z = 60, onde a nossa vila já acabou, e a lagoa a partir de z = 21 — medido
// no mundo a correr, estive em (22, 23) e o cartão dir-me-ia que estava numa lagoa que não existe,
// de pé na relva entre duas casas.
//
// Traduzir os nomes tapava o letreiro inglês e deixava a mentira lá dentro. As partes da nossa vila
// são os edifícios — o banco, o mercado, o cartório, a casa, a torre — e esses já se anunciam
// sozinhos: o `modules/lobby/lugares.ts` mede-os no modelo e o mundo põe o aviso do E por cima de
// cada um. Repetir isso aqui era dizer a mesma coisa duas vezes a partir de dois sítios diferentes,
// e um deles iria ficar para trás. Por isso a vila é um lugar só, e chama-se *A Vila*.

import { SCENES, isScene } from "./scenes.js";

/** @type {Record<string, { id: string, name: string, box?: { x0?: number, x1?: number, z0?: number, z1?: number } }[]>} */
export const PLACES = {};

const inBox = (b, x, z) => !b || ((b.x0 ?? -Infinity) <= x && x < (b.x1 ?? Infinity) && (b.z0 ?? -Infinity) <= z && z < (b.z1 ?? Infinity));

/** The first place of a list whose box holds (x, z), or null. */
export const pickPlace = (list, x, z) => list.find((p) => inBox(p.box, x, z)) || null;

/**
 * The place at (x, z) in a scene.
 * @returns {{ id: string, name: string, scene: string } | null} scene: the scene's own name, shown under a part of it
 */
export function placeAt(scene, x, z) {
  if (!isScene(scene) || !Number.isFinite(x) || !Number.isFinite(z)) return null;
  const list = Object.hasOwn(PLACES, scene) ? PLACES[scene] : null;
  if (!list) return { id: scene, name: SCENES[scene].name, scene: "" }; // the whole scene is one place
  const p = pickPlace(list, x, z);
  return p && { id: p.id, name: p.name, scene: SCENES[scene].name };
}
