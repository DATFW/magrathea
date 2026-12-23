import { z } from "zod";
import { MAX_CHAIN_DEPTH } from "../../../../../packages/engines/graph/chains.js";

/**
 * Limite do documento no limite do sistema, e não no motor.
 *
 * Cerca de 170 pedaços com o alvo por omissão. Uma fronteira na entrada é um
 * 400 que o chamador consegue ler; uma fronteira dentro do chunker é um
 * documento truncado de que ninguém é avisado.
 */
export const MAX_DOCUMENT_CHARS = 200_000;

const slug = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .regex(/^[a-z][a-z0-9-]*$/, "must be a lowercase slug");

const uuid = z.string().uuid();

export const createDocumentSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    /** De onde veio: `paste`, `file`, `url`. Slug, pela mesma razão do `kind`. */
    source: slug.default("paste"),
    content: z.string().trim().min(1).max(MAX_DOCUMENT_CHARS),
    /** Entidade de que o documento fala. A junta com o grafo. */
    entityId: uuid.optional(),
  })
  .strict();
export type CreateDocumentInput = z.infer<typeof createDocumentSchema>;

export const documentIdSchema = z.object({ documentId: uuid }).strict();

export const listDocumentsSchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(200).default(50),
    cursor: z.string().min(1).max(200).optional(),
  })
  .strict();
export type ListDocumentsQuery = z.infer<typeof listDocumentsSchema>;

/**
 * Busca por similaridade.
 *
 * O limite é baixo de propósito: cada resultado é um pedaço de 1200 caracteres,
 * e cinquenta deles são sessenta mil caracteres numa resposta que alguém tem de
 * ler ou dar a um modelo com janela finita.
 */
export const searchSchema = z
  .object({
    q: z.string().trim().min(1).max(1000),
    limit: z.coerce.number().int().min(1).max(50).default(10),
  })
  .strict();
export type SearchQuery = z.infer<typeof searchSchema>;

/**
 * Recuperação híbrida: a pergunta encontra a porta de entrada, o grafo diz
 * para onde foi.
 *
 * `seeds` é quantos pedaços servem de ponto de partida, e tem tecto baixo: cada
 * semente é uma raiz de travessia, e vinte raízes a profundidade cinco já é um
 * grafo inteiro.
 */
export const recallSchema = z
  .object({
    q: z.string().trim().min(1).max(1000),
    depth: z.coerce.number().int().min(1).max(MAX_CHAIN_DEPTH).default(3),
    limit: z.coerce.number().int().min(1).max(50).default(10),
    seeds: z.coerce.number().int().min(1).max(20).default(5),
  })
  .strict();
export type RecallQuery = z.infer<typeof recallSchema>;
