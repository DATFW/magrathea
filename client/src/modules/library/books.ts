/**
 * A lista de livros — o conteúdo da torre de Alexandria.
 *
 * Em `localStorage`, como o plano, e **pela mesma razão declarada**: a API da
 * memória existe, tem `documents` e `chunks` com `pgvector`, e nunca foi
 * exercida contra um Postgres a correr porque o gate de integração está
 * bloqueado (`api/docs/testing.md`). Guardar aqui dá uma torre que funciona
 * hoje; a migração é a dívida 3 em `docs/atlas/tarefas.md`.
 *
 * O formato é escolhido a pensar nessa migração: um livro é um documento com
 * `title`, `body` e etiquetas, que é exactamente a forma que `POST
 * /memory/documents` ingere. Assim a migração é um envio, não uma tradução.
 */

export type ReadingState = "quero" | "lendo" | "lido";

export interface Book {
  id: string;
  title: string;
  author: string;
  state: ReadingState;
  /** O que ficou do livro. É isto que a memória vetorial vai indexar. */
  note: string;
  /** ISO, para a pergunta «o livro que li em março levou a quê?». */
  finishedAt: string | null;
}

export const STATE_LABELS: Record<ReadingState, string> = {
  quero: "Quero ler",
  lendo: "A ler",
  lido: "Lido",
};

export const BOOKS_KEY = "atlas:library:books:v1";

export function loadBooks(): Book[] {
  if (typeof window === "undefined") return [];
  try {
    const stored = window.localStorage.getItem(BOOKS_KEY);
    if (!stored) return [];
    const parsed: unknown = JSON.parse(stored);
    if (!Array.isArray(parsed)) return [];
    // Validação na leitura e não só na escrita: o que está guardado pode ter
    // sido escrito por uma versão anterior do formato, e um campo em falta
    // rebentava o painel inteiro em vez de perder um livro.
    return parsed.filter(isBook);
  } catch {
    return [];
  }
}

function isBook(value: unknown): value is Book {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === "string" &&
    typeof candidate.title === "string" &&
    (candidate.state === "quero" ||
      candidate.state === "lendo" ||
      candidate.state === "lido")
  );
}

/**
 * O evento que a torre ouve para se redesenhar.
 *
 * Aqui e não no painel, porque este é o único sítio por onde a estante se
 * escreve. Avisar no painel obrigava cada sítio que escrevesse a lembrar-se de
 * avisar — e o que a torre mostra deixava de ser o que está guardado no dia em
 * que alguém se esquecesse.
 */
export const BOOKS_EVENT = "atlas:livros";

export function saveBooks(books: Book[]): void {
  try {
    window.localStorage.setItem(BOOKS_KEY, JSON.stringify(books));
  } catch {
    /* modo privado / quota — a lista continua em memória nesta sessão */
  }
  // Depois de gravar e fora do `try`: quem ouve quer saber que a lista mudou,
  // e ela mudou mesmo que o disco a tenha recusado.
  window.dispatchEvent(new CustomEvent(BOOKS_EVENT));
}

export function newBook(title: string, author: string): Book {
  return {
    id: `b-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    title: title.trim(),
    author: author.trim(),
    state: "quero",
    note: "",
    finishedAt: null,
  };
}

/** Lidos primeiro os que estão a ser lidos, depois os que faltam, depois os fechados. */
const ORDER: Record<ReadingState, number> = { lendo: 0, quero: 1, lido: 2 };

export function sortBooks(books: Book[]): Book[] {
  return [...books].sort(
    (a, b) =>
      ORDER[a.state] - ORDER[b.state] || a.title.localeCompare(b.title, "pt")
  );
}
