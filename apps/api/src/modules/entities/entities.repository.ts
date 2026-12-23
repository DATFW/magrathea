import { and, desc, eq, inArray, sql } from "drizzle-orm";
import type { Database } from "../../db/client.js";
import {
  entities,
  relations,
  type EntityRow,
  type RelationRow,
} from "../../db/schema.js";
import type { GraphEdge } from "../../../../../packages/engines/graph/chains.js";
import type { EntityCursor } from "./cursor.js";
import type { RelationDirection } from "./entities.schemas.js";

/**
 * Acesso a `entities` e `relations`.
 *
 * Nenhuma função aqui lê ou escreve sem `userId` no predicado. Não é uma
 * convenção de estilo: a chave estrangeira garante que uma entidade existe,
 * não que é tua — um id de outro dono passaria a validação e passaria a chave
 * estrangeira. O dono no predicado é a única coisa entre as duas.
 *
 * A base de dados entra por argumento para os testes poderem passar a
 * instância Docker isolada.
 */

/** Nome da constraint que decide o 409 de uma aresta repetida. */
export const RELATION_EDGE_CONSTRAINT = "relations_edge_unique";

export interface InsertEntityParams {
  userId: string;
  kind: string;
  title: string;
}

export interface ListEntitiesParams {
  userId: string;
  kind?: string;
  limit: number;
  cursor?: EntityCursor;
}

export interface InsertRelationParams {
  userId: string;
  sourceId: string;
  targetId: string;
  kind: string;
  weight: number;
}

export async function insertEntity(
  db: Database,
  params: InsertEntityParams
): Promise<EntityRow> {
  const [row] = await db
    .insert(entities)
    .values({
      userId: params.userId,
      kind: params.kind,
      title: params.title,
    })
    .returning();

  if (!row) throw new Error("insert into entities returned no row");
  return row;
}

export async function findEntity(
  db: Database,
  userId: string,
  id: string
): Promise<EntityRow | null> {
  const [row] = await db
    .select()
    .from(entities)
    .where(and(eq(entities.userId, userId), eq(entities.id, id)));
  return row ?? null;
}

export async function findEntitiesByIds(
  db: Database,
  userId: string,
  ids: string[]
): Promise<EntityRow[]> {
  if (ids.length === 0) return [];
  return db
    .select()
    .from(entities)
    .where(and(eq(entities.userId, userId), inArray(entities.id, ids)));
}

/**
 * Uma página de entidades, da mais recente para a mais antiga.
 *
 * A fronteira da página é a comparação de tuplos `(created_at, id) < (…)`, que
 * o Postgres resolve com o índice `entities_user_created_idx`. Os casts são
 * explícitos porque um parâmetro de texto comparado com `uuid` dentro de um
 * tuplo não tem um tipo que o planeador possa adivinhar.
 */
export async function findEntities(
  db: Database,
  params: ListEntitiesParams
): Promise<EntityRow[]> {
  const predicates = [eq(entities.userId, params.userId)];

  if (params.kind !== undefined) {
    predicates.push(eq(entities.kind, params.kind));
  }

  if (params.cursor) {
    predicates.push(
      sql`(${entities.createdAt}, ${entities.id}) < (${params.cursor.createdAt}::timestamptz, ${params.cursor.id}::uuid)`
    );
  }

  return db
    .select()
    .from(entities)
    .where(and(...predicates))
    .orderBy(desc(entities.createdAt), desc(entities.id))
    .limit(params.limit);
}

export async function updateEntityTitle(
  db: Database,
  userId: string,
  id: string,
  title: string
): Promise<EntityRow | null> {
  const [row] = await db
    .update(entities)
    // `updated_at` é escrito aqui e não por um trigger: um default só se aplica
    // ao insert, e deixá-lo de fora faria a coluna mentir no primeiro PATCH.
    .set({ title, updatedAt: new Date() })
    .where(and(eq(entities.userId, userId), eq(entities.id, id)))
    .returning();
  return row ?? null;
}

/** `true` quando apagou. O `CASCADE` das arestas é da base de dados. */
export async function deleteEntity(
  db: Database,
  userId: string,
  id: string
): Promise<boolean> {
  const deleted = await db
    .delete(entities)
    .where(and(eq(entities.userId, userId), eq(entities.id, id)))
    .returning({ id: entities.id });
  return deleted.length > 0;
}

export async function insertRelation(
  db: Database,
  params: InsertRelationParams
): Promise<RelationRow> {
  const [row] = await db.insert(relations).values(params).returning();
  if (!row) throw new Error("insert into relations returned no row");
  return row;
}

export async function deleteRelation(
  db: Database,
  userId: string,
  id: string
): Promise<boolean> {
  const deleted = await db
    .delete(relations)
    .where(and(eq(relations.userId, userId), eq(relations.id, id)))
    .returning({ id: relations.id });
  return deleted.length > 0;
}

export interface EdgeRow {
  relation: RelationRow;
  /** A entidade da outra ponta, já resolvida. */
  entity: EntityRow;
}

/**
 * As arestas que tocam uma entidade, com a entidade do outro lado resolvida.
 *
 * O join é na ponta oposta, calculada por `case`: quem pede as arestas precisa
 * sempre de saber o que está na outra ponta, e devolver só ids obrigaria a um
 * pedido por aresta — um N+1 inscrito no contrato.
 */
export async function findEdges(
  db: Database,
  userId: string,
  entityId: string,
  direction: RelationDirection
): Promise<EdgeRow[]> {
  const touches =
    direction === "out"
      ? eq(relations.sourceId, entityId)
      : direction === "in"
        ? eq(relations.targetId, entityId)
        : sql`(${relations.sourceId} = ${entityId}::uuid or ${relations.targetId} = ${entityId}::uuid)`;

  return db
    .select({ relation: relations, entity: entities })
    .from(relations)
    .innerJoin(
      entities,
      sql`${entities.id} = case when ${relations.sourceId} = ${entityId}::uuid then ${relations.targetId} else ${relations.sourceId} end`
    )
    .where(and(eq(relations.userId, userId), touches))
    .orderBy(desc(relations.createdAt), desc(relations.id));
}

interface ReachableRow {
  id: string;
  source_id: string;
  target_id: string;
  kind: string;
  weight: number;
}

/**
 * As arestas alcançáveis a partir de uma raiz, até **um nível além** de
 * `maxDepth`, numa ida só.
 *
 * O limite na recursão não é opcional. Sem ele um ciclo — e vai haver ciclos —
 * corre para sempre. O limite está na recursão, por isso a consulta termina
 * mesmo quando o grafo é um laço; é o motor puro que depois diz quais das
 * cadeias fecharam sobre si mesmas.
 *
 * ## Porque é que é `<=` e não `<`
 *
 * Porque uma cadeia tem de saber **porque** acabou, e `end` e `depth` são
 * respostas diferentes à mesma pergunta. O motor decide isso olhando para as
 * arestas que saem do último nó: se não houver nenhuma, a cadeia chegou ao fim
 * do grafo; se houver, foi o limite que a cortou. Trazer só até `maxDepth`
 * deixava o nó do corte sem saídas no conjunto, e toda a cadeia cortada
 * passava por fim de linha — uma mentira silenciosa sobre o grafo, que é
 * precisamente o pior sítio para a ter.
 *
 * O nível a mais nunca é percorrido: o motor pára aos `maxDepth` passos. Serve
 * de prova e não de caminho, e custa uma ramificação de arestas que não entram
 * em cadeia nenhuma.
 *
 * `distinct` porque a mesma aresta é alcançada por caminhos diferentes e a
 * composição só precisa do conjunto.
 */
export async function findReachableEdges(
  db: Database,
  userId: string,
  rootId: string,
  maxDepth: number
): Promise<GraphEdge[]> {
  const result = await db.execute<ReachableRow>(sql`
    with recursive reachable as (
      select r.id, r.source_id, r.target_id, r.kind, r.weight, 1 as depth
        from relations r
       where r.user_id = ${userId}::uuid
         and r.source_id = ${rootId}::uuid
      union all
      select r.id, r.source_id, r.target_id, r.kind, r.weight, c.depth + 1
        from relations r
        join reachable c on r.source_id = c.target_id
       where r.user_id = ${userId}::uuid
         and c.depth <= ${maxDepth}::int
    )
    select distinct id, source_id, target_id, kind, weight from reachable
  `);

  return result.rows.map(row => ({
    id: row.id,
    sourceId: row.source_id,
    targetId: row.target_id,
    kind: row.kind,
    weight: Number(row.weight),
  }));
}

interface RootedReachableRow extends ReachableRow {
  root_id: string;
}

/**
 * As arestas alcançáveis a partir de **várias** raízes, numa consulta só.
 *
 * A forma ingénua é um CTE recursivo por raiz — até vinte idas à base para uma
 * pergunta. Este ancora em `source_id = any($roots)` e **carrega a raiz** pela
 * recursão, que é o que torna isto uma consulta em vez de uma união de vinte:
 * sem a coluna, o resultado diz que arestas são alcançáveis mas não a partir de
 * onde, e as cadeias não se conseguem construir.
 *
 * O `user_id` está na âncora **e** na parte recursiva. Só na âncora, uma aresta
 * de outra pessoa continuaria a cadeia a partir do segundo salto.
 *
 * O `<=` na profundidade é o mesmo de `findReachableEdges` e pela mesma razão:
 * o motor precisa de ver o nível seguinte para poder dizer `depth` em vez de
 * `end`. As duas consultas alimentam o mesmo motor e têm de trazer o mesmo.
 */
export async function findReachableEdgesFrom(
  db: Database,
  userId: string,
  rootIds: string[],
  maxDepth: number
): Promise<Map<string, GraphEdge[]>> {
  const reachable = new Map<string, GraphEdge[]>();
  if (rootIds.length === 0) return reachable;

  const roots = sql`${JSON.stringify(rootIds)}::jsonb`;

  const result = await db.execute<RootedReachableRow>(sql`
    with recursive reachable as (
      select r.source_id as root_id, r.id, r.source_id, r.target_id,
             r.kind, r.weight, 1 as depth
        from relations r
       where r.user_id = ${userId}::uuid
         and r.source_id in (
           select (value #>> '{}')::uuid from jsonb_array_elements(${roots})
         )
      union all
      select c.root_id, r.id, r.source_id, r.target_id,
             r.kind, r.weight, c.depth + 1
        from relations r
        join reachable c on r.source_id = c.target_id
       where r.user_id = ${userId}::uuid
         and c.depth <= ${maxDepth}::int
    )
    select distinct root_id, id, source_id, target_id, kind, weight
      from reachable
  `);

  for (const row of result.rows) {
    const edge: GraphEdge = {
      id: row.id,
      sourceId: row.source_id,
      targetId: row.target_id,
      kind: row.kind,
      weight: Number(row.weight),
    };
    const existing = reachable.get(row.root_id);
    if (existing) existing.push(edge);
    else reachable.set(row.root_id, [edge]);
  }

  return reachable;
}
