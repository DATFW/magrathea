import type { BrLoanOffer } from "./brLoan.js";
import { runCashflow } from "./engine.js";
import { evaluateHouse } from "./housing.js";
import {
  actualsAsOverrides,
  applyStrategies,
  mergeOverrides,
  STRATEGIES,
} from "./strategies.js";
import type {
  Assumptions,
  CashflowResult,
  MonthRow,
  Overrides,
} from "./types.js";

/**
 * Cenários como árvore de decisões.
 *
 * O plano não é um número: é o resultado de uma sequência de escolhas, cada uma
 * tomada sem saber as seguintes. Guardar os cenários como árvore — e não como
 * uma lista de alternativas soltas — é o que permite responder à pergunta que
 * interessa: *quanto custou esta decisão, comparada com a que não tomei?*
 *
 * Um nó herda tudo do pai e acrescenta uma decisão. É por isso que o fold vai
 * sempre da raiz até ao nó: o estado de um ramo é o caminho, não o nó.
 */

/** O que uma decisão muda no plano. */
export interface ScenarioDecision {
  /** Alavancas de `STRATEGIES` ligadas por esta decisão. */
  strategies?: string[];
  /** Alterações diretas de pressupostos (ex.: o aluguel do piso encontrado). */
  patch?: Partial<Assumptions>;
  /** Lançamentos pontuais próprios desta decisão. */
  overrides?: Overrides;
}

export interface ScenarioNode {
  id: string;
  /** `null` apenas na raiz. */
  parentId: string | null;
  label: string;
  /** A pergunta a que este ramo responde. Aparece na aresta. */
  question?: string;
  decision: ScenarioDecision;
}

export type ScenarioTree = ScenarioNode[];

/**
 * Métricas de comparação. O critério é só financeiro — não há aqui nenhuma
 * ponderação de conforto, e é deliberado.
 */
export interface ScenarioMetrics {
  /** O ponto mais apertado do ramo. */
  lowestBalance: number;
  lowestBalanceLabel: string;
  /** Quantos meses ficam com saldo negativo. Zero = o ramo fecha sozinho. */
  monthsNegative: number;
  finalBalance: number;
  finalNetWorth: number;
  /** Mês em que junta a entrada da casa de referência; `null` se nunca. */
  houseMonthLabel: string | null;
  /** Diferença de património contra o pai; `null` na raiz. */
  netWorthVsParent: number | null;
  /** Diferença de saldo mínimo contra o pai; `null` na raiz. */
  lowestVsParent: number | null;
}

export interface ScenarioOutcome {
  node: ScenarioNode;
  /** 0 na raiz. */
  depth: number;
  /** Ids da raiz até este nó, inclusive. */
  path: string[];
  /** Rótulos das decisões do caminho, sem a raiz. */
  decisions: string[];
  assumptions: Assumptions;
  overrides: Overrides;
  cashflow: CashflowResult;
  metrics: ScenarioMetrics;
  /** Sem meses negativos: o ramo não precisa de financiamento externo. */
  feasible: boolean;
  /**
   * Decisões que o saldo real apagou. Vazio no caso normal.
   *
   * Enquanto não estiver vazio, as métricas deste ramo não são comparáveis com
   * as dos outros — ver `swallowedByActuals`.
   */
  swallowed: SwallowedDecision[];
  /** Simulável: nenhuma decisão caiu num mês já fechado. */
  simulable: boolean;
}

/** Uma decisão que caiu num mês cujo saldo está fixado pelo extrato. */
export interface SwallowedDecision {
  month: number;
  label: string;
  /** O fluxo que o saldo fixado apagou. Negativo é uma saída que não saiu. */
  amount: number;
}

export interface FoldOptions {
  /** Saldos reais do extrato. Omitido, usa os de hoje. */
  balances?: Record<number, number>;
  /**
   * A proposta de empréstimo em moeda estrangeira. Omitida, usa a da semente.
   *
   * Está aqui porque a alavanca `br-loan` calcula a partir dela, e um cenário
   * congelado que herde a proposta da semente deixa de estar congelado: muda a
   * semente e o cenário muda com ela, sem nada no cálculo estar errado.
   */
  brOffer?: BrLoanOffer;
  /** Preço da casa usado na janela de compra. */
  housePrice?: number;
  /**
   * Alavancas ligadas **fora** da árvore, que valem em todos os ramos.
   *
   * Existe porque uma estratégia pode agir de duas maneiras — mudando
   * pressupostos (`patch`) ou lançando movimentos (`entries`) — e quem só lhe
   * passa os pressupostos já alterados perde metade delas em silêncio. Foi o
   * que aconteceu quando as alavancas passaram a ser estado partilhado: o
   * livro-razão reagia a elas e os cenários não, porque recebiam os
   * pressupostos e não os lançamentos.
   *
   * `buildSurface` já tinha esta opção. Isto é pô-la onde faltava.
   */
  strategies?: string[];
}

const DEFAULT_HOUSE_PRICE = 220_000;

/** Caminho da raiz até ao nó, pela ordem em que as decisões foram tomadas. */
export function pathTo(tree: ScenarioTree, nodeId: string): ScenarioNode[] {
  const byId = new Map(tree.map(node => [node.id, node]));
  const chain: ScenarioNode[] = [];
  let current = byId.get(nodeId);

  // Limite igual ao tamanho da árvore: uma referência circular pararia aqui em
  // vez de pendurar a interface.
  while (current && chain.length <= tree.length) {
    chain.unshift(current);
    current = current.parentId ? byId.get(current.parentId) : undefined;
  }

  return chain;
}

/**
 * Acumula as decisões do caminho num único par (pressupostos, ajustes).
 *
 * As alavancas são aplicadas todas de uma vez no fim, e não nó a nó, porque
 * `applyStrategies` calcula os lançamentos de cada uma contra os pressupostos
 * finais de todas. Aplicá-las em cadeia daria parcelas calculadas sobre valores
 * intermédios que nunca existiram.
 */
function collapse(
  base: Assumptions,
  chain: ScenarioNode[],
  brOffer?: BrLoanOffer
): { assumptions: Assumptions; overrides: Overrides; strategies: string[] } {
  const strategies: string[] = [];
  let patches: Partial<Assumptions> = {};
  const ownOverrides: Overrides[] = [];

  for (const node of chain) {
    const { decision } = node;
    if (decision.strategies) strategies.push(...decision.strategies);
    if (decision.patch) patches = { ...patches, ...decision.patch };
    if (decision.overrides) ownOverrides.push(decision.overrides);
  }

  const applied = applyStrategies({ ...base, ...patches }, strategies, brOffer);

  return {
    // Os patches voltam a entrar por cima: uma decisão explícita ("o piso é de
    // €800") não deve ser desfeita por uma alavanca que mexa no mesmo campo.
    assumptions: { ...applied.assumptions, ...patches },
    overrides: mergeOverrides(applied.overrides, ...ownOverrides),
    strategies,
  };
}

function metricsFor(
  cashflow: CashflowResult,
  assumptions: Assumptions,
  housePrice: number,
  parent: ScenarioOutcome | undefined
): ScenarioMetrics {
  const reached: MonthRow | null = evaluateHouse(
    assumptions,
    cashflow.months,
    housePrice,
    cashflow.incomeAtRaiseYear
  ).reachedMonth;

  return {
    lowestBalance: cashflow.lowestBalance.balance,
    lowestBalanceLabel: cashflow.lowestBalance.label,
    monthsNegative: cashflow.months.filter(m => m.balance < 0).length,
    finalBalance: cashflow.finalBalance,
    finalNetWorth: cashflow.finalNetWorth,
    houseMonthLabel: reached?.label ?? null,
    netWorthVsParent: parent
      ? cashflow.finalNetWorth - parent.metrics.finalNetWorth
      : null,
    lowestVsParent: parent
      ? cashflow.lowestBalance.balance - parent.metrics.lowestBalance
      : null,
  };
}

/**
 * Corre a árvore inteira e devolve o resultado de cada nó.
 *
 * Vai por profundidade crescente para que o pai de cada nó já esteja calculado
 * quando se medem os deltas — é a única razão pela qual a ordem importa.
 */
export function foldScenarios(
  tree: ScenarioTree,
  base: Assumptions,
  options: FoldOptions = {}
): Map<string, ScenarioOutcome> {
  const housePrice = options.housePrice ?? DEFAULT_HOUSE_PRICE;
  const actuals = actualsAsOverrides(options.balances);
  const outcomes = new Map<string, ScenarioOutcome>();

  // As alavancas de fora da árvore entram antes de tudo: mudam os pressupostos
  // de partida e juntam os seus lançamentos ao chão de todos os ramos.
  const ligadas = applyStrategies(
    base,
    options.strategies ?? [],
    options.brOffer
  );
  const partida = ligadas.assumptions;
  const chao = mergeOverrides(actuals, ligadas.overrides);

  const sorted = [...tree].sort(
    (a, b) => pathTo(tree, a.id).length - pathTo(tree, b.id).length
  );

  // Referência de fluxo: o plano sem decisão nenhuma, com os mesmos saldos
  // reais. É contra isto que se mede o que um mês fechado apagou.
  const reference = runCashflow(partida, chao);

  for (const node of sorted) {
    const chain = pathTo(tree, node.id);
    const { assumptions, overrides } = collapse(
      partida,
      chain,
      options.brOffer
    );
    // Os saldos reais são factos: entram por baixo e qualquer ajuste do cenário
    // pode sobrepor-se a eles, nunca o contrário.
    const merged = mergeOverrides(chao, overrides);
    const cashflow = runCashflow(assumptions, merged);
    const parent = node.parentId ? outcomes.get(node.parentId) : undefined;
    const swallowed = swallowedByActuals(cashflow, reference);

    outcomes.set(node.id, {
      node,
      depth: chain.length - 1,
      path: chain.map(n => n.id),
      decisions: chain.slice(1).map(n => n.label),
      assumptions,
      overrides: merged,
      cashflow,
      metrics: metricsFor(cashflow, assumptions, housePrice, parent),
      feasible: cashflow.months.every(m => m.balance >= 0),
      swallowed,
      simulable: swallowed.length === 0,
    });
  }

  return outcomes;
}

/**
 * Deteta decisões que o saldo real do extrato apagou.
 *
 * `runCashflow` trata um `balance` de override como facto: substitui o saldo
 * calculado em vez de o somar. É o comportamento correto — um extrato não se
 * discute — mas tem uma consequência que não é óbvia: uma decisão que mexa
 * dinheiro num mês já reconciliado desaparece sem deixar rasto. O fluxo do mês
 * muda, o saldo não, e o ramo parece melhor do que é.
 *
 * Aconteceu de verdade neste plano: pôr os €8.000 a sair em novembro, que está
 * fixado em €4.300, fazia os €8.000 evaporarem-se e punha esse ramo no topo do
 * ranking. O número estava certo e a conclusão estava errada.
 *
 * A deteção compara o fluxo do mês com o do ramo de referência: se o fluxo
 * mudou num mês de saldo fixado, a diferença foi apagada.
 */
export function swallowedByActuals(
  cashflow: CashflowResult,
  reference: CashflowResult
): SwallowedDecision[] {
  const swallowed: SwallowedDecision[] = [];

  for (let index = 0; index < cashflow.months.length; index++) {
    const month = cashflow.months[index];
    if (!month.reconciled) continue;
    const baseline = reference.months[index];
    const delta = month.savings - baseline.savings;
    // Um cêntimo de diferença é ruído de arredondamento, não uma decisão.
    if (Math.abs(delta) < 1) continue;
    swallowed.push({ month: month.month, label: month.label, amount: delta });
  }

  return swallowed;
}

/** Nós sem filhos: os cenários completos, os únicos comparáveis entre si. */
export function leavesOf(tree: ScenarioTree): ScenarioNode[] {
  const parents = new Set(tree.map(node => node.parentId));
  return tree.filter(node => !parents.has(node.id));
}

/**
 * Ordena cenários pelo critério financeiro.
 *
 * Primeiro os viáveis, depois os que furam. Não é uma escala de desconforto: um
 * ramo com saldo negativo precisa de dinheiro emprestado que não está no
 * cenário, por isso o seu património final não é comparável com o de um ramo
 * que se sustenta. Entre viáveis, decide o património em Dez/2031; entre
 * inviáveis, quem fura menos. Ramos não simuláveis vão para o fim, porque não
 * são comparáveis com nada.
 */
export function rankScenarios(
  outcomes: ScenarioOutcome[]
): ScenarioOutcome[] {
  return [...outcomes].sort((a, b) => {
    // Um ramo não simulável sai do topo antes de qualquer outra comparação: as
    // suas métricas estão contaminadas por uma decisão que o extrato apagou.
    if (a.simulable !== b.simulable) return a.simulable ? -1 : 1;
    if (a.feasible !== b.feasible) return a.feasible ? -1 : 1;
    if (!a.feasible && !b.feasible) {
      if (a.metrics.monthsNegative !== b.metrics.monthsNegative) {
        return a.metrics.monthsNegative - b.metrics.monthsNegative;
      }
      return b.metrics.lowestBalance - a.metrics.lowestBalance;
    }
    return b.metrics.finalNetWorth - a.metrics.finalNetWorth;
  });
}

/**
 * O que a melhor alternativa teria dado, em património.
 *
 * É o número que falta hoje na aplicação: não «este ramo dá €98.455», mas
 * «escolher este em vez do melhor custa €7.100».
 */
export function costOfChoosing(
  chosen: ScenarioOutcome,
  alternatives: ScenarioOutcome[]
): number {
  const best = rankScenarios(alternatives)[0];
  if (!best || best.node.id === chosen.node.id) return 0;
  return chosen.metrics.finalNetWorth - best.metrics.finalNetWorth;
}

/**
 * A lever's readable name, for the graph edge.
 *
 * Takes the assumptions because a lever's name is derived from the plan it acts
 * on — "Rent at 450 EUR" is only true for a plan whose rent is 500.
 */
export function strategyLabel(id: string, a: Assumptions): string {
  const strategy = STRATEGIES.find(s => s.id === id);
  return strategy ? strategy.label(a) : id;
}
