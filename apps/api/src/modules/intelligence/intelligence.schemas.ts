import { z } from "zod";
import { MAX_FACTS } from "../../../../../packages/engines/intelligence/explain.js";

/**
 * O tecto vem do motor puro, não é repetido aqui.
 *
 * Dois tectos para a mesma coisa divergem na primeira vez que um deles sobe, e
 * divergem em silêncio: o pedido passa a validação e rebenta lá dentro.
 */
export const explainSchema = z
  .object({
    question: z.string().trim().min(1).max(500),
    facts: z
      .array(
        z.object({
          id: z.string().trim().min(1).max(60),
          label: z.string().trim().min(1).max(200),
          value: z.number().finite(),
          unit: z.enum(["EUR", "count", "months", "percent"]),
        })
      )
      .min(1)
      .max(MAX_FACTS),
  })
  .strict();

export type ExplainInput = z.infer<typeof explainSchema>;
