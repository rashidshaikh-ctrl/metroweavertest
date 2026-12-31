# MetroWeaver

**City metro line designer for Vasai-Virar and Mira-Bhayandar.** Design three colour-coded metro lines within a track budget and see what each choice does to travel time, train changes and coverage.

- **Live demo:** https://rashidshaikh-ctrl.github.io/metroweavertest/
- **Demo video:** https://drive.google.com/file/d/1LfyPBR2YOr1Mfah3Ij9nA1vH0Wx3sC55/view?usp=sharing

> The colour theme has changed since the demo video was recorded.

## Why this project

Planning a metro means trade-offs. Longer lines reach more neighbourhoods but cost more track. A badly connected network forces more changes. Rivers and protected forests get in the way. MetroWeaver is a simple tool for students, civic clubs and curious people to try these trade-offs on a real area.

It is a learning model, not a planning tool.

## Features

- Interactive 2D map with 24 neighbourhoods, pan and zoom
- Drag stations, draw lines by hand or add your own rivers, with live recalculation
- Automatic designer for 3 lines, with a track budget from 30 to 150 km
- Fastest route between any two places, with the number of train changes
- Metrics: average travel time, average changes, track used against budget, unserved areas and an overall score
- Side-by-side comparison of two saved layouts
- Data sources panel, light and dark themes, and a responsive layout
- Installable app that opens offline after one online visit

## How to use

1. **Map:** set the track budget, then press **Auto-design 3 lines** or **Draw lines myself**.
2. **Design:**
   - **Move station:** drag a station dot.
   - **Draw line:** choose a line, then tap stations in order. Tap a station again to remove it.
   - **Add river:** drag across the map.
   - **Clear lines**, **Undo river** and **Reset stations** undo your edits. Clear lines acts immediately.
3. **Metrics:** check the results and press **Save layout for comparison**.
4. **Route:** pick a start and a destination.
5. **Compare:** choose two saved layouts.

## How it works

### The network graph

The city is loaded from `data/city-data.json`. Each station on each line is a node in an adjacency list. Edges are either a ride along a line or a change between lines at the same station. **Dijkstra's algorithm** finds the fastest route.

### Model rules

These are assumptions, set in `RULES` in `js/graph.js`.

| Rule | Value |
|---|---|
| Metro speed | 33 km/h, plus 0.5 min per stop |
| First wait | 4 min |
| Train change | 6 min |
| Reaching a station | Faster of walking (4.5 km/h) or a feeder (15 km/h + 5 min) |
| Direct road trip | 1.3 × distance at 18 km/h + 5 min |
| Area covered | A station on a line within 2 km |
| Crossing a drawn river | +2 min by metro; +5 min by road, walking or feeder |

Each journey uses whichever is faster, metro or road.

### Barriers

- The river, creek, railway and highway are crossed on marked bridges.
- Protected forests are routed around.
- A track goes round a river you draw if that adds less than 2 km. Otherwise it bridges it.

### Metrics and score

- **Average travel time** covers all pairs of places, weighted by the population at both ends.
- **Average train changes** counts metro journeys only.
- **Nested areas** are subtracted from the broader area, so people are not counted twice. See `NESTED` in `js/metrics.js`.

```
score = average time + 2 × average changes × metro share
        + 40 × uncovered population share
```

**Lower is better.**

### Automatic designer

1. Starts three lines that connect to each other.
2. Repeatedly adds the stop that improves the score most per extra kilometre, within the budget.
3. Removes stops one at a time and regrows, keeping a change only if the score improves.

It links stations up to 8 km apart and runs in a Web Worker so the page stays responsive. It is a **heuristic**: it gives a good network, not a proven best one.

## Data

`data/city-data.json` holds each neighbourhood's position, population, barrier points and sources. Open **City data and sources** in the app to see them.

Most population figures are **estimates**, from differing sources and possibly different years. Do not add them all together, because some areas overlap. Barrier shapes are built from a few sample points and are approximate.

## Tech stack

HTML, CSS and JavaScript modules, Canvas, a Web Worker, a service worker and optional Supabase storage. There is no build step.

## Run locally

The app must be served over HTTP; opening `index.html` directly will not work.

```bash
git clone https://github.com/rashidshaikh-ctrl/metroweavertest.git
cd metroweavertest
python -m http.server 8000
```

Then open http://localhost:8000.

## Tests

With Node.js 20 or newer:

```bash
node --test
```

The tests cover routing, train changes, barriers, population weights and the designer. They do not cover the user interface.

## Project structure

```
index.html              Page and controls
css/style.css           Layout and themes
data/city-data.json     Neighbourhoods, population, barriers, sources
js/app.js               State and controls
js/map.js               Canvas map and pointer input
js/graph.js             Barriers, track geometry, graph, Dijkstra
js/metrics.js           Trips, averages, coverage, score
js/designer.js          Automatic line designer
js/worker.js            Runs the designer in the background
js/cloud.js             Online layout storage
js/cloud-config.js      Supabase URL and public key
js/install.js           Offline support and install button
sw.js                   Service worker
manifest.webmanifest    Installable app details
tests/all.test.js       Automated tests
```

## Saved layouts

Without Supabase, or while offline, layouts stay in your browser. With it, saved layouts are **shared: every visitor can see them**. **Delete my saved layouts** removes only those saved from your device.

To use your own Supabase project, set the URL and publishable key in `js/cloud-config.js`. The app expects a `layouts` table (`id`, `owner`, `data`, `created_at`) and a `delete_layouts(p_owner)` function. The database setup script is not included in this repository. Enable Row Level Security, and never put a secret key in the code.

## Install as an app

Open the live demo in Google Chrome and press **Install app**, or use the install icon in the address bar. Online layout sharing needs a connection.

## Deploy on GitHub Pages

Push to `main`, then go to **Settings → Pages → Deploy from a branch** and choose `main` and `/ (root)`.

## Limitations

- Road journeys do not follow real streets.
- The sea is not treated as a barrier to track.
- The map cannot be edited with a keyboard.
- Map labels can crowd on small screens.

---

Developed by **Shaikh Rashid**
© 2027 MetroWeaver. All rights reserved.
