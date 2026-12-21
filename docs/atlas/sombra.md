# The shadow, the clothes and the house

The plan for what was asked for in December 2026: a companion that monitors, a
character you can edit, a clothing shop, a house, a weekly wardrobe, and the
library with the 2027 reading calendar.

This document exists before the code because it is a sizable piece of work, and
because there is a structural idea here worth more than any one of the pieces.

> **Status, 6 December 2026.** Everything is built except S4, which waits for
> Ollama to be running. What the plan says below held up almost entirely; where
> reality corrected it, it is marked **"in practice"**.

---

## The structural idea: they are not decorations, it is the same system dressed differently

The temptation is to read this as a list of pretty things to add. It isn't — and
treating it that way would mean building a game next to the application instead
of merging them.

| What was asked for | What it is, underneath |
| --- | --- |
| the clothing shop | the **market**, with another inventory. Buying a hat is `addEntry(month, "hat", −30)` — the mechanism already exists and is already tested |
| the house | the **fixed costs**, which the engine already models (`rent2026`, `variableCosts`). What changes is being able to walk into them |
| the weekly wardrobe | a **weekly** simulation, and the engine is monthly. **It is the only piece that asks for a new engine** |
| the shadow | the **cognitive layer** (F6), with a face. It is not a chatbot on the side: it is the interface to what is already built |
| the library | the **memory** (F4), with real data — the 2027 calendar |

This is good news and a demand at the same time. Good news: almost everything
rests on engines that exist and are tested. Demand: if the hat you buy doesn't
move the plan, this becomes a dress-up game with a spreadsheet hidden behind it —
exactly what the lobby exists not to be.

**The rule that holds for everything that follows:** nothing is worn, bought or
entered without leaving a trace in the plan. If it costs nothing, it doesn't go
into the world.

---

## The shadow

### What it is

A companion that walks with the character and speaks when it has something to
say. It monitors what ATLAS already knows: the plan, the books, and — when it
exists — the calendar.

### The risk, stated up front

**It is the piece most likely to become a toy.** A mascot that says generic
things ("you're doing great!") is worse than not existing: it teaches you to
ignore it, and the day it has something important to say nobody reads it.

### The rule that saves it

The same one that already governs the intelligence layer, applied to a
companion:

> **The shadow never says anything it can't cite.**

Each of its sentences carries its source — a month of the plan, a book on the
list, a calendar entry. A sentence without a source doesn't go out. The verifier
in `shared/intelligence/explain.ts` already does half of this: it guarantees that
every number the model writes is one of the numbers it was given.

Practical consequence: **the shadow stays quiet a lot.** That is the right
behavior. A companion that speaks three times a day with a fact in hand is worth
more than one that talks all the time.

### Phases

| # | What it delivers | Status |
| --- | --- | --- |
| S1 | The shadow exists and follows the character. It doesn't speak | **done** |
| S2 | It talks about the **plan**: the tight month, an expense logged, a lever switched on. No LLM — template sentences, with the number beside them | **done** |
| S3 | It talks about the **books**: what is behind schedule in the calendar, what comes next | **done** |
| S4 | It talks with the **model**, through `explain`, and only what passes the verifier | missing — waits for Ollama (F6.7) |
| S5 | It **monitors**: checks on its own and only interrupts when something changed state | **done** |

**S2 is the one that proves the idea**, and it needs no model at all. If a
shadow with template sentences and real facts is already useful, the rest is
improvement. If it isn't, no LLM saves it.

### In practice — what building it taught

**Verifying template sentences is not redundant, and it is the most valuable
decision here.** I wrote the sentences, the numbers come from variables: it
seemed `verifyAnswer` had nothing to do in S2. It has two things. The first is
that it closes the door S4 will come in through — when the model starts writing
these sentences, the lock is already in place and tested instead of being added
on top. The second is that it caught a real case right away: half the levers
carry numbers in their name — a lever's name is derived from the plan, and says
the amount it moves — and naming a switched-on lever without giving that amount
as a fact **was inventing the number**. The verifier threw the sentence away, and
it was right.

**S5's signature is the numbers, not the text.** Storing the text seemed
equivalent. It isn't: the text changes when I touch a template sentence, and that
would make the shadow interrupt because of a commit of mine. The numbers only
change when the plan changes, which is the definition of "changed state".

**Its `E` comes last in the arbiter.** It always walks two and a half meters from
the character, so claiming `E` early stole it from everything that has a fixed
place. In open ground, where `E` belongs to nobody, it is the shadow's.

**Four seconds of grace on arrival.** The notice fired on the first frame in
which the shadow existed — over a screen still fading in — and the speech bubble
expired before anyone read it. A notice nobody reads is a notice that wasn't
given.

**`Recado` doesn't live in the finance engine.** It moved to
`shared/intelligence/`, because money is the first domain it talks about and not
the only one: leaving it in `shared/finance/` forced the tower to import finance
to talk about books.

---

## The character, the shop and the wardrobe

### What the kit gives, and what it doesn't

Checked in the package, not assumed: **Kenney Mini Characters** brings 20 full
bodies and accessories — glasses, sunglasses, mask, cane, sword, shield, bow,
spear, bag. **It brings no hats or hair**: hair and clothes are baked into each
body.

In other words, "put on a hat, change the hair" **can't be done with what we
have**. Three paths, in order of cost:

| Path | What it costs |
| --- | --- |
| **20 bodies + accessories** | nothing. It is today's editor, plus the accessories the package already has |
| **Look for a modular CC0 package** | a search; Kenney may have one. To be confirmed — I couldn't open the site |
| **Model the pieces** | expensive, and outside what this project does well |

**I propose the first now and the second next**, because the first already gives
a shop with real stock and the second may never exist.

**In practice, none of the three.** What happened was a fourth path, which this
plan didn't foresee because at the time the character was still a Kenney 3D
model: it came to be **drawn in Aseprite**, in pixels, and then hat and hair cost
what drawing them costs — which is little, because `draw-avatar.lua` already
takes them as parameters. Six looks, and each one is a whole sheet.

The consequence for the wardrobe is real and is written in the engine: **each
piece is a whole look, not a layer**. Six pieces are six possible outfits, not
six times six.

### The clothing shop

The shop **is the market with another inventory**. Each piece has a price, and
buying it:

1. logs the expense in the current month — `addEntry`, which already exists;
2. puts the piece in the wardrobe;
3. makes it available to wear.

**A piece that isn't bought isn't worn.** That is what makes the shop part of the
simulation instead of an appearance menu.

### The weekly wardrobe

It is the piece that asks for a **new engine**, and the only one. The finance
engine works in months; a weekly wardrobe is another granularity.

The question it answers isn't financial — it is "what do I wear this week with
what I have?". What ties it to money is the reverse: **you quickly see what is
missing**, and what is missing has a price in the shop.

A new pure engine, testable without a GPU or a database — like all the others.

**In practice it ended up in `client/src/modules/wardrobe/` and not in
`shared/`.** `shared/` is what both sides use, and the API doesn't dress anyone;
stretching the meaning of `shared/` to fit a wardrobe was the bigger lie.

And the measure of what is missing needed two measures, not one. With two pieces
alternating, the week no longer has back-to-back repeats, so "removes zero
repeats" appeared next to every piece — true, and useless: he wears the same
thing four days out of seven. What the third piece improves is **variety**.

### The house

Walking into the house and seeing the fixed costs as objects: the rent is the
door, electricity is the lamp, the internet is the desk. Touching one of them
changes the plan.

It is the same thing the 66-month shelf tried to do and failed twice, and the
lesson applies: **few objects, not sixty-six.** The fixed costs are five or six.
That has a chance.

**In practice, half.** The house is built and the panel edits the four fixed-cost
numbers, with the five years summed beside them. What doesn't exist yet is the
part where **each cost is seen as an object** — the rent on the door,
electricity on the lamp. It is still to do, and it is still a good idea for the
same reason: they are five or six things, not sixty-six.

---

## The library

The 2027 calendar — **34 books, 12 months** — is the first set of real data
ATLAS has outside finance. It comes in as such.

| # | What it delivers | Depends on |
| --- | --- | --- |
| B1 | The calendar loaded in the tower: month, books, load | — |
| B2 | Reading status and pace: what is behind relative to the current month | B1 |
| B3 | The three reading rules — main, parallel, opportunity — as fields of the book | B1 |
| B4 | Each book's note indexed in vector memory | Debt 1 |
| B5 | "The book I read in March led to what?" — hybrid recall with a face | B4, F5 |

**B5 is the reason ATLAS exists.** Everything else in this list is
infrastructure to get there.

### A note on pace

The calendar says 30–40 pages a day and 3 books a month. September has four and
June has one. **The load isn't uniform and the calendar already knows it** — the
"estimated load" column says "very high" for five months in a row, from May to
October.

That is a fact the shadow can use: not "you're behind", but "you're in the fourth
month in a row of very high load". The difference between scolding and informing.

---

## The order I recommend

1. **B1** — the calendar in the tower. It is real data, costs nothing, and makes
   the tower his instead of an example.
2. **S2** — the shadow talking about the plan, without an LLM. It proves the idea
   with template sentences and real facts.
3. **The shop + the accessories** — small stock, with prices, logging to the plan.
4. **The house** — five or six fixed costs as objects.
5. **The wardrobe** — a new engine, once there are enough clothes to justify it.

And, running through everything: **if it costs nothing, it doesn't go into the
world.**
