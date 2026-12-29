import { describe, expect, it } from "vitest";
import { CENARIO_BASE, SALDOS_REAIS } from "./fixtures.js";
import { runCashflow } from "./engine.js";
import {
  foldableFrom,
  foldPlanEvents,
  planStateToEvents,
  type FoldableEvent,
  type NewPlanEvent,
  type PlanState,
} from "./fold.js";

/**
 * Cenários FP e MG de `api/docs/specs/plan-state.md`.
 *
 * O fold é a peça de que tudo o resto da migração depende, e é puro de
 * propósito: a ordem por `seq`, o sinal das despesas e a recusa de uma
 * asserção com o tipo errado são precisamente os sítios onde um erro não dá
 * erro — dá um plano plausível e errado.
 */
let nextSeq = 1;

function event(
  type: string,
  payload: unknown,
  options: { seq?: number; id?: string } = {}
): FoldableEvent {
  const seq = options.seq ?? nextSeq++;
  return { id: options.id ?? `evt-${seq}`, seq, type, payload };
}

/**
 * The baseline is passed explicitly, and that is the point: the fold's default
 * baseline is the application's seed, which is fictional and free to change.
 * A test that leans on it is a test that breaks the day the seed moves, with
 * nothing wrong in the arithmetic.
 */
function fold(...events: FoldableEvent[]) {
  nextSeq = 1;
  return foldPlanEvents(events, CENARIO_BASE);
}

describe("FP-01 registo vazio", () => {
  it("dá os valores por omissão", () => {
    const { state, ignored } = fold();

    expect(state.assumptions).toEqual(CENARIO_BASE);
    expect(state.overrides).toEqual({});
    expect(state.strategies).toEqual([]);
    expect(ignored).toEqual([]);
  });

  it("não devolve o objeto por omissão, devolve uma cópia", () => {
    // Devolver a própria constante deixaria um `setAssumption` do cliente a
    // mutar os valores por omissão de toda a aplicação.
    const { state } = fold();

    expect(state.assumptions).not.toBe(CENARIO_BASE);
  });
});

describe("FP-02 a FP-08 asserções", () => {
  it("muda uma chave e deixa as outras", () => {
    const { state } = fold(
      event("assumption.changed", { key: "rent2026", value: 520 })
    );

    expect(state.assumptions.rent2026).toBe(520);
    expect(state.assumptions.salary2026).toBe(CENARIO_BASE.salary2026);
  });

  it("FP-03 a mesma chave duas vezes: ganha o `seq` mais alto", () => {
    const { state } = fold(
      event("assumption.changed", { key: "rent2026", value: 520 }),
      event("assumption.changed", { key: "rent2026", value: 480 })
    );

    expect(state.assumptions.rent2026).toBe(480);
  });

  it("FP-04 o `seq` ordena, não o `occurredAt`", () => {
    // O facto mais recente pode ser sobre o passado: a correção de agosto
    // lançada hoje tem de ganhar ao valor lançado em agosto. É esta a razão
    // de `seq` existir ao lado de `occurredAt`.
    const antigo = event("assumption.changed", { key: "rent2026", value: 520 });
    const novo = event("assumption.changed", { key: "rent2026", value: 480 });

    // Entregues fora de ordem: o fold ordena por `seq`, não pela entrada.
    const { state } = fold(novo, antigo);

    expect(state.assumptions.rent2026).toBe(480);
  });

  it("FP-05 uma chave desconhecida é ignorada e relatada", () => {
    const { state, ignored } = fold(
      event("assumption.changed", { key: "oldRent", value: 500 })
    );

    expect(state.assumptions).toEqual(CENARIO_BASE);
    expect(ignored).toHaveLength(1);
    expect(ignored[0].seq).toBe(1);
    expect(ignored[0].reason).toContain("oldRent");
    // E nada é injectado no objeto: uma propriedade que o motor nunca lê,
    // mas permanente, porque o registo é imutável.
    expect(Object.keys(state.assumptions)).not.toContain("oldRent");
  });

  it("FP-06 um valor do tipo errado é ignorado e relatado", () => {
    // `"2100" - 450` dá 1650 e `"2100" + 450` dá "2100450": uma string num
    // campo numérico não rebenta, dá contas erradas em sítios diferentes.
    const { state, ignored } = fold(
      event("assumption.changed", { key: "salary2026", value: "2100" })
    );

    expect(state.assumptions.salary2026).toBe(CENARIO_BASE.salary2026);
    expect(ignored).toHaveLength(1);
    expect(ignored[0].reason).toMatch(/type|tipo/i);
  });

  it("FP-07 um número num campo numérico passa, mesmo sendo uma enumeração", () => {
    const { state, ignored } = fold(
      event("assumption.changed", { key: "tuitionScenario", value: 3 })
    );

    expect(state.assumptions.tuitionScenario).toBe(3);
    expect(ignored).toEqual([]);
  });

  it("FP-08 `assumptions.reset` apaga as mudanças anteriores", () => {
    const { state } = fold(
      event("assumption.changed", { key: "rent2026", value: 520 }),
      event("assumption.changed", { key: "salary2026", value: 1900 }),
      event("assumption.changed", { key: "btcMonthly", value: 0 }),
      event("assumptions.reset", {})
    );

    expect(state.assumptions).toEqual(CENARIO_BASE);
  });

  it("uma mudança depois do reset vale", () => {
    const { state } = fold(
      event("assumption.changed", { key: "rent2026", value: 520 }),
      event("assumptions.reset", {}),
      event("assumption.changed", { key: "rent2026", value: 450 })
    );

    expect(state.assumptions.rent2026).toBe(450);
  });
});

describe("FP-09 a FP-21 overrides", () => {
  it("FP-09 o saldo observado duas vezes: ganha o mais recente", () => {
    const { state } = fold(
      event("balance.observed", { month: 5, balance: 4000 }),
      event("balance.observed", { month: 5, balance: 4300 })
    );

    expect(state.overrides[5].balance).toBe(4300);
  });

  it("FP-10 `salary.observed` substitui e `income.recorded` acrescenta", () => {
    // Um nome de distância e efeitos opostos: misturá-los duplica ou apaga
    // renda, e o resultado parece plausível nos dois casos.
    const { state } = fold(
      event("salary.observed", { month: 3, income: 2100 }),
      event("income.recorded", { month: 3, label: "Freelance", amount: 300 })
    );

    expect(state.overrides[3].income).toBe(2100);
    expect(state.overrides[3].entries).toHaveLength(1);
    expect(state.overrides[3].entries?.[0].amount).toBe(300);
  });

  it("`costs.observed` entra como custos fixos positivos", () => {
    const { state } = fold(
      event("costs.observed", { month: 4, fixedCosts: 870 })
    );

    expect(state.overrides[4].fixedCosts).toBe(870);
  });

  it("FP-11 uma despesa entra com o sinal trocado pelo fold", () => {
    // O montante do evento é sem sinal: o sinal pertence ao tipo, por isso um
    // engano de sinal não transforma uma despesa numa entrada.
    const { state } = fold(
      event("expense.recorded", { month: 2, label: "Dentista", amount: 80 })
    );

    expect(state.overrides[2].entries).toEqual([
      { id: "evt-1", label: "Dentista", amount: -80 },
    ]);
  });

  it("FP-12 uma entrada mantém o sinal positivo", () => {
    const { state } = fold(
      event("income.recorded", { month: 2, label: "Reembolso", amount: 80 })
    );

    expect(state.overrides[2].entries?.[0].amount).toBe(80);
  });

  it("FP-13 e FP-14 duas entradas, por ordem de `seq`, com o id do evento", () => {
    const { state } = fold(
      event("expense.recorded", { month: 2, label: "primeiro", amount: 10 }),
      event("expense.recorded", { month: 2, label: "segundo", amount: 20 })
    );

    expect(state.overrides[2].entries?.map(entry => entry.label)).toEqual([
      "primeiro",
      "segundo",
    ]);
    expect(state.overrides[2].entries?.map(entry => entry.id)).toEqual([
      "evt-1",
      "evt-2",
    ]);
  });

  it("FP-15 `entry.removed` apaga a entrada e poda o mês", () => {
    const { state } = fold(
      event("expense.recorded", { month: 2, label: "Dentista", amount: 80 }),
      event("entry.removed", { entryId: "evt-1" })
    );

    // Nada mais no mês: o mês desaparece do mapa em vez de ficar um objeto
    // morto a contar como «mês com ajuste».
    expect(state.overrides[2]).toBeUndefined();
    expect(Object.keys(state.overrides)).toEqual([]);
  });

  it("apaga só a entrada pedida", () => {
    const { state } = fold(
      event("expense.recorded", { month: 2, label: "fica", amount: 10 }),
      event("expense.recorded", { month: 2, label: "sai", amount: 20 }),
      event("entry.removed", { entryId: "evt-2" })
    );

    expect(state.overrides[2].entries?.map(entry => entry.label)).toEqual([
      "fica",
    ]);
  });

  it("FP-16 remover um id que não existe não faz nada nem rebenta", () => {
    const { state, ignored } = fold(
      event("balance.observed", { month: 5, balance: 4300 }),
      event("entry.removed", { entryId: "nao-existe" })
    );

    expect(state.overrides[5].balance).toBe(4300);
    expect(ignored).toEqual([]);
  });

  it("FP-17 uma remoção com `seq` anterior à criação não tem efeito", () => {
    // O fold aplica a ordem de gravação e não olha para a frente. Uma remoção
    // que chega antes da entrada é um registo impossível, e a resposta certa é
    // a entrada ficar.
    const { state } = fold(
      event("entry.removed", { entryId: "evt-2" }, { seq: 1 }),
      event(
        "expense.recorded",
        { month: 2, label: "Dentista", amount: 80 },
        { seq: 2, id: "evt-2" }
      )
    );

    expect(state.overrides[2].entries).toHaveLength(1);
  });

  it("FP-18 `override.cleared` leva o mês inteiro", () => {
    const { state } = fold(
      event("balance.observed", { month: 5, balance: 4300 }),
      event("salary.observed", { month: 5, income: 2000 }),
      event("expense.recorded", { month: 5, label: "x", amount: 10 }),
      event("override.cleared", { month: 5 })
    );

    expect(state.overrides[5]).toBeUndefined();
  });

  it("FP-19 depois de limpar, o mês pode voltar", () => {
    const { state } = fold(
      event("balance.observed", { month: 5, balance: 4000 }),
      event("override.cleared", { month: 5 }),
      event("balance.observed", { month: 5, balance: 4300 })
    );

    expect(state.overrides[5].balance).toBe(4300);
    expect(state.overrides[5].income).toBeUndefined();
  });

  it("FP-20 `bitcoin.skipped` falso não aparece no estado", () => {
    const ligado = fold(event("bitcoin.skipped", { month: 7, skipped: true }));
    expect(ligado.state.overrides[7].skipBitcoin).toBe(true);

    const desligado = fold(
      event("bitcoin.skipped", { month: 7, skipped: true }),
      event("bitcoin.skipped", { month: 7, skipped: false })
    );

    // Não aportar é um ajuste; aportar é o plano. `false` não é um ajuste.
    expect(desligado.state.overrides[7]).toBeUndefined();
  });

  it("FP-21 um mês sem ajustes não é uma chave do mapa", () => {
    const { state } = fold(
      event("bitcoin.skipped", { month: 7, skipped: false })
    );

    expect(Object.keys(state.overrides)).toEqual([]);
  });
});

describe("FP-22 estratégias", () => {
  it("ligar e desligar deixa-a inactiva", () => {
    const { state } = fold(
      event("strategy.toggled", { strategyId: "pause-btc", enabled: true }),
      event("strategy.toggled", { strategyId: "pause-btc", enabled: false })
    );

    expect(state.strategies).toEqual([]);
  });

  it("ligar duas vezes não a duplica", () => {
    const { state } = fold(
      event("strategy.toggled", { strategyId: "pause-btc", enabled: true }),
      event("strategy.toggled", { strategyId: "pause-btc", enabled: true }),
      event("strategy.toggled", { strategyId: "br-loan", enabled: true })
    );

    expect(state.strategies).toEqual(["br-loan", "pause-btc"]);
  });
});

describe("FP-23 eventos que o fold não reconhece", () => {
  it("são ignorados e relatados, e o resto é dobrado", () => {
    // O registo é imutável e pode sobreviver a um tipo. Um 500 aqui tornava o
    // plano inteiro ilegível por causa de uma linha.
    const { state, ignored } = fold(
      event("balance.observed", { month: 5, balance: 4300 }),
      event("plano.inventado", { o: "que" }),
      event("salary.observed", { month: 5, income: 2000 })
    );

    expect(state.overrides[5]).toEqual({ income: 2000, balance: 4300 });
    expect(ignored).toHaveLength(1);
    expect(ignored[0].type).toBe("plano.inventado");
  });

  it("um payload malformado do tipo certo também é relatado, não aplicado", () => {
    // A API valida na escrita, mas o fold lê da base de dados — e não confia
    // nela: uma linha escrita por um script não passou por Zod nenhum.
    const { state, ignored } = fold(
      event("balance.observed", { month: 99, balance: 4300 }),
      event("balance.observed", { month: 5, balance: "muito" }),
      event("expense.recorded", { month: 2, label: "", amount: 10 })
    );

    expect(state.overrides).toEqual({});
    expect(ignored).toHaveLength(3);
  });
});

describe("FP-24 o estado dobrado alimenta o motor", () => {
  it("corre e reflecte os ajustes", () => {
    const { state } = fold(
      event("assumption.changed", { key: "rent2026", value: 520 }),
      event("balance.observed", { month: 2, balance: 3700 })
    );

    const cashflow = runCashflow(state.assumptions, state.overrides);

    expect(cashflow.months).toHaveLength(66);
    expect(cashflow.months[1].balance).toBe(3700);
    expect(cashflow.months[1].reconciled).toBe(true);
  });
});

describe("MG-01 a MG-06 a ida e volta da migração", () => {
  const instante = "2026-12-01T18:00:00.000Z";

  function roundTrip(state: PlanState) {
    const events = planStateToEvents(state, instante, CENARIO_BASE);
    return {
      events,
      folded: foldPlanEvents(foldableFrom(events), CENARIO_BASE).state,
    };
  }

  /** Normaliza os ids das entradas: um id de cliente não sobrevive à migração. */
  function withoutEntryIds(state: PlanState) {
    const overrides: Record<string, unknown> = {};
    for (const [month, override] of Object.entries(state.overrides)) {
      overrides[month] = {
        ...override,
        entries: override.entries?.map(({ id: _id, ...rest }) => rest),
      };
    }
    return { ...state, overrides };
  }

  it("MG-01 asserções por omissão não geram eventos", () => {
    const { events } = roundTrip({
      assumptions: CENARIO_BASE,
      overrides: {},
      strategies: [],
    });

    expect(events).toEqual([]);
  });

  it("MG-02 três asserções mudadas dão três eventos e voltam iguais", () => {
    const state: PlanState = {
      assumptions: {
        ...CENARIO_BASE,
        rent2026: 520,
        salary2026: 1900,
        btcMonthly: 0,
      },
      overrides: {},
      strategies: [],
    };

    const { events, folded } = roundTrip(state);

    expect(events).toHaveLength(3);
    expect(events.every(e => e.type === "assumption.changed")).toBe(true);
    expect(folded.assumptions).toEqual(state.assumptions);
  });

  it("MG-03 um estado com todos os campos de override volta igual", () => {
    const state: PlanState = {
      assumptions: CENARIO_BASE,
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
      strategies: [],
    };

    const { folded } = roundTrip(state);

    expect(withoutEntryIds(folded)).toEqual(withoutEntryIds(state));
  });

  it("MG-04 os saldos reais do plano voltam iguais", () => {
    const state: PlanState = {
      assumptions: CENARIO_BASE,
      overrides: Object.fromEntries(
        Object.entries(SALDOS_REAIS).map(([month, balance]) => [
          Number(month),
          { balance },
        ])
      ),
      strategies: [],
    };

    const { folded } = roundTrip(state);

    expect(folded.overrides).toEqual(state.overrides);
  });

  it("MG-05 as estratégias activas voltam iguais", () => {
    const state: PlanState = {
      assumptions: CENARIO_BASE,
      overrides: {},
      strategies: ["br-loan", "pause-btc"],
    };

    const { folded } = roundTrip(state);

    expect(folded.strategies).toEqual(state.strategies);
  });

  it("todo o evento emitido traz o instante que lhe foi dado", () => {
    const { events } = roundTrip({
      assumptions: { ...CENARIO_BASE, rent2026: 520 },
      overrides: { 2: { balance: 3700 } },
      strategies: ["br-loan"],
    });

    expect(events.length).toBeGreaterThan(0);
    expect(events.every(e => e.occurredAt === instante)).toBe(true);
  });

  it("aceita uma `Date` além de uma string", () => {
    const events = planStateToEvents(
      {
        assumptions: CENARIO_BASE,
        overrides: { 2: { balance: 1 } },
        strategies: [],
      },
      new Date(instante),
      CENARIO_BASE
    );

    expect(events[0].occurredAt).toBe(instante);
  });
});

describe("planStateToEvents converte o estado em eventos", () => {
  const instante = "2026-12-01T18:00:00.000Z";

  it("emite assumption.changed para pressupostos alterados", () => {
    const events = planStateToEvents(
      {
        assumptions: { ...CENARIO_BASE, rent2026: 520 },
        overrides: {},
        strategies: [],
      },
      instante,
      CENARIO_BASE
    );

    expect(events).toEqual([
      {
        type: "assumption.changed",
        occurredAt: instante,
        payload: { key: "rent2026", value: 520 },
      },
    ]);
  });

  it("não emite eventos para valores iguais aos padrões", () => {
    const events = planStateToEvents(
      { assumptions: CENARIO_BASE, overrides: {}, strategies: [] },
      instante,
      CENARIO_BASE
    );

    expect(events).toEqual([]);
  });

  it("emite os eventos correspondentes aos campos de override", () => {
    const events = planStateToEvents(
      {
        assumptions: CENARIO_BASE,
        overrides: {
          4: {
            income: 2100,
            fixedCosts: 870,
            balance: 4300,
            skipBitcoin: true,
          },
        },
        strategies: [],
      },
      instante,
      CENARIO_BASE
    );

    expect(events).toEqual([
      {
        type: "salary.observed",
        occurredAt: instante,
        payload: { month: 4, income: 2100 },
      },
      {
        type: "costs.observed",
        occurredAt: instante,
        payload: { month: 4, fixedCosts: 870 },
      },
      {
        type: "balance.observed",
        occurredAt: instante,
        payload: { month: 4, balance: 4300 },
      },
      {
        type: "bitcoin.skipped",
        occurredAt: instante,
        payload: { month: 4, skipped: true },
      },
    ]);
  });

  it("emite despesas e receitas com seus tipos e montantes", () => {
    const events = planStateToEvents(
      {
        assumptions: CENARIO_BASE,
        overrides: {
          2: {
            entries: [
              { id: "2-local-expense", label: "Dentista", amount: -80 },
              { id: "2-local-income", label: "Reembolso", amount: 120 },
            ],
          },
        },
        strategies: [],
      },
      instante,
      CENARIO_BASE
    );

    expect(events).toEqual([
      {
        type: "expense.recorded",
        occurredAt: instante,
        payload: { month: 2, label: "Dentista", amount: 80 },
      },
      {
        type: "income.recorded",
        occurredAt: instante,
        payload: { month: 2, label: "Reembolso", amount: 120 },
      },
    ]);
  });

  it("emite strategy.toggled para cada estratégia ativa", () => {
    const events = planStateToEvents(
      {
        assumptions: CENARIO_BASE,
        overrides: {},
        strategies: ["pause-btc", "br-loan"],
      },
      instante,
      CENARIO_BASE
    );

    expect(events).toEqual([
      {
        type: "strategy.toggled",
        occurredAt: instante,
        payload: { strategyId: "br-loan", enabled: true },
      },
      {
        type: "strategy.toggled",
        occurredAt: instante,
        payload: { strategyId: "pause-btc", enabled: true },
      },
    ]);
  });
});
