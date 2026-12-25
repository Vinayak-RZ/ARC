# Big colour

**One moving picture. One colour. One thing to do.** A student should want to touch the screen before they have read it.

Start by looking, not reading:

1. Open [`specimen.html`](specimen.html) for every part, and [`starter.html`](starter.html) for a finished page. Both work offline.
2. Open the page in [`references/`](references/README.md) that is closest to yours and use it for a minute. Drag things.
3. Copy `starter.html`, change the subject, and replace the picture.
4. Before you finish, go through [`CHECKLIST.md`](CHECKLIST.md).

| File | What it is |
|---|---|
| [`bc.css`](bc.css) | Colours, type, spacing and every shared part. The values live here and only here. |
| [`stage.js`](stage.js) | Curves, a draggable handle with keyboard support, an animation loop that respects reduced motion |
| [`PICTURES.md`](PICTURES.md) | How to choose and draw the picture. The part that decides whether a page is good. |
| [`PATTERNS.md`](PATTERNS.md) | How each kind of page is put together |
| [`assets/`](assets) | Nine subject pictures, circuit symbols, 44 lesson drawings, fonts and logo |

![A lesson where you make a wheel spin backwards on film](references/shots/lesson.jpg)

## How it should feel

Like the best exhibit in a science museum. You walk up, something large is already moving, and there is an obvious thing to grab. You learn by changing it and seeing what happens.

- **Bold, not busy.** The colour and the picture are loud, so everything else is quiet. Three things on a stage is plenty: a goal, a picture, a number.
- **Physical.** A motor looks like a motor and has weight. The load hangs on a rope. You pull it.
- **True.** Every movement comes from the real formula. A pretty motion that is wrong teaches the wrong thing.
- **Plain spoken.** "How high does it lift?" and not "Torque-speed characteristics".

If you cover the text and the page could belong to any app, the picture is not doing its job.

## The rules

### 1. Do things on colour, read things on white

The first screen is a **stage**: one flat colour from edge to edge, header included. It holds what you do. Explanations, worked maths and long lists go on white below it. Never put a paragraph longer than two sentences on the stage, and never shrink the stage into a card.

### 2. One subject, one colour

Set `data-subject` on the body and use the variables. Never type a colour code into a page.

| Subject | `data-subject` | Stage `--bg` | Text `--on` | Contrast | Accent `--hi` | Contrast |
|---|---|---|---|---|---|---|
| Circuits | `circuits` | `#285fc5` | `#ffffff` | 5.9 | `#ffd77a` | 4.3 |
| Electronics | `electronics` | `#17706f` | `#ffffff` | 5.9 | `#ffe08a` | 4.5 |
| Signals | `signals` | `#dc6d34` | `#1b2430` | 4.7 | `#ffffff` | 3.3 |
| Control | `control` | `#b93832` | `#ffffff` | 5.7 | `#ffd9a0` | 4.3 |
| Machines | `machines` | `#2f7340` | `#ffffff` | 5.8 | `#ffe27a` | 4.5 |
| Power systems | `power` | `#ffc53d` | `#1b2430` | 9.9 | `#8f1f1a` | 5.6 |
| Power electronics | `pe` | `#80502f` | `#ffffff` | 6.8 | `#ffcf8a` | 4.7 |
| Measurements | `measure` | `#4a596c` | `#ffffff` | 7.2 | `#8fd4ff` | 4.4 |
| Maths | `maths` | `#6c5ba8` | `#ffffff` | 5.7 | `#ffd77a` | 4.1 |
| Communication | `comms` | `#a13c66` | `#ffffff` | 6.3 | `#ffd0a8` | 4.4 |
| Machine learning | `ml` | `#56671f` | `#ffffff` | 6.3 | `#ffd36b` | 4.4 |

- `--on` is for text and main lines. `--hi` marks the **one** line or number that matters. If two things are accented, neither is.
- `--block` is for a panel that sits on the stage.
- Signals and Power systems take dark ink. White text on them cannot be read.
- `--hi` is for lines and big numbers only, never for small text.
- No gradients, shadows, glows, textures or transparency effects. Faint guide lines are the only see-through thing.
- Colour never carries meaning alone. "Too much" is also written in words.
- A page about no single subject uses circuits blue.

### 3. Type is large and tight

Geist throughout, 600 to 700 for anything that is not reading text. Sizes are the `--bc-t-*` variables. Big text is set tight (line height about 1, letter spacing about -.045em). One hero or goal per page.

Live numbers are the second largest thing on the stage. They use figures of equal width so they do not jitter, with a small unit after a space. Formulas use Geist Mono, on white. Nothing is smaller than 16px, except navigation on a phone at 15px.

### 4. Shapes

- Buttons, chips and navigation are **pills**.
- Stages, panels and tiles have **square corners** and touch each other or the screen edge.
- Inputs have 12px corners. On white they get a 2px ink edge (`bc-field`).
- No borders around content. Colour and space do the separating.

### 5. Everything that moves can be touched, and works without a mouse

- The picture itself is draggable. A labelled slider below does the same job.
- Handles are at least 46px across with an 80px hit area. They work with arrow keys, Home and End, and say their value to a screen reader.
- The page answers within one frame while you drag. No submit button for exploring.
- One sentence of feedback changes with what you do. It says what happened and hints at the next move.

### 6. Motion explains

Movement comes from the simulation. The interface itself hardly moves: .15s for hover, .5s for opening something, always with `--bc-ease`. No entrance animations, no parallax, nothing that bounces for fun. With reduced motion on, show one meaningful still frame and let people step through with the slider.

### 7. Words

- Headlines are a goal ("Make the wheel spin backwards on film.") or a real question ("How high does it lift?"). Say what the student will do or find out.
- Buttons say what happens: Check, Show a step, New numbers, Show the maths.
- No small label above a headline, no slogan, no exclamation marks, no praise for ordinary actions. No em dashes.

### 8. Phones get the same idea, not a smaller copy

One column: goal, numbers, sentence, picture, slider. The picture keeps at least 280px of height and its lines stay thick. Nothing scrolls sideways.

## What makes it go wrong

| Looks like this | Do this instead |
|---|---|
| A white page with a coloured banner on top | The colour fills the first screen |
| A thin chart with axes, grid and legend | One thick line, labelled where it is, no grid |
| A row of rounded cards with an icon in each | Coloured blocks that touch, each with its own picture |
| A curve where a machine should be | Draw the object, then the curve beside it |
| Every number highlighted | One accent |
| Six controls | One. Put the rest in the full studio. |
| Decorative shapes | Remove them |

## Where these rules come from

The five mockup pages by [Vaidurya-s](https://github.com/Vaidurya-s) in pull request #124 set the look. They did not agree with each other on everything, so this file settles it:

| Question | The mockups | Settled as |
|---|---|---|
| Subject colours | Up to four slightly different values each | One value each, checked for contrast |
| Buttons | Pills on Home, Learn and Studios, square on Practise and Map | Pills |
| Dark text | `#16202e` and `#1b2430` | `#1b2430`, already the app's ink colour |
| Yellow | `#ffc53d`, `#f3b935`, `#e3a822`, `#d39c1c` | `#ffc53d` |

So copy the **feel** of the reference pages and take **values** from `bc.css`.

## Not decided yet

- **Home and roadmap mix.** Drawn, waiting for approval: [colour-and-wire](../colour-and-wire/README.md).
- **Dark mode.** The stages already work in the dark. The white reading area has no dark version. Until it is designed, leave it white and raise it if your page needs one.
- **Moving into the app.** `bc.css` is not loaded by the app today. When it is, the values belong in `ui/src/tokens.css`, with `tokens.js` and `design_tokens.py` kept in step.
