MetroWeaver
Design 3 metro lines for Vasai-Virar and Mira-Bhayandar within a track budget.

NOTE: The color theme has been changed it's a bit different from the demo video

Live demo: https://rashidshaikh-ctrl.github.io/metroweavertest/

Demo Video: https://drive.google.com/file/d/1LfyPBR2YOr1Mfah3Ij9nA1vH0Wx3sC55/view?usp=sharing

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

Saved layouts are shared: every visitor can see them and add their own. "Delete my saved layouts" removes only those saved from your device. Without setup, or offline, layouts stay in the browser.

## Install as an app
Open the live site and press **Install app**. Chrome, Edge and other Chromium browsers can install in one click; other browsers show the steps. The site also works normally in the browser. After one online visit it opens offline; online layout sharing needs a connection.

## Local train comparison
- The Route tab compares local train and metro for the same journey. Road times are not shown there because road data is not reliable enough. There is no metro-train interchange.
- Train journey = walk or feeder to a station + 3.5 min average wait (from the 6-8 min off-peak gap) + timetable ride + walk or feeder to the destination.
- Six stations and slow-train times are under `railway` in `data/city-data.json`. Crowding, fares and fast trains are not modelled.
- Trains do not affect the designer or the network score.
