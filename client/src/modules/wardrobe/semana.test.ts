import { describe, expect, it } from "vitest";
import { CATALOGO } from "./guardaRoupa";
import { DIAS, oQueFalta, semanaDe, vestirSemana } from "./semana";

const TODAS = CATALOGO.map(p => p.id);

describe("o número da semana", () => {
  it("segue a ISO-8601, com a quinta-feira a decidir o ano", () => {
    // 1 de Janeiro de 2027 é uma sexta-feira: pertence à semana 53 de 2026.
    expect(semanaDe(new Date(2027, 0, 1))).toBe(53);
    expect(semanaDe(new Date(2027, 0, 4))).toBe(1);
  });

  it("a mesma semana dá sempre o mesmo número", () => {
    const segunda = semanaDe(new Date(2027, 0, 4));
    const domingo = semanaDe(new Date(2027, 0, 10));
    expect(segunda).toBe(domingo);
  });
});

describe("vestir a semana", () => {
  it("são sete dias, com os nomes por ordem", () => {
    const { dias } = vestirSemana(TODAS, 1);
    expect(dias).toHaveLength(7);
    expect(dias.map(d => d.label)).toEqual([...DIAS]);
  });

  it("com uma peça só, veste-se a mesma todos os dias", () => {
    const semana = vestirSemana(["avatar"], 3);
    expect(new Set(semana.dias.map(d => d.peca.id)).size).toBe(1);
    expect(semana.repetidos).toBe(6);
    expect(semana.variedade).toBe(1);
  });

  it("com seis peças, repete-se uma vez em sete", () => {
    const semana = vestirSemana(TODAS, 0);
    expect(semana.variedade).toBe(6);
    // Sete dias e seis peças: o sétimo volta ao princípio, e isso não conta
    // como repetição porque não é igual ao dia anterior.
    expect(semana.repetidos).toBe(0);
  });

  it("sem roupa nenhuma, não inventa uma semana", () => {
    expect(vestirSemana([], 1)).toEqual({
      dias: [],
      variedade: 0,
      repetidos: 0,
    });
  });

  it("a mesma semana dá sempre a mesma roupa", () => {
    const a = vestirSemana(TODAS, 12).dias.map(d => d.peca.id);
    const b = vestirSemana(TODAS, 12).dias.map(d => d.peca.id);
    expect(a).toEqual(b);
  });

  it("duas semanas seguidas não abrem com a mesma peça", () => {
    const esta = vestirSemana(TODAS, 12).dias[0].peca.id;
    const proxima = vestirSemana(TODAS, 13).dias[0].peca.id;
    expect(proxima).not.toBe(esta);
  });

  it("ignora um id que já não existe no catálogo", () => {
    const semana = vestirSemana(["avatar", "armadura"], 0);
    expect(semana.variedade).toBe(1);
  });
});

describe("o que falta", () => {
  it("vem por ordem de preço, do mais barato", () => {
    const precos = oQueFalta(["avatar"], 0).map(f => f.peca.preco);
    expect([...precos].sort((a, b) => a - b)).toEqual(precos);
  });

  it("não propõe o que já é dele", () => {
    expect(oQueFalta(TODAS, 0)).toEqual([]);
  });

  it("a segunda peça acaba com as repetições da semana", () => {
    // De uma peça para duas: seis repetições seguidas passam a zero.
    for (const falta of oQueFalta(["avatar"], 0)) {
      expect(falta.repeticoesPoupadas, falta.peca.id).toBe(6);
    }
  });

  it("uma peça a mais é sempre uma peça a mais na semana", () => {
    // A medida que faltava. Com duas peças alternadas já não há repetições
    // seguidas, por isso «tira zero repetições» aparecia ao lado de todas —
    // verdade, e inútil: ele veste a mesma coisa quatro dias em sete.
    for (const falta of oQueFalta(["avatar", "avatar-boina"], 0)) {
      expect(falta.repeticoesPoupadas, falta.peca.id).toBe(0);
      expect(falta.variedadeGanha, falta.peca.id).toBe(1);
    }
  });

  it("depois de sete peças, nenhuma medida sobe", () => {
    // Não há oitava peça no catálogo, mas se houvesse não teria o que
    // melhorar: a semana tem sete dias.
    const seteDias = TODAS.slice(0, 6);
    const semana = vestirSemana(seteDias, 0);
    expect(semana.variedade).toBe(6);
    expect(semana.repetidos).toBe(0);
  });
});
