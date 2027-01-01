# Landing and download page

The page people will see when they look for the Arc app. It is for later: **there is no app to download yet**, so the buttons show the install steps and download nothing.

Open `index.html` in a browser to compare the four versions. No build and no internet needed.

| File | Version | Idea |
|---|---|---|
| `d.html` | Pop out | Arc and real circuit parts rise out of a lesson page |
| `e.html` | Follow the spark | Scroll with a spark from a dam to a laptop |
| `f.html` | Take it apart | A laptop that opens and separates into six working layers |
| `g.html` | The machine | A three-phase motor you can turn, slow down and load |

(A, B and C are the looks for the app itself, in `design-versions/`.)

## Asking people to pick one
With `vote.on` set in `launch.js`, each version shows a small bar asking for a vote. Set `vote.url` to a form, or leave it empty to ask for a vote wherever the link was shared. Share `index.html`: it shows all four in a mixed order. Turn `vote.on` off once a version is chosen.

## When the app is ready
1. Fill in `launch.js`: version, date, file names, sizes, links and system requirements. All pages read it. "0.0.0" and "00 MB" are placeholders.
2. Set `ready: true`, connect the buttons to the links, and remove the "Preview" note at the bottom left.
3. Check the install steps and the troubleshooting answers against the real installers. They describe how such installers usually behave.
4. Keep the version you chose as `index.html` and delete the others.

## Folder
- `media/`: teaser video and pictures
- `kit/`: colours, fonts, the icon and sample data. The fonts are Geist and Inter, under the SIL Open Font License; the licence texts are beside them.

Everything is plain HTML, CSS and JavaScript. The 3D is written by hand, without libraries. With reduced motion switched on, the pages show still pictures.
