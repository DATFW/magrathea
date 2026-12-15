import type { Vec2 } from "./world.js";

/**
 * Pontos de interacção do lobby.
 *
 * É a peça de que depende tudo o que o lobby **faz**: sem ela o espaço é só um
 * sítio onde se anda. Aritmética, e portanto fora da cena e com testes.
 */

export interface Hotspot {
  id: string;
  /** O que aparece no aviso: «Livro-razão». */
  label: string;
  x: number;
  z: number;
  radius: number;
}

/**
 * O lugar mais próximo dentro do seu alcance, ou `null`.
 *
 * Três decisões que não são óbvias:
 *
 * **A fronteira pertence ao lugar.** Um passo que pára exactamente na linha do
 * raio abre o aviso; com `<` em vez de `<=`, o aviso pisca junto à borda e
 * quem está a jogar não percebe porquê.
 *
 * **A proximidade é a distância, não a sobra de raio.** Um lugar enorme cuja
 * borda calha ao lado não deve ganhar a um lugar pequeno em que se está
 * praticamente em cima.
 *
 * **O desempate é pelo id.** Dois lugares à mesma distância trocariam de aviso
 * a cada frame conforme a ordem da lista.
 */
export function nearestHotspot(
  body: Vec2,
  hotspots: Hotspot[]
): Hotspot | null {
  if (!Number.isFinite(body.x) || !Number.isFinite(body.z)) return null;

  let best: Hotspot | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;

  for (const hotspot of hotspots) {
    const distance = Math.hypot(hotspot.x - body.x, hotspot.z - body.z);
    if (distance > hotspot.radius) continue;

    if (
      distance < bestDistance ||
      (distance === bestDistance && best !== null && hotspot.id < best.id)
    ) {
      best = hotspot;
      bestDistance = distance;
    }
  }

  return best;
}
