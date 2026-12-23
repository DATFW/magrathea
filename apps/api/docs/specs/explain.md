# Spec — `POST /intelligence/explain`

## Propósito

Dar um chamador ao `complete`, que existe desde a fatia da memória e nunca foi
usado. Hoje o sistema **calcula** e não **explica**: o ciclo desenhado na
arquitetura é *interpretar → recuperar → calcular → explicar*, e só o terceiro
passo está ligado.

Esta fatia liga o quarto. É a mais pequena que o faz, e não depende do Docker —
não toca na base de dados.

## A invariante, e porque é que ela é o assunto

O ADR-006 diz que **o cálculo é determinístico e o LLM nunca calcula**. Isso
costuma viver como uma frase no prompt, e uma frase no prompt não é uma
garantia: um modelo que escreve «poupas cerca de 400 € por mês» num plano onde
esse número não existe produziu uma mentira com boa aparência, que é
exactamente o modo de falha que este projeto tem evitado em todo o lado.

Por isso a regra é **verificada, não pedida**:

> Todo o número que aparece na resposta tem de ser um dos números dados.

O serviço envia um conjunto fechado de factos e, depois, extrai os números da
resposta e compara-os com esse conjunto. Um número que não esteja lá é uma
violação, e a resposta **não é entregue**.

Arredondar conta como inventar. «Cerca de 1.800 €» sobre um facto de 1.843 € é
um número novo, e um número novo numa explicação financeira é precisamente o
dano a evitar. O prompt manda escrever os números tal como foram dados e os
ordinais por extenso («o terceiro mês», não «o 3º mês»).

## Atores e permissões

Sessão Bearer válida, como os outros módulos. Sem sessão, 401.

## Entrada

```jsonc
{
  "question": "porque é que o plano não fecha?",
  "facts": [
    { "id": "pior-mes", "label": "saldo do pior mês", "value": -1843, "unit": "EUR" },
    { "id": "meses-negativos", "label": "meses abaixo de zero", "value": 2, "unit": "count" }
  ]
}
```

Os factos vêm do cliente porque o plano ainda vive no `localStorage` — é a
dívida 2 da lista de tarefas. Quando o plano estiver na API, o servidor
calcula-os e esta entrada encolhe para a pergunta. **A invariante não muda com
isso:** ela é sobre a resposta não inventar números, não sobre quem os forneceu.

## Saída

```jsonc
{ "answer": "...", "model": "llama3.1:8b" }
```

## Garantias de falha

| Caso | Estado | Porquê |
| --- | --- | --- |
| Sem sessão | 401 | como os outros módulos |
| `facts` vazio | 422 | explicar sem factos é convidar à invenção |
| Mais de 40 factos | 422 | tecto; um prompt sem tecto é um custo sem tecto |
| O modelo não responde | 502 | não é culpa de quem fez o pedido |
| A resposta tem números inventados | 502, com a lista | a resposta **não** é entregue |

## Cenários

1. **Resposta limpa** — todos os números da resposta estão nos factos → 200.
2. **Resposta com número inventado** → 502, e o corpo diz quais os números.
3. **Resposta sem números nenhuns** → 200. Uma explicação qualitativa é válida.
4. **Formatação portuguesa** — `1.843`, `1 843`, `−1.843 €` e `1843` são o
   mesmo número, e nenhum deles é uma violação se 1843 for um facto.
5. **Arredondamento** — facto 1843, resposta «cerca de 1.800» → violação.
6. **Ordinais** — «o terceiro mês» passa; «o 3º mês» é um número e, se 3 não
   for um facto, é uma violação. O prompt avisa.
7. **Sinal** — facto −1843; a resposta pode escrever `-1.843` ou `1.843
   negativos`. O valor absoluto conta como o mesmo número.
8. **Sem sessão** → 401, e o modelo nunca é chamado.

## Onde vive o quê

| Peça | Onde | Testável sem |
| --- | --- | --- |
| Construir o prompt e verificar a resposta | `shared/intelligence/explain.ts` | rede, base de dados |
| Chamar o modelo, traduzir falhas | `api/src/modules/intelligence/` | base de dados |

O motor puro é onde está a invariante, porque é a parte onde um erro não dá
erro — dá uma resposta errada com boa aparência.
