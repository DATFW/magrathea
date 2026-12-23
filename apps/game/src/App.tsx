import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import ErrorBoundary from "@/components/ErrorBoundary";
import { PlanProvider } from "@/modules/finance/PlanContext";
import { ThemeProvider } from "@/contexts/ThemeContext";
import Lobby from "@/modules/lobby/Lobby";

/**
 * O lobby **é** a aplicação. Não há mais nada.
 *
 * Isto é o fim da ADR-009, e o fim de um caminho com três estados:
 *
 * 1. o `/` era o simulador financeiro e o lobby uma rota lá dentro, com o
 *    cabeçalho da aplicação por cima — o jogo como parte do financeiro;
 * 2. o lobby passou ao `/` e as onze páginas para `/financeiro`, a conviver,
 *    porque apagá-las antes de o mundo fazer o que elas faziam deixava o
 *    projeto sem nada que corra;
 * 3. agora **fazem-no todas**, e as páginas foram-se — com o `AppShell`, o
 *    `wouter` e a rota `/financeiro`.
 *
 * O que as substituiu está em quatro lugares do mundo: o banco (o conselho e
 * as alavancas, o livro-razão, os caminhos, aluguel contra empréstimo), o
 * cartório (a compra, alugar contra comprar, o empréstimo, os mestrados), o
 * mercado (lançar um gasto) e a torre (os livros).
 *
 * Não há router porque não há para onde navegar: num espaço habitável anda-se,
 * não se muda de página. É a mesma razão pela qual o lobby nunca teve
 * cabeçalho.
 *
 * **Antes de apagar, os números foram conferidos painel a painel contra a
 * página que cada um substituía** — e a conferência valeu a pena: apanhou uma
 * taxa arredondada de 7,81% para 7,8% justamente na secção cuja razão de
 * existir é essa diferença, uma parcela a dizer «R$1819,931», e três colunas
 * em falta na tabela de alugar contra comprar, incluindo a conclusão.
 */
function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="dark">
        <TooltipProvider>
          <PlanProvider>
            <Toaster />
            <Lobby />
          </PlanProvider>
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
