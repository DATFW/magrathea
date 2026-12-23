import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import ErrorBoundary from "@/components/ErrorBoundary";
import { PlanProvider } from "@/modules/finance/PlanContext";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { painelDe } from "@/modules/lobby/panels";
import "./index.css";

/**
 * Um painel do Magrathea, sozinho na sua página.
 *
 * Existe para a vila o poder abrir. A vila é o cliente copiado — JavaScript
 * imperativo com três.js e sem React — e os painéis são React com o
 * `PlanProvider` por cima. Montar o React dentro daquele cliente significava
 * ou arrastar a árvore de contextos para lá, ou reescrever os painéis: muito
 * trabalho para acabar com duas versões do mesmo livro-razão, que divergiriam
 * na primeira correcção feita só a uma.
 *
 * Assim há um só painel, numa página que a vila abre numa moldura por cima do
 * mundo. O plano vive no `localStorage`, que as duas páginas partilham por
 * serem a mesma origem, por isso o que se lança no mercado aparece no
 * livro-razão sem passar nada de uma para a outra.
 *
 *     /painel.html?lugar=banco&aba=livro
 *
 * Fecha-se com Esc, e avisa quem a abriu — é assim que a vila sabe que pode
 * devolver o teclado ao jogo.
 */

const params = new URLSearchParams(location.search);
const lugar = painelDe(params.get("lugar"));
const abaPedida = params.get("aba");

function fechar() {
  // Dentro da moldura: quem manda fechar é a vila, que é quem a abriu. Fora
  // dela (a página aberta à mão), fecha-se o separador ou volta-se atrás.
  if (window.parent !== window) window.parent.postMessage({ atlas: "fechar" }, location.origin);
  else history.length > 1 ? history.back() : window.close();
}

function Painel() {
  const [aba, setAba] = useState(
    () => lugar?.abas.find((a) => a.id === abaPedida)?.id ?? lugar?.abas[0]?.id ?? "",
  );

  useEffect(() => {
    const ao = (e: KeyboardEvent) => {
      if (e.key === "Escape") fechar();
    };
    addEventListener("keydown", ao);
    return () => removeEventListener("keydown", ao);
  }, []);

  if (!lugar) {
    return (
      <div className="grid h-full place-items-center bg-[#0b0d14] p-8 text-center font-mono text-sm text-[#9aa3b8]">
        Não há nenhum lugar com esse nome.
      </div>
    );
  }

  const actual = lugar.abas.find((a) => a.id === aba) ?? lugar.abas[0];

  return (
    // O mesmo livro aberto do lobby: papel, tinta castanha e capa de madeira.
    // Não é uma caixa de diálogo — é o que está em cima da mesa daquele lugar.
    <div className="flex h-full items-center justify-center bg-black/45 p-4 sm:p-6">
      <div className="relative flex h-full max-h-[40rem] w-full max-w-2xl flex-col border-[6px] border-[#4a3726] bg-[#e9dcc0] shadow-[0_18px_40px_rgba(0,0,0,.6)]">
        {/* A lombada: a sombra junto à dobra é o que faz o papel parecer uma
            página e não um rectângulo. */}
        <div className="pointer-events-none absolute inset-y-0 left-1/2 w-10 -translate-x-1/2 bg-gradient-to-r from-transparent via-[#00000014] to-transparent" />

        {lugar.abas.length > 1 && (
          <nav className="flex gap-1 border-b-2 border-[#a08b61] bg-[#d9c8a2] px-2 pt-2">
            {lugar.abas.map(({ id, label }) => (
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

        <div className="min-h-0 flex-1">{actual.render()}</div>

        <footer className="flex items-center justify-between border-t-2 border-[#a08b61] bg-[#d9c8a2] px-4 py-2">
          <p className="font-mono text-[10px] text-[#6b5a40]">Esc para fechar</p>
          <button
            type="button"
            onClick={fechar}
            className="border-2 border-[#4a3726] bg-[#c9b58c] px-3 py-1 font-mono text-xs text-[#3f3326] hover:bg-[#d6c49c]"
          >
            Fechar
          </button>
        </footer>
      </div>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <ErrorBoundary>
    <ThemeProvider defaultTheme="dark">
      <TooltipProvider>
        <PlanProvider>
          <Toaster />
          <Painel />
        </PlanProvider>
      </TooltipProvider>
    </ThemeProvider>
  </ErrorBoundary>,
);
