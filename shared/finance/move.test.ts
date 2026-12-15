import { describe, expect, it } from "vitest";
import { PLANO_OUTUBRO, REAIS_OUTUBRO } from "./fixtures.js";
import { evaluateRent, solveMaxRent } from "./move.js";
import type { Assumptions } from "./types.js";

/** Mudança em Jan/2027, que é o cenário em discussão. */
const base: Assumptions = { ...PLANO_OUTUBRO, moveMonth: 7 };
const PRECO = 220000;

describe("aluguel vs plano", () => {
  it("mede o que sobra em cada nível", () => {
    const r500 = evaluateRent(base, 500, PRECO, REAIS_OUTUBRO);
    const r1200 = evaluateRent(base, 1200, PRECO, REAIS_OUTUBRO);
    expect(Math.round(r500.monthlySlack)).toBe(1247);
    expect(Math.round(r1200.monthlySlack)).toBe(519);
    // A taxa de poupança cai com o aluguel, e é essa a relação que interessa —
    // o valor absoluto depende da renda do cenário, o sentido não.
    expect(r500.savingsRate).toBeGreaterThan(0.5);
    expect(r1200.savingsRate).toBeLessThan(r500.savingsRate / 2);
  });

  it("calcula o adiantamento sobre o aluguel novo", () => {
    const r = evaluateRent(base, 1000, PRECO, REAIS_OUTUBRO);
    // 3 meses do aluguel de 2027: 1000 × 1,04 × 3.
    expect(Math.round(r.advance)).toBe(3120);
  });

  it("cada €100 de aluguel custa cerca de €7.000 de património", () => {
    const a = evaluateRent(base, 800, PRECO, REAIS_OUTUBRO);
    const b = evaluateRent(base, 900, PRECO, REAIS_OUTUBRO);
    const custo = a.finalNetWorth - b.finalNetWorth;
    expect(Math.round(custo)).toBe(7072);
  });

  it("aluguéis maiores exigem mais empréstimo", () => {
    const a = evaluateRent(base, 800, PRECO, REAIS_OUTUBRO)!;
    const b = evaluateRent(base, 1200, PRECO, REAIS_OUTUBRO)!;
    expect(b.loanNeeded!).toBeGreaterThan(a.loanNeeded!);
  });
});

describe("teto do aluguel", () => {
  const ceiling = solveMaxRent(base, PRECO, 50, 2000, REAIS_OUTUBRO)!;

  it("fica em €700 — abaixo da faixa de mercado", () => {
    expect(ceiling).toBe(750);
    expect(ceiling).toBeLessThan(800);
  });

  it("no teto a casa ainda acontece; um degrau acima, não", () => {
    expect(
      evaluateRent(base, ceiling, PRECO, REAIS_OUTUBRO).houseMonth
    ).not.toBeNull();
    expect(
      evaluateRent(base, ceiling + 50, PRECO, REAIS_OUTUBRO).houseMonth
    ).toBeNull();
  });

  it("a preço de mercado a compra sai do horizonte", () => {
    for (const rent of [800, 1000, 1200]) {
      expect(
        evaluateRent(base, rent, PRECO, REAIS_OUTUBRO).houseMonth
      ).toBeNull();
    }
  });

  it("sobe se a casa for mais barata", () => {
    const barata = solveMaxRent(base, 180000, 50, 2000, REAIS_OUTUBRO)!;
    expect(barata).toBeGreaterThan(ceiling);
  });
});
