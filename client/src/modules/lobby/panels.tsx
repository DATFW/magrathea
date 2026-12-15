import type { ReactElement } from "react";
import Assistant from "./Assistant";
import Clothes from "./Clothes";
import Deeds from "./Deeds";
import Home from "./Home";
import Ledger from "./Ledger";
import Library from "./Library";
import Market from "./Market";
import Scenarios from "./Scenarios";
import Surface from "./Surface";
import Week from "./Week";

/**
 * Que lugares há, que abas tem cada um, e o que cada aba mostra.
 *
 * Isto estava em duas metades dentro do `Lobby.tsx`: uma tabela de abas em
 * cima e uma cadeia de `open.id === … && aba === … && <X />` lá em baixo. As
 * duas metades diziam a mesma coisa e tinham de concordar — e agora há um
 * segundo sítio a abrir os mesmos painéis (a vila, pela `painel.html`), o que
 * faria três.
 *
 * Um lugar com uma aba só não mostra barra nenhuma: a barra existe para
 * escolher, e não há nada a escolher.
 */
export interface Aba {
  id: string;
  label: string;
  /** Uma função, e não um elemento, para o painel só se construir quando se vê. */
  render: () => ReactElement;
}

export const PAINEIS: Record<string, { label: string; abas: Aba[] }> = {
  banco: {
    label: "O banco",
    abas: [
      { id: "assistente", label: "O conselho", render: () => <Assistant /> },
      { id: "livro", label: "Livro-razão", render: () => <Ledger /> },
      { id: "caminhos", label: "Os caminhos", render: () => <Scenarios /> },
      { id: "superficie", label: "Aluguel vs empréstimo", render: () => <Surface /> },
    ],
  },
  mercado: {
    label: "O mercado",
    abas: [
      { id: "mercado", label: "O mercado", render: () => <Market /> },
      { id: "roupa", label: "A loja de roupa", render: () => <Clothes /> },
    ],
  },
  casa: {
    label: "A casa",
    abas: [
      { id: "casa", label: "A casa", render: () => <Home /> },
      { id: "semana", label: "A semana", render: () => <Week /> },
    ],
  },
  cartorio: {
    label: "O cartório",
    abas: [{ id: "cartorio", label: "O cartório", render: () => <Deeds /> }],
  },
  torre: {
    label: "A torre",
    abas: [{ id: "torre", label: "A torre", render: () => <Library /> }],
  },
};

/** Os ids dos lugares, para quem precise de os validar. */
export const LUGARES = Object.keys(PAINEIS);

/** O painel de um lugar, ou `null` se o id não for de nenhum. */
export const painelDe = (id: string | null | undefined) =>
  (id && PAINEIS[id]) || null;
