# Pictures

The picture is most of the page. If it is weak, no amount of styling saves it. Spend most of your time here.

## Choosing one

Ask in this order:

1. **What real thing does this happen in?** A motor lifting a crate, a film camera, a phone charger, a power line. Start with that thing, not with its graph.
2. **What would a student grab?** It should be the cause: the load, the switch, the turns on a coil. Dragging it should feel like doing the real action.
3. **What changes that they can see without reading?** The rotor falls behind. The wheel turns backwards. The lamp gets brighter.
4. **What is the one surprising moment?** Load a motor a bit more and it suddenly stalls. Build towards that moment.

If the idea truly has no object, as with eigenvectors, make the maths itself physical: an arrow you turn that suddenly lines up.

| Topic | Weak | Strong |
|---|---|---|
| Sampling | A sine wave with dots | A wheel filmed at 24 pictures a second that seems to turn backwards |
| Induction motor | A torque curve | The motor from the front, with a crate on a rope you pull down |
| Power across a gap | Two coil symbols | A phone you lift off its charger while the charge drops |
| Karnaugh maps | A table | Ones you circle with a finger while chips disappear from a board |

The first two are in the references. The last two are suggestions.

## Drawing it

- **Solid shapes first.** Objects are filled masses in `--on`, `--block` and ink, with few details. Lines are for signals, wires and ropes.
- **Big enough to be cut off.** On a wide screen the object is usually over half the stage's height, and it may run off an edge. Leave empty colour around it, not decoration.
- **Thick lines.** `--bc-line` for the signal, `--bc-line-soft` for guides. Round ends and joins.
- **Pictures explain themselves.** Put words where the thing is ("Target", "Pull me down"), at 16px or more. No axes, grid or legend, unless reading a graph is the lesson.
- **One accent.** `--hi` is on whatever the goal is about. The exception is when the idea needs separate things told apart, such as three phases. Then use up to three colours and label each one directly.
- **Shades of the stage colour are allowed inside an object** for depth, as flat fills. Use `.bc-dark` and `.bc-light`, or `var(--dark)` and `var(--light)`. A large object usually needs one of them, or it reads as a flat cut-out.
- **The handle belongs to the object.** Pull the crate, the plate, the lever on the transformer. A handle on a rail beside the object is only the slider drawn twice.
- **Draw to the size you have.** Measure the container and compute in pixels, as `starter.html` does. Stretching one fixed drawing makes phone lines thin.

## Making it true

- Compute from the real equation. Name it, with its assumptions, in a comment.
- Check the numbers a second way, such as a direct time-step simulation, for at least three settings including both ends of the slider.
- If you slow time down or scale something up, say so on the page: "Drawn 40 times slower."
- Use values a real device could have.
- Say clearly when the model stops being valid, or do not let the slider go there.

## Ready-made art

| Folder or file | Use it for | Do not use it for |
|---|---|---|
| `assets/subjects/*.svg` | Subject tiles and small previews | The main picture on a stage |
| `assets/symbols.svg` | Circuit symbols inside a drawing. Set `fill: none` and a stroke. | Icons on buttons |
| `assets/lesson-art.svg` | Lesson lists, "next lesson" links | The main picture on a stage |

`symbols.svg` and `lesson-art.svg` are sheets of `<symbol>`s. Paste the sheet into the page once, then `<svg viewBox="0 0 120 60"><use href="#resistor"/></svg>`. The names are listed in `specimen.html`.
