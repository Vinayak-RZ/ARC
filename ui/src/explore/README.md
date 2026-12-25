# Explore lessons

Short interactive lessons. A student learns one idea by dragging something and watching what changes.

## Where things live

| Path | What |
|---|---|
| `registry.js` | Finds every lesson folder. The Learn page and the course pages are built from it |
| `ExplorePage.jsx` | Learn → Explore: the list, or one open lesson |
| `kit/` | Parts every lesson shares: `Lesson` (steps and layout), `Slider`, `Choice`, `LineChart`, `plot.js`, `explore.css` |
| `lessons/<id>/meta.js` | Title, question, `covers` (the textbook names, under 40 characters), area, course codes, revision map topics, `art` (a small line drawing), minutes, and `order` within the area |
| `lessons/<id>/index.jsx` | The steps of one lesson |
| `lessons/<id>/maths.js` | Its calculations, with no React |
| `lessons/<id>/maths.test.js` | Those calculations checked against worked answers |

## Rules for a lesson

1. **Three or four steps, one question each.** The question is the heading, in the words a student would use.
2. **At most two pictures and two controls in a step.** If a step needs more, it is two steps.
3. **Show it, then name it.** Order each step as: something you can do, what you see, why it happens, and only then the course term. If a simplification has limits, say so.
4. **One sentence says what is happening**, and it changes as the student drags. Plain words first, the course term second.
5. **A "Try this" goal** that can be reached by moving a control. It turns to Done by itself. No scores.
6. **Formulas stay folded** under "Show the maths", next to the numbers on screen.
7. **Axes do not move** while a control moves. Only the curves change.
8. **Start on an interesting setting**, not at zero.
9. **Colour is never the only signal.** Say it in the sentence too.
10. **Numbers are unchecked** unless a solver in Arc confirmed them. The lesson says so under the maths.
11. **Write it yourself.** No text, figures or questions copied from books, slides or exam papers.

## Adding one

1. Create the folder with the four files. The folder name is the lesson's id, and it registers itself.
2. Test the maths against at least three worked answers from an independent source. State the source of each in the test.
3. Test that every goal can be reached with the control's own range, and is not already met when the step opens.
4. Check it in light and dark, at 1440, 1100 and 390 px, and with the keyboard only.
