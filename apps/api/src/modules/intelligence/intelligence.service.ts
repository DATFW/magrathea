import { AppError } from "../../errors/app-error.js";
import type { LanguageModel } from "../../intelligence/language-model.js";
import {
  buildPrompt,
  verifyAnswer,
  type Fact,
} from "../../../../../packages/engines/intelligence/explain.js";

export interface ExplainResult {
  answer: string;
}

/**
 * O primeiro chamador do `complete`.
 *
 * A interface `LanguageModel` tem duas operações desde a fatia da memória e só
 * o `embed` alguma vez foi usado. Isto liga a outra, e com ela o último passo
 * do ciclo do Magrathea: *interpretar → recuperar → calcular → **explicar***.
 *
 * O que este serviço faz de diferente de «mandar os números ao modelo e
 * devolver o que vier» é **não devolver o que vier**. A resposta é verificada
 * contra os números dados, e uma resposta que inventou um número não chega ao
 * cliente — nem sequer com um aviso ao lado. Um aviso ao lado de um número
 * errado continua a pôr o número errado no ecrã.
 */
export async function explain(
  model: LanguageModel,
  question: string,
  facts: Fact[]
): Promise<ExplainResult> {
  const prompt = buildPrompt(question, facts);

  let answer: string;
  try {
    // Temperatura baixa: isto não é escrita criativa. Quanto menos o modelo
    // divagar, menos números inventa — o que é barato e não substitui a
    // verificação, que é o que de facto garante.
    answer = await model.complete(prompt, { temperature: 0.2, maxTokens: 400 });
  } catch (error) {
    throw AppError.upstream(
      `the language model did not answer: ${(error as Error).message}`
    );
  }

  const veredicto = verifyAnswer(answer, facts, question);
  if (!veredicto.ok) {
    throw AppError.upstream(
      "the model produced numbers that were not given to it",
      veredicto.invented.map(valor => ({
        path: "answer",
        message: `invented number: ${valor}`,
      }))
    );
  }

  return { answer };
}
