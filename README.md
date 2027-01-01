# MuscleLibrary

A MuscleWiki-style exercise library. Browse 143 strength, mobility and recovery
exercises by muscle group, filter by the equipment you own, difficulty and
movement type, and watch a looping video demonstration with form cues and
step-by-step instructions for each one.

It's a static site: plain HTML, CSS and JavaScript, no build step and no
backend. Exercise data is embedded in `js/data.js`; the video clips stream from
the jsDelivr CDN.

## Features

- **Browse by muscle** — a visual grid of every muscle group that has
  exercises, grouped into Upper body / Core / Lower body / Mobility & recovery.
- **Filtering** — combine filters for muscle group, equipment, difficulty
  (beginner / intermediate / advanced) and type (compound / isolation /
  mobility / recovery). Each option shows a live result count; active filters
  appear as removable pills; the filter state is reflected in the URL hash so a
  filtered view can be shared or bookmarked.
- **Search** — the header search box filters by exercise name, muscle or
  equipment.
- **Exercise detail** — looping video, target muscles (primary + secondary),
  form cues, an overview, numbered how-to instructions, coaching tips and a
  joint-stress hint, plus related exercises for the same muscle.
- **Performance** — videos load lazily as cards scroll into view and pause when
  off-screen, so the list stays light even with 143 entries.
- Responsive down to mobile, where the filter panel becomes a full-screen sheet.

## Run it

It's static, so any static file server works. From this directory:

```bash
python3 -m http.server 8000     # then open http://localhost:8000
# or
npx serve .
```

Open `http://localhost:8000`. (Opening `index.html` straight off the disk also
works because the data is inlined in `js/data.js` rather than fetched.)

## Project layout

```
index.html        page shell + header/footer
css/styles.css    all styling (dark theme)
js/data.js        embedded exercises + muscle/equipment metadata (generated)
js/app.js         hash-router SPA: home, browse/filter and detail views
data/             the original source JSON from workout-free-videos
test/dom-test.js  headless DOM test of the three views and the filters
```

## Updating the data

`js/data.js` is generated from the source JSON in `data/`. To refresh it to a
newer release of the dataset, re-download the JSON and regenerate (the
generation step is a short Python script; see the commit history / the command
used in `data/`). Ids and slugs in the source are stable, so video URLs stay
valid.

## Tests

`test/dom-test.js` loads the page in [jsdom](https://github.com/jsdom/jsdom) and
asserts that each view renders and that the filters, pills, clear button and
detail page behave correctly.

```bash
npm install jsdom
node test/dom-test.js
```

## Credits & license

Exercise data and video clips come from
[namnq/workout-free-videos](https://github.com/namnq/workout-free-videos),
released under **CC0 1.0** (public domain). The clips are synthetic
(AI-generated) and contain no identifiable people.

Form cues are coaching reminders, not medical advice. Anyone with pain or an
injury should consult a qualified professional.
