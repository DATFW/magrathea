import type { Chain, ChainStep } from "../graph/chains.js";

/**
 * Combinação de similaridade e grafo.
 *
 * É a resposta à pergunta para que o sistema inteiro foi construído — «o livro
 * que li em março levou a quê?» — e a única decisão que juntar as duas metades
 * obriga a tomar: **quanto vale um salto por uma relação contra um ponto de
 * cosseno**.
 *
 * ```
 * score = similaridade × força × HOP_DECAY^saltos
 * ```
 *
 * Puro de propósito: a base de dados faz a recuperação e a alcançabilidade,
 * este módulo faz a aritmética. A aritmética é a parte que tem de ser
 * demonstrável, e é demonstrável sem Docker.
 */

/**
 * Custo de um salto. De todos, incluindo o primeiro.
 *
 * Existe porque a **força não cai com a distância**: uma cadeia de cinco
 * arestas de peso 1 tem força 1, igual a uma cadeia de uma aresta. Sem
 * decaimento, algo a cinco relações ficava empatado com algo ligado
 * directamente, só porque ninguém baixou um peso. Peso é confiança numa
 * ligação; decaimento é a distância custar alguma coisa. São grandezas
 * diferentes e são precisas as duas.
 *
 * 0,7 é uma calibração, e diz-se como tal: **um salto custa mais ou menos a
 * diferença entre um match forte e um medíocre.** Um match perfeito a dois
 * saltos vale 0,49, logo abaixo de um match directo de 0,5; aos três saltos,
 * 0,34, claramente abaixo. O grafo estende o alcance sem deixar o que está
 * longe abafar o que a pergunta de facto encontrou.
 */
export const HOP_DECAY = 0.7;

export interface RecallSeed {
  chunkId: string;
  /** Quão bem o pedaço respondeu à pergunta, em [0, 1]. */
  similarity: number;
  /** A entidade de que o documento fala, quando existe. */
  entityId: string | null;
}

export interface EntityChains {
  entityId: string;
  chains: Chain[];
}

export interface ReachedVia {
  seedChunkId: string;
  seedEntityId: string;
  similarity: number;
  strength: number;
  /** Os passos até aqui — o caminho, e não a cadeia inteira. */
  steps: ChainStep[];
}

export interface Reached {
  entityId: string;
  score: number;
  hops: number;
  via: ReachedVia;
}

export interface RankRecallOptions {
  limit?: number;
  decay?: number;
}

function isBetter(candidate: Reached, current: Reached): boolean {
  if (candidate.score !== current.score) return candidate.score > current.score;
  if (candidate.hops !== current.hops) return candidate.hops < current.hops;
  return candidate.via.seedEntityId < current.via.seedEntityId;
}

/**
 * Ordena o que a pergunta alcançou através do grafo.
 *
 * Uma entidade alcançada por vários caminhos fica com o **melhor**, nunca com a
 * soma. Somar premiava o que está densamente ligado independentemente da
 * relevância — é assim que um nó central acaba no topo de todos os resultados,
 * com um sintoma que se lê como um defeito de origem incerta. Somar também é
 * ilimitado, o que quebra a comparabilidade com uma similaridade.
 *
 * O melhor caminho é guardado em `via`, para todo o resultado conseguir
 * explicar porque está ali.
 */
export function rankRecall(
  seeds: RecallSeed[],
  chains: EntityChains[],
  options: RankRecallOptions = {}
): Reached[] {
  const decay = options.decay ?? HOP_DECAY;

  if (!Number.isFinite(decay) || decay <= 0 || decay > 1) {
    // Acima de 1 a distância passaria a premiar; a zero ou abaixo, anulava
    // tudo o que não fosse directo.
    throw new RangeError(`decay must be within (0, 1], received ${decay}`);
  }

  const chainsByEntity = new Map<string, Chain[]>();
  for (const entry of chains) {
    const existing = chainsByEntity.get(entry.entityId);
    if (existing) existing.push(...entry.chains);
    else chainsByEntity.set(entry.entityId, [...entry.chains]);
  }

  const best = new Map<string, Reached>();

  // Ordenadas para a saída não depender da ordem da entrada: duas chamadas com
  // os mesmos dados têm de dar o mesmo, incluindo os desempates.
  const ordered = [...seeds].sort((a, b) => {
    if (a.similarity !== b.similarity) return b.similarity - a.similarity;
    return a.chunkId < b.chunkId ? -1 : a.chunkId > b.chunkId ? 1 : 0;
  });

  for (const seed of ordered) {
    if (!seed.entityId) continue;
    const seedChains = chainsByEntity.get(seed.entityId);
    if (!seedChains) continue;

    for (const chain of seedChains) {
      const walked: ChainStep[] = [];
      let strength = 1;

      for (const step of chain.steps) {
        walked.push(step);
        strength *= step.weight;

        // A própria semente nunca é um resultado: a nota sobre o livro é o que
        // deu match, e devolver o livro como descoberta é circular. Ele aparece
        // em `matches`, que é onde pertence.
        if (step.entityId === seed.entityId) continue;

        const hops = walked.length;
        const candidate: Reached = {
          entityId: step.entityId,
          score: seed.similarity * strength * decay ** hops,
          hops,
          via: {
            seedChunkId: seed.chunkId,
            seedEntityId: seed.entityId,
            similarity: seed.similarity,
            strength,
            steps: [...walked],
          },
        };

        const current = best.get(step.entityId);
        if (!current || isBetter(candidate, current)) {
          best.set(step.entityId, candidate);
        }
      }
    }
  }

  // `Array.from` e não spread: o `shared/` também é compilado pelo tsconfig do
  // cliente, cujo alvo não itera um MapIterator.
  const ranked = Array.from(best.values()).sort((a, b) => {
    if (a.score !== b.score) return b.score - a.score;
    if (a.hops !== b.hops) return a.hops - b.hops;
    return a.entityId < b.entityId ? -1 : a.entityId > b.entityId ? 1 : 0;
  });

  // O limite depois de ordenar: antes, devolvia os primeiros que calhassem.
  return options.limit === undefined ? ranked : ranked.slice(0, options.limit);
}
