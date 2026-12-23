import {
  foldScenarios,
  type FoldOptions,
  type ScenarioDecision,
  type ScenarioOutcome,
  type ScenarioTree,
} from "./scenarios.js";
import { formatEur } from "./format.js";
import type { Assumptions } from "./types.js";

/**
 * The open decisions, one at a time.
 *
 * The whole tree computed at once is a report: it shows eighteen combinations,
 * seventeen of which are beside the point, and it does not say where to start.
 * One decision at a time is how the problem actually presents itself — the
 * timing of the large outflow is answered before a lease is signed, and the
 * loan is only asked for once the rent is known.
 *
 * Each option is evaluated against the choices already made, not against the
 * original plan: that is why the figures beside the options change as you go.
 *
 * The prose is a function of the assumptions for the same reason the levers
 * are: a question that reads "When do the 8,000 EUR leave?" is one person's
 * plan written into the source.
 */

export interface WizardOption {
  id: string;
  label: (a: Assumptions) => string;
  /** One line on what this choice implies beyond the numbers. */
  note?: (a: Assumptions) => string;
  decision: ScenarioDecision;
}

export interface WizardStep {
  id: string;
  question: (a: Assumptions) => string;
  /** Why this question comes at this point. */
  help?: (a: Assumptions) => string;
  options: WizardOption[];
}

/** A choice made: the step and the option. */
export interface WizardChoice {
  stepId: string;
  optionId: string;
}

/** Rounds to the nearest 50, so a derived rent reads like a rent. */
const toFifty = (value: number) => Math.round(value / 50) * 50;

export const DECISION_STEPS: WizardStep[] = [
  {
    id: "outflow",
    question: a => `When does the ${formatEur(a.octoberOutflow)} leave?`,
    help: () =>
      "First because it is the only one still open to negotiation, and " +
      "because it changes what the other two decisions cost. Staying put is " +
      "not offered: the current month has already closed on the statement, " +
      "which is what proves the outflow has not left.",
    options: [
      {
        id: "dec",
        label: () => "One month later",
        note: () => "A month of breathing room. It lands before the move.",
        decision: { strategies: ["defer-2m"] },
      },
      {
        id: "jan",
        label: () => "Two months later",
        note: () => "Two months of room, but it lands in the month of the move.",
        decision: { strategies: ["defer-3m"] },
      },
    ],
  },
  {
    id: "rent",
    question: () => "What does the new place cost?",
    help: () =>
      "Rent is the heaviest lever in the whole plan — it moves final net " +
      "worth by tens of thousands.",
    options: [
      {
        id: "550",
        label: a => formatEur(toFifty(a.newRent * 0.7)),
        note: () =>
          "Below market. Only with luck, a flatshare, or distance from the centre.",
        decision: { patch: { newRent: 0, moveMonth: 0 } },
      },
      {
        id: "800",
        label: a => formatEur(a.newRent),
        note: () => "The figure the plan already assumes.",
        decision: { patch: { newRent: 0, moveMonth: 0 } },
      },
      {
        id: "1000",
        label: a => formatEur(toFifty(a.newRent * 1.3)),
        note: () => "Above the plan, with room to choose.",
        decision: { patch: { newRent: 0, moveMonth: 0 } },
      },
    ],
  },
  {
    id: "funding",
    question: () => "How is the squeeze covered?",
    help: () =>
      "Last because the amount depends on the two previous answers. Asking " +
      "for more than the minimum buys no slack at all — only interest.",
    options: [
      {
        id: "none",
        label: () => "No loan",
        note: () => "The plan holds on its own, or it does not.",
        decision: { strategies: [] },
      },
      {
        id: "br",
        label: () => "Foreign-currency loan",
        note: () =>
          "Instalments in another currency, paid by converting from euros.",
        decision: { strategies: ["br-loan"] },
      },
      {
        id: "min",
        label: () => "Spend the minimum until the outflow",
        note: a =>
          `${formatEur(
            a.rent2026 + a.variableCosts - 20
          )}/month of rent and variables together, up to the month of the outflow.`,
        decision: { strategies: ["min-spend"] },
      },
    ],
  },
];

/**
 * The rent options patch an amount that depends on the plan, so the patch is
 * filled in here rather than written into the step. A `decision` is data the
 * tree reads directly, which is why it cannot itself be a function.
 */
export function stepWithPlan(step: WizardStep, a: Assumptions): WizardStep {
  if (step.id !== "rent") return step;
  const band = [toFifty(a.newRent * 0.7), a.newRent, toFifty(a.newRent * 1.3)];
  return {
    ...step,
    options: step.options.map((option, index) => ({
      ...option,
      decision: {
        patch: { newRent: band[index]!, moveMonth: a.octoberOutflowMonth + 1 },
      },
    })),
  };
}

/** A step's text, resolved against the plan it is asking about. */
export function describeStep(step: WizardStep, a: Assumptions) {
  return {
    id: step.id,
    question: step.question(a),
    help: step.help?.(a),
    options: step.options.map(option => ({
      id: option.id,
      label: option.label(a),
      note: option.note?.(a),
    })),
  };
}

export function stepAt(index: number): WizardStep | undefined {
  return DECISION_STEPS[index];
}

export function optionOf(
  step: WizardStep,
  optionId: string
): WizardOption | undefined {
  return step.options.find(option => option.id === optionId);
}

/** As escolhas feitas até ao passo `index`, exclusive. */
export function choicesBefore(
  chosen: WizardChoice[],
  index: number
): WizardChoice[] {
  const ids = DECISION_STEPS.slice(0, index).map(step => step.id);
  return chosen.filter(choice => ids.includes(choice.stepId));
}

/**
 * Constrói uma árvore linear com as escolhas feitas, opcionalmente terminada
 * por uma decisão candidata.
 *
 * É assim que o assistente reutiliza o `foldScenarios` em vez de ter um motor
 * próprio: um caminho é uma árvore sem ramos.
 */
function linearTree(
  chosen: WizardChoice[],
  base: Assumptions,
  candidate?: { id: string; label: string; decision: ScenarioDecision }
): ScenarioTree {
  const tree: ScenarioTree = [
    { id: "root", parentId: null, label: "The plan as it stands", decision: {} },
  ];

  let parentId = "root";
  for (const choice of chosen) {
    const found = DECISION_STEPS.find(s => s.id === choice.stepId);
    const step = found ? stepWithPlan(found, base) : undefined;
    const option = step ? optionOf(step, choice.optionId) : undefined;
    if (!step || !option) continue;

    const id = `${choice.stepId}:${choice.optionId}`;
    tree.push({
      id,
      parentId,
      label: option.label(base),
      question: step.question(base),
      decision: option.decision,
    });
    parentId = id;
  }

  if (candidate) {
    tree.push({
      id: candidate.id,
      parentId,
      label: candidate.label,
      decision: candidate.decision,
    });
  }

  return tree;
}

/** O estado do plano com as escolhas feitas até agora. */
export function outcomeFor(
  base: Assumptions,
  chosen: WizardChoice[],
  options: FoldOptions = {}
): ScenarioOutcome {
  const tree = linearTree(chosen, base);
  const outcomes = foldScenarios(tree, base, options);
  const last = tree[tree.length - 1];
  return outcomes.get(last.id) as ScenarioOutcome;
}

export interface OptionPreview {
  option: WizardOption;
  outcome: ScenarioOutcome;
  /** Melhor opção deste passo pelo critério financeiro. */
  isBest: boolean;
}

/**
 * Avalia cada opção de um passo contra as escolhas já feitas.
 *
 * É o que permite pôr o efeito ao lado da opção antes de se escolher — a
 * diferença entre um menu e uma decisão informada.
 */
export function previewOptions(
  base: Assumptions,
  chosen: WizardChoice[],
  step: WizardStep,
  options: FoldOptions = {}
): OptionPreview[] {
  const comPlano = stepWithPlan(step, base);
  const previews = comPlano.options.map(option => {
    const tree = linearTree(chosen, base, {
      id: `candidate:${option.id}`,
      label: option.label(base),
      decision: option.decision,
    });
    const outcomes = foldScenarios(tree, base, options);
    return {
      option,
      outcome: outcomes.get(`candidate:${option.id}`) as ScenarioOutcome,
      isBest: false,
    };
  });

  // Viável primeiro, depois património: o mesmo critério do ranking, aplicado
  // a um passo de cada vez.
  const best = [...previews].sort((a, b) => {
    const viableA = a.outcome.feasible;
    const viableB = b.outcome.feasible;
    if (viableA !== viableB) return viableA ? -1 : 1;
    if (!viableA) {
      return (
        a.outcome.metrics.monthsNegative - b.outcome.metrics.monthsNegative
      );
    }
    return b.outcome.metrics.finalNetWorth - a.outcome.metrics.finalNetWorth;
  })[0];

  return previews.map(preview => ({
    ...preview,
    isBest: preview.option.id === best?.option.id,
  }));
}
