import { describe, expect, it } from "vitest";
import type { Recado, Urgencia } from "./recado";
import { assinaturaDe, mudou, vigiar } from "./vigia";

const recado = (
  id: string,
  urgencia: Urgencia,
  ...valores: number[]
): Recado => ({
  id,
  texto: `${id}: ${valores.join(", ")}`,
  fonte: "o livro-razão, no banco",
  factos: valores.map((value, i) => ({
    id: `${id}-${i}`,
    label: id,
    value,
    unit: "EUR" as const,
  })),
  urgencia,
});

const BURACO = recado("primeiro-negativo", 3, -1769.6);
const APERTO = recado("mes-apertado", 2, 120);
const FIM = recado("saldo-final", 0, 81764.99);

describe("a vigia", () => {
  it("interrompe da primeira vez", () => {
    const { interromper, visto } = vigiar([BURACO, FIM], {});
    expect(interromper.map(r => r.id)).toEqual(["primeiro-negativo"]);
    expect(visto).toEqual({ "primeiro-negativo": [-1769.6] });
  });

  it("não volta a interromper com a mesma notícia", () => {
    const primeira = vigiar([BURACO, FIM], {});
    const segunda = vigiar([BURACO, FIM], primeira.visto);
    expect(segunda.interromper).toEqual([]);
  });

  it("interrompe outra vez quando o número muda", () => {
    const primeira = vigiar([BURACO], {});
    const pior = recado("primeiro-negativo", 3, -1804.6);
    expect(vigiar([pior], primeira.visto).interromper).toHaveLength(1);
  });

  it("um cêntimo de arredondamento não acorda ninguém", () => {
    const primeira = vigiar([BURACO], {});
    const quase = recado("primeiro-negativo", 3, -1769.602);
    expect(vigiar([quase], primeira.visto).interromper).toEqual([]);
  });

  it("o que não é grave não interrompe, por muito que mude", () => {
    const primeira = vigiar([FIM], {});
    expect(primeira.interromper).toEqual([]);
    const outro = recado("saldo-final", 0, 1);
    expect(vigiar([outro], primeira.visto).interromper).toEqual([]);
  });

  it("um recado que desaparece e volta é notícia outra vez", () => {
    // O buraco de Janeiro tapado e aberto outra vez tem de voltar a acordar
    // alguém: é o caso que um registo que só cresce deixava passar em silêncio.
    const comBuraco = vigiar([BURACO, APERTO], {});
    const tapado = vigiar([APERTO], comBuraco.visto);
    expect(tapado.visto).not.toHaveProperty("primeiro-negativo");

    const voltou = vigiar([BURACO, APERTO], tapado.visto);
    expect(voltou.interromper.map(r => r.id)).toEqual(["primeiro-negativo"]);
  });

  it("interrompe por vários de uma vez, pela ordem que recebeu", () => {
    const { interromper } = vigiar([BURACO, APERTO, FIM], {});
    expect(interromper.map(r => r.id)).toEqual([
      "primeiro-negativo",
      "mes-apertado",
    ]);
  });

  it("o limiar dá para apertar e aliviar", () => {
    expect(vigiar([FIM], {}, 0).interromper).toHaveLength(1);
    expect(vigiar([APERTO], {}, 3).interromper).toHaveLength(0);
  });

  it("a assinatura são os números, não o texto", () => {
    // O texto muda quando eu mexo numa frase de molde; os números só mudam
    // quando o plano muda. Guardar o texto fazia a sombra interromper toda a
    // gente por causa de um commit meu.
    const comOutroTexto = { ...BURACO, texto: "outra maneira de o dizer" };
    expect(assinaturaDe(comOutroTexto)).toEqual(assinaturaDe(BURACO));
    expect(mudou(comOutroTexto, { "primeiro-negativo": [-1769.6] })).toBe(false);
  });
});
