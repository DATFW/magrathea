import { describe, expect, it } from "vitest";
import { CENARIO_BASE } from "./fixtures.js";
import { buildSurface, DEFAULT_LOANS, DEFAULT_RENTS } from "./surface.js";

const REAIS_HOJE = { 2: 3700, 5: 4300 };

describe("buildSurface", () => {
  const surface = buildSurface(CENARIO_BASE, { balances: REAIS_HOJE });

  it("tem um ponto por combinação dos dois eixos", () => {
    expect(surface.grid).toHaveLength(DEFAULT_RENTS.length);
    expect(surface.grid[0]).toHaveLength(DEFAULT_LOANS.length);
  });

  it("os eixos cobrem a faixa de mercado", () => {
    expect(surface.rents.min).toBe(400);
    expect(surface.rents.max).toBe(1200);
    expect(surface.loans.min).toBe(0);
  });

  it("um aluguel mais caro nunca melhora o saldo mínimo", () => {
    // Monotonia no eixo do aluguel: a superfície só desce da esquerda para a
    // direita. Uma subida aqui seria sinal de erro no motor, não um resultado.
    for (let loan = 0; loan < DEFAULT_LOANS.length; loan++) {
      for (let rent = 1; rent < DEFAULT_RENTS.length; rent++) {
        expect(
          surface.grid[rent][loan].lowestBalance,
          `aluguel ${DEFAULT_RENTS[rent]} vs ${DEFAULT_RENTS[rent - 1]}`
        ).toBeLessThanOrEqual(surface.grid[rent - 1][loan].lowestBalance + 0.01);
      }
    }
  });

  /**
   * O eixo do empréstimo NÃO é monótono, e esta foi a surpresa da superfície.
   *
   * Pedir mais dinheiro alivia o aperto inicial, mas as prestações afundam os
   * meses seguintes. A partir de certo valor o ponto mais apertado muda de
   * sítio — deixa de ser a saída dos €8.000 e passa a ser o meio do prazo do
   * empréstimo — e o saldo mínimo volta a descer. Existe um ótimo no interior,
   * não no extremo.
   */
  /**
   * O eixo do empréstimo NÃO é monótono, e foi a superfície que o mostrou.
   *
   * Até ao equilíbrio, pedir mais alivia. Depois, o saldo mínimo deixa de ser a
   * saída dos €8.000 e passa a ser um mês do meio do prazo, onde as prestações
   * estão a drenar — e aí pedir mais volta a piorar. Com o aluguel no topo do
   * mercado, €1.200, o efeito chega a ser visível: de €5.000 para cima, cada
   * mil euros pedidos tiram cerca de €128 ao ponto mais apertado.
   *
   * A consequência prática é que não há «pedir com folga»: acima do mínimo
   * viável, o empréstimo extra não compra segurança nenhuma, só juros.
   */
  it("acima do equilíbrio, pedir mais volta a piorar o saldo mínimo", () => {
    const caro = surface.grid[surface.rents.values.indexOf(1200)];
    const linha = caro.map(point => point.lowestBalance);
    const recuos = linha.filter(
      (valor, i) => i > 0 && valor < linha[i - 1] - 0.01
    );

    expect(recuos.length).toBeGreaterThan(0);
    expect(linha[linha.length - 1]).toBeLessThan(Math.max(...linha));
  });

  /**
   * O saldo mínimo satura no saldo real mais baixo já registado — €3.700 em
   * Ago/2026 — porque um mês fechado é um facto e nenhum empréstimo futuro o
   * muda. A partir daí a superfície é plana: pedir mais só paga juros.
   *
   * Não é um defeito da métrica, é o seu teto. Mas quem lê a superfície tem de
   * o saber, senão interpreta o planalto como «já não faz diferença» quando o
   * que diz é «já não faz diferença a esta métrica».
   */
  it("o saldo mínimo satura no saldo real mais baixo", () => {
    const piorSaldoReal = Math.min(...Object.values(REAIS_HOJE));
    expect(surface.highest).toBe(piorSaldoReal);

    // Com o aluguel mais baixo da grelha o planalto chega ao teto; com os
    // caros, nunca lá chega, porque o meio do plano fica abaixo dele.
    const barato = surface.grid[0].map(point => point.lowestBalance);
    expect(barato[barato.length - 1]).toBe(piorSaldoReal);
  });

  it("até ao equilíbrio, pedir mais ainda melhora", () => {
    for (let rent = 0; rent < DEFAULT_RENTS.length; rent++) {
      const limite = surface.breakEven[rent].loan;
      if (limite === null) continue;
      const ate = DEFAULT_LOANS.indexOf(limite);
      for (let loan = 1; loan <= ate; loan++) {
        expect(
          surface.grid[rent][loan].lowestBalance,
          `aluguel ${DEFAULT_RENTS[rent]}, empréstimo ${DEFAULT_LOANS[loan]}`
        ).toBeGreaterThanOrEqual(
          surface.grid[rent][loan - 1].lowestBalance - 0.01
        );
      }
    }
  });

  it("a linha de equilíbrio é o menor empréstimo viável", () => {
    for (let rent = 0; rent < DEFAULT_RENTS.length; rent++) {
      const limite = surface.breakEven[rent].loan;
      if (limite === null) {
        // Nenhum ponto da linha fecha a conta.
        expect(
          surface.grid[rent].every(point => point.lowestBalance < 0)
        ).toBe(true);
        continue;
      }
      const indice = DEFAULT_LOANS.indexOf(limite);
      expect(surface.grid[rent][indice].lowestBalance).toBeGreaterThanOrEqual(0);
      // E nenhum anterior serve — é por isso que é o mínimo.
      for (let loan = 0; loan < indice; loan++) {
        expect(surface.grid[rent][loan].lowestBalance).toBeLessThan(0);
      }
    }
  });

  it("pedir mais emprestado custa património", () => {
    const semEmprestimo = surface.grid[0][0];
    const comEmprestimo = surface.grid[0][DEFAULT_LOANS.length - 1];
    expect(comEmprestimo.finalNetWorth).toBeLessThan(
      semEmprestimo.finalNetWorth
    );
  });

  it("a linha de equilíbrio sobe com o aluguel", () => {
    const pedidos = surface.breakEven
      .filter(point => point.loan !== null)
      .map(point => point.loan as number);

    for (let i = 1; i < pedidos.length; i++) {
      expect(pedidos[i]).toBeGreaterThanOrEqual(pedidos[i - 1]);
    }
  });

  it("a prestação é zero quando não se pede nada", () => {
    expect(surface.grid[0][0].instalment).toBe(0);
    expect(surface.grid[0][1].instalment).toBeGreaterThan(0);
  });

  it("respeita eixos próprios", () => {
    const pequena = buildSurface(CENARIO_BASE, {
      rents: [500, 900],
      loans: [0, 5000],
      balances: REAIS_HOJE,
    });
    expect(pequena.grid).toHaveLength(2);
    expect(pequena.grid[0]).toHaveLength(2);
    expect(pequena.grid[1][0].rent).toBe(900);
  });
});
