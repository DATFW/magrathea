import {
  assertEmbedding,
  type CompleteOptions,
  type Embedding,
  type LanguageModel,
  type Prompt,
} from "./language-model.js";

/**
 * Implementação local, atrás da interface.
 *
 * Erros saem como `Error` e não como `AppError`: a camada de inteligência não
 * conhece os códigos de estado da nossa API, e um modelo que não responde não
 * é culpa de quem fez o pedido — o handler transforma isto em 500.
 */
export interface OllamaOptions {
  url: string;
  model: string;
  /** Injetável para os testes não precisarem de rede. */
  fetch?: typeof globalThis.fetch;
}

interface EmbeddingResponse {
  embedding?: unknown;
}

interface GenerateResponse {
  response?: unknown;
}

export function ollamaModel(options: OllamaOptions): LanguageModel {
  const call = options.fetch ?? globalThis.fetch;
  const base = options.url.replace(/\/+$/, "");

  async function post<T>(path: string, body: unknown): Promise<T> {
    const response = await call(`${base}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      // O estado entra na mensagem: a diferença entre 404 (modelo não
      // descarregado) e 500 (modelo a rebentar) é a diferença entre dois
      // problemas sem nada em comum.
      throw new Error(`ollama ${path} failed with status ${response.status}`);
    }

    return (await response.json()) as T;
  }

  return {
    async embed(texts: string[]): Promise<Embedding> {
      const vectors: number[][] = [];

      // Um pedido por texto. Custa uma ida ao modelo por pedaço, e é a troca
      // certa: sem lote, não há ordem de lote que possa vir trocada, e uma
      // ordem trocada é uma falha invisível e permanente.
      for (const text of texts) {
        const body = await post<EmbeddingResponse>("/api/embeddings", {
          model: options.model,
          prompt: text,
        });

        if (!Array.isArray(body.embedding)) {
          throw new Error("ollama /api/embeddings returned no embedding array");
        }

        vectors.push(body.embedding as number[]);
      }

      return assertEmbedding({ vectors, model: options.model }, texts.length);
    },

    async complete(
      prompt: Prompt,
      completeOptions?: CompleteOptions
    ): Promise<string> {
      const body = await post<GenerateResponse>("/api/generate", {
        model: options.model,
        prompt: prompt.user,
        ...(prompt.system === undefined ? {} : { system: prompt.system }),
        // Sem streaming nesta fronteira: a interface promete uma string, e
        // acrescentar streaming seria a terceira operação a amarrar-nos.
        stream: false,
        options: {
          ...(completeOptions?.temperature === undefined
            ? {}
            : { temperature: completeOptions.temperature }),
          ...(completeOptions?.maxTokens === undefined
            ? {}
            : { num_predict: completeOptions.maxTokens }),
        },
      });

      if (typeof body.response !== "string") {
        throw new Error("ollama /api/generate returned no response string");
      }

      return body.response;
    },
  };
}
