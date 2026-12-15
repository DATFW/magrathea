import type { Recado, Urgencia } from "./recado.js";

/**
 * A vigia — fase S5 de `docs/atlas/sombra.md`.
 *
 * > **Monitoriza: verifica sozinha e só interrompe quando algo mudou de
 * > estado.**
 *
 * Sem isto a sombra interrompe sempre que a página carrega, e com a mesma
 * notícia. É o caminho curto para ser ignorada: no dia em que ela tiver algo
 * novo e importante para dizer, já ninguém lê os balões dela.
 *
 * O que ela guarda é a **assinatura** de cada recado — os números que ele
 * cita. Guardar o texto parecia equivalente e não é: o texto muda quando eu
 * mexo numa frase de molde, e isso faria a sombra interromper toda a gente
 * por causa de um commit meu. Os números só mudam quando o plano muda, que é
 * exactamente a definição de «mudou de estado».
 */

/** O que foi visto, por id de recado. */
export type Visto = Record<string, number[]>;

/** A partir de que urgência é que vale interromper alguém. */
export const INTERROMPE_A_PARTIR_DE: Urgencia = 2;

/** Os números que o recado cita, pela ordem em que os cita. */
export const assinaturaDe = (recado: Recado): number[] =>
  recado.factos.map(f => f.value);

function igual(a: readonly number[], b: readonly number[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    // Meio cêntimo: dois saldos a essa distância são o mesmo saldo, e acordar
    // alguém por um arredondamento é pior do que não acordar.
    if (Math.abs(a[i] - b[i]) > 0.005) return false;
  }
  return true;
}

/** Mudou de estado desde a última vez que ela interrompeu por causa dele? */
export function mudou(recado: Recado, visto: Visto): boolean {
  const antes = visto[recado.id];
  return !antes || !igual(antes, assinaturaDe(recado));
}

export interface Vigilancia {
  /** O que vale interromper agora, do mais urgente para o menos. */
  interromper: Recado[];
  /** O registo a guardar depois de ela falar. */
  visto: Visto;
}

/**
 * O que mudou e é grave o bastante para interromper.
 *
 * O registo devolvido cobre **todos** os recados graves, e não só os que
 * mudaram: um que esteja na mesma continua a valer como visto, e um que tenha
 * desaparecido sai do registo — se o buraco de Janeiro voltar depois de ter
 * sido tapado, é notícia outra vez, e é.
 */
export function vigiar(
  recados: Recado[],
  visto: Visto,
  limiar: Urgencia = INTERROMPE_A_PARTIR_DE
): Vigilancia {
  const graves = recados.filter(r => r.urgencia >= limiar);
  const novo: Visto = {};
  for (const recado of graves) novo[recado.id] = assinaturaDe(recado);

  return {
    interromper: graves.filter(r => mudou(r, visto)),
    visto: novo,
  };
}
