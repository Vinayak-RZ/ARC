# Page patterns

Each pattern has a reference page to open. Names like `bc-stage` are in `bc.css`.

## Lesson

[Open the reference](references/pages/learn/c.html#start) · [screenshot](references/shots/lesson.jpg)

1. **Stage:** goal, one or two live numbers, one sentence of feedback, the picture, one slider.
2. **The goal ends.** It has a number to reach or something you can see happen, so the page can tell when it is done. "Get it to settle in under 5 seconds" ends. "Explore damping" does not. Check it when they let go, not while they slide past.
3. When they reach it, the sentence says what they just found and a button leads to the reason. After the reason, one harder goal with the same picture.
4. **White:** why it works, in two or three short paragraphs. Then **Show the maths**, closed at first.
5. One link to the next lesson, with its drawing (`.bc-next`).

The shape of the object decides the layout. Do not reuse the last lesson's layout out of habit.

| The object | Layout | Example |
|---|---|---|
| Tall or round: a wheel, a motor, a pylon | Words on the left, object on the right: `bc-stage split` | [`starter.html`](starter.html) |
| Runs left to right: a line, a chain of parts, a response over time | Words on top, picture across the full width: `bc-stage` | [`starter-curve.html`](starter-curve.html) |
| One reading matters most | That number at up to 160px (`bc-num reading`), object beside it | [machines studio](references/pages/studios/c.html#machines) |

## Lesson list

[Reference](references/pages/learn/c.html) · [screenshot](references/shots/learn.jpg)

One lesson fills the stage with its question and a live picture. Every lesson is a thin coloured spine on a shelf below, and moving along the shelf changes the stage. An **All lessons** button opens a plain, searchable list, because nobody can find a lesson by colour alone.

## Practice question

[Reference](references/pages/practise/c.html#slip) · [screenshot](references/shots/question.jpg)

- The question is a normal sentence with the answer box inside it (`bc-ask`).
- The picture shows the student's current answer, so a wrong answer looks wrong. Dragging the picture fills in the box.
- **Check**, **Show a step**, **New numbers**. Only Check is the strong button.
- A wrong answer gets a specific hint about the likely slip, never just "Wrong". Compare "Yours" with "Right" side by side in the picture.
- Steps appear on a white panel in the same place as the buttons. The question stays visible.

## Choosing a question

[Reference](references/pages/practise/c.html) · [screenshot](references/shots/practise.jpg)

A few tall blocks that touch, each one subject with one moving picture and a plain question. Below them, on white, the full list.

## Studios

[Reference](references/pages/studios/c.html) · [screenshot](references/shots/studios.jpg)

One studio is open with a working preview. The others are narrow strips you open by clicking, or at once by putting the mouse on one. The opened studio stays open when the mouse leaves, and stacked narrow screens open on click only. Two known weak points: the names on the strips read sideways, and three neighbouring strips are almost the same brown. When building this page, put neighbours with similar colours apart and make sure every name can be read without tilting your head, for example with a plain list under the picture.

## Inside a studio

[Reference](references/pages/studios/c.html#machines) · [screenshot](references/shots/machines.jpg)

The object is huge and its main reading is the largest text on the page. The first screen has one or two controls. Scrolling goes further: the curve behind it, more settings, the maths. Dense tools such as a circuit editor may use a white working area under a short coloured stage, since long careful work needs a calm surface. This last point has no mockup yet, so show a picture of it early.

The app does this with `StudioStage` (`ui/src/components/StudioStage.jsx`): the subject colour behind the name and the switches, white below, and the same colour as the accent and main curve of the working area. Course labs put their readings on the stage as the big numbers.

### Textbook page: a studio with a lot to show

For a studio that has many numbers, graphs and tools. Nothing is hidden in tabs and nothing is cut; every kind of thing has one place, in the same order in every studio:

1. **Coloured stage:** the name, the switches, the main actions, and one sentence that says the result in plain words.
2. **Picture:** the thing you work on. It can be made taller by pulling its corner.
3. **Numbers:** one table with the name, the value, what it means, and the check. A number is not shown without its meaning.
4. **Set up:** the example, the inputs and the parts to add. On a laptop it stays beside the picture and numbers; on a phone it comes after them.
5. **Graphs**, 6. **Working** (steps with the student's own values), 7. **Notes** (how to read the page, assumptions, and what changed).

An index on the left jumps to each part. On a phone it is a bar that stays at the top. When the picture scrolls away, the key numbers stay in a strip. The page scrolls, including when the pointer is over the drawing, and never sideways; a wide drawing scrolls inside its own frame.

The app does this with `TextbookPage` and its parts (`ui/src/components/TextbookPage.jsx`). Digital Studio is the first to use it, **as a trial**: move the other studios only after it is agreed (#179). The shelf and the front pages keep their own design.

## Subject page on the roadmap

[Reference](references/pages/map/c.html#circuits) · [screenshot](references/shots/subject.jpg)

Subject name very large, "Builds on" chips, one live toy with a slider, then topic tiles that touch. The roadmap's front page is a different design: see [colour-and-wire](colour-and-wire/README.md).

## Empty, loading and error

These have no mockups. Until they do:

- **Loading:** the stage colour and the goal appear at once. The picture shows its still frame. No spinner over a blank page.
- **Empty:** say what will be here and give the one button that starts it.
- **Error:** a sentence saying what happened and what to do, next to the thing that failed. Keep what the student typed.
