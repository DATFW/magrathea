import { describe, expect, it } from "vitest";
import { CENARIO_BASE, SALDOS_REAIS } from "../../../../packages/engines/finance/fixtures.js";
import {
  foldableFrom,
  foldPlanEvents,
  planStateToEvents,
  type PlanState,
} from "../../../../packages/engines/finance/fold.js";
import {
  createEventSchema,
  EVENT_TYPES,
} from "../../src/modules/events/events.schemas.js";

/**
 * MG-06 de `api/docs/specs/plan-state.md`.
 *
 * É o teste que faz a migração ser real. A ida e volta
 * `estado → eventos → fold → estado` vive no motor, onde não há base de dados;
 * mas um evento que o fold aceita e que `POST /events` recusa seria uma
 * migração que só funciona desligada da API. Este ficheiro é o único sítio
 * onde o motor puro e o schema do contrato se encontram, e é por isso que está
 * em `api/tests` e não em `shared/`.
 */
const estadoCompleto: PlanState = {
  assumptions: {
    ...CENARIO_BASE,
    rent2026: 520,
    salary2026: 1900,
    btcMonthly: 0,
    tuitionScenario: 3,
  },
  overrides: {
    2: { balance: 3700 },
    5: {
      income: 2100,
      fixedCosts: 870,
      balance: 4300,
      skipBitcoin: true,
      entries: [
        { id: "5-abc", label: "Dentista", amount: -80 },
        { id: "5-def", label: "Reembolso", amount: 120 },
      ],
    },
  },
  strategies: ["br-loan", "pause-btc"],
};

const instante = "2026-12-01T18:00:00.000Z";

describe("todo o evento da migração passa o schema do endpoint", () => {
  const eventos = planStateToEvents(estadoCompleto, instante, CENARIO_BASE);

  it("gera eventos para um estado com tudo preenchido", () => {
    expect(eventos.length).toBeGreaterThan(0);
  });

  for (const [index, evento] of eventos.entries()) {
    it(`#${index + 1} ${evento.type} é aceite por createEventSchema`, () => {
      const parsed = createEventSchema.safeParse(evento);

      expect(
        parsed.success,
        parsed.success ? "" : JSON.stringify(parsed.error.issues)
      ).toBe(true);
    });
  }

  it("os saldos reais do plano também passam", () => {
    const estado: PlanState = {
      assumptions: CENARIO_BASE,
      overrides: Object.fromEntries(
        Object.entries(SALDOS_REAIS).map(([month, balance]) => [
          Number(month),
          { balance },
        ])
      ),
      strategies: [],
    };

    for (const evento of planStateToEvents(estado, instante, CENARIO_BASE)) {
      expect(createEventSchema.safeParse(evento).success).toBe(true);
    }
  });
});

describe("o vocabulário é o mesmo nos dois lados", () => {
  it("todo o tipo que a migração emite está na união do contrato", () => {
    const emitidos = new Set(
      planStateToEvents(estadoCompleto, instante, CENARIO_BASE).map(evento => evento.type)
    );

    for (const tipo of emitidos) {
      expect(EVENT_TYPES as readonly string[]).toContain(tipo);
    }
  });

  it("todo o tipo do contrato é reconhecido pelo fold", () => {
    // O inverso, e é o que apanha um tipo acrescentado ao contrato e esquecido
    // no fold: o evento passaria na escrita e desaparecia na leitura.
    const payloads: Record<string, unknown> = {
      "balance.observed": { month: 5, balance: 4300 },
      "salary.observed": { month: 5, income: 2100 },
      "costs.observed": { month: 5, fixedCosts: 870 },
      "bitcoin.skipped": { month: 5, skipped: true },
      "expense.recorded": { month: 5, label: "x", amount: 10 },
      "income.recorded": { month: 5, label: "x", amount: 10 },
      "entry.removed": { entryId: "6f2b7f1e-9c4a-4d3b-8e5f-1a2b3c4d5e6f" },
      "override.cleared": { month: 5 },
      "assumption.changed": { key: "rent2026", value: 520 },
      "assumptions.reset": {},
      "strategy.toggled": { strategyId: "br-loan", enabled: true },
    };

    // Primeiro: a tabela acima cobre o contrato inteiro.
    expect(Object.keys(payloads).sort()).toEqual([...EVENT_TYPES].sort());

    for (const tipo of EVENT_TYPES) {
      const { ignored } = foldPlanEvents([
        { id: "evt-1", seq: 1, type: tipo, payload: payloads[tipo] },
      ]);

      expect(ignored, `${tipo} não foi reconhecido pelo fold`).toEqual([]);
    }
  });
});

describe("a ida e volta pelo schema do contrato", () => {
  it("o estado sobrevive a ser validado pelo Zod no caminho", () => {
    // Não basta o fold aceitar o que emitiu: o que chega à base de dados é o
    // que o Zod devolveu, com os `trim` e os valores por omissão aplicados.
    const validados = planStateToEvents(estadoCompleto, instante, CENARIO_BASE).map(
      evento => {
        const parsed = createEventSchema.parse(evento);
        return {
          type: parsed.type,
          occurredAt: parsed.occurredAt,
          payload: parsed.payload,
        };
      }
    );

    const { state, ignored } = foldPlanEvents(foldableFrom(validados), CENARIO_BASE);

    expect(ignored).toEqual([]);
    expect(state.assumptions).toEqual(estadoCompleto.assumptions);
    expect(state.strategies).toEqual(estadoCompleto.strategies);
    expect(state.overrides[2]).toEqual({ balance: 3700 });
    expect(state.overrides[5].income).toBe(2100);
    expect(state.overrides[5].fixedCosts).toBe(870);
    expect(state.overrides[5].skipBitcoin).toBe(true);
    expect(
      state.overrides[5].entries?.map(entry => ({
        label: entry.label,
        amount: entry.amount,
      }))
    ).toEqual([
      { label: "Dentista", amount: -80 },
      { label: "Reembolso", amount: 120 },
    ]);
  });
});
