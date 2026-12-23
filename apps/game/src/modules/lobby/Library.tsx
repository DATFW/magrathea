import { useEffect, useMemo, useRef, useState } from "react";
import {
  loadBooks,
  newBook,
  saveBooks,
  sortBooks,
  STATE_LABELS,
  type Book,
  type ReadingState,
} from "@/modules/library/books";
import {
  CALENDAR_2027,
  LOAD_LABELS,
  READING_RULES,
  TOTAL_2027,
  YEAR_2027,
} from "@/modules/library/calendar2027";

/**
 * A torre de Alexandria — a lista de livros.
 *
 * A biblioteca não é uma estante ao canto: é o marco mais alto da vila, com o
 * fogo aceso no topo. É um destino, e por isso vê-se de qualquer ponto do mapa.
 *
 * O que este painel faz hoje é a lista. O que ele existe para fazer é a
 * pergunta que justifica o Magrathea inteiro — *«o livro que li em março levou a
 * quê?»* — e essa precisa da memória vetorial ligada e do grafo por cima. A
 * nota de cada livro é escrita a pensar nisso: é o texto que vai ser indexado.
 */
/**
 * Quanto tempo sem se escrever antes de gravar, em milissegundos.
 *
 * 400 porque é mais do que o intervalo entre teclas de quem escreve depressa
 * (uns 150) e menos do que o tempo que alguém leva a fechar um painel de
 * propósito. Abaixo disto voltava a gravar a meio das palavras; acima,
 * começava a dar para perder trabalho ao fechar o separador.
 */
const ESPERA_PARA_GRAVAR = 400;

/** Acima de quantos livros vale a pena ter onde procurar. */
const MINIMO_PARA_BUSCAR = 8;

export default function Library() {
  const [books, setBooks] = useState<Book[]>(() => loadBooks());
  const [titulo, setTitulo] = useState("");
  const [autor, setAutor] = useState("");
  const [aberto, setAberto] = useState<string | null>(null);
  const [vista, setVista] = useState<"estante" | "ano">("estante");
  const [busca, setBusca] = useState("");
  /** O livro cujo ✕ já foi carregado uma vez e espera confirmação. */
  const [aApagar, setApagar] = useState<string | null>(null);

  /**
   * Gravar quando se pára de escrever, e não a cada tecla.
   *
   * Cada letra numa nota corria `setBooks`, e o `useEffect` de gravação
   * serializava a estante inteira para `localStorage` e acordava a torre a
   * redesenhar-se. Com o calendário de 2027 posto são quatrocentos livros:
   * escrever uma frase custava quarenta serializações da lista toda.
   *
   * O `useRef` para o temporizador e não `useState` porque mudá-lo não deve
   * redesenhar nada — é maquinaria, não é o que se vê.
   */
  const porGravar = useRef<Book[] | null>(null);
  useEffect(() => {
    porGravar.current = books;
    const temporizador = window.setTimeout(() => {
      if (porGravar.current === null) return;
      saveBooks(porGravar.current);
      porGravar.current = null;
    }, ESPERA_PARA_GRAVAR);
    return () => window.clearTimeout(temporizador);
  }, [books]);

  // E gravar à força ao fechar o painel: um temporizador cancelado a meio
  // perdia a última frase escrita, que é precisamente a que interessa.
  useEffect(
    () => () => {
      if (porGravar.current !== null) saveBooks(porGravar.current);
    },
    []
  );

  const ordenados = useMemo(() => sortBooks(books), [books]);
  const lidos = books.filter(b => b.state === "lido").length;

  /**
   * A estante filtrada pela busca, agrupada por estado.
   *
   * Sem isto a estante era uma lista plana, e o botão «pôr o mês todo» do
   * calendário mete trinta e quatro livros de uma vez: com dois meses postos
   * já eram sessenta e oito numa fila sem cabeçalho e sem forma de encontrar
   * um. Ordenar por estado sem o mostrar é ter a informação e escondê-la.
   */
  const procurado = busca.trim().toLowerCase();
  const grupos = useMemo(() => {
    const passa = (livro: Book): boolean =>
      procurado === "" ||
      livro.title.toLowerCase().includes(procurado) ||
      livro.author.toLowerCase().includes(procurado) ||
      livro.note.toLowerCase().includes(procurado);
    return (["lendo", "quero", "lido"] as ReadingState[]).map(estado => ({
      estado,
      livros: ordenados.filter(l => l.state === estado && passa(l)),
      total: books.filter(l => l.state === estado).length,
    }));
  }, [ordenados, books, procurado]);

  const encontrados = grupos.reduce((n, g) => n + g.livros.length, 0);

  /**
   * Os títulos que já estão na estante, em minúsculas e sem espaços à volta.
   *
   * Serve para o calendário saber o que já lá está. A comparação é pelo
   * título e não pelo id porque o calendário não tem ids: um livro posto na
   * estante à mão e o mesmo livro vindo do calendário são o mesmo livro, e
   * mostrá-lo duas vezes seria a torre a contar mal.
   */
  const naEstante = useMemo(
    () => new Set(books.map(livro => livro.title.trim().toLowerCase())),
    [books]
  );

  /** Põe na estante os títulos que ainda lá não estão. */
  function porNaEstante(titulos: string[]): void {
    const novos = titulos.filter(
      titulo => !naEstante.has(titulo.trim().toLowerCase())
    );
    if (novos.length === 0) return;
    setBooks(current => [...current, ...novos.map(t => newBook(t, ""))]);
  }

  function acrescentar(): void {
    if (titulo.trim() === "") return;
    // A mesma regra do calendário, e não uma segunda: pôr um livro à mão que
    // já lá estava criava um segundo com outro id, e como o calendário compara
    // por título passava a haver dois livros para um título riscado. A torre
    // contava dois; a estante mostrava dois; a verdade era um.
    if (naEstante.has(titulo.trim().toLowerCase())) {
      setTitulo("");
      setAutor("");
      setBusca(titulo.trim());
      return;
    }
    setBooks(current => [...current, newBook(titulo, autor)]);
    setTitulo("");
    setAutor("");
  }

  function mudar(id: string, patch: Partial<Book>): void {
    setBooks(current =>
      current.map(livro => {
        if (livro.id !== id) return livro;
        const seguinte = { ...livro, ...patch };
        // A data de fim é consequência do estado, não um campo à parte: dois
        // campos independentes divergiam no primeiro livro reaberto.
        if (patch.state !== undefined) {
          seguinte.finishedAt =
            patch.state === "lido"
              ? (livro.finishedAt ?? new Date().toISOString())
              : null;
        }
        return seguinte;
      })
    );
  }

  return (
    <div className="flex h-full flex-col">
      <header className="border-b border-[#bda985] px-4 py-3">
        <h2 className="font-[var(--pixel-font)] text-sm text-[#4a3012]">
          A torre de Alexandria
        </h2>
        <p className="mt-1 text-xs text-[#6b5a40]">
          {books.length} {books.length === 1 ? "livro" : "livros"} · {lidos}{" "}
          {lidos === 1 ? "lido" : "lidos"}
        </p>
        {/* A estante é o que se tem; o ano é o que se combinou ter. São duas
            perguntas diferentes e não cabem na mesma lista. */}
        <div className="mt-2 flex gap-1">
          {(
            [
              ["estante", "A estante"],
              ["ano", `${YEAR_2027}`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setVista(id)}
              className={`border px-2.5 py-0.5 font-mono text-[10px] ${
                vista === id
                  ? "border-[#9a855c] bg-[#e5d6b4] text-[#3f3326]"
                  : "border-[#d4c3a1] text-[#80704f] hover:text-[#55462f]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      {vista === "ano" ? (
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
          <p className="text-[11px] leading-relaxed text-[#6b5a40]">
            {TOTAL_2027} livros em doze meses. Os autores não vinham na fonte e
            não são adivinhados.
          </p>

          <ul className="mt-3 space-y-1">
            {READING_RULES.map(regra => (
              <li
                key={regra.id}
                className="text-[11px] leading-relaxed text-[#6b5a40]"
              >
                <b className="text-[#4a3012]">{regra.label}:</b> {regra.what}
              </li>
            ))}
          </ul>

          <ul className="mt-4 space-y-2.5">
            {CALENDAR_2027.map(mes => {
              const faltam = mes.titles.filter(
                t => !naEstante.has(t.trim().toLowerCase())
              );
              return (
                <li key={mes.month} className="border border-[#cdba96]">
                  <div className="flex items-baseline justify-between gap-2 border-b border-[#d4c3a1] bg-[#e5d6b4] px-2.5 py-1">
                    <span className="font-[var(--pixel-font)] text-[11px] text-[#4a3012]">
                      {mes.label}
                    </span>
                    <span
                      className={`font-mono text-[9px] ${
                        mes.load === "muito-alta"
                          ? "text-[#9d2f26]"
                          : mes.load === "alta"
                            ? "text-[#9a6b1f]"
                            : "text-[#6b7a4a]"
                      }`}
                    >
                      {LOAD_LABELS[mes.load]}
                    </span>
                  </div>

                  <ul className="px-2.5 py-1.5">
                    {mes.titles.map(titulo => {
                      const posto = naEstante.has(titulo.trim().toLowerCase());
                      return (
                        <li
                          key={titulo}
                          className="flex items-baseline justify-between gap-2 py-0.5"
                        >
                          <span
                            className={`min-w-0 flex-1 truncate text-[11px] ${
                              posto
                                ? "text-[#9b8b6b] line-through"
                                : "text-[#3f3326]"
                            }`}
                          >
                            {titulo}
                          </span>
                          {!posto && (
                            <button
                              type="button"
                              onClick={() => porNaEstante([titulo])}
                              className="shrink-0 font-mono text-[10px] text-[#8a7a5a] hover:text-[#4a3012]"
                              aria-label={`Pôr ${titulo} na estante`}
                            >
                              + estante
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ul>

                  {faltam.length > 0 && (
                    <div className="border-t border-[#d4c3a1] px-2.5 py-1">
                      <button
                        type="button"
                        onClick={() => porNaEstante(mes.titles)}
                        className="font-mono text-[10px] text-[#80704f] hover:text-[#4a3012]"
                      >
                        pôr o mês todo ({faltam.length})
                      </button>
                    </div>
                  )}

                  {mes.note && (
                    <p className="border-t border-[#d4c3a1] px-2.5 py-1 text-[10px] leading-relaxed text-[#80704f]">
                      {mes.note}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ) : (
        <>
          <div className="flex gap-2 border-b border-[#cdba96] px-4 py-3">
            <input
              value={titulo}
              onChange={event => setTitulo(event.target.value)}
              onKeyDown={event => event.key === "Enter" && acrescentar()}
              placeholder="Título"
              className="flex-1 border border-[#bda985] bg-[#f2e8d2] px-2 py-1.5 text-xs text-[#3f3326] placeholder:text-[#9b8b6b]"
            />
            <input
              value={autor}
              onChange={event => setAutor(event.target.value)}
              onKeyDown={event => event.key === "Enter" && acrescentar()}
              placeholder="Autor"
              className="w-36 border border-[#bda985] bg-[#f2e8d2] px-2 py-1.5 text-xs text-[#3f3326] placeholder:text-[#9b8b6b]"
            />
            <button
              type="button"
              onClick={acrescentar}
              disabled={titulo.trim() === ""}
              className="border border-[#9a855c] px-3 font-mono text-xs text-[#3f3326] enabled:hover:bg-[#d6c49c] disabled:border-[#d4c3a1] disabled:text-[#9b8b6b]"
            >
              Pôr na estante
            </button>
          </div>

          {/* A busca só aparece quando há estante que justifique procurar nela.
          Uma caixa de busca sobre cinco livros é mobília. */}
          {books.length > MINIMO_PARA_BUSCAR && (
            <div className="flex items-baseline gap-2 border-b border-[#cdba96] px-4 py-2">
              <input
                value={busca}
                onChange={event => setBusca(event.target.value)}
                placeholder="Procurar no título, no autor ou na nota"
                className="min-w-0 flex-1 border border-[#bda985] bg-[#f2e8d2] px-2 py-1 text-[11px] text-[#3f3326] placeholder:text-[#9b8b6b]"
              />
              {procurado !== "" && (
                <button
                  type="button"
                  onClick={() => setBusca("")}
                  className="shrink-0 font-mono text-[10px] text-[#8a7a5a] hover:text-[#4a3012]"
                >
                  {encontrados} de {books.length} · limpar
                </button>
              )}
            </div>
          )}

          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
            {books.length === 0 ? (
              <p className="text-xs leading-relaxed text-[#786849]">
                A torre está vazia. O que se escrever na nota de cada livro é o
                que a memória vai indexar — é por aí que a pergunta «o livro que
                li em março levou a quê?» passa a ter resposta.
              </p>
            ) : encontrados === 0 ? (
              <p className="text-xs leading-relaxed text-[#786849]">
                Nenhum dos {books.length} livros diz «{busca.trim()}».
              </p>
            ) : (
              grupos.map(grupo =>
                grupo.livros.length === 0 ? null : (
                  <section key={grupo.estado} className="mb-4 last:mb-0">
                    <h3 className="mb-1.5 flex items-baseline justify-between gap-2 font-[var(--pixel-font)] text-[10px] text-[#6b5a40]">
                      <span>{STATE_LABELS[grupo.estado]}</span>
                      <span className="font-mono text-[#9b8b6b]">
                        {procurado === ""
                          ? grupo.total
                          : `${grupo.livros.length} de ${grupo.total}`}
                      </span>
                    </h3>
                    <ul className="space-y-1.5">
                      {grupo.livros.map(livro => (
                        <li key={livro.id} className="border border-[#cdba96]">
                          <div className="flex items-baseline justify-between gap-2 px-2.5 py-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setAberto(aberto === livro.id ? null : livro.id)
                              }
                              className="min-w-0 flex-1 text-left"
                            >
                              <span className="block truncate text-xs text-[#3f3326]">
                                {livro.title}
                              </span>
                              {livro.author && (
                                <span className="block truncate text-[10px] text-[#80704f]">
                                  {livro.author}
                                </span>
                              )}
                            </button>

                            <select
                              value={livro.state}
                              onChange={event =>
                                mudar(livro.id, {
                                  state: event.target.value as ReadingState,
                                })
                              }
                              className="border border-[#c6b28d] bg-[#f2e8d2] px-1.5 py-0.5 text-[10px] text-[#3f3326]"
                            >
                              {(
                                Object.keys(STATE_LABELS) as ReadingState[]
                              ).map(estado => (
                                <option key={estado} value={estado}>
                                  {STATE_LABELS[estado]}
                                </option>
                              ))}
                            </select>

                            {/* Em dois tempos, e só para os livros com nota escrita.
                      O ✕ apagava à primeira e levava a nota com ele — que é a
                      parte que custou a escrever e a única que a memória vai
                      indexar. Um livro sem nota é um título: perde-se e
                      escreve-se outra vez, e pedir confirmação para isso é
                      ruído. */}
                            <button
                              type="button"
                              onClick={() => {
                                if (
                                  livro.note.trim() !== "" &&
                                  aApagar !== livro.id
                                ) {
                                  setApagar(livro.id);
                                  return;
                                }
                                setApagar(null);
                                setBooks(current =>
                                  current.filter(outro => outro.id !== livro.id)
                                );
                              }}
                              onBlur={() =>
                                aApagar === livro.id && setApagar(null)
                              }
                              className={`shrink-0 font-mono text-[10px] ${
                                aApagar === livro.id
                                  ? "text-[#9d2f26] underline"
                                  : "text-[#8a7a5a] hover:text-[#9d2f26]"
                              }`}
                              aria-label={
                                aApagar === livro.id
                                  ? `Confirmar que ${livro.title} sai da estante, e a nota com ele`
                                  : `Tirar ${livro.title} da estante`
                              }
                            >
                              {aApagar === livro.id ? "apagar a nota?" : "✕"}
                            </button>
                          </div>

                          {aberto === livro.id && (
                            <div className="border-t border-[#d4c3a1] px-2.5 py-2">
                              <textarea
                                value={livro.note}
                                onChange={event =>
                                  mudar(livro.id, { note: event.target.value })
                                }
                                rows={4}
                                placeholder="O que ficou deste livro"
                                className="w-full resize-none border border-[#c6b28d] bg-[#f2e8d2] px-2 py-1.5 text-[11px] leading-relaxed text-[#3f3326] placeholder:text-[#9b8b6b]"
                              />
                              {livro.finishedAt && (
                                <p className="mt-1 font-mono text-[10px] text-[#8a7a5a]">
                                  fechado em{" "}
                                  {new Date(
                                    livro.finishedAt
                                  ).toLocaleDateString("pt-PT")}
                                </p>
                              )}
                            </div>
                          )}
                        </li>
                      ))}
                    </ul>
                  </section>
                )
              )
            )}

            <p className="mt-5 border-t border-[#d4c3a1] pt-3 text-[10px] leading-relaxed text-[#80704f]">
              Guardado neste browser, e desenhado na varanda da torre. Sair
              daqui para a memória vetorial da API é a dívida 3 da lista de
              tarefas.
            </p>
          </div>
        </>
      )}
    </div>
  );
}
