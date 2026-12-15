import { describe, expect, it } from "vitest";
import { CENARIO_BASE } from "./fixtures.js";
import { correrPlano, PLANO_VAZIO, type PlanoGuardado } from "./plan";
import { mesDoPlano, proximoRecado, recadosDaSombra } from "./sombra";
import { STRATEGIES } from "./strategies";
import { verifyAnswer } from "../intelligence/explain";

/**
 * Um plano **que fura**, para a sombra ter alguma coisa a dizer.
 *
 * Os pressupostos vêm do cenário congelado e não da semente: a semente deixou
 * de ser um plano — é um marcador, sem acontecimento nenhum — e um plano que
 * não fura não produz o recado que metade destes testes verifica. Ver
 * `docs/atlas/dados-pessoais.md` para a razão de a semente estar vazia.
 */
const corre = (patch: Partial<PlanoGuardado> = {}) =>
  correrPlano({ ...PLANO_VAZIO, assumptions: CENARIO_BASE, ...patch });

/** 5 de Dezembro de 2026 — o sexto mês do plano. */
const DEZEMBRO_2026 = new Date(2026, 11, 5);

describe("o mês do plano", () => {
  it("julho de 2026 é o primeiro", () => {
    expect(mesDoPlano(new Date(2026, 6, 1))).toBe(1);
  });

  it("dezembro de 2031 é o último", () => {
    expect(mesDoPlano(new Date(2031, 11, 31))).toBe(66);
  });

  it("fora do horizonte não é mês nenhum", () => {
    expect(mesDoPlano(new Date(2026, 5, 30))).toBeNull();
    expect(mesDoPlano(new Date(2032, 0, 1))).toBeNull();
  });
});

describe("os recados da sombra", () => {
  it("não diz nada que não possa citar", () => {
    // É a regra inteira do `docs/atlas/sombra.md`, posta a correr. Se uma
    // frase de molde citar um número que ninguém lhe deu, isto falha aqui e
    // não na cara da pessoa.
    for (const recado of recadosDaSombra(corre(), DEZEMBRO_2026)) {
      expect(
        verifyAnswer(recado.texto, recado.factos, recado.fonte),
        recado.texto
      ).toEqual({ ok: true, invented: [] });
    }
  });

  it("cada recado traz uma fonte e um facto", () => {
    const recados = recadosDaSombra(corre(), DEZEMBRO_2026);
    expect(recados.length).toBeGreaterThan(0);
    for (const recado of recados) {
      expect(recado.fonte).not.toBe("");
      expect(recado.factos.length).toBeGreaterThan(0);
    }
  });

  it("vêm por ordem de urgência", () => {
    const urgencias = recadosDaSombra(corre(), DEZEMBRO_2026).map(
      r => r.urgencia
    );
    expect([...urgencias].sort((a, b) => b - a)).toEqual(urgencias);
  });

  it("um buraco no plano é o recado mais urgente", () => {
    // Não é um caso inventado: **o plano de hoje fura**, em Jan/2027, e é a
    // coisa mais importante que a sombra tem para dizer.
    const recados = recadosDaSombra(corre(), DEZEMBRO_2026);

    expect(recados[0].id).toBe("primeiro-negativo");
    expect(recados[0].urgencia).toBe(3);
    // E o aperto cala-se: dizer «o mês mais apertado é X» a seguir a «ficas a
    // zero» empurrava a notícia importante para segundo plano.
    expect(recados.some(r => r.id === "mes-apertado")).toBe(false);
  });

  it("sem buraco, fala do mês mais apertado", () => {
    // Dinheiro a mais para o plano furar. Vai por lançamento e não por
    // `startingBalance`: os saldos reais do extrato substituem o arranque em
    // Ago e Nov/2026, por isso mexer no saldo inicial não chega a Jan/2027.
    const plano = corre({
      overrides: {
        6: { entries: [{ id: "folga", label: "Folga", amount: 20_000 }] },
      },
    });
    const recados = recadosDaSombra(plano, DEZEMBRO_2026);

    expect(recados.some(r => r.id === "primeiro-negativo")).toBe(false);
    expect(recados.some(r => r.id === "mes-apertado")).toBe(true);
  });

  it("nomeia as alavancas ligadas sem inventar os números dos nomes", () => {
    // Metade das alavancas traz números no nome («Gastar o mínimo (€800/mês)»),
    // e é o caso que quebrava o verificador.
    const comNumero = STRATEGIES.find(s => /\d/.test(s.label));
    expect(comNumero).toBeDefined();

    const recados = recadosDaSombra(
      corre({ strategies: [comNumero!.id] }),
      DEZEMBRO_2026
    );
    const alavancas = recados.find(r => r.id === "alavancas-ligadas");

    expect(alavancas).toBeDefined();
    expect(alavancas!.texto).toContain(comNumero!.label);
    expect(verifyAnswer(alavancas!.texto, alavancas!.factos, alavancas!.fonte).ok)
      .toBe(true);
  });

  it("conta o lançamento mais pesado do mês, não o mais recente", () => {
    const plano = corre({
      overrides: {
        6: {
          entries: [
            { id: "a", label: "Café", amount: -3 },
            { id: "b", label: "Portátil", amount: -1200 },
            { id: "c", label: "Livro", amount: -20 },
          ],
        },
      },
    });
    const recado = recadosDaSombra(plano, DEZEMBRO_2026).find(
      r => r.id === "lancamento"
    );

    expect(recado?.texto).toContain("Portátil");
    expect(recado?.texto).toContain("1.200");
  });

  it("fora do horizonte, não fala do mês corrente", () => {
    const recados = recadosDaSombra(corre(), new Date(2035, 0, 1));
    expect(recados.some(r => r.id === "poupanca-do-mes")).toBe(false);
    // Mas continua a ter o que dizer sobre o plano inteiro.
    expect(recados.some(r => r.id === "saldo-final")).toBe(true);
  });
});

describe("o recado a seguir", () => {
  it("é o mais urgente que ainda não saiu", () => {
    const recados = recadosDaSombra(corre(), DEZEMBRO_2026);
    const primeiro = proximoRecado(recados, [])!;
    const segundo = proximoRecado(recados, [primeiro.id])!;

    expect(primeiro.id).toBe(recados[0].id);
    expect(segundo.id).toBe(recados[1].id);
  });

  it("depois de dizer tudo, recomeça pelo mais urgente", () => {
    const recados = recadosDaSombra(corre(), DEZEMBRO_2026);
    const todos = recados.map(r => r.id);
    expect(proximoRecado(recados, todos)!.id).toBe(recados[0].id);
  });

  it("sem recados, cala-se", () => {
    expect(proximoRecado([], [])).toBeNull();
  });
});
