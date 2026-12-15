# Módulo `plan`

Contrato em [`docs/specs/plan-state.md`](../../../docs/specs/plan-state.md).
Aqui ficam as invariantes que não são óbvias ao ler o código.

## O que este módulo é

Uma projeção, e nada mais. Lê o registo de eventos do dono, dobra-o com
`shared/finance/fold.ts`, e devolve o estado. Não tem tabela, não tem escrita,
e não tem política própria — a política de quem pode ver o quê já está no
`requireSession` e no `userId` do predicado do repositório de eventos.

## As quatro invariantes

**1. Um escritor, um leitor.** As escritas entram em `POST /api/v1/events`. Um
`PUT /plan/state` seria um segundo escritor capaz de mudar o estado sem deixar
um facto atrás, e a partir daí o registo deixaria de ser a verdade. A ausência
é a regra, e é por isso que está escrita.

**2. A ordem é `seq`, nunca `occurredAt`.** O fold decide-a, e o repositório
entrega já ordenado por `seq`. Os factos chegam atrasados: a correção do saldo
de agosto lançada hoje tem de ganhar ao valor lançado em agosto. Ordenar pelo
instante do facto faria o conhecimento mais recente ser o descartado.

**3. Um evento que o fold não aplica é relatado, nunca um 500.** O registo é
imutável e pode sobreviver a um tipo que uma entrega removeu. Rebentar faria
uma linha tornar o plano inteiro ilegível; `ignored` faz o problema visível
sem o tornar fatal. O campo é parte do contrato, não um extra do controlador.

**4. O import é num sentido só.** `modules/plan` lê
`modules/events/events.repository.js`. Uma projeção lê o registo; o registo não
sabe nada de projeções. O import ao contrário tornaria os dois módulos
impossíveis de construir sozinhos, e a dependência circular apareceria primeiro
como um teste a não arrancar, não como um erro claro.

## O caminho de leitura sem página

`listAllEvents` não tem `limit` porque um fold precisa do registo inteiro —
meia história dá um estado que não corresponde a momento nenhum.

Isso é um risco contido hoje e real mais tarde. Duas coisas mantêm-no honesto:
a resposta publica `events.count`, por isso o momento em que o registo deixa de
ser pequeno é visível em vez de adivinhado; e `FOLD_EVENT_CAP` faz o
repositório rebentar em vez de alocar em silêncio — busca uma linha a mais e
falha ruidosamente, nomeando o trabalho que falta.

Esse trabalho é o snapshot que a arquitetura já descreve: ler um intervalo de
eventos e gravar uma projeção derivada, numa transação. É também a primeira
fronteira transacional real do projeto.

## O que não fazer

**Não acrescentar um endpoint de escrita aqui.** Ver a invariante 1.

**Não dobrar um subconjunto do registo** sem mudar o contrato. Uma página de
eventos dobrada dá um estado parcial com a aparência de um estado completo, e a
diferença não se vê no JSON.

**Não calcular o cashflow aqui.** `runCashflow` é do motor e corre no cliente
com o mesmo estado. Calcular no servidor obrigaria a decidir qual dos dois
resultados manda, e dois caminhos para o mesmo número divergem.

**Não tirar o `ignored` da resposta** para a deixar mais limpa. É o único sinal
de que um evento existe e não está a contar.
