# Spec sheet — lobby art

**Base: [Kenney Tiny Town](https://kenney.nl/assets/tiny-town)** — 130 pieces,
16×16, CC0. Plus the other packs in the Tiny series when something is missing:
they are by the same hand and on the same grid, so they mix seamlessly.

**[SpriteCook](https://github.com/SpriteCook/spritecook-free-game-assets)** (CC0)
comes in only for the **merchant**, reduced to the atlas palette. It is a
generator's example gallery: each folder is consistent inside, but there is no
common style across folders — using it as a base would do exactly what this sheet
exists to avoid.

For generating or choosing pieces that fit. The rule above all the others:
**consistency is worth more than individual quality.** Ten middling pieces in the
same palette and at the same angle look better than three excellent and
mismatched ones — because the eye catches the mismatched one and stops there.

## 1. The projection

**Top-down tilted at 65°, grid aligned to the axes.** It is not isometric.

It is the projection of Kenney's **Tiny** series, which is the base of the lobby
art: a view from above with a slight tilt, square tiles, no 2:1 diamonds. The
lobby camera was set at that angle — and it was the art that decided it, not the
other way around.

Two families, and swapping them is the most expensive mistake:

| Family | How it is drawn | Why |
| --- | --- | --- |
| **Ground and paving** | from above, **square** | the texture goes onto a 3D plane and it is the camera that tilts it |
| **Everything else** — stall, merchant, crates, lamps, façades | from the front, with the top face visible | they are vertical planes facing the camera |

A piece drawn in isometric **doesn't work**, however good it is. SpriteCook's
`isometric-buildings` folder is the example: 24 good pieces, wrong projection.

## 2. The scale

**A 16×16 grid, like Kenney. 1 tile = 1 world unit.**

Exact multiples of 16 for everything. A piece two tiles wide is 32 px, not 30 or
34.

| Piece | Tiles | Pixels |
| --- | --- | --- |
| Ground | 1 × 1 | 16 × 16 |
| Person | 1 × 2 | 16 × 32 |
| Crate | 1 × 1 | 16 × 16 |
| Stall with awning | 3 × 2 | 48 × 32 |
| Shelf jar | — | 8 × 8 |
| Lamp | 1 × 3 | 16 × 48 |
| Façade (module) | 2 × 3 | 32 × 48 |

The scale went down from 32 px/unit to 16. It isn't a loss: Kenney's art is drawn
at 16, and resizing pixel art to 32 gives pixels of different sizes in the same
image, which is the most visible symptom of pasted-together pieces.

## 3. The palette

The palette that rules is **Kenney Tiny Town**'s — the art came first, and a new
piece has to use the colors already in the atlas. The values below are the
scene's (light, sky, highlights) and still hold for lighting and interface.

| Role | Hex |
| --- | --- |
| Night / background | `#0a0b10` |
| Ground stone, mid tone | `#2c303e` |
| Stone, highlight | `#363b4c` |
| Stone, joint | `#191c25` |
| Wood (crates, stall) | `#2e2719` |
| Wood, highlight | `#473c26` |
| **Gold** — highlights and light sources only | `#d4a73c` |
| Gold, shadow | `#5a4720` |
| Lamp light | `#ffd79a` |
| Projected warm light | `#ffa94d` |
| Moonlight (cold highlight on tops) | `#aec4ff` |
| Outline / black | `#11110f` |

**Gold is rare.** It is the color of light sources and highlights, never the
color of a whole object. The first version of the lobby painted everything gold
and the result was mud: applying "highlight" to everything is having no highlight
at all.

## 4. The light

**It comes from above, slightly from behind.** In the image: top surfaces are the
lightest, faces turned to the viewer are in mid-tone, and bases are the darkest.

A thread of moonlight (`#aec4ff`) on the top edges and a touch of gold on the
edges that catch the lamplight. That is what ties the piece to the space.

## 5. Acceptance rules

A piece goes in if it meets this. If it fails, I send it back — it isn't
fussiness, it is what keeps the whole from falling apart.

- PNG with a **transparent background**, no white or grey matte.
- **No anti-aliasing.** Hard edges. No half-transparent pixels on the outlines —
  they get a fringe because `alphaTest` cuts at 0.5.
- **No painted shadow underneath** and no ground underneath. The lobby's shadows
  are real and cast by the light; a painted ellipse makes two shadows.
- **No frame, no background, no scenery** inside the piece. A piece is an object.
- Palette colors. Intermediate tones tolerated, new colors not.
- The piece sits on the **bottom of the image**: the line of contact with the
  ground is the bottom pixel. That is where I position it from.
- Exact pixel height, from the scale table, in multiples of 16.
- Colors taken from the Tiny Town atlas when the piece is a world object.

## 6. What L2 needs, in order

The merchant's stall. If you stop halfway, stop after 3.

1. **`mercador.png`** — 64 tall. Facing the camera, behind a counter. It is the
   piece that gives the place character; it is worth being the best one.
2. **`barraca.png`** — 160 × 112. A wooden structure with an awning, counter in
   front, shelves visible inside.
3. **`frasco-cheio.png`**, **`frasco-meio.png`**, **`frasco-vazio.png`** — 12 tall
   each. They are the plan's months: content height = balance.
4. **`frasco-apertado.png`** — the same jar with a reddish glow. It is Jan 2027,
   the €232 bottleneck.
5. **`caixote.png`** — 64 × 48. Replaces the geometry boxes.
6. **`candeeiro.png`** — ~110 tall, with the globe lit.
7. **`chao-pedra.png`** — 32 × 32, from above, tiling seamlessly.
8. **`fachada.png`** — 128 × 160. The module that closes the enclosure.

## 7. The production chain

Aseprite does the deterministic work, headless, through `-b --script`. It is
bought and installed, and it is better at this than any code of mine — the color
conversion is its own.

**The palette comes from the atlas, not from a list.** Kenney's PNG is indexed
and carries its 34 colors inside. `export-palette.lua` pulls them out to
`art/palette/`, in two formats: `.gpl` to draw with it in Aseprite, and `.png`
with one pixel per color, which is what PixelLab accepts in `color_image` to
**enforce** the palette on generation. A hand-written list would go out of date
silently the day the atlas changed.

```powershell
aseprite -b --script-param atlas=client/public/assets/lobby/tiny-town.png --script-param saida=art/palette/tiny-town --script scripts/aseprite/export-palette.lua
```

**`normalize.lua` applies the acceptance rules**, in this order and for this
reason:

| Step | Why |
| --- | --- |
| cut the half-tones | the lobby material cuts at 0.5 alpha; a half-transparent pixel becomes a fringe |
| trim the margin | the piece is positioned by its foot, and a transparent margin makes the figure float |
| index against the palette | a piece with its own colors reads as pasted on top |
| save `.aseprite` **and** `.png` | the first to fix by hand, the second for the game |

The order matters: indexing before cutting the half-tones would make Aseprite
pick a color for pixels that will end up transparent.

**`scripts/pixellab.py` generates new pieces** and hands them to the same
`normalize.lua`. It has no normalization of its own: two implementations of the
same rule diverge at the first fix made on only one side.

```powershell
python -I scripts/pixellab.py --listar
```

```powershell
python -I scripts/pixellab.py mercador jogador
```

The key lives in `.env`, which is in `.gitignore`. Each request costs about one
cent, so the script refuses to regenerate a piece that already exists without
`--forcar`.

**The sources stay in `art/lobby/`** and the game reads from
`client/public/assets/lobby/`. It is the usual separation between what gets
edited and what gets published — and it is what lets you open a piece in
Aseprite, fix it, and re-export without going through the generator again.

## 8. Where to put it

`client/public/assets/lobby/<name>.png`, with the names above.

Kenney's atlas goes to `client/public/assets/lobby/tiny-town.png`, as it comes in
the pack. It is not cut into loose files: an atlas is one texture and one draw
call, 130 files are 130 of each.

Loading has a **fallback**: if a file is missing or doesn't load, the
code-drawn version that is already there stays — as the reference does with the
town model. That means you can deliver one piece at a time and watch the space
change as you go, without anything breaking along the way.

## 9. What I do in the meantime

The composition, which doesn't depend on art: closing the enclosure, giving
vertical silhouette, grouping the objects, tightening the framing, rain and the
day/night cycle. It is what solves "there's nothing to look at" — and when the
pieces arrive, they go into a place that already works.


## 10. The 3D kit (from December 2026)

The buildings, trees, rocks, fences, the fountain and the market stands come from
**Kenney "Fantasy Town Kit" 2.0**, CC0 1.0.

| | |
| --- | --- |
| source | <https://kenney.nl/assets/fantasy-town-kit> |
| license | CC0 1.0 — personal, educational and commercial use, no attribution required |
| where | `client/public/assets/kit/`, with `LICENSE.txt` next to it |
| format | 167 `.glb`, 2.9 MB, a single texture `Textures/colormap.png` |
| grid | **1 unit** module, origin at the base, thin walls on X |

**Why a kit and not generated pieces.** The spec sheet above still holds for
sprites — characters, jars, icons. For *buildings* the conclusion was different,
and it came from reading the reference's code: what makes it beautiful is the
whole town coming from one 3D model. Generating house by house never got there,
and not because the generation tool is bad — because it is the wrong tool for the
problem.

**Why this kit and not the reference's model.** The reference's is third-party
art of doubtful license (`mdl_FBX_TwinLeafTown.fbx`). This one is CC0 and gives
the same kind of result with the right to use it.

### The ground

No texture at all: a mesh of 1-unit squares with **per-vertex color**, and the
colors read from the kit's own `colormap.png` instead of picked by eye — grass
`#51b985`, stone `#a0a8c9`, sand `#f2bf99`.

This replaced the ground made of tiles from the 2D "Tiny Town" atlas. The atlas
was pixel art and the buildings became flat-shaded models: they were two
aesthetics on the same screen, and the cobblestones read like a sticker under
pieces with volume.

Two adjustments only the screen revealed:

- **the grain can't be the same for the three terrains.** Stone wants strong
  variation, otherwise the square is a grey rectangle; grass is a carpet and with
  the same variation it looks blotchy, as if it were dirty;
- **the worn edge has to be narrow.** At first, membership was left to chance in
  a band two squares wide on each side, and the result was a checkerboard of grass
  and stone around the whole square — which reads as a glitch, not as wear.

With this, the whole 2D atlas path went: all of `tileset.ts`,
`createAtlasFigure`, `createFloorTexture`, the atlas PNG in the client, and the
three mechanisms that existed only because of it — the loading state, the failure
case and the fallback ground.

**What is still to do:** the lamps are still the hand-made ones; the kit has
`lantern.glb` (F7.10).


## 11. The character (from December 2026)

**Kenney "Mini Characters" 2.0**, CC0 1.0: 20 characters in
`client/public/assets/chars/`, each with **32 animations** — `idle`, `walk`,
`sprint`, `sit`, `emote-yes`.

### Why we didn't copy the reference's

Worth recording, because the question always comes back. The reference's
character is 2.5D — a sprite — and that's true. What it **is**, according to the
`ATTRIBUTION.txt` in their own repo:

> `ethan.png` — Ethan (Pokémon HeartGold / SoulSilver protagonist style) (…)
> Pokémon character designs are trademarks/copyright of Nintendo / Creatures
> Inc. / GAME FREAK inc. (…) repository owner review and confirmation of
> third-party art usage terms is required before merging.

In other words: the art is Nintendo's and their own repo marks it as pending
license review. It can't be copied, exactly like the town's FBX model.

### What was learned from it, and can be copied

The **spec**, which is technique facts and not art:

| | the reference's `ethan.png` | our `jogador.png` |
| --- | --- | --- |
| sheet | 276×138 RGBA | one image |
| frame | **32×32** | **11×22** |
| directions | 4 | 1 |
| animation | 4 walking frames + 4 running | **none** |

This is where the defect was. It wasn't style: our sprite had **a third of the
resolution** and was **standing still**. A still 11×22 figure in a world of 3D
models can't be saved however well it is drawn.

### The choice

With the world already made of 3D models, an animated 3D model is consistent from
the start and needs no art pipeline at all. If one day we want to go back to
2.5D, the spec to generate is in the table above — 32×32, four directions, four
frames — and not a still 11×22.

## 12. A sheet from outside (`scripts/folha_gerada.py`)

The character's drawing is code (`scripts/aseprite/draw-avatar.lua`), and that
gives repetition without drifting: the same person sixteen times, aligned. What
it doesn't give is **style** — a generator trained on pixel art makes in one
request a head of hair that code takes hours to approximate.

So there is one door in, and only one:

```powershell
python -I scripts/folha_gerada.py art/personagem/gerado.png --ver
```

```powershell
python -I scripts/folha_gerada.py art/personagem/gerado.png --id avatar
```

Without `--id` it only writes the preview next to the file — you look, and only
then replace.

What a sheet from outside must have: **4×4**, four directions in rows in the
order south, west, east, north, and four steps in columns. The script handles the
rest: it works out the upscaling from the size of the blocks (and reduces by
picking one pixel from each block, never an average, which blurs), removes the
background by the color of the corners, crops each figure and sets them all on
the same ground line.

Three decisions that aren't obvious and that pay off in the world:

- **The step's bounce stays, within the row.** If a row's frames differ by up to
  two pixels in height, that is the body rising as it walks and it is preserved;
  above that it is the generator putting the figure wherever, and then everything
  is aligned by the ground. **Between rows there is no bounce to preserve:** each
  row sits on its ground, which is the same ground. In the first real sheet the
  profile and back views came two pixels higher, and that is the person levitating
  when they turn.
- **The frames are aligned to each other by the head.** The center of mass of the
  top third is the anchor: it is the part that doesn't sway. The arms and legs
  open and close at each step and drag the whole box with them; the head stays. In
  a profile the hair pushes it to one side, but it pushes it the same in every
  frame of that row, and what makes a walking figure jitter is the difference
  between frames, not a constant offset.
- **After that, the whole row is centered, not each frame.** Centering each frame
  by its own box is the mirror mistake of the previous one, and gives the same
  sideways jump. Aligned with each other, the four move as one, and it is that set
  that gets centered.

The last two came from the same mistake, in opposite directions. The first
version centered **only** by row, and the first real sheet brought the figure six
pixels further left in each frame — the generator drew the cycle crossing the
cell. Centered by row, that drift passed intact into the game: the engine puts
the sprite where the person is, the offset inside the frame adds to that, and you
saw the person skidding sideways at each step and jumping back at the end of the
cycle.

### The frame size

`--quadro` doesn't change the person's size in the world. The sprite is a 1×1
plane with `scale.set(5, 5, 1)`, so a frame always takes five units, however many
pixels it has. What changes is the resolution. `avatar-gerado` stayed at 40
because at 32 the eyes died; the figure measures 38 of the 40, the same proportion
as 30 in 32.

**The frame has to be square.** A frame taller than it is wide maps to the same
five-by-five square and the person comes out stretched.

### Putting the sheet on

`client/src/lofi/trainers.js` separates **who the piece is** from **which file
draws it**: the `folha` field points to another name, and `crop` gives it its
grid. The id stays, and it has to — it is stored in the `localStorage` of
whoever has already been here, and changing its drawing can't mean changing its
name.

The replaced look's `.aseprite` stops matching what you see — the generated sheet
becomes the source of that look, and the `.aseprite` remains the source of the
file that carries its name.

### 12.1 Dyeing the outfit (`scripts/recolorir_fato.py`)

```powershell
python -I scripts/recolorir_fato.py --escrever
```

Three of the wardrobe's six pieces are the same person with the outfit in another
color, and a color isn't drawn again — it is dyed. The script takes the generated
sheet and writes the other two.

It knows what is outfit **by the color's temperature**, not by a list of pixels:
in this art the skin, hair and beard are warm (more red than blue) and the outfit
is cold, and the separation is wide — the coldest brown still has 25 more red, the
warmest grey of the outfit has 9 more blue. The near-black outline is left out by
a brightness threshold: it is cold, but dyeing it changed nothing and risked the
silhouette.

It dyes hue and saturation and **preserves value**, because light and dark is
what gives the figure volume and is what the original drawing got right; changing
it erases the folds of the jacket and leaves a blotch of the new color. The only
exception is written in the code and it is brown: at the same lightness it landed
on the same light-dark as the hair and beard, and the figure became a single
blotch with a face in the middle.

The other three pieces — beret, top hat, short hair — change the **shape** and
not the color, and so they still come from Aseprite. You can tell they are by
another hand, and that is still to be solved.

---

## 13. The meter (`client/src/lofi/escala.js`)

The village looked small and the person looked huge. Neither was wrong on its
own: they were wrong relative to each other, which is the only way a proportion
can be wrong. The cause is that **there was no unit**. The person measured "5" and
the house measured whatever the normalization gave, and five is nothing — it is a
number someone tuned until it looked right, on a day when the village was
different.

### The ruler was in the art

No scale was chosen: the one that already existed was measured. Kenney's CC0 kit
was modeled by someone with a ruler, and the pieces say so when asked — in kit
units, measured in the browser:

| piece | measures | is, in life |
| --- | --- | --- |
| `wall-doorway-round` | 1.00 | a door: ~2 m |
| `wall` (one floor) | 1.00 | a ceiling height: ~2 m |
| `lantern` | 1.56 | a lamp post: ~3.1 m |
| `tree-high` | 3.74 | a pine: ~7.5 m |
| `fountain-round` | 2.80 wide | a fountain: ~5.6 m |
| `windmill` | 4.98 | a windmill: ~10 m |

Six independent pieces, all giving the same: **one kit unit is two meters**. None
was chosen because it was convenient — they are the ones with a known size in
life.

`prepareTown` normalizes any village to 100 units wide, and ours measures 44 in
kit units. So `1 m = 100/44/2 = 1.1364` world units, and the arithmetic is
written that way, in named divisions, so each factor can be disputed.

### What changed, and what didn't

**The village didn't move.** It is the reference, because it is the only part of
the world that was measured. What changed was the size of whoever walks in it:

| | before | now |
| --- | --- | --- |
| the person | 4.40 m | 1.85 m frame, 1.76 figure |
| the cat | 3.08 m | 0.80 m |
| the capybara | 4.40 m long | 1.50 m |
| the frog | 1.94 m | 0.80 m |
| the companion | up to 2.2 m | up to 0.95 m |

The animals are still bigger than in life, on purpose: a 50 cm cat thirty units
from the camera is three pixels and doesn't read, and this is a world for
looking at. What was fixed wasn't the exaggeration — it was the exaggeration
**without a ceiling**.

### Three decisions of form

**The table is in one place.** A proportion between two numbers that live in
different files isn't a proportion: it is two decisions nobody compared. In
`TAMANHO` they read side by side, which is how the eye will see them.

**It is a constant, not a measurement.** The characters are born before the
village finishes loading — the pieces come from files. An asynchronous scale
would force each animal to wait, or be born wrong and correct itself, and seeing
something change size is worse than seeing it at the wrong size from the start.
The two numbers it depends on are ours. The safety net is `verificarEscala`,
which `prepareTown` calls with the scale it computed itself: if the village
changes size and this doesn't know, the warning says how far out of proportion
everyone ended up.

**`comoDantes` exists so as not to reopen art decisions.** The companion was
tuned to come up to the waist of a five-unit person. That decision is still good;
what stopped holding was the waist. `comoDantes(0.105)` says exactly that and
nothing more.

### What the size dragged along with it

Changing a person's size doesn't only change their size. Everything that had been
tuned **against** them said something else the next day, and none of it raises an
error — it gives a scene that reads badly and nobody knows why.

| what it was | why it was wrong | now |
| --- | --- | --- |
| the contact shadow, radius 0.7 | wider than the person: it no longer set them down, it lifted them | `comoDantes(0.7)` |
| `BODY_RADIUS = 0.9` | a meter and a half of person across, in a village of two-meter doors | `comoDantes(0.9)` |
| `SPEED = 9` | 7.9 m/s — twenty-eight km/h with a walking animation | `metros(3.3)` |
| the lily pads | rafts under a hand-sized creature | shrink **with the frog** |

**Speed is the least expected and the most visible.** The step cycle runs at a
fixed cadence — `tAnim += dt * 8` — and not by distance covered. So it is the
speed that decides the stride length. A person at half the size at the same speed
takes strides twice their body, and the eye reads that as skating. The 3.3 m/s is
the same number of heights per second there was before: the decision wasn't
reopened, it just stopped depending on how tall the person was the day it was
made. It is also the first number to touch if the village starts to look too big
to cross.

**The lily pads show why `comoDantes` asks against whom.** The person and the frog
didn't shrink in the same proportion — each one got **its own** size and not a
multiple of the other's. Converting the lily pads by the person gave wrong lily
pads. That is why `ANTES` is a table and not a number, and why each line of it is
a wrong size kept only so the mistake can be undone in the things that were
measured by it. A line nobody converts with should be deleted.

## 14. The books in the tower

F4.5 asks for the books to fill the tower. What gets drawn **is not books**: the
camera spans twenty-six meters on a seven-hundred-pixel screen, and a real book is
seven pixels tall by one wide. What reads at that distance is a *row*, and it is
the row that gets drawn — spines standing on the step's balcony, going around the
tower.

Three stacked rings, one per status, from what is done to what is intent:

| ring | status | color | how it reads |
| --- | --- | --- | --- |
| bottom | read | `0xffc06a`, lit | the same `windowLit` as the windows |
| middle | reading | `0xc08a4a`, almost unlit | warm, no glow |
| top | want to read | `0x6a5a44` | dark |

The lit one at the bottom reads as a foundation; the other way around, it would
read as an unkept promise weighing on what has already been done.

### The size, again

The first version set the spine at 44 cm tall and 20 cm apart — a really big
book. From the square nothing could be seen: with fifty books the row was a
three-pixel line, and it only showed up at six hundred. **Something that is only
visible when it is full is no use for saying how full it is.**

Now it is 68 cm and 32 cm apart, which is a book that doesn't exist. The
exaggeration is the village's rule and not an exception: the cat measures 80 cm
and the frog measures 80 cm (§13). Small things grow to the size at which they
read, and the ceiling is not exceeding what they stand on — three rings add up to
1.2 kit units against the shaft's four.

### When the ring fills

The spacing shrinks until the spines touch and then overlap, with a minimum of
10 cm, which is the thinnest spine that still doesn't flicker. There is no
ceiling and no hidden count: a crammed shelf is what you see on a crammed shelf.
The 2027 calendar has 34 titles a month — a ring with a ceiling would lie from
February on.

### How the data gets there

`saveBooks` emits `atlas:livros` after saving, and the tower listens. The 3D
module does **not** know `localStorage`: it receives an `Estante` (`ler()` and
`ouvir()`), and whoever builds the village chooses which. That is what made the
row measurable without a browser — the nine tests in `livros-na-torre.test.ts`
run in Node.
