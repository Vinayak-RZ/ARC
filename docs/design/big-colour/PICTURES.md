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

- **Solid shapes first.** Objects are filled masses in `--on`, `--tint`, `--shade` and ink, with few details. Lines are for signals, wires and ropes.
- **Large.** The main object takes at least 60% of the stage's height on a wide screen, and 280px on a phone. The wheel takes 86%. If it does not fit, let the edge of the screen cut it off. Never shrink it to fit. Leave empty colour around it, not decoration.
- **Ink is not an outer shape on dark stages.** On the nine subjects with white text, ink against the stage has a contrast under 3. Make the outside white or tinted, and use ink inside it. On Signals and Power systems, ink works as the outside.
- **Thick lines.** `--bc-line` for the signal, `--bc-line-soft` for guides. Round ends and joins.
- **Pictures explain themselves.** Put words where the thing is ("Target", "Pull me down"), at 16px or more. No axes, grid or legend, unless reading a graph is the lesson.
- **One accent.** `--hi` is on whatever the goal is about. The exception is when the idea needs separate things told apart, such as three phases. Then use up to three colours and label each one directly.
- **The object is the handle.** Push the wheel, pull the crate, lift the plate. Use `BC.push` for a whole object and `BC.grip` for one point on it. A handle on a rail beside the object is only the slider drawn twice.
- **Draw to the size you have.** Measure the container and compute in pixels, as `starter-curve.html` does. A solid object like the wheel can simply scale. Thin lines cannot: they vanish on a phone.

### Four layers

An object that looks solid is built from the outside in, with three to five flat colours:

1. **Outer mass.** The biggest shape, strongest against the stage.
2. **Inner face.** Lighter, set in by a dark edge. This is what gives it depth.
3. **The part that moves.** The highest contrast in the picture, and nothing else gets that contrast.
4. **The detail that shows the cause.** One small thing that explains what is happening.

The wheel in `starter.html`, in the order it is drawn:

```html
<g class="bc-hold" id="wheel">                       <!-- the whole object can be pushed -->
  <circle r="300" class="bc-solid"/>                 <!-- 1. tyre -->
  <circle r="252" class="bc-deep"/>                  <!-- 2. dark edge, then the face -->
  <circle r="243" class="bc-tint"/>
  <g id="turn">
    <rect x="-23" y="-246" width="46" height="212" rx="23" class="bc-solid"/>
    <rect x="-14" y="-237" width="28" height="196" rx="14" class="bc-lit"/>   <!-- 3. one spoke -->
    <circle cy="-276" r="14" class="bc-lit"/>        <!-- 4. a mark on the tyre: you can follow it round -->
  </g>
  <circle r="50" class="bc-solid"/>                  <!-- hub, over the end of the spoke -->
  <circle r="308" class="ring"/>                     <!-- shows only for keyboard focus -->
</g>
```

It has one spoke on purpose. With several, a wheel can look still at more than one speed and the lesson would be wrong. Let what you are teaching decide the details.

`BC.push(wheel, { label, min, max, step, get, set, done })` makes it draggable by mouse, finger and keyboard. `done` runs when they let go, which is when a goal should be checked.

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
