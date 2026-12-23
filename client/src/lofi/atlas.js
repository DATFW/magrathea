// Os lugares do Magrathea dentro da vila: o banco, o cartório, o mercado e a torre.
//
// É isto que separa «uma vila bonita» de «a aplicação». Os quatro edifícios
// eram volumes de pedra e madeira sem nada lá dentro; aqui ganham a porta.
//
// Como funciona, e porquê assim:
//
// A vila vem de `modules/lobby/village.ts` e traz marcas — objectos vazios à
// porta de cada edifício. Não se lêem coordenadas escritas à mão porque o
// `prepareTown` **escala e recentra a vila inteira** ao carregá-la: uma
// coordenada do ficheiro da vila não significa nada depois disso. A marca
// viaja com o grupo, e por isso diz sempre a verdade.
//
// O painel é uma página à parte (`/painel.html`), aberta numa moldura por
// cima do mundo. Os painéis são React com o contexto do plano por cima; este
// cliente é JavaScript imperativo com três.js e sem React. Montar um dentro
// do outro era arrastar a árvore de contextos para aqui ou reescrever os
// painéis — e acabar com duas versões do mesmo livro-razão, que divergiriam
// na primeira correcção feita só a uma. O plano vive no `localStorage`, que
// as duas páginas partilham por serem a mesma origem: o que se lança no
// mercado aparece no livro-razão sem passar nada de uma para a outra.

const PREFIXO = "atlas:lugar:";

/** As marcas encontradas na vila, com a posição e o raio já no mundo. */
let lugares = [];
let aberto = null;
let moldura = null;

/**
 * Procura as marcas dentro da vila já montada.
 *
 * Chama-se **depois** do `prepareTown`, que é quem escala. O raio vem em
 * unidades da vila e tem de ser convertido para as do mundo pela mesma escala
 * que o grupo levou — senão o aviso aparece a meio caminho ou nunca aparece.
 */
export function encontrarLugares(town) {
  lugares = [];
  if (!town) return lugares;

  town.traverse((o) => {
    if (!o.name || !o.name.startsWith(PREFIXO)) return;
    const p = o.getWorldPosition(o.position.clone());
    const s = o.getWorldScale(o.scale.clone());
    lugares.push({
      id: o.name.slice(PREFIXO.length),
      label: o.userData.label || o.name.slice(PREFIXO.length),
      // O que o aviso à porta diz. Recua para o nome se a marca for de uma
      // vila mais antiga do que este campo — um aviso feio é melhor do que
      // «undefined» à porta do banco.
      entrar: o.userData.entrar || o.userData.label || "entrar",
      x: p.x,
      z: p.z,
      // O raio é uma distância e escala com o mundo. Média dos dois eixos
      // horizontais: a escala do `prepareTown` é uniforme, mas lê-la dos dois
      // evita um aviso oval no dia em que deixar de ser.
      radius: o.userData.radius * ((s.x + s.z) / 2),
    });
  });
  return lugares;
}

/** O lugar em que se está, ou `null`. O mais próximo ganha. */
export function lugarEm(x, z) {
  let melhor = null;
  let dist = Infinity;
  for (const l of lugares) {
    const d = Math.hypot(l.x - x, l.z - z);
    if (d <= l.radius && d < dist) {
      melhor = l;
      dist = d;
    }
  }
  return melhor;
}

export const estaAberto = () => aberto !== null;

/** Abre o painel de um lugar numa moldura por cima do mundo. */
export function abrir(lugar) {
  if (!lugar || aberto) return;
  aberto = lugar.id;

  moldura = document.createElement("iframe");
  moldura.id = "atlas-painel";
  moldura.title = lugar.label;
  moldura.src = `/painel.html?lugar=${encodeURIComponent(lugar.id)}`;
  // `allow-same-origin` é preciso para a página partilhar o `localStorage` do
  // plano — é a mesma origem e o mesmo projeto, não conteúdo de terceiros.
  Object.assign(moldura.style, {
    position: "fixed",
    inset: "0",
    width: "100%",
    height: "100%",
    border: "0",
    zIndex: "60",
    background: "transparent",
  });
  document.body.append(moldura);
  // O teclado passa a ser do painel: sem isto, andar com as setas dentro do
  // livro-razão mexia a personagem lá fora.
  moldura.addEventListener("load", () => moldura.contentWindow?.focus());
  dispatchEvent(new CustomEvent("game:pause", { detail: true }));
}

export function fechar() {
  if (!aberto) return;
  aberto = null;
  moldura?.remove();
  moldura = null;
  dispatchEvent(new CustomEvent("game:pause", { detail: false }));
  // Devolve o teclado ao jogo, senão a primeira tecla depois de fechar perde-se.
  window.focus();
}

// O painel pede para fechar quando se carrega em Esc lá dentro. A origem é
// verificada: uma mensagem de outra janela não fecha nada.
addEventListener("message", (e) => {
  if (e.origin !== location.origin) return;
  if (e.data && e.data.atlas === "fechar") fechar();
});

// Uma pega de diagnóstico, só em desenvolvimento.
//
// Existe porque a pergunta «porque é que o aviso não aparece?» tem três
// respostas possíveis — as marcas não foram encontradas, ficaram no sítio
// errado, ou a pessoa está longe — e distingui-las a olho, andando pela vila,
// é o caminho lento.
if (import.meta.env?.DEV) {
  window.__atlas = {
    lugares: () => lugares.map((l) => ({ ...l })),
    lugarEm,
    abrir,
    fechar,
  };
}
