import { describe, expect, it } from "vitest";
import { formatEur } from "./format.js";
import {
  CENARIO_BASE,
  CENARIO_SAIDA_POR_NEGOCIAR,
  PROPOSTA_BR,
} from "./fixtures.js";
import {
  choicesBefore,
  DECISION_STEPS,
  describeStep,
  optionOf,
  outcomeFor,
  previewOptions,
  type WizardChoice,
} from "./wizard.js";

const REAIS_HOJE = { 2: 3700, 5: 4300 };

/**
 * The frozen offer travels with the frozen scenario. Inheriting the seed's
 * would make these expectations characterise the application's seed instead of
 * the engine: change the seed and they break with nothing wrong in the
 * arithmetic.
 */
const OPTS = { balances: REAIS_HOJE, brOffer: PROPOSTA_BR };

const [passoPrazo, passoAluguel, passoFinanciamento] = DECISION_STEPS;

describe("os passos", () => {
  it("são três, pela ordem em que a resposta tem de ser dada", () => {
    expect(DECISION_STEPS.map(step => step.id)).toEqual([
      "outflow",
      "rent",
      "funding",
    ]);
  });

  it("cada opção tem um identificador único dentro do passo", () => {
    for (const step of DECISION_STEPS) {
      const ids = step.options.map(option => option.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it("novembro não é oferecido — o mês fechou", () => {
    const labels = passoPrazo.options.map(option => option.label);
    expect(labels.some(label => /novembro/i.test(label))).toBe(false);
  });
});

describe("outcomeFor", () => {
  it("sem escolhas, é o plano como está", () => {
    const vazio = outcomeFor(CENARIO_BASE, [], OPTS);
    expect(vazio.node.id).toBe("root");
    expect(vazio.decisions).toEqual([]);
  });

  it("acumula as escolhas pela ordem em que foram feitas", () => {
    const chosen: WizardChoice[] = [
      { stepId: "outflow", optionId: "jan" },
      { stepId: "rent", optionId: "550" },
    ];
    const resultado = outcomeFor(CENARIO_BASE, chosen, OPTS);
    const aluguel = describeStep(passoAluguel, CENARIO_BASE);

    expect(resultado.decisions).toEqual([
      "Two months later",
      aluguel.options[0]!.label,
    ]);
    // A primeira opção do aluguel é a banda baixa: 70% do que o plano assume.
    expect(resultado.assumptions.newRent).toBe(
      Math.round((CENARIO_BASE.newRent * 0.7) / 50) * 50
    );
    expect(resultado.assumptions.octoberOutflowMonth).toBe(
      CENARIO_BASE.octoberOutflowMonth + 3
    );
  });

  it("ignora uma escolha que já não existe no passo", () => {
    const chosen: WizardChoice[] = [
      { stepId: "outflow", optionId: "opcao-que-foi-removida" },
      { stepId: "rent", optionId: "550" },
    ];
    const resultado = outcomeFor(CENARIO_BASE, chosen, OPTS);
    const aluguel = describeStep(passoAluguel, CENARIO_BASE);
    expect(resultado.decisions).toEqual([aluguel.options[0]!.label]);
  });
});

describe("previewOptions", () => {
  it("avalia todas as opções do passo", () => {
    const previews = previewOptions(
      CENARIO_BASE,
      [],
      passoPrazo,
      OPTS
    );
    expect(previews).toHaveLength(passoPrazo.options.length);
    expect(previews.map(p => p.option.id)).toEqual(["dec", "jan"]);
  });

  it("marca exatamente uma opção como a melhor", () => {
    for (const step of DECISION_STEPS) {
      const previews = previewOptions(CENARIO_BASE, [], step, OPTS);
      expect(previews.filter(p => p.isBest)).toHaveLength(1);
    }
  });

  it("adiar para janeiro dá melhor saldo mínimo do que dezembro", () => {
    const previews = previewOptions(
      CENARIO_SAIDA_POR_NEGOCIAR,
      [],
      passoPrazo,
      OPTS
    );
    const dec = previews.find(p => p.option.id === "dec")!;
    const jan = previews.find(p => p.option.id === "jan")!;

    expect(jan.outcome.metrics.lowestBalance).toBeGreaterThan(
      dec.outcome.metrics.lowestBalance
    );
    expect(jan.isBest).toBe(true);
  });

  /**
   * A razão de ser do assistente: a mesma opção vale coisas diferentes
   * conforme o que já foi escolhido. Avaliada depois de um aluguel de €1.000,
   * a opção do empréstimo responde a um aperto maior do que depois de €550.
   */
  it("avalia as opções contra as escolhas já feitas, não contra o plano original", () => {
    const barato = previewOptions(
      CENARIO_BASE,
      [
        { stepId: "outflow", optionId: "jan" },
        { stepId: "rent", optionId: "550" },
      ],
      passoFinanciamento,
      OPTS
    );
    const caro = previewOptions(
      CENARIO_BASE,
      [
        { stepId: "outflow", optionId: "jan" },
        { stepId: "rent", optionId: "1000" },
      ],
      passoFinanciamento,
      OPTS
    );

    const semBarato = barato.find(p => p.option.id === "none")!;
    const semCaro = caro.find(p => p.option.id === "none")!;

    expect(semBarato.outcome.metrics.lowestBalance).toBeGreaterThan(
      semCaro.outcome.metrics.lowestBalance
    );
    expect(semBarato.outcome.metrics.finalNetWorth).toBeGreaterThan(
      semCaro.outcome.metrics.finalNetWorth
    );
  });

  it("o piso mais barato é sempre a melhor opção do seu passo", () => {
    const previews = previewOptions(
      CENARIO_BASE,
      [{ stepId: "outflow", optionId: "jan" }],
      passoAluguel,
      OPTS
    );
    expect(previews.find(p => p.isBest)!.option.id).toBe("550");
  });

  it("nenhuma opção de financiamento salva este plano, e o empréstimo é a menos má", () => {
    const previews = previewOptions(
      CENARIO_SAIDA_POR_NEGOCIAR,
      [
        { stepId: "outflow", optionId: "jan" },
        { stepId: "rent", optionId: "550" },
      ],
      passoFinanciamento,
      OPTS
    );

    // Vale a pena ter isto escrito: há cenários em que o assistente não tem boa
    // resposta nenhuma para dar, e o que ele deve fazer então é ordenar as más
    // em vez de fingir que uma delas chega.
    expect(previews.every(p => !p.outcome.feasible)).toBe(true);
    expect(previews.find(p => p.isBest)?.option.id).toBe("br");
  });
});

describe("choicesBefore", () => {
  const chosen: WizardChoice[] = [
    { stepId: "outflow", optionId: "jan" },
    { stepId: "rent", optionId: "550" },
    { stepId: "funding", optionId: "br" },
  ];

  it("devolve só as escolhas anteriores ao passo", () => {
    expect(choicesBefore(chosen, 0)).toEqual([]);
    expect(choicesBefore(chosen, 1).map(c => c.stepId)).toEqual(["outflow"]);
    expect(choicesBefore(chosen, 2).map(c => c.stepId)).toEqual([
      "outflow",
      "rent",
    ]);
  });

  /**
   * Voltar atrás e mudar de ideias não pode arrastar a escolha seguinte: ela
   * foi tomada a responder a outro estado do plano.
   */
  it("descarta as escolhas posteriores ao recuar", () => {
    const aoRecuar = choicesBefore(chosen, 1);
    expect(aoRecuar.some(c => c.stepId === "funding")).toBe(false);
  });
});

describe("optionOf", () => {
  it("encontra a opção pelo id", () => {
    const opcao = optionOf(passoAluguel, "800");
    expect(opcao?.label(CENARIO_BASE)).toBe(formatEur(CENARIO_BASE.newRent));
  });

  it("devolve undefined para um id que não existe", () => {
    expect(optionOf(passoAluguel, "9999")).toBeUndefined();
  });
});
