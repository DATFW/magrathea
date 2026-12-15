import { describe, expect, it } from "vitest";
import { runCashflow } from "./engine.js";
import {
  CENARIO_BASE,
  CENARIO_SAIDA_POR_NEGOCIAR,
  PROPOSTA_BR,
  REAIS_OUTUBRO,
} from "./fixtures.js";
import {
  costOfChoosing,
  foldScenarios,
  leavesOf,
  pathTo,
  rankScenarios,
  swallowedByActuals,
  type ScenarioTree,
} from "./scenarios.js";
import { actualsAsOverrides } from "./strategies.js";

/** Saldos reais de hoje: Ago/2026 (mês 2) e Nov/2026 (mês 5). */
const REAIS_HOJE = { 2: 3700, 5: 4300 };

const TREE: ScenarioTree = [
  { id: "root", parentId: null, label: "Plano", decision: {} },
  {
    id: "jan",
    parentId: "root",
    label: "Saída em janeiro",
    decision: { strategies: ["defer-3m"] },
  },
  {
    id: "jan-550",
    parentId: "jan",
    label: "Piso de €550",
    decision: { patch: { newRent: 550, moveMonth: 7 } },
  },
  {
    id: "jan-1000",
    parentId: "jan",
    label: "Piso de €1.000",
    decision: { patch: { newRent: 1000, moveMonth: 7 } },
  },
];

describe("pathTo", () => {
  it("devolve o caminho da raiz até ao nó", () => {
    expect(pathTo(TREE, "jan-550").map(n => n.id)).toEqual([
      "root",
      "jan",
      "jan-550",
    ]);
  });

  it("não se pendura numa referência circular", () => {
    const circular: ScenarioTree = [
      { id: "a", parentId: "b", label: "a", decision: {} },
      { id: "b", parentId: "a", label: "b", decision: {} },
    ];
    expect(pathTo(circular, "a").length).toBeLessThanOrEqual(3);
  });
});

describe("foldScenarios", () => {
  const outcomes = foldScenarios(TREE, CENARIO_BASE, {
    balances: REAIS_HOJE,
  });

  it("calcula um resultado por nó", () => {
    expect(outcomes.size).toBe(TREE.length);
  });

  it("acumula as decisões do caminho", () => {
    const leaf = outcomes.get("jan-550")!;
    expect(leaf.depth).toBe(2);
    expect(leaf.decisions).toEqual(["Saída em janeiro", "Piso de €550"]);
    expect(leaf.assumptions.newRent).toBe(550);
    // Veio da alavanca `defer-3m`, herdada do pai. A expectativa é relativa
    // porque a alavanca é: adia três meses a partir do que o plano tem.
    expect(leaf.assumptions.octoberOutflowMonth).toBe(
      CENARIO_BASE.octoberOutflowMonth + 3
    );
  });

  it("a raiz é o plano sem decisão nenhuma", () => {
    const root = outcomes.get("root")!;
    const direct = runCashflow(
      CENARIO_BASE,
      actualsAsOverrides(REAIS_HOJE)
    );
    expect(root.metrics.finalNetWorth).toBeCloseTo(direct.finalNetWorth, 2);
    expect(root.metrics.netWorthVsParent).toBeNull();
  });

  it("mede o delta contra o pai, não contra a raiz", () => {
    const parent = outcomes.get("jan")!;
    const leaf = outcomes.get("jan-1000")!;
    expect(leaf.metrics.netWorthVsParent).toBeCloseTo(
      leaf.metrics.finalNetWorth - parent.metrics.finalNetWorth,
      2
    );
  });

  it("o patch do nó vence a alavanca no mesmo campo", () => {
    const tree: ScenarioTree = [
      { id: "root", parentId: null, label: "Plano", decision: {} },
      {
        id: "both",
        parentId: "root",
        label: "Aluguel decidido à mão",
        // `cut-costs` mexe nos variáveis; o patch fixa-os em 500 e tem de ganhar.
        decision: { strategies: ["cut-costs"], patch: { variableCosts: 500 } },
      },
    ];
    const result = foldScenarios(tree, CENARIO_BASE, {
      balances: REAIS_HOJE,
    });
    expect(result.get("both")!.assumptions.variableCosts).toBe(500);
  });

  it("um piso mais caro nunca melhora o património", () => {
    const cheap = outcomes.get("jan-550")!;
    const dear = outcomes.get("jan-1000")!;
    expect(dear.metrics.finalNetWorth).toBeLessThan(
      cheap.metrics.finalNetWorth
    );
  });
});

describe("swallowedByActuals", () => {
  /**
   * O caso que apareceu a sério: pôr os €8.000 a sair em novembro, mês cujo
   * saldo está fixado em €4.300 pelo extrato. O saldo real substitui o
   * calculado, a saída evapora-se, e o ramo sobe ao topo do ranking com um
   * número que está certo e uma conclusão que está errada.
   */
  const comNovembro: ScenarioTree = [
    { id: "root", parentId: null, label: "Plano", decision: {} },
    {
      id: "nov",
      parentId: "root",
      label: "Saída em novembro",
      decision: { strategies: ["defer-1m"] },
    },
    {
      id: "jan",
      parentId: "root",
      label: "Saída em janeiro",
      decision: { strategies: ["defer-3m"] },
    },
  ];

  // Com a saída já no mês 7 não há adiamento que caia num mês fechado: as
  // alavancas só empurram para a frente. Este grupo precisa de um plano cuja
  // saída ainda esteja por negociar.
  const outcomes = foldScenarios(comNovembro, CENARIO_SAIDA_POR_NEGOCIAR, {
    balances: REAIS_HOJE,
  });

  it("apanha a decisão que caiu no mês fechado", () => {
    const nov = outcomes.get("nov")!;
    expect(nov.simulable).toBe(false);
    expect(nov.swallowed).toHaveLength(1);
    expect(nov.swallowed[0].month).toBe(5);
    expect(nov.swallowed[0].label).toBe("Nov 2026");
    // O que foi apagado são os €8.000 que o plano tinha em janeiro, movidos
    // para um mês cujo saldo é um facto.
    expect(nov.swallowed[0].amount).toBeCloseTo(-11500, 0);
  });

  it("não acusa nada quando a decisão cai num mês aberto", () => {
    expect(outcomes.get("jan")!.simulable).toBe(true);
    expect(outcomes.get("jan")!.swallowed).toEqual([]);
    expect(outcomes.get("root")!.simulable).toBe(true);
  });

  it("não acusa nada quando não há saldos reais", () => {
    const sem = foldScenarios(comNovembro, CENARIO_SAIDA_POR_NEGOCIAR, {
      balances: {},
    });
    expect(sem.get("nov")!.simulable).toBe(true);
  });

  it("ignora diferenças abaixo de um euro", () => {
    const reference = runCashflow(
      CENARIO_BASE,
      actualsAsOverrides(REAIS_HOJE)
    );
    const quaseIgual = runCashflow(
      { ...CENARIO_BASE, variableCosts: CENARIO_BASE.variableCosts + 0.4 },
      actualsAsOverrides(REAIS_HOJE)
    );
    expect(swallowedByActuals(quaseIgual, reference)).toEqual([]);
  });
});

describe("rankScenarios", () => {
  const outcomes = foldScenarios(TREE, CENARIO_BASE, {
    balances: REAIS_HOJE,
  });
  const leaves = leavesOf(TREE).map(n => outcomes.get(n.id)!);

  it("as folhas são os nós sem filhos", () => {
    expect(leavesOf(TREE).map(n => n.id).sort()).toEqual([
      "jan-1000",
      "jan-550",
    ]);
  });

  it("põe o não simulável no fim, antes de qualquer outra comparação", () => {
    const simulavelMasPior = {
      simulable: true,
      feasible: false,
      metrics: { monthsNegative: 40, lowestBalance: -90000, finalNetWorth: 0 },
      node: { id: "pior" },
    } as never;
    const naoSimulavelMasOtimo = {
      simulable: false,
      feasible: true,
      metrics: { monthsNegative: 0, lowestBalance: 50000, finalNetWorth: 1e6 },
      node: { id: "contaminado" },
    } as never;

    const ranked = rankScenarios([naoSimulavelMasOtimo, simulavelMasPior]);
    expect(ranked.map(o => o.node.id)).toEqual(["pior", "contaminado"]);
  });

  it("entre viáveis decide o património, não o saldo mínimo", () => {
    const folgaMaior = {
      simulable: true,
      feasible: true,
      metrics: { monthsNegative: 0, lowestBalance: 20000, finalNetWorth: 50000 },
      node: { id: "folgado" },
    } as never;
    const patrimonioMaior = {
      simulable: true,
      feasible: true,
      metrics: { monthsNegative: 0, lowestBalance: 300, finalNetWorth: 90000 },
      node: { id: "rico" },
    } as never;

    expect(
      rankScenarios([folgaMaior, patrimonioMaior]).map(o => o.node.id)
    ).toEqual(["rico", "folgado"]);
  });

  it("entre inviáveis decide quem fura menos meses", () => {
    const fura1 = {
      simulable: true,
      feasible: false,
      metrics: { monthsNegative: 1, lowestBalance: -100, finalNetWorth: 1000 },
      node: { id: "fura1" },
    } as never;
    const fura5 = {
      simulable: true,
      feasible: false,
      metrics: { monthsNegative: 5, lowestBalance: -50, finalNetWorth: 99999 },
      node: { id: "fura5" },
    } as never;

    expect(rankScenarios([fura5, fura1]).map(o => o.node.id)).toEqual([
      "fura1",
      "fura5",
    ]);
  });

  it("custo de escolher é zero quando se escolhe o melhor", () => {
    const best = rankScenarios(leaves)[0];
    expect(costOfChoosing(best, leaves)).toBe(0);
  });

  it("custo de escolher é negativo quando se escolhe pior", () => {
    const ranked = rankScenarios(leaves);
    const worst = ranked[ranked.length - 1];
    expect(costOfChoosing(worst, leaves)).toBeLessThan(0);
  });
});

describe("o plano real, em Nov/2026", () => {
  /**
   * Preso aos saldos de outubro, para que a entrada do saldo real de dezembro
   * não parta este teste. O que ele trava é o comportamento do fold, não o
   * estado da conta.
   */
  const outcomes = foldScenarios(TREE, CENARIO_BASE, {
    balances: REAIS_OUTUBRO,
  });

  it("adiar a saída para janeiro melhora o saldo mínimo", () => {
    const root = outcomes.get("root")!;
    const jan = outcomes.get("jan")!;
    expect(jan.metrics.lowestBalance).toBeGreaterThanOrEqual(
      root.metrics.lowestBalance
    );
  });

  it("o piso de €1.000 tira a casa do horizonte", () => {
    expect(outcomes.get("jan-1000")!.metrics.houseMonthLabel).toBeNull();
    expect(outcomes.get("jan-550")!.metrics.houseMonthLabel).not.toBeNull();
  });
});

describe("alavancas passadas por fora da árvore", () => {
  const raiz: ScenarioTree = [
    { id: "raiz", parentId: null, label: "hoje", decision: {} },
  ];

  it("SC-30 uma alavanca que muda pressupostos chega ao ramo", () => {
    // `delay-nov` é um `patch`: põe `octoberOutflowMonth` em 5. Escolhida de
    // propósito por ser diferente do valor por omissão — a primeira versão
    // deste teste usava `delay-jan`, que é exactamente o que o plano já tem,
    // e passava sem provar nada.
    const esperado = CENARIO_BASE.octoberOutflowMonth + 1;
    expect(CENARIO_BASE.octoberOutflowMonth).not.toBe(esperado);

    const sem = foldScenarios(raiz, CENARIO_BASE, {}).get("raiz")!;
    const com = foldScenarios(raiz, CENARIO_BASE, {
      strategies: ["defer-1m"],
    }).get("raiz")!;

    expect(com.assumptions.octoberOutflowMonth).toBe(esperado);
    expect(sem.assumptions.octoberOutflowMonth).toBe(
      CENARIO_BASE.octoberOutflowMonth
    );
  });

  it("SC-31 e uma que lança movimentos também — era esta que se perdia", () => {
    // O empréstimo brasileiro não tem `patch` nenhum: age só por `entries`.
    // Quem recebesse os pressupostos já alterados em vez da lista de alavancas
    // ficava com um plano onde ele não existe, e nada falhava — o número saía
    // certo para um plano errado.
    // A proposta vem do cenário congelado, não da semente: a semente deixou de
    // ter oferta nenhuma, e um empréstimo de zero não lança movimento nenhum —
    // o teste passaria a comparar o plano consigo próprio.
    const sem = foldScenarios(raiz, CENARIO_BASE, {
      brOffer: PROPOSTA_BR,
    }).get("raiz")!;
    const com = foldScenarios(raiz, CENARIO_BASE, {
      strategies: ["br-loan"],
      brOffer: PROPOSTA_BR,
    }).get("raiz")!;

    expect(com.assumptions).toEqual(sem.assumptions);
    expect(com.cashflow.lowestBalance.balance).not.toBe(
      sem.cashflow.lowestBalance.balance
    );
  });

  it("SC-32 sem alavancas nada muda", () => {
    const sem = foldScenarios(raiz, CENARIO_BASE, {}).get("raiz")!;
    const vazio = foldScenarios(raiz, CENARIO_BASE, { strategies: [] }).get(
      "raiz"
    )!;

    expect(vazio.cashflow.lowestBalance.balance).toBe(
      sem.cashflow.lowestBalance.balance
    );
  });
});
