# Colony Model (website version)

A branching-process simulation of yeast colony sizes, with a nine-step
lesson in front of it. The model turns a phi trajectory into the colony-size
histogram QuantaColony would measure, to connect QuantaColony's output to the
cell divisions behind it. Each lesson step has sliders and choices that
change the model's assumptions and redraw its plates. Readers start with the lesson. The last step, or
"Skip to the full model" on any step, opens the full model (the explorer),
loaded with the plate that step was about.

This is the public copy of the model behind Supplemental 1 of Alejandro
Navarro's PhD dissertation. The dissertation cites a separate, frozen copy at
`anava13.github.io/Dissertation-External-features/colony-model.html`; that copy
is never edited. This repo's engine gives the same numbers: the presets at
seed 1 return the values the supplemental reports, and `tests/regression.mjs`
checks that they still do.

Live page (after GitHub Pages is on): `https://anava13.github.io/colony-model-for-website/`
Open the explorer directly: add `#explorer` to the address.

The `telomere/` and `replication/` folders hold two more guided lessons, drawn
from the dissertation's telomere and replication models. See
[Guided lessons](#guided-lessons-telomere-and-replication).

The `mcm-resin-cast/` folder holds a second, separate lesson, on the surface of
the Mcm2-7 double hexamer. It shares this site's styles and has its own README.

## How the code is organized

Modules come first; inside each, files are split into model (data and
calculation), view (drawing), and controller (responding to the reader).

```
index.html          page shell markup: header, lesson area, explorer panels
app.js              entry point: starts the shell
shell/              which half of the page shows, and reporting page height to a host
engine/             the simulation; no page code, so it runs in workers and under Node
  model/            random numbers, the branching process, readouts, mixture fits, grid presets
  controller/       worker.js, the background-worker entry point
explorer/           the full model
  api.js            the only functions the lesson may call
  trajectory/       the trajectory tree (model) and its plot (view)
  builder/          the trajectory editor and drag handles
  presets/          the preset lists and menu
  run/              running plates across workers, lazy mixture fitting
  results/          overview map, summary table, plots, CSV and JSON export
  settings/         the Run panel fields
  state/            the explorer's shared state
  controller/       wiring the explorer's buttons, once, on first open
lesson/             the eight-step lesson
  model/steps.js    all lesson wording, controls, and readouts: edit text here
  model/            the plates each step runs, the step-1 cell tree, number formats
  view/             the step frame, controls, and the lesson's figures
  controller/       the step-by-step flow and redrawing as controls move
shared/             small helpers both halves use (element builders, plot axes, formats, scrolling)
styles/             site.css (the website's design language), lesson.css, explorer.css
tests/              regression.mjs
```

Two rules keep this easy to follow:

1. **Dependencies point one way: lesson → explorer/api.js → engine.** The engine
   imports nothing outside its folder. The lesson imports only `explorer/api.js`
   from the explorer, plus `shared/`. That is *separation of concerns*: each
   part does one job and talks to the others through a short, named list of
   functions.
2. **Lesson content is data.** Every word the lesson shows lives in
   `lesson/model/steps.js`. Numbers in the reveals come from the plate on
   screen, so the text can't drift from the figure.

## Guided lessons: telomere and replication

Each lesson plays the drawings of a dissertation figure, one idea per step,
with plain-language text and a zoomed window that stays readable on a phone.
The complete figure sits behind it in `full/`.

```
guided/             shared by both lessons; knows no biology
  controller/       the steps, the player, and its timing
  view/             the player, the zoomed window, reporting page height to a host
  full-model.*      phone layout and back link added to the two full models;
                    on a phone the enlarged part fits the screen width, with the
                    whole drawing below it. After a change, raise ?v= in
                    tools/split-models.mjs and run it, so browsers fetch the new files;
                    on a phone they open outside the Showit frame, full screen
telomere/           replication/ has the same layout
  model/steps.js    all lesson wording and which drawing each step plays: edit text here
  view/drawing.js   paints one frame with the figure's own code
  engine/           GENERATED: drawings and animation code taken from the figure
                    (names are fitted to their shapes by tools/fit-labels.mjs)
                    (labels that a part would cover move or hide, frame by frame,
                    as each model/labels.js says; guided/view/label-view.js does it)
  full/             GENERATED: the complete figure
replication/        also has the chromosome step: model/cells.js, view/ and controller/chromosome-*
tools/split-models.mjs     writes engine/ and full/ from the dissertation repo
tests/guided-frames.mjs    checks that every frame still matches the original
```

Steps 6 to 8 of the replication lesson follow the "One Chromosome" chapter of
the defense lecture. Their drawing, `replication/engine/chromosome.js` and
`chromosome.css`, is taken from `defense-lecture.html` (the `gh-pages` branch of
`QuantaColony-Python`) by

```
node tools/split-lecture.mjs <path to defense-lecture.html>
```

Add `--check` to compare the files with the lecture instead of writing them.

In `model/steps.js`, a clip can also name a `range` of frames to play, the
features to `show`, and the parts to `mark` at a given frame. A `view` entry can
give a `wide` and a `narrow` window, so a phone zooms to the origins the
sentence is about.

The originals in `Dissertation-External-features` are cited and never edited.
Do not edit the generated folders by hand either. After changing anything that
touches the drawings, run

```
node tests/guided-frames.mjs <path to Dissertation-External-features>
```

`#step-4` in a lesson's address opens step 4. In a Showit page, use the same
embed code as the Colony Model with the lesson's address: both send the same
height message.

## Running it on your computer

The page is built from ES modules: files that `import` what they need from
other files. Browsers refuse to load modules from a file opened by
double-clicking it, so serve the folder:

```
python3 -m http.server 8000
```

then open `http://localhost:8000/`.

## The regression test

```
node tests/regression.mjs
```

It reruns the lesson's presets at seed 1 and checks 26 values against
Supplemental 1 (694 colonies and a median radius of 1,000 µm for the control,
1,945 against 996 µm for the upward branch, and so on). Run it after any edit
to `engine/`. A failure means the lesson text, or the dissertation's numbers,
no longer match this model.

## Publishing with GitHub Pages

Repository Settings → Pages → Build and deployment: "Deploy from a branch",
branch `main`, folder `/ (root)`. There is no build step; Pages serves the
files as they are.

## Embedding in the Showit site

Add an Embed Code element on the Colony Model page with:

```html
<style>.shwt-element-content:has(>.an){width:100%!important}.an{background:#fdfaf4;width:100%}.an iframe{display:block;width:100%;height:1100px;border:0}@media(max-width:767px){.an{width:100vw;margin-left:calc(50% - 50vw)}}</style>
<div class="an"><iframe title="Colony Model" src="https://anava13.github.io/colony-model-for-website/"></iframe></div>
<script>(function(){
var a=document.querySelector('.an'),f=a&&a.querySelector('iframe');if(!f)return;
var c=a.closest('.shwt-canvas,.sib');
function fit(){if(!c)return;var h=a.offsetHeight;if(!h)return;for(var x=a.parentElement;x;x=x.parentElement){x.style.setProperty('height',h+'px','important');if(x===c)break}}
window.addEventListener('message',function(e){if(e.origin!=='https://anava13.github.io')return;var d=e.data;if(!d)return;
 if(d.type==='colony-model:height'&&d.height>0){f.style.height=d.height+'px';fit()}
 if(d.type==='colony-model:scroll'&&d.top>=0){window.scrollTo({top:f.getBoundingClientRect().top+window.scrollY+d.top,behavior:'smooth'})}});
window.addEventListener('load',fit);window.addEventListener('resize',fit);setTimeout(fit,1500);
})();</script>
```

The page posts two messages to the host. `colony-model:height` carries the
content height, so the frame and the Showit containers around it grow and
shrink with it. `colony-model:scroll` carries a position inside the page; the
frame never scrolls on its own, so the host scrolls the whole page there. The
lesson uses it to bring each new step's top into view, and the full model
uses it to bring the results into view after a run.

Without the script, the frame keeps its fixed height and scrolls inside.

## Themes: one lesson, two websites

The embed address picks the look. Nothing else changes: same steps, same
model, same numbers.

| Address | Look |
|---|---|
| `https://anava13.github.io/colony-model-for-website/` | portfolio site (Libre Franklin, Source Serif 4, navy ink) |
| `https://anava13.github.io/colony-model-for-website/?theme=quantacolony` | QuantaColony site (Russo One, Raleway, lime on cream); the portfolio's related-page links are hidden |

`shell/view/theme-boot.js` reads the `theme` setting in `<head>`, before the
page draws, and marks the page with it. Every rule in
`styles/theme-quantacolony.css` is scoped to that mark, so the portfolio
look is untouched. To embed on the QuantaColony site, use the Showit snippet
above with the `?theme=quantacolony` address in the iframe's `src`. The
height and scroll messages work the same on both sites.

## The model in one paragraph

Each colony starts from one founder cell. Every round, each dividing cell
tries once to divide: a success gives two dividing cells, a failure gives one
arrested cell that stays in the colony. The chance of success is phi(r), drawn
each round from a beta distribution around phi with standard deviation eps.
Branch events move cells into a second pool with its own phi trajectory.
After the last round, the cell count becomes a radius through hemisphere
geometry at 0.0113 cells per cubic micrometre; colonies under the detection
limit (50 µm) are not counted. Peaks are counted on a radius density with a
Freedman-Diaconis bandwidth of at least 25 µm, keeping peaks with at least 5
percent prominence. Mixtures are fitted on log radius, one to five components,
chosen by BIC across repeated sweeps.
