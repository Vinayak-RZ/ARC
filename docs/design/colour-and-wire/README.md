# Colour and wire: the home page and the roadmap

**Status: the home page is approved (25 Dec 2026), the roadmap is proposed.** Vinayak asked for these two pages to mix Big colour with Live wire. These are the drawings of that mix. Build the home page as drawn, and keep everything on it interactive. Don't build the roadmap into the app until he says yes.

Open [home.html](home.html) and [map.html](map.html) in a browser. Every control works.

## The idea

Big colour gives the blocks, the type and the pictures. Live wire gives one thing only: a single wire. It starts at the battery at the top of the page, runs through every colour block, and ends at ground at the bottom. Beads move along it.

Everything in [Big colour](../big-colour/README.md) still applies. These rules are extra.

## Rules for the wire

1. **One wire per page.** It never branches, never crosses itself, and always ends in a ground symbol.
2. **It does a job in every block it enters.** On the home page it is the circuit's lead, then the 0 V line of the question's plot, then each subject's own waveform. On the roadmap it is the study order. If it is only passing by, run it down the margin.
3. **It takes the block's text colour** (`--on`), and changes exactly at the block's edge. On white it is blue, `#285fc5`.
4. **It never touches text.** Leave at least 12px. Move the text, not the wire.
5. **Same thickness all the way:** 8px, or 6px on a phone. Only the lit route on the roadmap is thicker, 18px, in the block's highlight colour (`--hi`).
6. **Beads keep their spacing across blocks,** 70px apart, or 44px on a phone. On the home page they move with the real charge in the circuit. On the roadmap they are further apart and move steadily in study order.
7. **No dark background, no glow, no thin lines.** Those belong to Live wire alone.

## Home

| Part | What it is |
|---|---|
| Blue opening | A live circuit: battery, switch, and a resistor, coil and capacitor you drag. More turns give more inductance and a wider plate gives more capacitance, both in proportion. The yellow bar is the capacitor's voltage and draws the trace. The numbers are calculated, not animated. |
| Yellow question | "Will it ring?" with new values each time. The answer draws the real curve, standing on the wire. |
| Subjects | Eleven tiles that touch, plus all lessons. The wire takes the subject's shape in each, and moving across a tile changes one real quantity in it, such as damping or number of turns. Names are always horizontal. |
| Studios | Four tiles, one picture each. Moving across a tile works its picture. |

Rules for a tile people can play with:

- It is still a link. Moving over it, dragging sideways on a phone, or the left and right keys change it; a click or Enter opens it; a drag never does.
- One quantity per tile. The line under the name says what it is and its value, then goes back to the lesson count.
- It goes back to its starting picture when the pointer or finger leaves.

## Roadmap

Nine full-width bands, one per subject, in study order. Topics are white circles on the wire, each with its own picture. Alternate rows run right to left because the wire is continuous.

- Drag Arc along the wire, or use the arrow keys. The white bar at the bottom says where Arc is.
- Press a topic to light the route to it. Topics on the route are numbered and the others shrink to dots.
- "What next?" goes to the first topic whose earlier topics are all known.

## Files

`wire.js` and `wire.css` draw the wire. `formulas.js` holds the formulas. Topics, lessons and links come from the example data in `../big-colour/references/pages/kit/data.js`; the app has the real ones.
