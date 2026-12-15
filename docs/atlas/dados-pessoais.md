# Personal data, and the shared repository

ATLAS is a system about one person's life. While it had one user, that person's
facts went into the code as default values — and that worked. With more people
on the project it stops working, and not out of modesty: a shared repository
with someone's real financial plan inside it is a privacy incident, not an
untidiness problem.

This document is the **inventory** and the **rule**. It is also why the shared
repository starts from a new first commit rather than a mirror of this one —
redacting the working tree does not redact the past, and every old commit still
holds the values that were taken out.

---

## The rule

> **A fact about someone's life is never a default value in the code.** The
> code ships a fictional seed; the facts live in the database, in
> `localStorage`, or in a file `.gitignore` knows about.

This is not only redaction. `DEFAULT_ASSUMPTIONS` being the author's real plan
was always a design defect dressed as convenience: it is why `fixtures.ts`
already existed, and its own comment already stated the problem — *"it tracks
reality and changes whenever a new fact arrives"*. A default that changes when
a life changes is not a default, it is state.

---

## Inventory

### 1 · The plan seed — `shared/finance/defaults.ts` — **done**

Was the most sensitive thing in the repository. It carried, for one real
person: two years of salary, rent, statement balances read off an account, a
large outflow with a renegotiated deadline, a loan offer with the rate its
instalment implied, the price of a property under consideration, two
postgraduate programmes with their fees, and a timeline with travel dates.

**This document does not restate any of it.** An inventory that lists what was
removed, with the values beside each entry, is a worse leak than the code it
audits: the code held numbers, and the inventory would label them as real. Each
entry below says *where* the data was and *what kind* it was, and stops there.

**The seed is now a placeholder, not a plan.** Not a plausible fictional plan
either, which was the first attempt and the wrong one — a plausible seed invites
the reader to treat it as somebody's, and leaves the question of whose open. The
seed now carries no life events at all: no move, no travel, no loan, no
deferred outflow, no degree. The one visible amount is an obvious marker, so
nobody can mistake it for a measurement.

What that costs: a seed with nothing in it demonstrates nothing either — the
reconciler has no gap to absorb and the scenario ordering has nothing to order.
That demonstration now belongs in the test fixtures, which is where a
constructed scenario was always supposed to live.

### 2 · Test expectations — **decoupled**

Ten test files used to read `defaults.ts`. Swapping the seed broke the whole
suite, and nobody could say whether the engine was still right or whether only
the seed had moved.

**No test reads `defaults.ts` now.** The frozen scenarios live in
[`fixtures.ts`](../../shared/finance/fixtures.ts) as literals: `CENARIO_BASE`,
`PLANO_OUTUBRO`, `PLANILHA`, `SALDOS_REAIS`, `REAIS_OUTUBRO`, `PROPOSTA_BR`.

The numbers stayed, the narrative went. A number with no story beside it is not
anybody's life, and those numbers are what *proves* the engine — `PLANILHA` is
the only external verification it has, since every other test compares the
engine against itself. Recomputing them against a new seed would turn the one
real proof into a tautology.

Swapping the seed then exposed a genuine defect, which is the argument for doing
it this way round: `fold.ts` read the seed internally, so an empty log folded to
*the seed* while the test asserted *the fixture*. It passed only while the two
were the same object. The baseline is now an argument to `foldPlanEvents` and
`planStateToEvents`, defaulting to the seed — which is what a pure function
should have done from the start.

### 3 · The reading calendar — `client/src/modules/library/calendar2027.ts` — **done**

Was a real 34-book plan across twelve months. Now an example with
public-domain titles and the **same shape**, because the shape is what the
system reads: five consecutive very-high months is the fact the shadow uses.

### 4 · The levers and the panel copy — **open, and this is the one the inventory missed**

Found by running the lobby against the new seed, which the test suite could not
have found: the seed was clean, the suite was green, and **the screen still
narrated the author's life.**

`shared/finance/strategies.ts` hardcoded the levers as prose about one specific
plan: each lever named the month it deferred to and the amount it moved, and the
decision assistant's copy cited a particular month's closing balance as evidence.
The figures are not repeated here, for the reason given above.

Roughly fifteen files under `client/src/` and `shared/` still carry this, in
labels and in comments.

**This is the blocker for any public push**, and the fix is not redaction: the
levers should be *derived from the assumptions* — "defer the outflow by one
month" rather than "defer to November" — which also makes them work for a user
whose plan is not this one. It is a real refactor of a 290-line module and its
22 tests, and it deserves its own slice.

### 5 · The avatar — open, cosmetic

Six `art/personagem/avatar*.aseprite` files, the generated sheet, and three
scripts that draw and export it. Not sensitive; confusing in a shared
repository, because it implies something special about that character. Rename to
`avatar`, keep the technique.

### 6 · The documents — partly open

`README.md`, [`tarefas.md`](tarefas.md), `api/docs/specs/events.md`,
`api/docs/specs/plan-state.md` and `api/docs/openapi.yaml` cite real figures,
usually as a request example or as evidence of a defect found. Swap the examples
for the fictional seed; the lesson each one tells does not depend on the value.

---

## What does **not** have to come out

| | Why |
| --- | --- |
| `.env`, keys, tokens | never were in version control; only `.env.example`, which holds no secrets |
| `reference/lofi-lobby/` | MIT, with the notice in `LICENSES/` — it stays, and the notice stays with it |
| `client/public/assets/kit`, `chars` | Kenney, CC0 1.0, licences beside the files |
| The prototype's third-party art | never entered, and still does not — not even in a private repository |

---

## Order

1. ~~Decouple the tests from the seed.~~ **Done** — no test reads
   `defaults.ts`, and 609 stay green.
2. ~~Write the fictional seed and watch the lobby run against it.~~ **Done**,
   and it is what found item 4.
3. ~~Swap the reading calendar for an example.~~ **Done.**
4. **Derive the levers from the assumptions.** The remaining blocker.
5. Swap the examples in the documents.
6. `git init` in the new repository, one first commit, and **no push of the old
   history**.
7. Rename the avatar — last, being purely cosmetic.

Step 6 is what makes the others irreversible in the right direction. Until step
4 lands, this repository stays private and the shared one is not public.
