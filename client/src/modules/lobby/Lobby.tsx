import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Hotspot } from "./engine/hotspots";
import { painelDe } from "./panels";
import {
  CHARACTERS,
  DEFAULT_CHARACTER,
  isCharacter,
} from "./character";
import { createLobbyScene, type LobbyScene } from "./scene";

/**
 * O lobby.
 *
 * O React dá-lhe um canvas e sai da frente: a cena é imperativa e gere o seu
 * próprio ciclo. O que o React faz aqui é o HUD — vidro sobre a cena, como os
 * painéis da referência — e é aí que o lobby deixa de ser só um sítio onde se
 * anda e passa a fazer alguma coisa (ADR-009).
 *
 * Os painéis são por lugar, e cada lugar faz uma coisa diferente: o banco
 * guarda o plano, o mercado gasta, a torre lembra. Um painel único com abas
 * para tudo seria o mesmo menu de sempre com um mundo pintado à volta.
 */

/**
 * Quem a pessoa escolheu ser.
 *
 * Guardado no browser, como o plano e a lista de livros. É a primeira coisa do
 * Magrathea que não é um dado — é uma preferência — e por isso vive à parte, com
 * chave própria.
 */
const CHARACTER_KEY = "atlas:lobby:character:v1";

function loadCharacterChoice(): string {
  try {
    const guardado = window.localStorage.getItem(CHARACTER_KEY);
    // Validar na leitura: uma escolha guardada pode nomear uma personagem que
    // já não existe no kit, e pedir um GLB que não está lá dava um mundo sem
    // ninguém dentro.
    if (guardado && isCharacter(guardado)) return guardado;
  } catch {
    /* modo privado: fica a escolha por omissão */
  }
  return DEFAULT_CHARACTER;
}



export default function Lobby() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<LobbyScene | null>(null);
  const [near, setNear] = useState<Hotspot | null>(null);
  const [open, setOpen] = useState<Hotspot | null>(null);
  const [aba, setAba] = useState("assistente");
  const [quem, setQuem] = useState(loadCharacterChoice);
  const [aEscolher, setAEscolher] = useState(false);

  const handleEnter = useCallback((hotspot: Hotspot) => {
    setOpen(current => (current?.id === hotspot.id ? null : hotspot));
    setAba(painelDe(hotspot.id)?.abas[0]?.id ?? "");
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const scene = createLobbyScene(canvas, {
      onNear: setNear,
      onEnter: handleEnter,
    });
    sceneRef.current = scene;

    // O `dispose` não é higiene: em desenvolvimento o React monta duas vezes, e
    // sem ele ficavam dois ciclos a desenhar no mesmo canvas — o sintoma é a
    // personagem a andar ao dobro da velocidade.
    return () => {
      sceneRef.current = null;
      scene.dispose();
    };
  }, [handleEnter]);

  // Num efeito à parte do que cria a cena: trocar de personagem não deve
  // reconstruir o mundo, senão a figura volta ao meio da praça e a câmara
  // salta — escolher outra roupa não é razão para ser teleportado.
  useEffect(() => {
    sceneRef.current?.setCharacter(quem);
    try {
      window.localStorage.setItem(CHARACTER_KEY, quem);
    } catch {
      /* modo privado: a escolha vale só para esta sessão */
    }
  }, [quem]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      // O escolhedor fecha primeiro: estando os dois abertos, o Esc fecha o
      // que está por cima, que é o que a pessoa espera.
      if (aEscolher) setAEscolher(false);
      else if (open) setOpen(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, aEscolher]);

  const abas = (open && painelDe(open.id)?.abas) || [];

  return (
    <div className="relative h-screen w-full overflow-hidden bg-[#070a14]">
      <canvas
        ref={canvasRef}
        className="block h-full w-full touch-none"
        // A cena desenha 1:1 com os pixels de CSS, por isso isto não amplia
        // nada hoje. Fica porque a personagem é pixel-art e, no dia em que o
        // canvas for desenhado a uma resolução diferente da do ecrã — num
        // ajuste de qualidade, por exemplo —, é esta linha que impede o browser
        // de a borratar com interpolação.
        style={{ imageRendering: "pixelated" }}
        tabIndex={0}
      />

      {/* O aviso de proximidade: aparece onde a pessoa está a olhar, não num
          canto, senão ninguém o vê. */}
      {near && !open && (
        <div className="pointer-events-none absolute left-1/2 top-[58%] -translate-x-1/2 border border-amber-400/60 bg-black/85 px-3 py-1.5">
          <p className="font-mono text-xs text-amber-200">
            <span className="mr-2 border border-amber-400/70 px-1.5 text-amber-300">
              E
            </span>
            {near.label}
          </p>
        </div>
      )}

      {open && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/45 p-6">
          {/*
            Um livro aberto sobre a mesa, não uma caixa de diálogo.

            Era um modal escuro com uma tabela dentro, e isso **é** a aplicação
            financeira antiga com um jogo pintado à volta — a coisa exacta que
            o lobby existe para deixar de ser. O conteúdo é o mesmo; o que muda
            é ele pertencer ao sítio onde foi aberto.

            Papel, tinta castanha, pauta, e uma capa de madeira em volta.
          */}
          <div className="relative flex h-full max-h-[34rem] w-full max-w-2xl flex-col border-[6px] border-[#4a3726] bg-[#e9dcc0] shadow-[0_18px_40px_rgba(0,0,0,.6)]">
            {/* A lombada: a sombra junto à dobra é o que faz o papel parecer
                uma página e não um rectângulo. */}
            <div className="pointer-events-none absolute inset-y-0 left-1/2 w-10 -translate-x-1/2 bg-gradient-to-r from-transparent via-[#00000014] to-transparent" />

            {abas.length > 1 && (
              <nav className="flex gap-1 border-b-2 border-[#a08b61] bg-[#d9c8a2] px-2 pt-2">
                {abas.map(({ id, label }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setAba(id)}
                    className={`border-2 border-b-0 px-4 py-1.5 font-mono text-[11px] ${
                      aba === id
                        ? "border-[#a08b61] bg-[#e9dcc0] text-[#3f3326]"
                        : "border-transparent text-[#786849] hover:text-[#55462f]"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </nav>
            )}

            <div className="min-h-0 flex-1">
              {(abas.find(a => a.id === aba) ?? abas[0])?.render()}
            </div>

            <footer className="flex items-center justify-between border-t-2 border-[#a08b61] bg-[#d9c8a2] px-4 py-2">
              <p className="font-mono text-[10px] text-[#6b5a40]">
                Esc ou E para fechar
              </p>
              <button
                type="button"
                onClick={() => setOpen(null)}
                className="border-2 border-[#4a3726] bg-[#c9b58c] px-3 py-1 font-mono text-xs text-[#3f3326] hover:bg-[#d6c49c]"
              >
                Fechar
              </button>
            </footer>
          </div>
        </div>
      )}


      {/* Quem sou eu — o escolhedor de personagem. */}
      {aEscolher && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/45 p-6">
          <div className="relative flex max-h-[26rem] w-full max-w-md flex-col border-[6px] border-[#4a3726] bg-[#e9dcc0] shadow-[0_18px_40px_rgba(0,0,0,.6)]">
            <header className="border-b-2 border-[#a08b61] bg-[#d9c8a2] px-4 py-2.5">
              <h2 className="font-[var(--pixel-font)] text-sm text-[#4a3012]">
                Quem és tu
              </h2>
              <p className="mt-0.5 text-[11px] text-[#6b5a40]">
                A escolha muda já, e fica guardada.
              </p>
            </header>

            <ul className="grid min-h-0 flex-1 grid-cols-2 gap-1 overflow-y-auto p-2">
              {CHARACTERS.map(opcao => (
                <li key={opcao.id}>
                  <button
                    type="button"
                    onClick={() => setQuem(opcao.id)}
                    aria-pressed={quem === opcao.id}
                    className={`w-full border px-2.5 py-1.5 text-left font-mono text-[11px] ${
                      quem === opcao.id
                        ? "border-[#8a6a2a] bg-[#cdb98f] text-[#3f3326]"
                        : "border-[#c6b28d] text-[#55462f] hover:bg-[#ddcca6]"
                    }`}
                  >
                    {opcao.label}
                  </button>
                </li>
              ))}
            </ul>

            <footer className="flex items-center justify-between border-t-2 border-[#a08b61] bg-[#d9c8a2] px-4 py-2">
              <p className="font-mono text-[10px] text-[#6b5a40]">
                Esc para fechar
              </p>
              <button
                type="button"
                onClick={() => setAEscolher(false)}
                className="border-2 border-[#4a3726] bg-[#c9b58c] px-3 py-1 font-mono text-xs text-[#3f3326] hover:bg-[#d6c49c]"
              >
                Pronto
              </button>
            </footer>
          </div>
        </div>
      )}

      {/* Sai de cena com o painel aberto: estava a tapar-lhe o rodapé, e um
          lembrete de teclas não serve de nada a quem está a ler uma tabela. */}
      {!open && (
        <div className="pointer-events-none absolute bottom-4 left-4 border border-amber-500/30 bg-black/70 px-3 py-2 text-xs text-amber-200/80">
          <p className="font-mono">
            WASD mover · Shift correr · clique andar · roda zoom
          </p>
          <p className="mt-1 font-mono text-amber-200/40">
            O banco guarda · o mercado gasta · o cartório assina · a torre lembra
          </p>
        </div>
      )}

      {!open && !aEscolher && (
        <button
          type="button"
          onClick={() => setAEscolher(true)}
          className="absolute bottom-4 right-4 border border-[#8a6a2a] bg-black/70 px-3 py-2 font-mono text-xs text-[#d9c8a2] hover:bg-black/85"
        >
          Quem és tu
        </button>
      )}
    </div>
  );
}
