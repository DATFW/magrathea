import { and, desc, eq, sql } from "drizzle-orm";
import type { Database } from "../../db/client.js";
import {
  chunks,
  documents,
  type ChunkRow,
  type DocumentRow,
} from "../../db/schema.js";
import type { EntityCursor } from "../entities/cursor.js";

/**
 * Acesso a `documents` e `chunks`.
 *
 * Nenhuma função lê ou escreve sem `userId` no predicado, e a busca tem um
 * segundo predicado que não é sobre propriedade: o `model`.
 */

export const DOCUMENT_CONTENT_CONSTRAINT = "documents_content_unique";

export interface InsertDocumentParams {
  userId: string;
  entityId?: string;
  title: string;
  source: string;
  content: string;
  contentHash: string;
}

export interface InsertChunkParams {
  position: number;
  content: string;
  embedding: number[];
}

/**
 * Grava o documento e os seus pedaços numa transação.
 *
 * Juntos de propósito: um documento sem pedaços é invisível para a busca mas
 * perfeitamente saudável na listagem — o pior dos dois estados, porque nada
 * indica que falta algo.
 *
 * A chamada ao modelo fica **fora** desta transação, e não por eficiência: um
 * modelo que leva quatro segundos por pedaço manteria as linhas trancadas
 * durante o documento inteiro, e um modelo que pendura mantinha-as até o pool
 * desistir.
 */
export async function insertDocumentWithChunks(
  db: Database,
  params: InsertDocumentParams,
  pieces: InsertChunkParams[],
  model: string
): Promise<{ document: DocumentRow; chunks: number }> {
  return db.transaction(async tx => {
    const [document] = await tx
      .insert(documents)
      .values({
        userId: params.userId,
        entityId: params.entityId ?? null,
        title: params.title,
        source: params.source,
        content: params.content,
        contentHash: params.contentHash,
      })
      .returning();

    if (!document) throw new Error("insert into documents returned no row");

    if (pieces.length > 0) {
      await tx.insert(chunks).values(
        pieces.map(piece => ({
          userId: params.userId,
          documentId: document.id,
          position: piece.position,
          content: piece.content,
          embedding: piece.embedding,
          model,
        }))
      );
    }

    return { document, chunks: pieces.length };
  });
}

export async function findDocument(
  db: Database,
  userId: string,
  id: string
): Promise<DocumentRow | null> {
  const [row] = await db
    .select()
    .from(documents)
    .where(and(eq(documents.userId, userId), eq(documents.id, id)));
  return row ?? null;
}

/** Projeção da listagem: sem `content`. Ver `memory.md`. */
export interface DocumentSummaryRow {
  id: string;
  entityId: string | null;
  title: string;
  source: string;
  createdAt: Date;
  updatedAt: Date;
  chunkCount: number;
  characters: number;
}

export async function findDocuments(
  db: Database,
  userId: string,
  limit: number,
  cursor?: EntityCursor
): Promise<DocumentSummaryRow[]> {
  const predicates = [eq(documents.userId, userId)];

  if (cursor) {
    predicates.push(
      sql`(${documents.createdAt}, ${documents.id}) < (${cursor.createdAt}::timestamptz, ${cursor.id}::uuid)`
    );
  }

  // `content` não entra: uma listagem de vinte documentos de duzentos mil
  // caracteres não é uma página, é um descarregamento. O comprimento entra,
  // porque é o que o leitor quer saber sobre o que não está a ver.
  //
  // A contagem dos pedaços é um `left join` com `group by` e **não** uma
  // subconsulta correlacionada. Era uma subconsulta, e estava errada de uma
  // forma que não se vê a ler: quando a consulta tem uma tabela só, o drizzle
  // escreve as colunas sem o nome da tabela, e `where "document_id" = "id"`
  // dentro de um `select ... from chunks` compara o `chunks.document_id` com o
  // `chunks.id`. Nunca é verdade, e o resultado era zero pedaços em todos os
  // documentos — um número plausível, logo um defeito que podia viver anos.
  //
  // Com o join o drizzle qualifica tudo (`"chunks"."document_id" =
  // "documents"."id"`), e é a diferença entre confiar numa regra de escrita e
  // não precisar dela. O `left join` é que garante o zero honesto: um
  // documento sem pedaços continua a aparecer na lista.
  return (
    db
      .select({
        id: documents.id,
        entityId: documents.entityId,
        title: documents.title,
        source: documents.source,
        createdAt: documents.createdAt,
        updatedAt: documents.updatedAt,
        characters: sql<number>`length(${documents.content})`.mapWith(Number),
        chunkCount: sql<number>`count(${chunks.id})`.mapWith(Number),
      })
      .from(documents)
      .leftJoin(chunks, eq(chunks.documentId, documents.id))
      .where(and(...predicates))
      // Pelo id, que é a chave primária: as outras colunas de `documents` são
      // funcionalmente dependentes dela e o PostgreSQL deixa-as sair sem as
      // repetir aqui.
      .groupBy(documents.id)
      .orderBy(desc(documents.createdAt), desc(documents.id))
      .limit(limit)
  );
}

export async function deleteDocument(
  db: Database,
  userId: string,
  id: string
): Promise<boolean> {
  const deleted = await db
    .delete(documents)
    .where(and(eq(documents.userId, userId), eq(documents.id, id)))
    .returning({ id: documents.id });
  return deleted.length > 0;
}

export interface SearchHit {
  chunk: ChunkRow;
  document: DocumentRow;
  similarity: number;
}

/**
 * Os pedaços mais próximos de um vetor.
 *
 * Dois predicados, e o segundo é o que importa aqui: **`model`**. Vetores de
 * modelos diferentes não são comparáveis, e sem este filtro trocar o
 * `EMBEDDING_MODEL` corromperia a recuperação em silêncio — a distância
 * cosseno entre dois espaços sem relação é um número como qualquer outro, por
 * isso os resultados continuariam a aparecer, ordenados e plausíveis.
 *
 * `<=>` é a distância cosseno do pgvector, e é o operador que o índice HNSW
 * cobre; `1 - distância` é a similaridade que a resposta publica.
 */
export async function searchChunks(
  db: Database,
  userId: string,
  embedding: number[],
  model: string,
  limit: number
): Promise<SearchHit[]> {
  // Parametrizado e com cast, não interpolado: o pgvector aceita a forma
  // textual `[1,2,3]`, que é exactamente o que o `JSON.stringify` produz. Um
  // `sql.raw` com números do modelo lá dentro funcionaria hoje e seria o sítio
  // errado onde olhar no dia em que a origem do vetor mudasse.
  const vector = sql`${JSON.stringify(embedding)}::vector`;

  const rows = await db
    .select({
      chunk: chunks,
      document: documents,
      similarity: sql<number>`1 - (${chunks.embedding} <=> ${vector})`.mapWith(
        Number
      ),
    })
    .from(chunks)
    .innerJoin(documents, eq(documents.id, chunks.documentId))
    .where(and(eq(chunks.userId, userId), eq(chunks.model, model)))
    .orderBy(sql`${chunks.embedding} <=> ${vector}`)
    .limit(limit);

  return rows;
}
