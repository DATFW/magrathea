import { describe, expect, it } from "vitest";
import {
  PLANO_OUTUBRO,
  PROPOSTA_BR,
  REAIS_OUTUBRO,
  SALDOS_REAIS,
} from "./fixtures.js";
import { runCashflow } from "./engine.js";
import {
  actualsAsOverrides,
  applyStrategies,
  buildLoan,
  mergeOverrides,
  solveMinimumLoan,
  describeStrategy,
  STRATEGIES,
  toggleStrategy,
} from "./strategies.js";

const a = PLANO_OUTUBRO;
const reais = actualsAsOverrides(REAIS_OUTUBRO);

/** Roda o plano com os saldos reais mais as estratégias ligadas. */
function com(ids: string[]) {
  const { assumptions, overrides } = applyStrategies(a, ids, PROPOSTA_BR);
  return runCashflow(assumptions, mergeOverrides(reais, overrides));
}

type Result = ReturnType<typeof com>;
const mes = (r: Result, label: string) =>
  r.months.find(m => m.label === label)!;

describe("saldo real de agosto", () => {
  const real = com([]);

  it("reconcilia Ago/2026 com o extrato", () => {
    expect(SALDOS_REAIS[2]).toBe(4150);
    const ago = mes(real, "Ago 2026");
    expect(ago.balance).toBe(4150);
    expect(ago.reconciled).toBe(true);
    // O extrato veio abaixo do projetado: é esse o buraco que o reconciliador
    // tem de absorver sem arrastar o resto do horizonte.
    expect(Math.round(ago.reconciliationDelta)).toBe(-1690);
  });

  it("arrasta o buraco de outubro pelo desvio do extrato", () => {
    expect(Math.round(mes(real, "Out 2026").balance)).toBe(-5550);
    const semReal = runCashflow(a);
    // O desvio não se dilui: o que faltou em agosto falta em outubro na mesma
    // medida, que é o comportamento que distingue reconciliar de reprojetar.
    const desvio = Math.round(mes(real, "Ago 2026").reconciliationDelta);
    expect(Math.round(mes(real, "Out 2026").balance)).toBe(
      Math.round(mes(semReal, "Out 2026").balance) + desvio
    );
  });

  it("deixa sete meses negativos e só recupera em Mai/2027", () => {
    expect(real.months.filter(m => m.balance < 0)).toHaveLength(7);
    expect(real.months.find(m => m.month > 4 && m.balance >= 0)?.label).toBe(
      "Mai 2027"
    );
  });
});

describe("catálogo de estratégias", () => {
  it("todas têm contrapartida declarada e algum efeito", () => {
    for (const s of STRATEGIES) {
      const dito = describeStrategy(s, a);
      expect(dito.tradeoff.length).toBeGreaterThan(10);
      expect(dito.label.length).toBeGreaterThan(5);
      expect(dito.description.length).toBeGreaterThan(10);
      expect(s.patch !== undefined || s.entries !== undefined).toBe(true);
    }
  });

  it("sem estratégias ligadas não muda nada", () => {
    const { assumptions, overrides } = applyStrategies(a, []);
    expect(assumptions).toEqual(a);
    expect(overrides).toEqual({});
  });
});

describe("exclusividade por grupo", () => {
  it("adiar para dezembro desliga adiar para novembro", () => {
    const ligado = toggleStrategy(["defer-1m"], "defer-2m");
    expect(ligado).toEqual(["defer-2m"]);
  });

  it("um aluguel substitui o outro, sem tocar nas outras alavancas", () => {
    const ligado = toggleStrategy(["cut-costs", "rent-450"], "rent-400");
    expect(ligado).toEqual(["cut-costs", "rent-400"]);
  });

  it("clicar na mesma alavanca desliga-a", () => {
    expect(toggleStrategy(["defer-2m"], "defer-2m")).toEqual([]);
  });
});

describe("adiar a saída", () => {
  it("move a saída e ganha um mês de poupança", () => {
    const nov = com(["defer-1m"]);
    expect(Math.round(mes(nov, "Out 2026").balance)).toBe(5950);
    expect(Math.round(mes(nov, "Nov 2026").events)).toBe(-11500);
    // 5660 + 780 de poupança − 8000 da saída.
    expect(Math.round(mes(nov, "Nov 2026").balance)).toBe(-4820);
  });

  it("dezembro ganha dois meses", () => {
    const dez = com(["defer-2m"]);
    expect(Math.round(mes(dez, "Dez 2026").events)).toBe(-11500);
    expect(mes(dez, "Dez 2026").balance).toBeGreaterThan(
      mes(com(["defer-1m"]), "Nov 2026").balance
    );
  });
});

describe("aluguel temporário", () => {
  it("baixa os fixos só em nov e dez", () => {
    const r = com(["rent-400"]);
    expect(Math.round(mes(r, "Nov 2026").fixedCosts)).toBe(-1050);
    expect(Math.round(mes(r, "Dez 2026").fixedCosts)).toBe(-1050);
    expect(Math.round(mes(r, "Jan 2027").fixedCosts)).toBe(-1192);
  });

  it("não desfaz um corte de custos ligado em paralelo", () => {
    const r = com(["rent-400", "cut-costs"]);
    // 400 de aluguel + 240 de variáveis já cortados, não os 320 originais.
    expect(Math.round(mes(r, "Nov 2026").fixedCosts)).toBe(-943);
  });
});

describe("empréstimo mínimo", () => {
  it("resolve o valor que mantém o colchão, em passos de €100", () => {
    const sem = solveMinimumLoan(a, [], 500, REAIS_OUTUBRO)!;
    expect(sem.amount).toBe(6100);
    expect(sem.amount % 100).toBe(0);
    expect(sem.startMonth).toBe(a.octoberOutflowMonth);
  });

  it("cada mês de adiamento corta cerca de €800 do empréstimo", () => {
    const out = solveMinimumLoan(a, [], 500, REAIS_OUTUBRO)!.amount;
    const nov = solveMinimumLoan(a, ["defer-1m"], 500, REAIS_OUTUBRO)!.amount;
    const dez = solveMinimumLoan(a, ["defer-2m"], 500, REAIS_OUTUBRO)!.amount;
    expect(out - nov).toBe(700);
    expect(nov - dez).toBe(800);
    expect(dez).toBe(4600);
  });

  it("o aluguel barato não ajuda se a saída ficar em outubro", () => {
    const base = solveMinimumLoan(a, [], 500, REAIS_OUTUBRO)!.amount;
    expect(solveMinimumLoan(a, ["rent-400"], 500, REAIS_OUTUBRO)!.amount).toBe(
      base
    );
  });

  it("mas ajuda quando a saída vai para dezembro", () => {
    const dez = solveMinimumLoan(a, ["defer-2m"], 500, REAIS_OUTUBRO)!.amount;
    const comAluguel = solveMinimumLoan(
      a,
      ["defer-2m", "rent-400"],
      500,
      REAIS_OUTUBRO
    )!;
    expect(dez - comAluguel.amount).toBe(200);
  });

  it("a melhor combinação pede €700", () => {
    const melhor = solveMinimumLoan(
      a,
      ["defer-2m", "rent-400", "delay-btc"],
      500,
      REAIS_OUTUBRO
    )!;
    expect(melhor.amount).toBe(4100);
    expect(Math.round(melhor.instalment)).toBe(190);
    expect(Math.round(melhor.totalInterest)).toBe(463);
  });

  it("um colchão maior exige mais empréstimo", () => {
    expect(solveMinimumLoan(a, [], 0, REAIS_OUTUBRO)!.amount).toBeLessThan(
      solveMinimumLoan(a, [], 1000, REAIS_OUTUBRO)!.amount
    );
  });

  it("o empréstimo resolvido sustenta de facto o colchão", () => {
    const active = ["defer-2m", "rent-400"];
    const loan = solveMinimumLoan(a, active, 500, REAIS_OUTUBRO)!;
    const { assumptions, overrides } = applyStrategies(a, active, PROPOSTA_BR);
    const r = runCashflow(
      assumptions,
      mergeOverrides(reais, overrides, loan.overrides)
    );
    expect(r.lowestBalance.balance).toBeGreaterThanOrEqual(500);
    // E um passo abaixo já não sustentaria.
    const menor = buildLoan(assumptions, loan.amount - 100, loan.startMonth);
    const pior = runCashflow(
      assumptions,
      mergeOverrides(reais, overrides, menor.overrides)
    );
    expect(pior.lowestBalance.balance).toBeLessThan(500);
  });

  it("cria uma prestação por mês do prazo", () => {
    const loan = buildLoan(a, 2400, 4);
    const r = runCashflow(a, mergeOverrides(reais, loan.overrides));
    const comPrestacao = r.months.filter(m =>
      m.lines.some(l => l.label === "Prestação do empréstimo")
    );
    expect(comPrestacao).toHaveLength(a.loanMonths);
    expect(Math.round(loan.instalment)).toBe(111);
  });

  it("não cria lançamentos quando o valor é zero", () => {
    expect(buildLoan(a, 0, 4).overrides).toEqual({});
    expect(buildLoan(a, 0, 4).instalment).toBe(0);
  });
});

describe("adiar para janeiro", () => {
  it("encurta o empréstimo, sem o dispensar", () => {
    // Adiar é a alavanca mais forte que há e ainda assim não chega sozinha
    // neste cenário: continua a ser preciso pedir, só que bastante menos.
    const semAdiar = solveMinimumLoan(a, [], 0, REAIS_OUTUBRO)!.amount;
    const adiado = solveMinimumLoan(a, ["defer-3m"], 0, REAIS_OUTUBRO)!.amount;
    expect(adiado).toBeGreaterThan(0);
    expect(adiado).toBeLessThan(semAdiar);
  });

  it("ganha mais do que um mês normal, porque o salário sobe em janeiro", () => {
    const dez = solveMinimumLoan(a, ["defer-2m"], 500, REAIS_OUTUBRO)!.amount;
    const jan = solveMinimumLoan(a, ["defer-3m"], 500, REAIS_OUTUBRO)!.amount;
    // Os outros meses valiam €800; este vale €1.100.
    expect(dez - jan).toBe(1000);
  });

  it("as três alavancas juntas encurtam o pedido, e não o apagam", () => {
    // Vale registar o limite: mesmo com tudo ligado ao mesmo tempo — adiar,
    // gastar o mínimo e suspender os aportes — este cenário continua a precisar
    // de pedir, e ainda fecha meses no vermelho. Nenhuma combinação de
    // alavancas substitui uma saída pesada de mais para o plano.
    const combo = ["defer-3m", "min-spend", "pause-btc"];
    const comTudo = solveMinimumLoan(a, combo, 1000, REAIS_OUTUBRO)!.amount;
    const semNada = solveMinimumLoan(a, [], 1000, REAIS_OUTUBRO)!.amount;
    expect(comTudo).toBeGreaterThan(0);
    expect(comTudo).toBeLessThan(semNada);

    const r = com(combo);
    expect(r.months.filter(m => m.balance < 0)).toHaveLength(3);
  });
});

describe("gasto mínimo", () => {
  it("vale os €20/mês que promete, e nada mais", () => {
    const r = com(["defer-3m", "min-spend"]);
    expect(Math.round(mes(r, "Out 2026").fixedCosts)).toBe(-1130);
    expect(Math.round(mes(r, "Jan 2027").fixedCosts)).toBe(-1130);
    // Fevereiro volta aos fixos projetados de 2027.
    expect(Math.round(mes(r, "Fev 2027").fixedCosts)).toBe(-1192);
  });

  it("é exclusivo com os aluguéis temporários", () => {
    expect(toggleStrategy(["rent-400"], "min-spend")).toEqual(["min-spend"]);
    expect(toggleStrategy(["min-spend"], "rent-400")).toEqual(["rent-400"]);
  });
});

describe("suspender o bitcoin por pouco tempo", () => {
  it("devolve à conta os aportes saltados e retoma em fevereiro", () => {
    const r = com(["pause-btc"]);
    expect(mes(r, "Nov 2026").bitcoin).toBe(0);
    expect(mes(r, "Jan 2027").bitcoin).toBe(0);
    expect(mes(r, "Fev 2027").bitcoin).toBe(-a.btcMonthly);
    // Três aportes saltados, e o saldo sobe exactamente isso: a alavanca não
    // inventa dinheiro, só o deixa de mover.
    expect(Math.round(mes(r, "Jan 2027").balance)).toBe(
      Math.round(mes(com([]), "Jan 2027").balance) + 3 * a.btcMonthly
    );
  });

  it("é exclusivo com o adiamento longo", () => {
    expect(toggleStrategy(["delay-btc"], "pause-btc")).toEqual(["pause-btc"]);
  });
});
