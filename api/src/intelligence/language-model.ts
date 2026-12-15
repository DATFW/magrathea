/**
 * A fronteira do modelo (ADR-007).
 *
 * Um módulo de domínio nunca importa um SDK de fornecedor — fala com isto.
 * Duas operações, e não três: cada operação acrescentada é uma amarra ao
 * fornecedor que a inspirou (streaming, chamada de funções, uma forma de
 * mensagem com imagens). As duas que existem são as que todos têm.
 */

/**
 * Dimensão dos vetores. É a mesma do tipo da coluna `vector(768)`.
 *
 * Está aqui e não só no schema porque a verificação tem de acontecer **antes**
 * do insert: o erro da coluna é criptográfico e chega tarde.
 */
export const EMBEDDING_DIMENSIONS = 768;

export interface Prompt {
  system?: string;
  user: string;
}

export interface CompleteOptions {
  temperature?: number;
  maxTokens?: number;
}

export interface Embedding {
  vectors: number[][];
  /** Que modelo gerou estes vetores. Vai para a coluna `chunks.model`. */
  model: string;
}

export interface LanguageModel {
  complete(prompt: Prompt, options?: CompleteOptions): Promise<string>;
  embed(texts: string[]): Promise<Embedding>;
}

/**
 * Verifica a forma de um resultado de `embed` antes de alguém o emparelhar.
 *
 * É aqui que uma memória inteira pode ficar errada sem ninguém ver. O consumidor
 * ingénuo faz `texts.map((text, i) => ({ text, vector: vectors[i] }))`:
 *
 * - Com **menos** vetores que textos, os últimos pedaços emparelham com
 *   `undefined` e o insert falha. Ruidoso, recuperável.
 * - Com os vetores **noutra ordem**, cada pedaço fica com o vetor de outro.
 *   Nada falha. A busca continua a devolver resultados, ordenados com
 *   confiança, e permanentemente errados — e os embeddings são imutáveis, por
 *   isso o dano sobrevive à entrega que o causou.
 *
 * A contagem e a dimensão verificam-se. A ordem não, e é por isso que o
 * adaptador do Ollama pede um texto por pedido: a ordem deixa de ser algo em
 * que se confia e passa a ser estrutural.
 */
export function assertEmbedding(
  result: Embedding,
  expected: number
): Embedding {
  if (result.vectors.length !== expected) {
    throw new Error(
      `embedding count mismatch: expected ${expected} vectors, received ${result.vectors.length}`
    );
  }

  if (!result.model) {
    throw new Error("embedding result has no model: it cannot be stored");
  }

  for (const [index, vector] of result.vectors.entries()) {
    if (vector.length !== EMBEDDING_DIMENSIONS) {
      throw new Error(
        `embedding dimension mismatch at ${index}: expected ${EMBEDDING_DIMENSIONS}, received ${vector.length}`
      );
    }
    for (const component of vector) {
      if (typeof component !== "number" || !Number.isFinite(component)) {
        throw new Error(
          `embedding at ${index} contains a non-finite component`
        );
      }
    }
  }

  return result;
}
