/**
 * Composição de caminhos num grafo de relações.
 *
 * A divisão de trabalho com a base de dados é deliberada: a travessia
 * recursiva no Postgres responde **o que é alcançável** a partir de uma raiz,
 * numa ida só; este módulo responde **que caminhos são esses**, quanto valem,
 * e qual deles fecha sobre si mesmo.
 *
 * Fazer a alcançabilidade aqui seriam N+1 consultas por nível. Fazer a
 * composição em SQL seria impossível de testar sem Docker — e a regra do ciclo
 * é justamente a que tem de ser demonstrável. Daí o motor ser puro: não
 * importa nada de `api/` nem de `client/`, e os seus testes correm no `pnpm
 * test`.
 */

/** Tecto de profundidade do contrato. Mais do que isto não é uma cadeia, é uma lista. */
export const MAX_CHAIN_DEPTH = 5;

/**
 * Tecto de cadeias devolvidas.
 *
 * A ramificação é multiplicativa: dez arestas de saída por nó dão cem mil
 * cadeias à profundidade cinco. O tecto é aplicado **durante** a travessia, não
 * depois de ordenar — ordenar exigiria construir tudo primeiro, que é
 * exactamente o que o tecto existe para evitar. A consequência está escrita
 * para não ser descoberta: um resultado truncado traz as primeiras 200 cadeias
 * encontradas, que não são necessariamente as 200 mais fortes.
 */
export const MAX_CHAINS = 200;

export interface GraphEdge {
  id: string;
  sourceId: string;
  targetId: string;
  kind: string;
  weight: number;
}

export interface ChainStep {
  relationId: string;
  kind: string;
  weight: number;
  /** A entidade alcançada por este passo. */
  entityId: string;
}

export type ChainStop = "end" | "depth" | "cycle";

export interface Chain {
  steps: ChainStep[];
  /** Produto dos pesos do caminho. */
  strength: number;
  stoppedBy: ChainStop;
  /** A entidade a que o ciclo voltaria; `null` fora do caso `cycle`. */
  loopsTo: string | null;
}

export interface ChainResult {
  chains: Chain[];
  truncated: boolean;
}

/**
 * Ordena as arestas por `(kind, targetId, id)`.
 *
 * Sem isto a saída herdaria a ordem das linhas que o Postgres devolveu, que
 * não é garantida. Um resultado que muda sem que nada tenha mudado é o tipo de
 * defeito que se confunde com um defeito de dados.
 */
function byStableOrder(a: GraphEdge, b: GraphEdge): number {
  if (a.kind !== b.kind) return a.kind < b.kind ? -1 : 1;
  if (a.targetId !== b.targetId) return a.targetId < b.targetId ? -1 : 1;
  if (a.id !== b.id) return a.id < b.id ? -1 : 1;
  return 0;
}

function adjacencyOf(edges: GraphEdge[]): Map<string, GraphEdge[]> {
  const map = new Map<string, GraphEdge[]>();
  for (const edge of edges) {
    const list = map.get(edge.sourceId);
    if (list) list.push(edge);
    else map.set(edge.sourceId, [edge]);
  }
  // `forEach` e não `for…of` sobre `values()`: o `shared/` também é compilado
  // pelo tsconfig do cliente, que tem um alvo mais baixo e não itera um
  // MapIterator. O motor corre nos dois lados — é essa a razão de existir.
  map.forEach(list => list.sort(byStableOrder));
  return map;
}

function strengthOf(steps: ChainStep[]): number {
  return steps.reduce((product, step) => product * step.weight, 1);
}

/**
 * Constrói os caminhos máximos que saem de `rootId`.
 *
 * Só caminhos máximos: um prefixo não é uma resposta a «levou a quê?». Uma
 * raiz sem arestas de saída dá zero cadeias, não uma cadeia vazia.
 */
export function buildChains(
  edges: GraphEdge[],
  rootId: string,
  maxDepth: number
): ChainResult {
  if (
    !Number.isInteger(maxDepth) ||
    maxDepth < 1 ||
    maxDepth > MAX_CHAIN_DEPTH
  ) {
    // Rebenta em vez de corrigir. Um limite silenciosamente ajustado é um
    // resultado que responde a uma pergunta que ninguém fez.
    throw new RangeError(
      `maxDepth must be an integer between 1 and ${MAX_CHAIN_DEPTH}, received ${maxDepth}`
    );
  }

  const adjacency = adjacencyOf(edges);
  const chains: Chain[] = [];
  let truncated = false;

  function emit(
    steps: ChainStep[],
    stoppedBy: ChainStop,
    loopsTo: string | null
  ): void {
    if (steps.length === 0) return;
    chains.push({
      steps: [...steps],
      strength: strengthOf(steps),
      stoppedBy,
      loopsTo,
    });
    if (chains.length >= MAX_CHAINS) truncated = true;
  }

  function walk(nodeId: string, steps: ChainStep[], onPath: Set<string>): void {
    if (truncated) return;

    const next = adjacency.get(nodeId) ?? [];

    // Fim de linha. Verificado antes do limite de profundidade de propósito:
    // dizer «depth» num nó que não tem para onde ir mandaria o leitor procurar
    // o que não existe.
    if (next.length === 0) {
      emit(steps, "end", null);
      return;
    }

    if (steps.length >= maxDepth) {
      emit(steps, "depth", null);
      return;
    }

    const forward = next.filter(edge => !onPath.has(edge.targetId));

    // Todas as saídas voltam para trás: o caminho acaba aqui, e o ciclo é a
    // razão. Quando só *algumas* voltam, a travessia segue pelas outras e não
    // gera cadeia de ciclo nenhuma — um regresso não é um destino, e vê-se em
    // /relations.
    if (forward.length === 0) {
      emit(steps, "cycle", next[0].targetId);
      return;
    }

    for (const edge of forward) {
      if (truncated) return;
      steps.push({
        relationId: edge.id,
        kind: edge.kind,
        weight: edge.weight,
        entityId: edge.targetId,
      });
      onPath.add(edge.targetId);

      walk(edge.targetId, steps, onPath);

      onPath.delete(edge.targetId);
      steps.pop();
    }
  }

  walk(rootId, [], new Set([rootId]));

  return { chains: rankChains(chains), truncated };
}

/**
 * Ordena por força, depois pelo caminho mais curto, depois pelos ids.
 *
 * A força manda e o comprimento não: uma intuição de 0,2 a cinco saltos não
 * deve ler-se como prova só por ser longa. O terceiro critério existe para a
 * saída ser total — dois empates sem desempate dariam ordens diferentes em
 * máquinas diferentes.
 */
export function rankChains(chains: Chain[]): Chain[] {
  return [...chains].sort((a, b) => {
    if (a.strength !== b.strength) return b.strength - a.strength;
    if (a.steps.length !== b.steps.length)
      return a.steps.length - b.steps.length;
    const left = a.steps.map(step => step.relationId).join(">");
    const right = b.steps.map(step => step.relationId).join(">");
    return left < right ? -1 : left > right ? 1 : 0;
  });
}
