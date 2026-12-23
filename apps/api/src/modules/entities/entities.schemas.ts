import { z } from "zod";
import { MAX_CHAIN_DEPTH } from "../../../../../packages/engines/graph/chains.js";

/**
 * Slug de tipo: minúsculas, dígitos e hífens, a começar por letra.
 *
 * Não é um enum, porque o núcleo tem de aceitar um domínio que ainda não
 * existe. Não é texto livre, porque `Book`, `book` e `books ` seriam três
 * tipos com um significado só — e a deriva é silenciosa: o filtro da listagem
 * apenas deixa de corresponder. O `trim` vem antes do padrão de propósito, por
 * isso um espaço à cola é limpo em vez de ser recusado.
 */
const slug = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .regex(/^[a-z][a-z0-9-]*$/, "must be a lowercase slug");

/**
 * Título aparado, 1–200.
 *
 * É a única coluna descritiva do núcleo de propósito: um `description` aqui
 * tornar-se-ia o sítio onde cada domínio despeja o que não conseguiu modelar.
 */
const title = z.string().trim().min(1).max(200);

const uuid = z.string().uuid();

/**
 * Peso em [0, 1], 1 por omissão.
 *
 * Zero é legal e significa uma aresta registada que não transporta nada: toda
 * a cadeia que passe por ela vale zero. É uma aresta desligada, não apagada.
 */
const weight = z.number().finite().min(0).max(1);

export const createEntitySchema = z.object({ kind: slug, title }).strict();
export type CreateEntityInput = z.infer<typeof createEntitySchema>;

export const renameEntitySchema = z.object({ title }).strict();
export type RenameEntityInput = z.infer<typeof renameEntitySchema>;

export const listEntitiesSchema = z
  .object({
    kind: slug.optional(),
    limit: z.coerce.number().int().min(1).max(200).default(50),
    cursor: z.string().min(1).max(200).optional(),
  })
  .strict();
export type ListEntitiesQuery = z.infer<typeof listEntitiesSchema>;

export const entityIdSchema = z.object({ entityId: uuid }).strict();
export const relationIdSchema = z.object({ relationId: uuid }).strict();

/**
 * Criação de uma relação.
 *
 * O `refine` do laço existe além da constraint `relations_no_self`: o Zod dá
 * um 400 com uma mensagem legível, a constraint é o que sobrevive a um segundo
 * escritor. Nenhuma das duas é redundante — têm leitores diferentes.
 */
export const createRelationSchema = z
  .object({
    sourceId: uuid,
    targetId: uuid,
    kind: slug,
    weight: weight.default(1),
  })
  .strict()
  .refine(input => input.sourceId !== input.targetId, {
    path: ["targetId"],
    message: "must be different from sourceId",
  });
export type CreateRelationInput = z.infer<typeof createRelationSchema>;

export const RELATION_DIRECTIONS = ["out", "in", "both"] as const;
export type RelationDirection = (typeof RELATION_DIRECTIONS)[number];

export const edgesQuerySchema = z
  .object({ direction: z.enum(RELATION_DIRECTIONS).default("out") })
  .strict();
export type EdgesQuery = z.infer<typeof edgesQuerySchema>;

/**
 * Profundidade da travessia.
 *
 * O tecto é o do motor, importado e não copiado: duas constantes com o mesmo
 * significado divergem na primeira vez que uma delas muda.
 */
export const chainsQuerySchema = z
  .object({
    depth: z.coerce.number().int().min(1).max(MAX_CHAIN_DEPTH).default(3),
  })
  .strict();
export type ChainsQuery = z.infer<typeof chainsQuerySchema>;
