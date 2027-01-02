// Main controller: loads the JSON and connects the UI to the algorithms.
import { toKm, buildBarriers, buildRail } from './graph.js';
import { evaluate, options, versusTrain, effect } from './metrics.js';
import { inside } from './graph.js';
import { draw, fit, control, LINE_COLORS } from './map.js';
import * as cloud from './cloud.js';

const $ = id => document.getElementById(id);
const store = {
  get: k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } }
};
const uid = () => crypto.randomUUID?.() || '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16));
const app = { mode: 'move', kind: 'hand', layouts: [] };
const point = p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite);
const valid = l => l && typeof l.name === 'string' && l.name.length <= 80 && Number.isFinite(l.budget) && Array.isArray(l.pos) && l.pos.length === 24 && l.pos.every(point)
  && Array.isArray(l.lines) && l.lines.length === 3 && l.lines.every(x => Array.isArray(x) && x.length <= 24 && x.every(s => Number.isInteger(s) && s >= 0 && s < 24))
  && Array.isArray(l.rivers) && l.rivers.length <= 50 && l.rivers.every(r => Array.isArray(r) && r.length <= 500 && r.every(point));
const saved = store.get('mw-layouts');
app.layouts = Array.isArray(saved) ? saved.filter(valid) : [];
app.layouts.forEach(l => l.id ||= uid());
let owner = store.get('mw-owner'); // identifies this device, so it can delete its own layouts
if (typeof owner !== 'string') store.set('mw-owner', owner = uid());
document.body.classList.toggle('dark', !!store.get('mw-dark'));

const note = text => { $('sync').textContent = text; };
// Upload anything not yet online, then show the shared list from the server.
async function sync() {
  if (!cloud.enabled) return note('Online saving is not set up: layouts stay on this device.');
  try {
    for (const l of app.layouts.filter(x => !x.synced)) { await cloud.save(owner, l); l.synced = true; }
    const online = (await cloud.load()).filter(valid);
    app.layouts = [...online, ...app.layouts.filter(x => !x.synced)];
    store.set('mw-layouts', app.layouts);
    $('left').replaceChildren(); $('right').replaceChildren(); listLayouts();
    note('Saved layouts are online.');
  } catch { note('Could not reach online storage. Layouts are kept on this device and will upload later.'); }
}

const city = await fetch('data/city-data.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(d => {
  if (!d?.locations?.length || !d.locations.every(l => l.name && Number.isFinite(l.position?.latitude) && Number.isFinite(l.position?.longitude) && l.population?.value > 0 && Array.isArray(l.barriers))) throw new Error('Invalid data');
  return d;
}).catch(e => { $('status').textContent = 'Could not load data/city-data.json. Run through a local server or GitHub Pages.'; throw e; });
const home = city.locations.map(l => toKm(l.position.latitude, l.position.longitude));
const state = app.state = {
  names: city.locations.map(l => l.name), pop: city.locations.map(l => l.population.value),
  popNote: city.locations.map(l => `${l.population.is_estimate ? 'est.' : 'census'} ${l.population.year ?? '(year not stated)'}`), home, pos: home.slice(), barriers: buildBarriers(city), rivers: [], budget: 80, lines: [[], [], []], rail: buildRail(city.railway)
};

// Data sources panel: everything shown here is read from city-data.json.
function showSources() {
  const box = $('sourceList'), info = city.metadata || {};
  const add = (tag, text, parent = box) => { const el = document.createElement(tag); el.textContent = text; parent.append(el); return el; };
  const list = (title, rows) => { if (!rows.length) return; add('h3', title); const ul = add('ul', ''); rows.forEach(r => add('li', r, ul)); };
  list('Dataset', [info.title, info.region, info.as_of_date && `As of ${info.as_of_date}`, info.coordinate_system && `Coordinates: ${info.coordinate_system}`].filter(Boolean));
  list('Census 2011 totals', Object.entries(info.municipal_census_2011_anchors || {}).map(([k, v]) => `${k}: ${v.population?.toLocaleString('en-IN')} people, ${v.area_km2} km²`));
  // text with any web addresses turned into links
  const rich = (el, text) => String(text).split(/(https?:\/\/[^\s),]+(?:,-[^\s),]+)*)/).forEach((part, i) => {
    if (!(i % 2)) return el.append(part);
    const a = add('a', 'link', el); a.href = part; a.target = '_blank'; a.rel = 'noopener';
  });
  add('h3', `Neighbourhoods (${city.locations.length})`);
  city.locations.forEach(({ name, position: at, population: p, sources = {}, barriers = [] }) => {
    const item = add('details', '');
    add('summary', `${name}: ${p.value.toLocaleString('en-IN')} (${p.is_estimate ? 'estimate' : 'census'}${p.year ? ' ' + p.year : ''})`, item);
    const ul = add('ul', '', item);
    const row = text => rich(add('li', '', ul), text);
    row(`Position: ${at.latitude}, ${at.longitude}`);
    for (const [key, value] of Object.entries(sources)) row(`Source of ${key}: ${value}`);
    barriers.forEach(b => row(`Barrier (${b.type.replace('_', ' ')}): ${b.name}`));
    if (p.notes) row(`Note: ${p.notes}`);
  });
  const barriers = [...city.locations.flatMap(l => l.barriers), ...(city.barriers || [])];
  list('Barriers', [...new Set(barriers.map(b => `${b.type.replace('_', ' ')}: ${b.name}`))].sort());
  if (city.railway) {
    const rw = city.railway;
    add('h3', 'Local train stations');
    const ul = add('ul', '');
    const row = text => rich(add('li', '', ul), text);
    rw.stations.forEach(s => row(`${s.code} (${s.name}): ${s.lat}, ${s.lng}. Source: ${s.source_url} (accessed ${s.accessed})`));
    rw.segments.forEach(s => row(`${s.from} to ${s.to}: ${s.minutes} min. Source: ${s.source_url}`));
    row(`Train gap: ${rw.headway_minutes.peak} min peak, ${rw.headway_minutes.off_peak} min off-peak. Source: ${rw.headway_minutes.source_url}`);
    row(`Timings compared with: ${rw.checked_against}`);
  }
  if (info.note) list('Note from the dataset', [info.note]);
}
showSources();
app.redraw = () => draw($('map'), app.preview ? { ...state, lines: app.preview.lines } : state, app.view,
  { route: app.tab === 'route' && !app.preview ? app.route : null, prev: app.preview?.prev, t: app.preview?.t, pulse: app.pulse });
// The chosen route blinks slowly (2 s cycle); it stays solid if the device asks for reduced motion.
const still = matchMedia('(prefers-reduced-motion: reduce)');
let lastBlink = 0;
requestAnimationFrame(function blink(now) {
  requestAnimationFrame(blink);
  if (app.tab !== 'route' || still.matches || now - lastBlink < 60) return;
  lastBlink = now; app.pulse = 0.6 + 0.4 * Math.cos(now * Math.PI / 1000); app.redraw();
});
// Replays the designer's steps one after another, growing each new link.
function replay(steps, finish) {
  let prev = [[], [], []], lines = null, start = 0;
  requestAnimationFrame(function frame(now) {
    if (!lines || now - start >= 130) {
      if (lines) prev = lines;
      if (!steps.queue.length) {
        if (steps.done) { app.preview = null; return finish(); }
        lines = null; return requestAnimationFrame(frame);
      }
      lines = steps.queue.shift(); start = now;
    }
    app.preview = { lines, prev, t: Math.min(1, (now - start) / 110) };
    app.redraw(); requestAnimationFrame(frame);
  });
}
app.snapshot = () => { app.before = app.m; };
let queued = 0;
app.changed = () => { queued ||= requestAnimationFrame(update); }; // at most once per frame
app.blocked = p => state.barriers.some(b => b.type === 'protected_area' && inside(p, b.points));
function update() {
  queued = 0;
  const t0 = performance.now();
  const m = evaluate(state);
  app.m = m;
  const signed = (x, digits) => `${x >= 0 ? '+' : ''}${x.toFixed(digits)}`;
  if (app.before) {
    const e = effect(app.before, m);
    $('delta').textContent = `Last change: average time ${signed(m.time - app.before.time, 2)} min, track ${signed(m.used - app.before.used, 1)} km. `
      + (e.changed ? `${e.changed} of ${e.total} journeys changed, by ${signed(e.delta, 2)} min on average.`
        : 'No journey time changed: no fastest trip is affected (check the station is on a line that people use).');
  } else $('delta').textContent = '';
  $('time').textContent = m.time.toFixed(2) + ' min';
  $('changes').textContent = m.changes.toFixed(2);
  $('used').textContent = `${m.used.toFixed(1)} / ${state.budget} km`;
  $('lineKm').textContent = m.lineKm.map((k, i) => `Line ${i + 1}: ${k.toFixed(1)} km`).join(' · ');
  $('used').classList.toggle('bad', m.used > state.budget);
  $('share').textContent = Math.round(m.share * 100) + '%';
  $('unserved').textContent = m.unserved.length;
  $('unservedNames').textContent = (m.unserved.map(i => state.names[i]).join(', ') || 'None') + ` (about ${Math.round(m.unservedPop / 1000)}k of ${Math.round(m.total / 1000)}k people)`;
  $('score').textContent = m.score.toFixed(1);
  showRoute();
  app.redraw();
  const v = versusTrain(state, m.trips);
  const ms = performance.now() - t0;
  $('trainTime').textContent = v.time.toFixed(2) + ' min';
  $('metroWins').textContent = Math.round(v.metroFaster * 100) + '%';
  $('status').textContent = (m.used > state.budget ? 'Over budget. ' : '') + `Recalculated and redrawn in ${ms.toFixed(1)} ms`;
};
// Route tab: compare local train and metro; the map shows the one picked (the fastest by default).
let picked = null;
function showRoute() {
  const from = +$('from').value, to = +$('to').value, o = options(state, from, to), rail = state.rail;
  const keys = ['train', 'metro'], names = { train: 'Local train', metro: 'Metro' };
  const best = keys.reduce((a, b) => o[b].time < o[a].time ? b : a, 'metro');
  const show = picked && o[picked].time < Infinity ? picked : best;
  app.route = o[show].time < Infinity ? { from, to, path: o[show].path } : null;
  keys.forEach(k => {
    const button = $('opt-' + k), t = o[k].time;
    button.textContent = `${names[k]}: ${t < Infinity ? Math.round(t) + ' min' : 'not available'}${k === best && from !== to ? ' (fastest)' : ''}`;
    button.disabled = !(t < Infinity);
    button.setAttribute('aria-pressed', k === show);
  });
  const { train, metro } = o, place = n => state.names[n.s], min = x => Math.round(x);
  let text = 'Design or draw a metro line, or choose another pair.';
  if (from === to) text = 'Pick two different places.';
  else if (show === 'train') text = `${min(train.first.min)} min ${train.first.by} to ${rail.codes[train.i]}, ${train.wait.toFixed(1)} min wait, ${min(train.ride)} min on the train to ${rail.codes[train.j]}, then ${min(train.last.min)} min ${train.last.by}.`;
  else if (show === 'metro') {
    const changes = metro.path.flatMap((n, i) => i && n.l !== metro.path[i - 1].l ? [`change to Line ${n.l + 1} at ${place(n)}`] : []);
    text = `${metro.changes} change(s). Board Line ${metro.path[0].l + 1} at ${place(metro.path[0])}; ${changes.concat('leave at ' + place(metro.path.at(-1))).join('; ')}.`;
  }
  $('route').textContent = text;
}
for (const k of ['train', 'metro']) $('opt-' + k).onclick = () => { picked = k; showRoute(); app.redraw(); };

app.toggle = s => {
  const line = state.lines[+$('line').value], i = line.indexOf(s);
  i < 0 ? line.push(s) : line.splice(i, 1);
  if (app.kind === 'auto') app.kind = 'auto, edited';
  app.changed();
};

for (const id of ['from', 'to']) {
  state.names.forEach((n, i) => $(id).add(new Option(n, i)));
  $(id).onchange = () => { picked = null; app.changed(); };
}
$('from').value = state.names.indexOf('Arnala');
$('to').value = state.names.indexOf('Mira Road E');

const HELP = { move: 'Drag a station dot. The lines, routes and numbers follow it.', draw: 'Tap stations in order; tap again to remove. Drag a station to move it.', river: 'Drag across the map. Tracks go round the river or need a bridge.' };
function setMode(mode) {
  app.mode = mode; $('modeHelp').textContent = HELP[mode];
  document.querySelectorAll('[data-mode]').forEach(x => x.setAttribute('aria-pressed', x.dataset.mode === mode));
}
function setTab(tab) {
  app.tab = tab;
  document.querySelectorAll('[data-tab]').forEach(x => x.setAttribute('aria-pressed', x.dataset.tab === tab));
  document.querySelectorAll('[data-panel]').forEach(x => x.hidden = x.dataset.panel !== tab);
  $('mapView').hidden = tab === 'compare'; $('compareView').hidden = tab !== 'compare';
  document.querySelector('.mapbox').classList.toggle('comparing', tab === 'compare');
  $('theme').setAttribute('aria-checked', document.body.classList.contains('dark'));
  if (tab !== 'design') setMode('move');
  tab === 'compare' ? compare() : app.redraw();
}
document.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => setMode(b.dataset.mode));
document.querySelectorAll('[data-tab], [data-go]').forEach(b => b.onclick = () => setTab(b.dataset.tab || b.dataset.go));
$('drawOwn').onclick = () => { setTab('design'); setMode('draw'); };
$('budget').oninput = e => { app.snapshot(); state.budget = +e.target.value; $('budgetValue').textContent = state.budget; app.changed(); };
// The designer runs only when this button is pressed.
$('design').onclick = () => {
  if (app.kind !== 'auto' && state.lines.some(l => l.length) && !confirm('Replace your lines with a new design?')) return;
  $('design').disabled = true; $('design').textContent = 'Designing…';
  const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  const sent = JSON.stringify([state.pos, state.rivers, state.budget, state.lines]);
  const steps = { queue: [], done: false };
  let playing = false;
  const done = text => { worker.terminate(); app.preview = null; steps.queue = []; steps.done = true; app.redraw(); $('design').disabled = false; $('design').textContent = 'Auto-design 3 lines'; if (text) $('status').textContent = text; };
  worker.onerror = () => done('The designer could not run in this browser.');
  worker.onmessage = ({ data }) => {
    if (data.text) { $('status').textContent = data.text + '…'; return; }
    if (data.error) return done(data.error);
    if (data.step) {
      steps.queue.push(data.step);
      if (!playing) { playing = true; replay(steps, finish); }
      return;
    }
    result = data.lines; steps.done = true;
    if (!playing) finish();
  };
  let result;
  const finish = () => {
    if (!result) return; // failed: already reported
    if (sent !== JSON.stringify([state.pos, state.rivers, state.budget, state.lines])) return done('You edited the map while designing, so the result was discarded.');
    done(); app.snapshot(); state.lines = result; app.kind = 'auto'; setTab('design'); app.changed();
  };
  worker.postMessage(state);
};
$('clear').onclick = () => { app.snapshot(); state.lines = [[], [], []]; app.kind = 'hand'; app.changed(); };
$('undoRiver').onclick = () => { app.snapshot(); state.rivers.pop(); app.changed(); };
$('reset').onclick = () => { app.snapshot(); state.pos = state.home.slice(); app.changed(); };
$('zoomIn').onclick = () => app.zoom(1.25);
$('zoomOut').onclick = () => app.zoom(0.8);
$('fit').onclick = () => { app.view = fit($('map'), state.pos); app.redraw(); };
$('theme').onclick = () => {
  const dark = document.body.classList.toggle('dark');
  store.set('mw-dark', dark); $('theme').setAttribute('aria-checked', dark); app.redraw(); compare();
};

// Saved layouts keep their own lines, stations, rivers and budget.
function listLayouts() {
  for (const id of ['left', 'right']) {
    const old = $(id).value;
    $(id).replaceChildren(...app.layouts.map((l, i) => new Option(l.name, i)));
    $(id).value = old && old < app.layouts.length ? old : Math.max(0, app.layouts.length - (id === 'left' ? 2 : 1));
  }
  compare();
}
function compare() {
  if (!app.layouts.length) {
    ['leftMap', 'rightMap'].forEach(id => $(id).getContext('2d').clearRect(0, 0, $(id).width, $(id).height)); $('table').innerHTML = '<tr><td>Save a layout from the Metrics tab first.</td></tr>'; return; }
  const rows = [['Average travel time (min)', m => m.time.toFixed(1), m => m.time], ['Average train changes', m => m.changes.toFixed(2), m => m.changes],
    ['Track used / budget (km)', (m, l) => `${m.used.toFixed(1)} / ${l.budget}`], ['Areas not covered', m => m.unserved.length, m => m.unserved.length],
    ['Overall score (lower is better)', m => m.score.toFixed(1), m => m.score]];
  const two = ['left', 'right'].map(id => {
    const l = app.layouts[+$(id).value], s = { ...state, ...l };
    draw($(id + 'Map'), s, fit($(id + 'Map'), s.pos), { small: true });
    return { l, m: evaluate(s) };
  });
  if (two[0].l === two[1].l && app.layouts.length < 2) { $('table').innerHTML = '<tr><td>Save a second layout to compare.</td></tr>'; return; }
  $('table').innerHTML = rows.map(([label, show, key]) => `<tr><th>${label}</th>${two.map((x, i) =>
    `<td class="${label.startsWith("Track") && x.m.used > x.l.budget ? "bad" : key && key(x.m) < key(two[1 - i].m) - 0.005 ? 'win' : ''}">${show(x.m, x.l)}${label.startsWith('Track') && x.m.used > x.l.budget ? ' (over budget)' : ''}</td>`).join('')}</tr>`).join('');
}
$('save').onclick = () => {
  if (!state.lines.some(l => l.length > 1)) { $('status').textContent = 'Draw or design a line before saving.'; return; }
  $('status').textContent = 'Layout saved. Open Compare to see it.';
  const copy = structuredClone({ lines: state.lines, pos: state.pos, rivers: state.rivers, budget: state.budget });
  app.layouts.push({ ...copy, id: uid(), name: `${app.kind}, ${state.budget} km, ${new Date().toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' })}` });
  if (!store.set('mw-layouts', app.layouts)) $('status').textContent = 'Storage unavailable: layout kept for this visit only.'; $('left').replaceChildren(); $('right').replaceChildren(); listLayouts(); sync();
};
$('forget').onclick = async () => {
  if (!confirm('Delete your saved layouts? This cannot be undone.')) return;
  if (cloud.enabled) {
    try { await cloud.removeMine(owner); } catch { return note('Could not delete while offline. Try again.'); }
  }
  app.layouts = []; store.set('mw-layouts', []); listLayouts(); sync();
};
$('left').onchange = $('right').onchange = compare;

LINE_COLORS.forEach((c, i) => document.documentElement.style.setProperty('--line' + (i + 1), c));
control($('map'), app);
app.view = fit($('map'), state.pos);
app.changed();
listLayouts();
setMode('move');
setTab('map');
sync();
addEventListener('online', sync);
addEventListener('resize', () => { app.redraw(); if (app.tab === 'compare') compare(); });

// Refit the map when its width changes (rotation, window resize).
let mapWidth = $('map').clientWidth;
new ResizeObserver(() => {
  const w = $('map').clientWidth;
  if (w && w !== mapWidth) { mapWidth = w; app.view = fit($('map'), state.pos); }
  if (w) app.redraw();
}).observe($('map'));
if (matchMedia('(max-width: 900px)').matches) document.querySelector('.legend').open = false;
document.body.dataset.ready = '1'; // lets the loading screen close
