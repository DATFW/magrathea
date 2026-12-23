# `intelligence` — as invariantes que não se vêem no código

## O `complete` passa a ter um chamador

A interface `LanguageModel` tem duas operações desde a fatia da memória e só o
`embed` alguma vez foi usado. Este módulo liga a outra, e com ela o último
passo do ciclo do Magrathea: *interpretar → recuperar → calcular → **explicar***.

## A regra é verificada, não pedida

O ADR-006 diz que o cálculo é determinístico e o LLM nunca calcula. Isso
costuma viver como uma frase no prompt — e uma frase no prompt não é uma
garantia.

Aqui a regra é verificada **depois**, sobre o texto que o modelo devolveu:

> Todo o número que aparece na resposta tem de ser um dos números dados.

Uma resposta que a viole devolve 502 com a lista dos números inventados, e
**não é entregue**. Nem com um aviso ao lado: um aviso ao lado de um número
errado continua a pôr o número errado no ecrã de quem decide com ele.

### Arredondar conta como inventar

«Cerca de 1.800 €» sobre um facto de 1.843 € é um número que não existe em lado
nenhum do plano. É o caso que justifica tudo isto, porque soa inofensivo e soa
prestável.

### O que conta como «dado»

Os valores dos factos, **os números que estão nos rótulos**, e os da pergunta.
O rótulo conta porque diz «pior mês, Fev 2027»: sem isso, uma resposta que
nomeasse o mês era acusada de inventar o ano — e nomear o mês é exactamente o
que se quer que ela faça.

### O sinal não conta, a grandeza conta

`−1.843 €` e `1.843 negativos` dizem o mesmo. Um verificador que os tratasse
como números diferentes rejeitava a segunda forma, que é português corrente.

## O que esta verificação **não** apanha

**Números escritos por extenso.** «Com mais quatrocentos euros por mês o plano
fechava» é a mesma invenção, escrita de outra maneira, e passa.

Fica assim de propósito. Uma lista de numerais portugueses por extenso apanhava
este caso e falhava noutro («**um** plano», «**uma** saída»), e um verificador
que rejeita texto correcto é pior do que um que deixa passar um caso raro:
ninguém o usa e a garantia morre. O que torna isto suportável é o prompt mandar
escrever os números em algarismos, como foram dados — uma resposta cheia de
números por extenso já desobedeceu, e isso vê-se a olho.

Está preso em `shared/intelligence/explain.test.ts`, no EX-19, como limitação
conhecida e não como defeito por descobrir.

## Porque é que os factos vêm do cliente

Porque o plano ainda vive no `localStorage` — é a dívida 2 da lista de tarefas.
Quando estiver na API, o servidor calcula-os e a entrada encolhe para a
pergunta.

**A invariante não muda com isso.** Ela é sobre a resposta não inventar
números, não sobre quem os forneceu.

## O que está provado e o que não está

| | |
| --- | --- |
| O motor puro (`shared/intelligence/explain.ts`) | **20 testes**, sem rede nem base de dados |
| O serviço, com modelo injectado | **7 testes**, sem rede nem base de dados |
| A rota sem sessão (401) | **2 testes** |
| A rota **com** sessão | nunca executada — precisa do gate de integração |
| Contra um Ollama a correr | **nunca executado** |

As duas últimas linhas são a mesma dívida dos outros cinco módulos, e estão em
`api/docs/testing.md`. O que muda aqui é que a parte onde um erro não dá erro —
a verificação — não depende de nenhuma delas.
