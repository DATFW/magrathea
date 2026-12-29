# Finance client state / Estado do cliente financeiro

- [Português (PT-BR)](#português-pt-br)
- [English (EN)](#english-en)

---

## Português (PT-BR)

`PlanProvider` é responsável pelo estado financeiro e pelos cálculos. Ele aceita
a prop opcional `apiConfig: FinanceApiConfig` definida em `planApi.ts`; nenhuma
fonte de token, fluxo de login ou fiação global da aplicação é introduzida aqui.

### Modos

- Sem `apiConfig`, o provedor mantém o comportamento local no navegador. Esse é o
  fallback para os pontos de montagem atuais da aplicação que não fornecem uma
  configuração válida da API.
- Com `apiConfig`, a inicialização consulta `GET /plan/state`. Se não houver
  journal de migração salvo e o histórico remoto estiver vazio, o provedor
  converte o snapshot local existente com `planStateToEvents()` e envia um
  evento por `POST`. Se já existir histórico remoto e não houver journal de
  migração, o estado remoto prevalece e o snapshot local não é importado nem
  apagado.
- Se `planStateToEvents()` produzir zero eventos, nenhum journal é gravado e
  nenhum `POST` é enviado. O provedor consulta `GET /plan/state` novamente,
  compara o retorno com o estado representável por eventos e limpa as chaves
  locais se a verificação passar.

`apiConfig` precisa conter um token Bearer válido fornecido pelo chamador. Os
pontos de montagem globais atuais não fornecem esse token, portanto o modo API
não fica ativo neles até que um chamador autorizado passe a configuração. O
provedor não lê `github-session` nem persiste tokens de autenticação.

### Journal de migração e segurança

- Quando há pelo menos um evento para importar e não existe journal salvo, o
  provedor grava um journal de migração (`atlas:finance:migration:v1`) contendo
  o `sourceState` original, os eventos ordenados e um espaço vazio para recibo
  em cada evento antes do primeiro `POST`.
- Se já existir um journal salvo, `migrateLocalPlan()` ignora a verificação
  `remote.events.count > 0` e reconcilia e retoma diretamente contra o
  histórico remoto de eventos.
- Em toda execução que chega à etapa de envio (execução inicial e retomada), o
  provedor pagina `GET /events`, reconcilia os eventos pendentes do journal com
  os registros remotos, salva o journal atualizado e ignora eventos já
  presentes. Isso pode reconciliar uma requisição cuja gravação no servidor
  ocorreu, mas cuja resposta foi perdida. Após cada `POST` bem-sucedido, o
  registro de evento retornado é salvo antes de continuar.
- A verificação final compara `GET /plan/state` (ignorando os IDs das entradas)
  com a projeção **representável por eventos** de `sourceState`
  (`planStateToEvents()` -> `foldableFrom()` -> `foldPlanEvents()` com
  `DEFAULT_ASSUMPTIONS`), e não com o `sourceState` bruto original. O
  `sourceState` bruto permanece preservado sem modificações no journal. Os IDs
  das entradas no estado remoto retornado são os UUIDs atribuídos pelo servidor
  aos seus eventos de criação.

### Limpeza do `localStorage`

O provedor limpa o estado local somente depois que a verificação passa (seja no
caminho sem eventos ou após todos os eventos do journal serem confirmados).
`clearLocalPlan()` remove assumptions, overrides, strategies e as chaves legadas
listadas em `LEGACY_KEYS`. No caminho com journal, o journal de migração só é
removido depois que `clearLocalPlan()` conclui sem erro.

Se `clearLocalPlan()` lançar exceção no meio do processo, o journal permanece
salvo para uma tentativa futura, mas parte ou todas as chaves locais podem já
ter sido removidas. As leituras e escritas do journal e a limpeza local não
capturam exceções de `localStorage` (como erros de quota, restrições de modo
privado ou JSON corrompido no journal).

### Recuperação e limites de inicialização

- Em caso de falha em requisição, divergência na verificação ou interrupção na
  limpeza, o journal permanece disponível para uma inicialização futura (e as
  chaves locais que ainda não foram removidas permanecem no lugar).
- Dentro da mesma instância de `PlanProvider` e da mesma referência de `api`,
  `initializationRef.current` armazena em cache a promise rejeitada. Mutações
  subsequentes falham imediatamente nessa promise rejeitada sem tentar
  inicializar novamente até que o provedor seja remontado ou receba uma nova
  referência de `apiConfig`.
- `PlanProvider` não expõe flag de carregamento ou estado pronto enquanto a
  migração está em andamento. Ele renderiza o estado local inicial e expõe as
  ações de mutação imediatamente; no modo API, essas mutações entram na fila e
  aguardam `await ready` antes de gravar.

### Mutações, erros e limites de concorrência

- No modo API, as mutações enviam o(s) evento(s) correspondente(s) em sequência
  e atualizam o estado dobrado via `GET /plan/state`. Mutações que geram zero
  eventos retornam sem enviar requisições, sem atualizar o estado e sem limpar
  `syncError`.
- Um `POST` que falha não é repetido automaticamente. A última falha de
  sincronização é exposta como `syncError` por `usePlan()`, e o provedor tenta
  um refresh em `GET /plan/state` após a falha para refletir eventos já
  confirmados.
- **Ausência de atomicidade em operações multi-evento:** operações que emitem
  múltiplos eventos (`override.cleared` seguido de replay ao remover um campo
  sem evento próprio de remoção ou ao alterar `entries`,
  `eventsForStrategyChange` e `clearAllOverrides`) enviam um `POST` sequencial
  por evento, sem lote nem transação. Se um `POST` intermediário falhar, os
  eventos anteriores permanecem gravados no servidor, deixando o estado remoto
  parcialmente aplicado.
- **Ausência de idempotência em `POST /events`:** `planApi.ts` não envia chave
  de idempotência nem ID de evento gerado pelo cliente. `reconcileJournal()`
  casa eventos pendentes com registros remotos exclusivamente por `type`,
  igualdade literal da string `occurredAt` e `payload` em JSON canônico. Como
  consequência:
  - se a API retornar o mesmo instante em outro formato ISO-8601 válido, a
    reconciliação pode não reconhecer o evento já gravado e enviar um `POST`
    duplicado;
  - se outra operação ou aba gravar um evento com o mesmo
    `(type, occurredAt, payload)`, a reconciliação não consegue diferenciá-lo do
    evento da migração e pode marcar o espaço pendente como confirmado.
- **Fila de gravação limitada à instância:** `apiQueueRef` e `initializationRef`
  são locais a uma única instância de `PlanProvider`, sem bloqueio compartilhado
  entre abas, clientes ou montagens separadas (tanto `App.tsx` quanto
  `painel.tsx` montam `PlanProvider`). `PlanProvider` também cria `api` via
  `useMemo` indexado na referência do objeto `apiConfig`; alterar a referência
  de `apiConfig` inicia uma nova execução de `migrateLocalPlan()` fora de
  `apiQueueRef`, que pode rodar em paralelo com trabalho anterior em andamento.

Os testes de conversão de eventos, transporte HTTP, retomada de migração,
não-importação, compatibilidade de normalização e mapeamento de eventos de
mutação ficam ao lado dos respectivos módulos financeiros.

---

## English (EN)

`PlanProvider` owns the financial state and calculations. It accepts an optional
`apiConfig: FinanceApiConfig` prop from `planApi.ts`; no token source, login flow,
or global application wiring is introduced here.

### Modes

- Without `apiConfig`, the provider retains its browser-local behavior. This is
  the fallback for current application mounts that do not supply a valid API
  configuration.
- With `apiConfig`, initialization reads `GET /plan/state`. If there is no saved
  migration journal and the remote event history is empty, the provider converts
  the existing local snapshot with `planStateToEvents()` and appends one event
  per `POST`. If remote history already exists and there is no migration
  journal, the remote state wins and the local snapshot is not imported or
  deleted.
- If `planStateToEvents()` produces zero events, no journal is written and no
  `POST` is sent. The provider reads `GET /plan/state` again, checks it against
  the event-representable state, and clears the local keys if verification
  passes.

`apiConfig` must contain a valid Bearer token supplied by the caller. The
existing global application mounts do not provide one, so API mode is not active
there until an authorized caller passes the config. The provider does not read
`github-session` or persist an authentication token.

### Migration journal and safety

- When there is at least one event to import and no saved journal, the provider
  stores a migration journal (`atlas:finance:migration:v1`) containing the
  original `sourceState`, ordered events, and an empty receipt slot for each
  before the first `POST`.
- If a saved journal already exists, `migrateLocalPlan()` skips the
  `remote.events.count > 0` check and reconciles and resumes directly against
  the remote event history.
- On every run that reaches the send stage (initial run and resume), the
  provider paginates `GET /events`, reconciles pending journal events against
  the remote event records, saves the updated journal, and skips events already
  present. This can reconcile a request whose server write succeeded but whose
  response was lost. After each successful `POST`, the returned event record is
  saved before continuing.
- Final verification compares `GET /plan/state` (ignoring entry IDs) against the
  **event-representable** projection of `sourceState`
  (`planStateToEvents()` -> `foldableFrom()` -> `foldPlanEvents()` with
  `DEFAULT_ASSUMPTIONS`), not against the raw original `sourceState`. The raw
  `sourceState` remains preserved unmodified in the journal. Entry IDs in the
  returned remote state are the UUIDs assigned by the server to their creation
  events.

### `localStorage` cleanup

The provider clears local state only after verification passes (either in the
zero-event path or after all journal events are confirmed). `clearLocalPlan()`
removes assumptions, overrides, strategies, and the legacy keys listed in
`LEGACY_KEYS`. In the journal path, the migration journal is removed only after
`clearLocalPlan()` succeeds.

If `clearLocalPlan()` throws partway through, the journal remains saved for a
later retry, while some or all local keys may already have been deleted. Journal
reads, writes, and local cleanup do not catch `localStorage` exceptions (such as
quota errors, private mode restrictions, or malformed journal JSON).

### Recovery and initialization limits

- On a failed request, verification mismatch, or interrupted cleanup, the
  journal remains available for a future initialization (and any local keys not
  yet deleted stay in place).
- Within the same `PlanProvider` instance and the same `api` reference,
  `initializationRef.current` caches the rejected promise. Subsequent mutations
  fail immediately against that rejected promise without retrying initialization
  until the provider remounts or receives a new `apiConfig` reference.
- `PlanProvider` does not expose a loading or ready flag while migration runs.
  It renders the initial local state and exposes mutation actions immediately;
  in API mode, those mutations queue behind `await ready` before writing.

### Mutations, errors, and concurrency limits

- In API mode, mutations append the corresponding event(s) sequentially and
  refresh the folded state from `GET /plan/state`. Mutations that produce zero
  events return without sending requests, refreshing state, or clearing
  `syncError`.
- A failed `POST` is not automatically retried. The last sync failure is
  exposed as `syncError` from `usePlan()`, and the provider attempts a
  `GET /plan/state` refresh after a failure so already-confirmed events are
  reflected.
- **No atomicity for multi-event operations:** operations that emit multiple
  events (`override.cleared` followed by replay when removing a field without a
  dedicated removal event or changing `entries`, `eventsForStrategyChange`, and
  `clearAllOverrides`) send one sequential `POST` per event without a batch or
  transaction. If an intermediate `POST` fails, earlier events remain persisted
  on the server, leaving the remote state partially applied.
- **No idempotency on `POST /events`:** `planApi.ts` does not send an
  idempotency key or client-generated event ID. `reconcileJournal()` matches
  pending events to remote records solely by `type`, strict `occurredAt` string
  equality, and canonicalized JSON `payload`. Consequently:
  - if the API returns the same instant in a different valid ISO-8601 format,
    reconciliation can miss the committed event and send a duplicate `POST`;
  - if another operation or tab writes an event with the same
    `(type, occurredAt, payload)`, reconciliation cannot tell it apart from the
    migration's own event and may treat the pending slot as confirmed.
- **Instance-scoped write queue:** `apiQueueRef` and `initializationRef` are
  local to a single `PlanProvider` instance, with no lock shared across tabs,
  clients, or separate mounts (both `App.tsx` and `painel.tsx` mount
  `PlanProvider`). `PlanProvider` also creates `api` via `useMemo` keyed on the
  `apiConfig` object reference; changing `apiConfig` starts a new
  `migrateLocalPlan()` outside `apiQueueRef`, which can run concurrently with
  previous in-flight work.

Tests for event conversion, API transport, migration resume, no-import behavior,
normalization compatibility, and mutation event mapping live beside their
corresponding finance modules.
