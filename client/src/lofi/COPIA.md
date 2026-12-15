# Esta pasta é código de outra pessoa

Cópia de `src/` de <https://github.com/YudiG12/lofi-lobby>, **MIT, Copyright
(c) 2026 Yudi Ganeko**. O aviso completo está em
`LICENSES/lofi-lobby-MIT.txt`, e manter esse aviso é a única coisa que a
licença exige.

Corre em `/lofi.html`. Três mudanças foram precisas e foram só estas:

1. `src/` → `src/lofi/`, e os caminhos absolutos do HTML a acompanhar;
2. `worker/` → `src/worker/`, porque o cliente importa de lá duas coisas
   (`links.js`, `tictactoe.js`) e o caminho relativo tinha de continuar a bater;
3. a arte de terceiros ficou de fora — a cidade FBX e os sprites dos
   protagonistas são da Nintendo / Creatures / GAME FREAK. Sem eles o cliente
   cai no `createOriginalTown()`, que monta a vila com geometria própria.

**Nada aqui foi reescrito.** É a cópia, a correr, para se poder editar em vez
de redescobrir — que foi o que este projeto andou a fazer durante demasiado
tempo.

## O que daqui já foi adaptado para o nosso lado

| Peça | Para onde |
| --- | --- |
| ciclo dia/noite | `client/src/modules/lobby/daynight.ts` |

Quando mais alguma coisa passar, passa assim: adaptada, com uma nota no
ficheiro a dizer de onde veio.
