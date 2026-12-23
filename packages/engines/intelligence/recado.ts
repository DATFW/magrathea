import type { Fact } from "./explain.js";

/**
 * Um recado da sombra: uma frase, os números que ela pode citar, e onde se
 * confirma o que ela disse.
 *
 * Vive na camada de inteligência e não no dinheiro porque o dinheiro é só o
 * primeiro domínio de que ela fala. Os livros são o segundo e a agenda será o
 * terceiro, e os três têm de caber na mesma regra:
 *
 * > **A sombra nunca diz nada que não possa citar.**
 *
 * Quem produz recados — `shared/finance/sombra.ts`, a torre, o que vier —
 * monta-os aqui e passa-os pelo `verifyAnswer` antes de os entregar.
 */

/**
 * Quanto é que o recado interrompe.
 *
 * Três é o que vale acordar alguém; zero é o que ela diz quando lhe perguntam
 * e mais nada. A sombra cala-se muito de propósito — um companheiro que fala a
 * toda a hora ensina a ser ignorado.
 */
export type Urgencia = 0 | 1 | 2 | 3;

export interface Recado {
  id: string;
  /** A frase, já com os números lá dentro. */
  texto: string;
  /** Onde é que a pessoa confirma isto, dito como um lugar da vila. */
  fonte: string;
  /** Os números que a frase pode citar. */
  factos: Fact[];
  urgencia: Urgencia;
}

/**
 * O recado a dizer agora, dado o que já foi dito.
 *
 * O mais urgente que ainda não saiu. Quando já saíram todos, recomeça — e
 * recomeça pelo mais urgente, que é o comportamento certo: se o plano ainda
 * tem um buraco, voltar a falar dele é mais útil do que arranjar assunto novo.
 */
export function proximoRecado(
  recados: Recado[],
  jaDitos: readonly string[]
): Recado | null {
  if (!recados.length) return null;
  return recados.find(r => !jaDitos.includes(r.id)) ?? recados[0];
}

/** Do mais urgente para o menos, sem mexer no que recebeu. */
export const porUrgencia = (recados: Recado[]): Recado[] =>
  [...recados].sort((a, b) => b.urgencia - a.urgencia);

export const euros = (id: string, label: string, value: number): Fact => ({
  id,
  label,
  value,
  unit: "EUR",
});

export const conta = (id: string, label: string, value: number): Fact => ({
  id,
  label,
  value,
  unit: "count",
});
