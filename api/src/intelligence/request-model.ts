import type { Request } from "express";
import { env } from "../config/env.js";
import type { LanguageModel } from "./language-model.js";
import { ollamaModel } from "./ollama.js";

let shared: LanguageModel | null = null;

/**
 * Instância preguiçosa do processo, como o pool da base de dados.
 *
 * Sem `OLLAMA_URL` rebenta — e é por isso que um teste que cria a app sem
 * modelo consegue provar que um caminho nunca chegou ao modelo, exactamente
 * como os testes sem base de dados provam o mesmo para a persistência.
 */
export function getLanguageModel(): LanguageModel {
  if (shared) return shared;

  if (!env.ollamaUrl) throw new Error("OLLAMA_URL is not set");
  if (!env.embeddingModel) throw new Error("EMBEDDING_MODEL is not set");

  shared = ollamaModel({ url: env.ollamaUrl, model: env.embeddingModel });
  return shared;
}

/** O modelo que este pedido deve usar. Injetado em `createApp`, como a base. */
export function languageModelFor(req: Request): LanguageModel {
  const injected = req.app.locals.languageModel as LanguageModel | undefined;
  return injected ?? getLanguageModel();
}

/** Os testes precisam disto para o processo não guardar uma instância antiga. */
export function resetLanguageModel(): void {
  shared = null;
}
