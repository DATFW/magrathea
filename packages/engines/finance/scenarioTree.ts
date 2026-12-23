import { formatEur } from "./format.js";
import type { ScenarioTree } from "./scenarios.js";
import type { Assumptions } from "./types.js";

/**
 * Rounds to the nearest 50, so a derived rent reads like a rent and not like
 * the output of a multiplication.
 */
const toFifty = (value: number) => Math.round(value / 50) * 50;

/**
 * The rent band offered for the new place: below the plan's own figure, at it,
 * and above it. Derived rather than listed, because "550, 800, 1000" was the
 * band of one particular city in one particular year.
 */
function rentBand(a: Assumptions): number[] {
  return [toFifty(a.newRent * 0.7), a.newRent, toFifty(a.newRent * 1.3)];
}

/**
 * The decisions a plan still has open, as a tree.
 *
 * Three questions, in this order, because it is the order in which the answer
 * has to be given — the timing of the large outflow is negotiated before a
 * lease is signed, and the loan is only asked for once the rent is known.
 *
 * The tree exists to show the price of each combination, not to choose for
 * anyone. The ranking is financial and lives in `rankScenarios`.
 *
 * It is built from the assumptions rather than written out, because a tree with
 * literal amounts and month names in it is one person's plan hardcoded: right
 * for them, wrong for everyone else, and a fact about their life sitting in the
 * source.
 */
export function openDecisions(a: Assumptions): ScenarioTree {
  const outflow = formatEur(a.octoberOutflow);
  // The move follows the outflow: there is no point signing a lease for a month
  // whose balance the outflow has not landed in yet.
  const moveMonth = a.octoberOutflowMonth + 1;

  const deferrals = [
    { id: "out-1m", months: 1, strategy: "defer-1m" },
    { id: "out-2m", months: 2, strategy: "defer-2m" },
  ];

  return [
    {
      id: "root",
      parentId: null,
      label: "The plan as it stands",
      decision: {},
    },

    // 1 · When the large outflow leaves.
    //
    // Staying put is not offered: the current month has already closed on the
    // statement, which is what proves the outflow has not left. Putting it in
    // the tree would give a branch that cannot be simulated — `swallowedByActuals`
    // catches it, but there is no point offering it.
    ...deferrals.map(({ id, months, strategy }) => ({
      id,
      parentId: "root",
      label: `${outflow} leaves ${months} month${months === 1 ? "" : "s"} later`,
      question: "When does the large outflow leave?",
      decision: { strategies: [strategy] },
    })),

    // 2 · The rent of the new place, from the move onwards.
    ...deferrals.flatMap(({ id: parentId }) =>
      rentBand(a).map((rent, index) => ({
        id: `${parentId}-rent${rent}`,
        parentId,
        label:
          index === 1
            ? `Rent at ${formatEur(rent)} (the plan's own figure)`
            : `Rent at ${formatEur(rent)}`,
        question: "What does the new place cost?",
        decision: { patch: { newRent: rent, moveMonth } },
      }))
    ),

    // 3 · How the squeeze is covered, if it needs covering.
    ...deferrals.flatMap(({ id: parentId }) =>
      rentBand(a).flatMap(rent =>
        [
          { id: "none", label: "No loan", strategies: [] as string[] },
          { id: "br", label: "Foreign-currency loan", strategies: ["br-loan"] },
          {
            id: "min",
            label: "Spend the minimum until the outflow",
            strategies: ["min-spend"],
          },
        ].map(option => ({
          id: `${parentId}-rent${rent}-${option.id}`,
          parentId: `${parentId}-rent${rent}`,
          label: option.label,
          question: "How is the squeeze covered?",
          decision: { strategies: option.strategies },
        }))
      )
    ),
  ];
}
