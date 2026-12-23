# A referência, dentro do repositório

`lofi-lobby/` é uma cópia de <https://github.com/YudiG12/lofi-lobby>, MIT,
Copyright (c) 2026 Yudi Ganeko. A licença está lá dentro, em `LICENSE`, e é a
única condição que ela impõe.

Está aqui para se poder **tirar de lá** em vez de refazer. Foi copiada depois
de ficar claro que o projeto estava a redescobrir coisas que ali já estavam
feitas e feitas bem — a câmara, o ver-através, o ciclo do dia.

## O que foi tirado da cópia, e porquê

| Removido | Razão |
| --- | --- |
| `public/assets/cidade/` | o modelo FBX da Twinleaf Town — arte da Nintendo / Creatures / GAME FREAK |
| `public/assets/personagens/` | sprites de protagonistas Pokémon; a `ATTRIBUTION.txt` deles marca-os como pendentes de revisão de licença |
| `public/assets/buddies/`, `lucario/` | o mesmo |

Copiar código MIT é livre. **Redistribuir aquela arte não é**, e um repositório
privado não muda isso — muda só quem a vê.

## O que a remoção revela, e que é o facto mais importante aqui

Sem o FBX, o cliente deles **continua a correr**: cai no
`createOriginalTown()` (`src/main.js:977`), que monta uma vila com caixas e
cones.

Ou seja:

- o que faz as capturas de ecrã deles bonitas **é o modelo que não se pode
  usar**;
- o que resta sem ele é geometria de caixas — exactamente o que este projeto
  tinha antes do kit do Kenney, e que foi descartado por ser feio.

**A vila que temos é melhor do que a alternativa legal que eles têm.** Isso não
desvaloriza a cópia: desvaloriza só a ideia de que se podia pegar no mundo
deles inteiro.

## O que vale a pena trazer de lá

Tudo isto é MIT, não depende de arte, e está na nossa lista por fazer:

| De lá | Linhas | Porquê |
| --- | --- | --- |
| ciclo dia/noite (`golden-hour.js` + `main.js`) | ~90 | **já trazido** — `client/src/modules/lobby/daynight.ts` |
| gatos, rãs, corujas, capivara | ~1100 | «mais vida no cenário», que está na lista desde o início |
| definições de qualidade (`quality.js`) | 97 | correr bem em máquinas fracas |
| emotes | 145 | — |

## O que não vale a pena trazer

Café, quinta, pesca, pedra-papel-tesoura, jogo do galo, correio entre
jogadores, rede social, notícias, telescópio, montanha-russa, roda gigante,
baleia, lago: **6.096 linhas** de um parque temático para muitos jogadores. O
Magrathea é de uma pessoa, e cada lugar dele é um domínio da vida dela.

Mais o `worker/` e o `wrangler.toml`, que são Cloudflare Workers, Durable
Objects e D1 — a infra-estrutura que o ADR-001 e o ADR-002 decidiram não ter,
com as razões escritas.

## O que está aqui, e o que foi para o cliente

O **código** não está aqui: está vivo em `client/src/lofi/` e
`client/src/worker/`, e corre em `/lofi.html`. Tê-lo nos dois sítios eram 1,4 MB
duplicados à espera de divergirem.

O que fica aqui é o que se lê e não se corre: os ADR deles, a especificação, o
PRD, os testes, o `wrangler.toml` e o `index.html` original — útil para comparar
quando eu mexer no nosso.

## Como se usa isto

Não se compila nem se corre: é material de consulta. Quando algo daqui entrar
no projeto, entra **adaptado**, com o aviso em `LICENSES/lofi-lobby-MIT.txt` e
uma nota no ficheiro a dizer de onde veio — como o `daynight.ts` tem.
