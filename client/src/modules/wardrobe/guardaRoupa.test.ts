import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  CATALOGO,
  CHAVE_GUARDA_ROUPA,
  DE_RAIZ,
  pecaDe,
  pecasCompradas,
  registarCompra,
  temPeca,
} from "./guardaRoupa";

/**
 * Um `localStorage` de mentira.
 *
 * A corrida de testes é Node sem DOM — o `vitest.config.ts` não põe ambiente
 * nenhum, de propósito, porque quase tudo o que se testa é função pura. Este
 * módulo não é: a posse de uma peça é estado guardado, e é exactamente aí que
 * mora o risco de se vestir o que não se pagou.
 */
function fingirArmazenamento(inicial: Record<string, string> = {}) {
  const dados = new Map(Object.entries(inicial));
  return {
    getItem: (k: string) => dados.get(k) ?? null,
    setItem: (k: string, v: string) => void dados.set(k, v),
    removeItem: (k: string) => void dados.delete(k),
    clear: () => dados.clear(),
    key: () => null,
    length: 0,
  } as unknown as Storage;
}

const anterior = (globalThis as { localStorage?: Storage }).localStorage;

const porStorage = (s: Storage) =>
  Object.defineProperty(globalThis, "localStorage", {
    value: s,
    configurable: true,
    writable: true,
  });

beforeEach(() => porStorage(fingirArmazenamento()));
afterEach(() => porStorage(anterior as Storage));

describe("o catálogo", () => {
  it("tem exactamente uma peça de raiz, e é grátis", () => {
    expect(DE_RAIZ).toEqual(["avatar"]);
    expect(pecaDe("avatar")!.preco).toBe(0);
  });

  it("tudo o resto custa dinheiro", () => {
    // É a regra estrutural: se não custa nada, não vai para o mundo.
    for (const peca of CATALOGO.filter(p => !DE_RAIZ.includes(p.id))) {
      expect(peca.preco, peca.id).toBeGreaterThan(0);
    }
  });

  it("cada peça diz o que escreve no livro-razão", () => {
    for (const peca of CATALOGO) {
      expect(peca.rotulo, peca.id).not.toBe("");
    }
  });
});

describe("o que está pago", () => {
  it("começa com o que é de raiz", () => {
    expect(pecasCompradas()).toEqual(DE_RAIZ);
    expect(temPeca("avatar")).toBe(true);
    expect(temPeca("avatar-cartola")).toBe(false);
  });

  it("uma compra fica guardada", () => {
    expect(registarCompra("avatar-boina")).toBe(true);
    expect(temPeca("avatar-boina")).toBe(true);
  });

  it("comprar duas vezes não lança duas vezes", () => {
    // O `false` é o que impede o painel de somar a despesa outra vez.
    expect(registarCompra("avatar-boina")).toBe(true);
    expect(registarCompra("avatar-boina")).toBe(false);
    expect(pecasCompradas().filter(id => id === "avatar-boina")).toHaveLength(
      1
    );
  });

  it("uma peça que não existe não se compra", () => {
    expect(registarCompra("coroa-de-ouro")).toBe(false);
    expect(pecasCompradas()).toEqual(DE_RAIZ);
  });

  it("as de raiz entram mesmo que o que está guardado as esqueça", () => {
    // Ficar sem nada para vestir por causa de um `localStorage` estranho é um
    // beco sem saída, e não há aqui nada a defender: elas são grátis.
    porStorage(
      fingirArmazenamento({
        [CHAVE_GUARDA_ROUPA]: JSON.stringify(["avatar-azul"]),
      })
    );
    expect(pecasCompradas()).toEqual(["avatar", "avatar-azul"]);
  });

  it("aguenta lixo guardado sem ficar sem roupa", () => {
    for (const lixo of ["{", "null", '"avatar-azul"', '[1,2,{"a":3}]']) {
      porStorage(fingirArmazenamento({ [CHAVE_GUARDA_ROUPA]: lixo }));
      expect(pecasCompradas(), lixo).toEqual(DE_RAIZ);
    }
  });

  it("não repete uma peça registada duas vezes por outra via", () => {
    porStorage(
      fingirArmazenamento({
        [CHAVE_GUARDA_ROUPA]: JSON.stringify([
          "avatar-boina",
          "avatar-boina",
          "avatar",
        ]),
      })
    );
    expect(pecasCompradas()).toEqual(["avatar", "avatar-boina"]);
  });

  it("ignora ids que já não existem no catálogo", () => {
    porStorage(
      fingirArmazenamento({
        [CHAVE_GUARDA_ROUPA]: JSON.stringify(["capa-de-chuva", "avatar-curto"]),
      })
    );
    expect(pecasCompradas()).toEqual(["avatar", "avatar-curto"]);
  });
});
