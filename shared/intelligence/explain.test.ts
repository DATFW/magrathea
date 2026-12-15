import { describe, expect, it } from "vitest";
import {
  buildPrompt,
  extractNumbers,
  knownNumbers,
  MAX_FACTS,
  verifyAnswer,
  type Fact,
} from "./explain.js";

const FACTOS: Fact[] = [
  {
    id: "pior-mes",
    label: "saldo do pior mês, Fev 2027",
    value: -1843,
    unit: "EUR",
  },
  { id: "negativos", label: "meses abaixo de zero", value: 2, unit: "count" },
  { id: "final", label: "património no fim do plano", value: 81765, unit: "EUR" },
];

describe("extrair números de um texto em português", () => {
  it("EX-01 lê o ponto de milhar e a vírgula decimal", () => {
    expect(extractNumbers("1.843")).toContain(1843);
    expect(extractNumbers("1.843,50")).toContain(1843.5);
    expect(extractNumbers("81.765 €")).toContain(81765);
  });

  it("EX-02 lê o número sem separadores e com espaço", () => {
    expect(extractNumbers("1843")).toContain(1843);
    expect(extractNumbers("1 843")).toContain(1843);
  });

  it("EX-03 o sinal não muda o número: a grandeza é que conta", () => {
    // «−1.843 €» e «1.843 negativos» dizem o mesmo, e um verificador que os
    // tratasse como dois números diferentes rejeitaria a segunda forma.
    expect(extractNumbers("-1.843")).toContain(1843);
    expect(extractNumbers("1.843 negativos")).toContain(1843);
  });

  it("EX-04 apanha a percentagem e o ordinal escrito com algarismo", () => {
    expect(extractNumbers("33%")).toContain(33);
    expect(extractNumbers("o 3º mês")).toContain(3);
  });

  it("EX-05 um texto sem números dá uma lista vazia", () => {
    expect(extractNumbers("o plano não fecha, e a causa é a saída")).toEqual([]);
  });
});

describe("o que conta como número conhecido", () => {
  it("EX-06 os valores dos factos", () => {
    const conhecidos = knownNumbers(FACTOS, "");
    expect(conhecidos.has(1843)).toBe(true);
    expect(conhecidos.has(81765)).toBe(true);
  });

  it("EX-07 e os números que estão nos rótulos", () => {
    // O rótulo diz «Fev 2027». Se 2027 não fosse conhecido, qualquer resposta
    // que nomeasse o mês era acusada de inventar — e nomear o mês é
    // exactamente o que se quer que ela faça.
    expect(knownNumbers(FACTOS, "").has(2027)).toBe(true);
  });

  it("EX-08 e os da própria pergunta", () => {
    const conhecidos = knownNumbers(FACTOS, "o que acontece se eu poupar 300 €?");
    expect(conhecidos.has(300)).toBe(true);
  });
});

describe("verificar que o modelo não inventou números", () => {
  it("EX-09 uma resposta que só usa os números dados passa", () => {
    const veredicto = verifyAnswer(
      "O plano não fecha: dois meses ficam abaixo de zero e o pior é Fev 2027, com -1.843 €.",
      FACTOS,
      ""
    );

    expect(veredicto.ok).toBe(true);
    expect(veredicto.invented).toEqual([]);
  });

  it("EX-10 um número que não foi dado é uma violação", () => {
    const veredicto = verifyAnswer(
      "Com mais 400 € por mês o plano fechava.",
      FACTOS,
      ""
    );

    expect(veredicto.ok).toBe(false);
    expect(veredicto.invented).toContain(400);
  });

  it("EX-11 arredondar é inventar", () => {
    // É o caso que justifica a invariante inteira. «Cerca de 1.800 €» soa
    // inofensivo e é um número que não existe em lado nenhum do plano.
    const veredicto = verifyAnswer("O pior mês fica em cerca de 1.800 €.", FACTOS, "");

    expect(veredicto.ok).toBe(false);
    expect(veredicto.invented).toContain(1800);
  });

  it("EX-12 uma explicação sem números nenhuns é válida", () => {
    const veredicto = verifyAnswer(
      "O plano não fecha porque a saída grande cai num mês em que a conta ainda não recuperou.",
      FACTOS,
      ""
    );

    expect(veredicto.ok).toBe(true);
  });

  it("EX-13 a mesma grandeza com formatação diferente passa", () => {
    const veredicto = verifyAnswer("O pior mês é 1843 negativos.", FACTOS, "");

    expect(veredicto.ok).toBe(true);
  });

  it("EX-14 cada número inventado aparece uma só vez", () => {
    const veredicto = verifyAnswer("400 e 400 e 400.", FACTOS, "");

    expect(veredicto.invented).toEqual([400]);
  });
});

describe("o que esta verificação não apanha", () => {
  it("EX-19 um número escrito por extenso passa sem ser visto", () => {
    // **Limitação conhecida, não defeito por descobrir.**
    //
    // O verificador lê algarismos. «Com mais quatrocentos euros por mês o
    // plano fechava» é a mesma invenção que o EX-10 apanha, escrita de outra
    // maneira, e passa.
    //
    // Fica assim de propósito. Uma lista de numerais portugueses por extenso
    // apanharia este caso e falharia noutro («um plano», «uma saída»), e um
    // verificador que rejeita texto correcto é pior do que um que deixa passar
    // um caso raro: ninguém o usa e a garantia morre.
    //
    // O que torna isto suportável é o prompt mandar escrever os números como
    // foram dados — em algarismos. Uma resposta cheia de números por extenso
    // já desobedeceu, e isso vê-se a olho.
    const veredicto = verifyAnswer(
      "Com mais quatrocentos euros por mês o plano fechava.",
      FACTOS,
      ""
    );

    expect(veredicto.ok).toBe(true);
  });

  it("EX-20 mas a mesma frase com algarismos é apanhada", () => {
    const veredicto = verifyAnswer(
      "Com mais 400 euros por mês o plano fechava.",
      FACTOS,
      ""
    );

    expect(veredicto.ok).toBe(false);
  });
});

describe("o prompt", () => {
  it("EX-15 leva os factos com rótulo e valor", () => {
    const prompt = buildPrompt("porque é que não fecha?", FACTOS);

    expect(prompt.user).toContain("porque é que não fecha?");
    expect(prompt.user).toContain("saldo do pior mês, Fev 2027");
    expect(prompt.user).toContain("1.843");
  });

  it("EX-16 a regra dos números está no sistema, não no pedido", () => {
    // A instrução é da casa e não do utilizador: posta no `user`, uma pergunta
    // seguinte podia contradizê-la.
    const prompt = buildPrompt("explica", FACTOS);

    expect(prompt.system).toBeTruthy();
    expect(prompt.system?.toLowerCase()).toContain("número");
  });

  it("EX-17 recusa uma lista de factos vazia", () => {
    expect(() => buildPrompt("explica", [])).toThrow(/facts/i);
  });

  it("EX-18 recusa factos a mais", () => {
    const muitos: Fact[] = Array.from({ length: MAX_FACTS + 1 }, (_, i) => ({
      id: `f${i}`,
      label: `facto ${i}`,
      value: i,
      unit: "count" as const,
    }));

    expect(() => buildPrompt("explica", muitos)).toThrow(/facts/i);
  });
});
