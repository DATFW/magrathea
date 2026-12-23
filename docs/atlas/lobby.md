# The lobby — the shape of the application

It is not a theme applied to pages. It is the application.

ATLAS is a personal cognitive system, and a control panel is not a place one
comes back to. A space is. Each domain becomes **a place**: finance is a
merchant's stall, memory is where the books are, and a future domain comes in as
a new place — not as a new tab in a bar that already proved confusing with eleven
items.

Reference: [lofi-lobby](https://github.com/YudiG12/lofi-lobby), MIT.

## What this replaces

The `AppShell` with its two-level navigation, the eleven pages in
`client/src/modules/finance/pages/` and the `wouter` routing. One URL, one space.

**What is not touched:** nothing in the API, and nothing in `shared/`. The
engines — the 66 months, the scenarios, the wizard, the surface, the graph
chains, the chunker, the recall — are pure computation and don't know what draws
them. They are the ~250 tests that keep holding whatever the interface, and that
is why the boundary "`shared/` imports nothing from `api/` or `client/`" was
worth it.

The visual identity stays too: Press Start 2P in the titles, gold for highlights,
a dark background, hard shadows. It stops being the pages' style and becomes the
space's art direction.

## The technique

2.5D, like the reference: **a real three.js scene, with the characters and props
drawn as lit planes** — sprites that receive shadows and whose pixels take the
depth of their feet. It is not a 2D canvas faking perspective, and it is not
real 3D modeling.

`three@0.187.0` is already in the project, at the same version as the reference.

### Imperative three, not `@react-three/fiber`

The lobby is a game loop — movement, collision, interaction, camera — not a
declarative tree. React keeps the HUD, which is where React is good.

There is a second reason, concrete and already paid for in this project:
`@react-three/drei` was removed because its many optional sub-dependencies forced
Vite to re-optimize midway and the request in flight died with "504 Outdated
Optimize Dep". I don't want that ecosystem in the critical path of the only thing
the user sees.

Consequence: when the pages go, `@react-three/fiber` goes with them — the
sensitivity surface is its only user today, and it becomes an object in the
world. **One** rendering path remains, not two.

### The panels are glass over the scene

It is the reference's pattern: the message board, the vegetable garden, the
profile and the mail are panels inside the game, opened with `E` or by tapping a
hotspot, not separate screens. That is what "everything inside the world" means
— **no pages**, not no panels.

The panels are React, mounted over the canvas, drawn as part of the world (the
merchant's ledger, not a system dialog box).

## The places

![The places, and what each one opens](diagrams/lugares.png)

| Place | Domain | What is there |
| --- | --- | --- |
| **The lobby** | — | the atrium. Portals to the other places. |
| **The merchant's stall** | finance | the 66 months, the scenarios, the wizard, the surface |
| **The bookcase** | memory | documents, search, and what the question reached |
| **The string board** | graph | entities and relations, the chains as strings between pins |

The last three exist as API since the previous slices. None of them has any
interface today — the client only knows finance.

## The problem this decision creates, and how it is solved

**66 months of aligned numbers don't exist as geometry.** A table is the right
shape for reading an exact number, and it is precisely what a 3D world doesn't do
well. I raised this before deciding; the decision was made with the problem in
view, and solving it is work, not an excuse.

The answer is to split by what each is good at:

**The shelf shows the shape.** Six shelves in the stall, one per year, from 2026
to 2031. Each month is a jar whose height is the balance. The tightest month —
Jan 2027, €232 — glows red. The person sees at a glance what a 66-row table
hides: that the plan has a bottleneck, and where.

**The merchant says the number.** Looking at a jar puts the sentence in his
mouth: "Jan 2027 — €232, the tightest month of all." Precision without a grid,
and diegetic.

**The ledger has the table.** `E` at the counter opens the panel with the 66
months readable, to edit a month, pin the real balance from the bank statement,
log an expense. It is the same content as today, inside the world instead of on a
page.

The shelf answers "how is the plan doing?". The panel answers "how much exactly
was it in November?". They are different questions, and today they are served by
the same table, badly.

## What reading the reference's code taught

For a long time I derived the reference's look from its **screenshots**. It was a
mistake, and it cost months of approximations. The code is public and answers in
ten minutes what I was guessing at.

### 1. The camera was off by 23 degrees

| | reference | what I had |
| --- | --- | --- |
| type | `PerspectiveCamera(30°)` | `OrthographicCamera` |
| offset | `(0, 38, 42)` → **42° tilt** | `(0, 19.3, 9)` → **65°** |
| distance | 56 units | 21 units |

At 65° you look at the rooftops and the world reads like a map. At 42° you see
the façades, the silhouettes and the shadows crossing the screen. **It is almost
the whole difference in look**, and I had written a three-paragraph justification
for the 65° in the code.

The long lens (30° field of view) is the rest: it has enough perspective for
there to be depth and little enough for the proportions to stay readable from one
side of the screen to the other — which was the reason I had picked
orthographic.

### 2. Their beauty is a third-party model

What makes the reference beautiful is not technique or sprites: it is
`public/assets/cidade/source/mdl_FBX_TwinLeafTown.fbx` — **the whole town in one
FBX model**, with a texture atlas, plus character sprites from the same source.

That answers the question "why don't we copy that?": copying it means
distributing third-party art of doubtful license. The equivalent, clean path is a
**CC0 3D kit** (Kenney has several), which gives the same kind of result with the
right to use it. Generating piece by piece in PixelLab was never going to get
there — not because the tool is bad, but because it is the wrong tool for the
problem: they didn't draw a village, they dropped in a whole village at once.

### 3. Details worth copying

- `BasicShadowMap` instead of PCF: a hard edge, suits pixel art, and is cheaper.
- Fog with its limits following the camera distance, otherwise zooming pushes the
  world into it.
- *See-through* for whatever sits between the camera and the character (their
  ADR-027). At 42° the roofs hide whoever is walking. **Done**, and with a
  lesson: fading only the mesh the ray crosses opens a hole in the roof and leaves
  the walls opaque. Each house is a group, and fades as a whole.
- Draw at **full resolution**. This scene was at half, and that was a decision
  made for another world: when everything was sprites, drawing at half and
  upscaling with nearest-neighbor made the pixels be pixels. With 3D models there
  are no art pixels to preserve, only geometry edges to lose.
- **Don't darken the ground with paint on top.** In the reference the grass is
  bright green even at night, and it is the contrast between the saturated green
  and the gold of the lamps that makes the image. Multiplying everything by a
  dark blue isn't making night — it is making mud.

## What is not brought over from the reference

| From the reference | Why not |
| --- | --- |
| Multiplayer, WebSockets | ATLAS belongs to one person. The memory is theirs. |
| Cloudflare Workers, Durable Objects, D1 | we have a modular monolith and Postgres (ADR-001, ADR-002) |
| Accounts via GitHub device flow | we have opaque Bearer sessions (ADR-004) |
| The YouTube radio | it is their product, not ours |
| The town's FBX model | third-party and of unknown license — and it is their town |

The props are geometry generated in code and our own sprites, as the reference's
*fallback* does when the model doesn't load. Starting there avoids getting stuck
in an asset pipeline before there is anything to walk around in.

## Phases

Each one ends in something you can see and interact with. None depends on
Docker.

| Phase | What it delivers | Done when |
| --- | --- | --- |
| **L1** | the empty space: ground, light, shadows, a character that walks with WASD and click, collision, a camera that follows and zooms | you can walk around without anything happening, at 60fps |
| **L2** | the stall: the merchant, the six shelves, the jars wired to the engine, the tight month glowing, the line when looked at | the plan reads at a glance, without opening anything |
| **L3** | the ledger: `E` at the counter opens the panel with the 66 months, edit a month, pin the balance | what the application does today, done inside the world |
| **L4** | the wizard and the surface as places in the stall | the eleven pages can be deleted |
| **L5** | the bookcase and the string board | memory and the graph stop being API only |

**Done in December 2026.** The `AppShell`, the eleven pages, `wouter`, the
`/financeiro` route and `NotFound` are gone. `App.tsx` is the lobby and nothing
else — there is no router because there is nowhere to navigate to: in a livable
space you walk, you don't change pages. It is the same reason the lobby never had
a header.

The condition met before deleting: checking the numbers panel by panel against
the page each one replaced. It caught four defects that raised no error at all,
and they are counted in `tarefas.md`.

## What to decide before L2

Three things the code will force, and that are better answered with intent:

1. **The view.** The reference follows the character with zoom and adjusts to the
   window; it doesn't say the camera type. I propose three-quarter orthographic —
   it is what makes flat sprites look like a world and keeps the proportions
   readable.
2. **The plan's state.** Today it comes from `localStorage`. It keeps coming from
   there until the integration gate proves `GET /plan/state`; the lobby should not
   wait for Docker.
3. **The person.** Our own sprite, or a simple shape generated in code? L1 doesn't
   need art to be done, but it needs a choice.
