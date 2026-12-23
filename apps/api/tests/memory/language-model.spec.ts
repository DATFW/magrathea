import { describe, expect, it } from "vitest";
import {
  assertEmbedding,
  EMBEDDING_DIMENSIONS,
} from "../../src/intelligence/language-model.js";
import { ollamaModel } from "../../src/intelligence/ollama.js";

/**
 * Cenários LM de `api/docs/specs/memory.md`.
 *
 * Sem rede: o `fetch` é injetado. O que se prova aqui é a guarda que impede uma
 * memória inteira de ficar errada sem ninguém ver — com os vetores noutra
 * ordem, nada falha, a busca continua a devolver resultados ordenados com
 * confiança, e os embeddings são imutáveis.
 */
function vector(fill = 0.1, length = EMBEDDING_DIMENSIONS): number[] {
  return Array.from({ length }, () => fill);
}

interface Recorded {
  url: string;
  body: Record<string, unknown>;
}

/** `fetch` falso que grava os pedidos e responde o que lhe for dado. */
function fakeFetch(responder: (call: Recorded, index: number) => unknown) {
  const calls: Recorded[] = [];

  const call = (async (url: string | URL, init?: RequestInit) => {
    const recorded: Recorded = {
      url: String(url),
      body: JSON.parse(String(init?.body ?? "{}")),
    };
    calls.push(recorded);

    const outcome = responder(recorded, calls.length - 1);
    if (outcome instanceof Response) return outcome;

    return new Response(JSON.stringify(outcome), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  }) as unknown as typeof globalThis.fetch;

  return { call, calls };
}

describe("LM-01 a LM-05 a guarda da forma", () => {
  it("LM-01 a contagem e a dimensão certas passam", () => {
    const result = { vectors: [vector(), vector()], model: "nomic" };

    expect(assertEmbedding(result, 2)).toBe(result);
  });

  it("LM-02 menos vetores que textos rebenta, nomeando as duas contagens", () => {
    expect(() =>
      assertEmbedding({ vectors: [vector()], model: "nomic" }, 3)
    ).toThrow(/expected 3 vectors, received 1/);
  });

  it("LM-03 mais vetores que textos também rebenta", () => {
    // Menos é ruidoso no insert; mais é silencioso, e emparelha os primeiros
    // textos com vetores que podem ser de outros.
    expect(() =>
      assertEmbedding({ vectors: [vector(), vector()], model: "nomic" }, 1)
    ).toThrow(/expected 1 vectors, received 2/);
  });

  it("LM-04 uma dimensão errada rebenta, nomeando-a", () => {
    expect(() =>
      assertEmbedding(
        { vectors: [vector(), vector(0.1, 1024)], model: "nomic" },
        2
      )
    ).toThrow(/dimension mismatch at 1: expected 768, received 1024/);
  });

  it("LM-05 um componente não finito rebenta", () => {
    for (const mau of [Number.NaN, Number.POSITIVE_INFINITY]) {
      const quebrado = vector();
      quebrado[17] = mau;

      expect(() =>
        assertEmbedding({ vectors: [quebrado], model: "nomic" }, 1)
      ).toThrow(/non-finite/);
    }
  });

  it("um resultado sem modelo rebenta: não há como gravá-lo", () => {
    // A coluna `model` é um predicado da busca, não uma nota. Um vetor sem
    // modelo nunca voltaria a ser encontrado.
    expect(() =>
      assertEmbedding({ vectors: [vector()], model: "" }, 1)
    ).toThrow(/no model/);
  });
});

describe("LM-06 a LM-09 o adaptador do Ollama", () => {
  it("LM-06 faz um pedido por texto, pela ordem dos textos", async () => {
    const { call, calls } = fakeFetch(recorded => ({
      // O vetor leva o texto codificado no primeiro componente, para a
      // asserção poder verificar o emparelhamento e não só a contagem.
      embedding: vector(Number(String(recorded.body.prompt).slice(-1))),
    }));

    const model = ollamaModel({
      url: "http://localhost:11434",
      model: "nomic-embed-text",
      fetch: call,
    });

    const result = await model.embed(["texto 1", "texto 2", "texto 3"]);

    expect(calls).toHaveLength(3);
    expect(calls.map(c => c.body.prompt)).toEqual([
      "texto 1",
      "texto 2",
      "texto 3",
    ]);
    // Sem lote, não há ordem de lote que possa vir trocada.
    expect(result.vectors.map(v => v[0])).toEqual([1, 2, 3]);
    expect(result.model).toBe("nomic-embed-text");
  });

  it("LM-07 o corpo leva o modelo configurado e o caminho é o de embeddings", async () => {
    const { call, calls } = fakeFetch(() => ({ embedding: vector() }));

    await ollamaModel({
      url: "http://localhost:11434/",
      model: "nomic-embed-text",
      fetch: call,
    }).embed(["um"]);

    expect(calls[0].url).toBe("http://localhost:11434/api/embeddings");
    expect(calls[0].body).toEqual({
      model: "nomic-embed-text",
      prompt: "um",
    });
  });

  it("LM-08 um estado não-200 rebenta com o estado na mensagem", async () => {
    // 404 é o modelo não descarregado e 500 é o modelo a rebentar: dois
    // problemas sem nada em comum, e a mensagem tem de os distinguir.
    for (const status of [404, 500, 503]) {
      const { call } = fakeFetch(() => new Response("nope", { status }));

      await expect(
        ollamaModel({
          url: "http://localhost:11434",
          model: "nomic",
          fetch: call,
        }).embed(["um"])
      ).rejects.toThrow(new RegExp(`status ${status}`));
    }
  });

  it("LM-09 uma resposta sem `embedding` rebenta", async () => {
    for (const corpo of [
      {},
      { embedding: "nao-e-array" },
      { embedding: null },
    ]) {
      const { call } = fakeFetch(() => corpo);

      await expect(
        ollamaModel({
          url: "http://localhost:11434",
          model: "nomic",
          fetch: call,
        }).embed(["um"])
      ).rejects.toThrow(/no embedding array/);
    }
  });

  it("uma dimensão errada vinda do modelo é apanhada pelo adaptador", async () => {
    const { call } = fakeFetch(() => ({ embedding: vector(0.1, 384) }));

    await expect(
      ollamaModel({
        url: "http://localhost:11434",
        model: "nomic",
        fetch: call,
      }).embed(["um"])
    ).rejects.toThrow(/dimension mismatch/);
  });
});

describe("LM-10 `complete`", () => {
  it("vai a `/api/generate` sem streaming", async () => {
    const { call, calls } = fakeFetch(() => ({ response: "a resposta" }));

    const texto = await ollamaModel({
      url: "http://localhost:11434",
      model: "llama3",
      fetch: call,
    }).complete(
      { user: "pergunta", system: "és conciso" },
      { temperature: 0.1 }
    );

    expect(texto).toBe("a resposta");
    expect(calls[0].url).toBe("http://localhost:11434/api/generate");
    expect(calls[0].body).toMatchObject({
      model: "llama3",
      prompt: "pergunta",
      system: "és conciso",
      // A interface promete uma string: acrescentar streaming seria a terceira
      // operação, e a terceira operação é a amarra ao fornecedor.
      stream: false,
      options: { temperature: 0.1 },
    });
  });

  it("sem `system`, o campo não é enviado", async () => {
    const { call, calls } = fakeFetch(() => ({ response: "x" }));

    await ollamaModel({
      url: "http://localhost:11434",
      model: "llama3",
      fetch: call,
    }).complete({ user: "pergunta" });

    expect(Object.keys(calls[0].body)).not.toContain("system");
  });

  it("uma resposta sem texto rebenta", async () => {
    const { call } = fakeFetch(() => ({}));

    await expect(
      ollamaModel({
        url: "http://localhost:11434",
        model: "llama3",
        fetch: call,
      }).complete({ user: "pergunta" })
    ).rejects.toThrow(/no response string/);
  });
});
