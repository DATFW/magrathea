import {
  assertEmbedding,
  EMBEDDING_DIMENSIONS,
  type Embedding,
  type LanguageModel,
} from "../../src/intelligence/language-model.js";

/**
 * Modelo determinístico para os testes de integração.
 *
 * Não é um mock que devolve zeros: a busca tem de ordenar, e vetores iguais não
 * ordenam. Este constrói o vetor a partir das palavras do texto, por isso dois
 * textos que partilham palavras ficam próximos e textos sem nada em comum ficam
 * longe — é a propriedade que a busca precisa, e a única que estes testes
 * afirmam sobre embeddings.
 *
 * O modelo real é exercido em `language-model.spec.ts`, com `fetch` injetado.
 */
function hashWord(word: string): number {
  let hash = 2166136261;
  for (let i = 0; i < word.length; i++) {
    hash ^= word.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

/** Saco de palavras projetado em 768 dimensões, normalizado. */
export function fakeVector(text: string): number[] {
  const vector = new Array<number>(EMBEDDING_DIMENSIONS).fill(0);

  for (const word of text.toLowerCase().split(/\W+/)) {
    if (word.length === 0) continue;
    vector[hashWord(word) % EMBEDDING_DIMENSIONS] += 1;
  }

  const norm = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));
  // Um texto sem palavra nenhuma daria norma zero e vetores NaN; o chunker
  // nunca produz um pedaço vazio, mas a guarda é de uma linha.
  if (norm === 0) vector[0] = 1;

  return norm === 0 ? vector : vector.map(value => value / norm);
}

export interface FakeModelOptions {
  name?: string;
  /** Quebra deliberada da contagem, para o cenário MM-06. */
  dropVectors?: number;
}

export function fakeModel(options: FakeModelOptions = {}): LanguageModel {
  const name = options.name ?? "fake-embed";

  return {
    async embed(texts: string[]): Promise<Embedding> {
      const vectors = texts.map(fakeVector);
      if (options.dropVectors) vectors.splice(0, options.dropVectors);

      // Passa pela mesma guarda que o adaptador real usa: é assim que o teste
      // da contagem errada exercita o caminho de produção e não um atalho.
      return assertEmbedding({ vectors, model: name }, texts.length);
    },

    async complete(): Promise<string> {
      throw new Error("the fake model does not complete");
    },
  };
}
