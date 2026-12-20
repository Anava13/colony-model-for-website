# Colony Model (website version)

A branching-process simulation of yeast colony sizes, with an eight-step
lesson in front of it. Readers start with the lesson. The last step, or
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
  model/steps.js    all lesson wording, questions, and answers: edit text here
  model/            the plates each step runs, the step-1 cell tree, number formats
  view/             the step frame and the lesson's figures
  controller/       the step-by-step flow, answers, and reveals
shared/             small helpers both halves use (element builders, plot axes, formats)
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
<iframe id="colony-model" src="https://anava13.github.io/colony-model-for-website/"
        title="Colony Model" style="width:100%; height:1100px; border:0; display:block;"></iframe>
<script>
  // The model posts its height whenever its content changes size,
  // so the frame grows and shrinks with the lesson and the explorer.
  window.addEventListener('message', function (e) {
    if (e.origin !== 'https://anava13.github.io') return;
    if (e.data && e.data.type === 'colony-model:height') {
      document.getElementById('colony-model').style.height = e.data.height + 'px';
    }
  });
</script>
```

Without the script, the frame keeps its fixed height and scrolls inside.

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
