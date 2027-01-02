# MetroWeaver
Design 3 metro lines for Vasai-Virar and Mira-Bhayandar within a track budget.

**Note:** the demo video is older. The colour theme and some features have changed since it was recorded.

Live demo: https://rashidshaikh-ctrl.github.io/metroweavertest/

Demo Video: https://drive.google.com/file/d/1LfyPBR2YOr1Mfah3Ij9nA1vH0Wx3sC55/view?usp=sharing

## Features
- Interactive 2D map of 24 neighbourhoods with population, water, forests, highway and railway. Pan, scroll or pinch to zoom.
- Track budget from 30 to 150 km. The designer proposes 3 colour-coded lines only when you press **Auto-design**, and the lines grow on the map as it works.
- Draw lines by hand, drag stations and draw rivers, with routes and metrics recalculated live. In Draw mode, tap a station to add or remove it, or drag to move it.
- Fastest route between any two places using Dijkstra's algorithm, with the number of train changes.
- Local train vs metro comparison, with station codes VR, NSP, BSR, NIG, BYR and MIRA.
- Metrics panel: travel time, train changes, track used against budget, unserved areas and distance of each line.
- Side-by-side comparison of saved layouts, shared online through Supabase.
- **City data and sources** in the Map tab, read from `data/city-data.json`.
- Light and dark modes, installable app with its own icon and loading screen.

## Tech stack
HTML, CSS, JavaScript (ES modules, no framework), Canvas, JSON, Web Worker, service worker, Supabase and GitHub Pages.

## Run it locally
Run `python -m http.server` in the project folder, then open http://localhost:8000. Opening `index.html` directly will not work.

Tests (Node.js 22 or newer): `node --test tests/*.js`

## Rules of the model (edit `RULES` in `js/graph.js`)
- Metro 33 km/h + 0.5 min per stop, 4 min first wait, 6 min per train change.
- Station access: the faster of walking (4.5 km/h) or a feeder (15 km/h + 5 min).
- Crossing a drawn river adds 2 min by metro and 5 min by road, walking or feeder (model assumptions).
- Direct road trip: 1.3 x distance at 18 km/h + 5 min. A trip uses whichever is faster.
- Rivers, creek, railway and highway are crossed on marked bridges; distance is the drawn length. Protected areas are routed around.
- Drawn river: go round an end if it adds under 2 km, otherwise bridge.
- Covered: a station on a line within 2 km of track-style distance.
- Averages are weighted by population at both ends. Average changes counts metro trips only (not direct road).
- Nested areas are subtracted from the broader one (see `NESTED` in `js/metrics.js`). Some nestings are only "likely" or "may" in the data notes.
- Score (lower is better) = time + 2 x changes x metro share + 40 x uncovered population share.
- Only Arnala's figure is census-based (2011); the rest are 2024 estimates.

## Saved layouts
Saved layouts are shared: every visitor can see them and add their own. "Delete my saved layouts" removes only those saved from your device. Without setup, or offline, layouts stay in the browser.

## Install as an app
Open the live site and press **Install app**. Chrome, Edge and other Chromium browsers can install in one click; other browsers show the steps. The site also works normally in the browser. After one online visit it opens offline; online layout sharing needs a connection.

## Local train comparison
- The Route tab compares local train and metro for the same journey. Road times are not shown there because road data is not reliable enough. There is no metro-train interchange.
- Train journey = walk or feeder to a station + 3.5 min average wait (from the 6-8 min off-peak gap) + timetable ride + walk or feeder to the destination.
- Six stations and slow-train times are under `railway` in `data/city-data.json`. Crowding, fares and fast trains are not modelled.
- Trains do not affect the designer or the network score. The Metrics tab also shows the average time by train and how often the metro is faster (road is allowed in both averages).

## Limitations
- Most populations are estimates, and barrier shapes are approximate.
- Speeds, waiting times and transfer times are assumptions, not official figures. Road times are rough.
- The small local links on the map are illustrative, and the picture is stretched sideways for readability.
- The designer is a heuristic: it finds a good layout, not a proven best one.
