import { describe, expect, it } from "vitest";
import { verifyAnswer } from "@shared/intelligence/explain";
import { CALENDAR_2027, TOTAL_2027 } from "./calendar2027";
import { recadosDosLivros } from "./recados";
import type { Book } from "./books";

const livro = (title: string, state: Book["state"] = "lido"): Book => ({
  id: title,
  title,
  author: "",
  state,
  note: "",
  finishedAt: null,
});

const JANEIRO = CALENDAR_2027[0];
const MARCO = CALENDAR_2027[2];

/** Datas de teste, fora e dentro do calendário. */
const ANTES = new Date(2026, 11, 5);
const EM_MARCO = new Date(2027, 2, 10);
const DEPOIS = new Date(2028, 0, 5);

describe("os recados dos livros", () => {
  it("não diz nada que não possa citar, em nenhum dos três anos", () => {
    const estante = [livro(JANEIRO.titles[0]), livro("Outro", "lendo")];
    for (const hoje of [ANTES, EM_MARCO, DEPOIS]) {
      for (const recado of recadosDosLivros(estante, hoje)) {
        expect(
          verifyAnswer(recado.texto, recado.factos, recado.fonte),
          recado.texto
        ).toEqual({ ok: true, invented: [] });
      }
    }
  });

  it("antes de 2027, diz quando começa e com quê", () => {
    const recados = recadosDosLivros([], ANTES);
    const abertura = recados.find(r => r.id === "calendario-por-comecar");

    expect(abertura).toBeDefined();
    expect(abertura!.texto).toContain(String(TOTAL_2027));
    expect(abertura!.texto).toContain(JANEIRO.titles[0]);
    // E não interrompe ninguém: um calendário que ainda não começou não é
    // notícia urgente.
    expect(abertura!.urgencia).toBe(0);
  });

  it("dentro de 2027, o atraso é o que interrompe", () => {
    const recados = recadosDosLivros([], EM_MARCO);
    const atraso = recados.find(r => r.id === "livros-atrasados");

    expect(recados[0].id).toBe("livros-atrasados");
    expect(atraso!.urgencia).toBe(2);
    // Janeiro e Fevereiro inteiros por ler.
    expect(atraso!.factos[0].value).toBe(
      JANEIRO.titles.length + CALENDAR_2027[1].titles.length
    );
  });

  it("o que está lido sai do atraso", () => {
    const todosOsPassados = [...JANEIRO.titles, ...CALENDAR_2027[1].titles];
    const recados = recadosDosLivros(
      todosOsPassados.map(t => livro(t)),
      EM_MARCO
    );
    expect(recados.some(r => r.id === "livros-atrasados")).toBe(false);
  });

  it("o título lido conta mesmo escrito com outra caixa e espaços", () => {
    const recados = recadosDosLivros(
      [livro(`  ${JANEIRO.titles[0].toUpperCase()}  `)],
      EM_MARCO
    );
    const atraso = recados.find(r => r.id === "livros-atrasados")!;
    expect(atraso.factos[0].value).toBe(
      JANEIRO.titles.length + CALENDAR_2027[1].titles.length - 1
    );
  });

  it("diz o que o mês pede e o que vem a seguir", () => {
    const recados = recadosDosLivros([], EM_MARCO);
    const doMes = recados.find(r => r.id === "livros-do-mes")!;
    const aSeguir = recados.find(r => r.id === "livros-a-seguir")!;

    expect(doMes.texto).toContain(MARCO.label);
    expect(doMes.texto).toContain(MARCO.titles[0]);
    expect(aSeguir.texto).toContain(CALENDAR_2027[3].label);
  });

  it("em Dezembro de 2027 não inventa um mês a seguir", () => {
    const recados = recadosDosLivros([], new Date(2027, 11, 20));
    expect(recados.some(r => r.id === "livros-a-seguir")).toBe(false);
    expect(recados.some(r => r.id === "livros-do-mes")).toBe(true);
  });

  it("depois de 2027, fecha a conta", () => {
    const recados = recadosDosLivros([livro(JANEIRO.titles[0])], DEPOIS);
    const fecho = recados.find(r => r.id === "calendario-fechado")!;

    expect(fecho.factos[0].value).toBe(1);
    expect(fecho.texto).toContain(String(TOTAL_2027));
  });

  it("com a estante vazia, cala-se sobre ela", () => {
    expect(recadosDosLivros([], ANTES).some(r => r.id === "estante")).toBe(
      false
    );
  });
});
