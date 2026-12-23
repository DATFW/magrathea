/**
 * Divisão de um documento em pedaços indexáveis.
 *
 * Puro: não conhece base de dados, modelo nem HTTP. É o que permite testá-lo
 * sem Docker e sem Ollama — e um chunker que perde um parágrafo produz uma
 * memória com um buraco invisível, porque a busca simplesmente nunca devolve
 * aquele texto e não há nada contra o que comparar.
 */

export const CHUNK_TARGET = 1200;
export const CHUNK_OVERLAP = 200;

/** Fracção final da janela onde se procura um corte limpo. */
const CUT_ZONE = 0.7;

export interface ChunkOptions {
  target?: number;
  overlap?: number;
}

export interface Chunk {
  position: number;
  content: string;
}

/**
 * Forma canónica do texto de um documento.
 *
 * É a mesma forma que o hash do documento usa, por isso tem de ser
 * idempotente: se não fosse, o mesmo conteúdo podia dar dois hashes e passar
 * duas vezes pela constraint de unicidade — e pagar duas vezes os embeddings,
 * que é a operação cara do sistema.
 */
export function normalizeDocument(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Onde cortar uma janela que é demasiado grande.
 *
 * Por ordem de preferência, dentro dos últimos 30%: fim de frase, fronteira de
 * palavra, limite duro. O corte duro é último recurso e só acontece em texto
 * sem espaços em 1200 caracteres, que não é prosa.
 */
function findCut(window: string): number {
  const floor = Math.floor(window.length * CUT_ZONE);

  for (let i = window.length - 1; i >= floor; i--) {
    const char = window[i];
    if (char !== "." && char !== "!" && char !== "?") continue;
    const after = window[i + 1];
    if (after === undefined || /\s/.test(after)) return i + 1;
  }

  for (let i = window.length - 1; i >= floor; i--) {
    if (/\s/.test(window[i])) return i;
  }

  return window.length;
}

/** Avança um índice até ao início da palavra seguinte, e salta os espaços. */
function alignToWord(text: string, index: number): number {
  let cursor = index;

  if (cursor > 0 && !/\s/.test(text[cursor - 1])) {
    const ahead = text.slice(cursor).search(/\s/);
    if (ahead !== -1) cursor += ahead + 1;
  }

  while (cursor < text.length && /\s/.test(text[cursor])) cursor++;
  return cursor;
}

/**
 * Corta um parágrafo maior que o alvo, com sobreposição entre os pedaços.
 *
 * A sobreposição existe **para reparar um corte**: onde se cortou, a frase
 * ficou estragada nos dois lados e uma pergunta que a mencionasse não
 * encontrava nenhum dos pedaços. Repetir o fim do anterior garante que pelo
 * menos um deles a contém inteira.
 */
function cutParagraph(text: string, target: number, overlap: number): string[] {
  const pieces: string[] = [];
  let start = 0;

  while (start < text.length) {
    if (text.length - start <= target) {
      pieces.push(text.slice(start).trim());
      break;
    }

    const window = text.slice(start, start + target);
    const end = findCut(window);
    pieces.push(window.slice(0, end).trim());

    const advanced = start + end;
    let next = alignToWord(text, Math.max(start + 1, advanced - overlap));
    // Nunca saltar texto: uma palavra maior que a sobreposição não é prosa,
    // mas se existir, perder o que vem depois dela seria pior do que começar
    // um pedaço a meio de uma.
    if (next > advanced) next = advanced;
    if (next <= start) next = advanced;
    start = next;
  }

  return pieces.filter(piece => piece.length > 0);
}

/**
 * Divide um documento em pedaços.
 *
 * A regra que não é óbvia: **não há sobreposição onde nada foi cortado.** Uma
 * linha vazia é uma fronteira real — o autor pô-la ali — por isso pedaços que
 * caem em fronteiras de parágrafo não perdem nada, e repetir texto entre eles
 * só diluía os dois embeddings e inflava o armazenamento.
 *
 * Um parágrafo maior que o alvo tem de ser cortado, e aí a sobreposição entra.
 * Os pedaços de um parágrafo cortado nunca são juntados aos vizinhos: cada um
 * já é um pedaço cheio.
 */
export function chunkDocument(
  text: string,
  options: ChunkOptions = {}
): Chunk[] {
  const target = options.target ?? CHUNK_TARGET;
  // Com um alvo pequeno e a sobreposição por omissão, cada pedaço começaria
  // antes do fim do anterior e a travessia nunca avançava.
  const overlap =
    options.overlap ?? Math.min(CHUNK_OVERLAP, Math.floor(target / 4));

  if (!Number.isFinite(target) || target < 1) {
    throw new RangeError(
      `target must be a positive number, received ${target}`
    );
  }
  if (!Number.isFinite(overlap) || overlap < 0 || overlap >= target) {
    throw new RangeError(
      `overlap must be between 0 and target - 1, received ${overlap} for target ${target}`
    );
  }

  const normalized = normalizeDocument(text);
  if (normalized.length === 0) return [];

  const segments: { content: string; joinable: boolean }[] = [];

  for (const paragraph of normalized.split("\n\n")) {
    if (paragraph.trim().length === 0) continue;
    if (paragraph.length <= target) {
      segments.push({ content: paragraph, joinable: true });
      continue;
    }
    for (const piece of cutParagraph(paragraph, target, overlap)) {
      segments.push({ content: piece, joinable: false });
    }
  }

  const chunks: Chunk[] = [];
  const push = (content: string): void => {
    chunks.push({ position: chunks.length, content });
  };

  let current = "";

  for (const segment of segments) {
    if (!segment.joinable) {
      if (current) push(current);
      current = "";
      push(segment.content);
      continue;
    }

    if (current === "") {
      current = segment.content;
      continue;
    }

    const joined = `${current}\n\n${segment.content}`;
    if (joined.length <= target) {
      current = joined;
    } else {
      push(current);
      current = segment.content;
    }
  }

  if (current) push(current);

  return chunks;
}
