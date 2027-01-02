// Canvas rendering plus pointer input: drag stations, draw lines and rivers, pan and zoom.
import { RULES, dist, cost, track } from './graph.js';
export const LINE_COLORS = ['#F97316', '#60A5FA', '#4ADE80'];

let links, linksFor; // schematic local roads, worked out once
function localRoads(state) {
  if (linksFor === state.home) return links;
  linksFor = state.home;
  return links = state.home.flatMap(a => state.home.filter(b => b !== a).sort((p, q) => dist(a, p) - dist(a, q)).slice(0, 2)
    .filter(b => !state.barriers.some(x => ['river', 'creek', 'coast'].includes(x.type) && cost(a, b, [x], []) > dist(a, b))).map(b => [a, b]));
}

export function draw(canvas, state, view, opts = {}) {
  const dpr = devicePixelRatio || 1, w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w) return;
  if (canvas.width !== Math.round(w * dpr)) canvas.width = Math.round(w * dpr);
  if (canvas.height !== Math.round(h * dpr)) canvas.height = Math.round(h * dpr);
  const g = canvas.getContext('2d'), css = getComputedStyle(document.body);
  const color = n => css.getPropertyValue(n).trim();
  const small = opts.small, size = small ? 0.6 : 1;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  g.lineCap = g.lineJoin = 'round';
  const kx = view.k * view.sx;
  const P = p => [p[0] * kx + view.x, p[1] * view.k + view.y];
  const trace = (pts, smooth) => {
    const q = pts.map(P);
    g.beginPath(); g.moveTo(...q[0]);
    for (let i = 1; i < q.length; i++) {
      if (smooth && i < q.length - 1) g.quadraticCurveTo(...q[i], (q[i][0] + q[i + 1][0]) / 2, (q[i][1] + q[i + 1][1]) / 2);
      else g.lineTo(...q[i]);
    }
  };
  const stroke = (pts, c, width, dash = [], smooth) => {
    trace(pts, smooth); g.strokeStyle = c; g.lineWidth = width * size; g.setLineDash(dash); g.stroke(); g.setLineDash([]);
  };
  const label = (text, p, c) => {
    if (small) return;
    g.font = 'italic 600 12px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = c; g.fillText(text, ...P(p));
  };
  const find = type => state.barriers.filter(b => b.type === type);
  const [coast] = find('coast'), first = coast?.points[0], last = coast?.points.at(-1);

  // map context, all from real coordinates or the dataset: lat/lng grid and population circles
  const W = 13 * size, waters = [...find('river'), ...find('creek')];
  const coastX = y => { // where the coastline sits at this north-south position
    const p = coast.points, i = p.findIndex((q, n) => n && (p[n - 1][1] - y) * (q[1] - y) <= 0);
    if (i < 0) return (Math.abs(y - first[1]) < Math.abs(y - last[1]) ? first : last)[0];
    return p[i - 1][0] + (p[i][0] - p[i - 1][0]) * (y - p[i - 1][1]) / ((p[i][1] - p[i - 1][1]) || 1);
  };
  // rivers are drawn all the way into the sea (display only: the barrier data is unchanged)
  const flows = waters.filter(r => r.points.length).map(r => {
    if (!coast) return { ...r, line: r.points };
    const y = r.points[0][1], x = coastX(y);
    return { ...r, mouth: [x, y], line: [[x - 0.5, y], [x + 1.5, y], ...r.points.filter(p => p[0] > x + 2)] };
  });
  // A drawn river that starts or ends in the sea, or at the beach, gets an estuary there.
  const mouths = [];
  state.rivers.filter(r => r.length > 1).forEach(r => {
    let line = r.slice();
    for (let end = 0; end < 2; end++, line.reverse()) {
      if (!coast || line[0][0] > coastX(line[0][1]) + 0.8) continue; // this end is inland
      const i = line.findIndex(p => p[0] > coastX(p[1]) + 0.3); // first point clearly on land
      if (i < 0) continue; // drawn entirely in the sea
      const mouth = [coastX(line[i][1]), line[i][1]];
      if (i > 0) { // where the river actually meets the coast
        const a = line[i - 1], b = line[i], da = a[0] - coastX(a[1]), db = b[0] - coastX(b[1]), t = Math.max(0, Math.min(1, -da / (db - da)));
        mouth[1] = a[1] + (b[1] - a[1]) * t; mouth[0] = coastX(mouth[1]);
      }
      line = [mouth, ...line.slice(i)];
      mouths.push({ at: mouth, to: line[1] });
    }
    flows.push({ type: 'user', points: r, line });
  });
  flows.forEach(r => { if (r.mouth) mouths.push({ at: r.mouth, to: [r.mouth[0] + 1.5, r.mouth[1]] }); });
  const funnel = ({ at, to }) => { // estuary that widens into the sea, pointing along the river
    const [x, y] = P(at), [tx, ty] = P(to), h = W / 2, L = 46 * size, f = 16 * size;
    g.save(); g.translate(x, y); g.rotate(Math.atan2(ty - y, tx - x));
    g.beginPath(); g.moveTo(L, -h); g.quadraticCurveTo(8, -h, -4, -h - f);
    g.lineTo(-4, h + f); g.quadraticCurveTo(8, h, L, h);
    g.restore();
  };
  // all shore outlines first, then all water on top, so the joins disappear
  if (coast) stroke(coast.points, color('--shore'), 4);
  flows.forEach(r => stroke(r.line, color('--shore'), 17, [], true));
  mouths.forEach(m => { funnel(m); g.strokeStyle = color('--shore'); g.lineWidth = 4 * size; g.stroke(); });
  g.fillStyle = color('--water');
  if (coast) { trace([[-60, -30], [first[0], -30], ...coast.points, [last[0], 60], [-60, 60]]); g.fill(); }
  mouths.forEach(m => { funnel(m); g.fill(); });
  flows.forEach(r => stroke(r.line, color('--water'), 13, [], true));

  g.lineWidth = 1; g.strokeStyle = color('--grid'); g.fillStyle = color('--muted'); g.font = '10px system-ui, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  for (let lng = 72.65; lng <= 73.051; lng += 0.05) { const [x] = P([(lng - 72.73) * 104.8, 0]); g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); if (!small) g.fillText(lng.toFixed(2) + '° E', x + 4, 11); }
  for (let lat = 19.15; lat <= 19.601; lat += 0.05) { const [, y] = P([0, (19.5 - lat) * 111]); g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); if (!small) g.fillText(lat.toFixed(2) + '° N', 4, y - 4); }
  state.home.forEach((p, i) => { // circle area follows population
    g.beginPath(); g.arc(...P(p), Math.sqrt(state.pop[i] / 434000) * 2 * view.k, 0, 7); g.fillStyle = color('--halo'); g.fill();
  });
  find('protected_area').forEach(f => {
    if (f.points.length < 3) return;
    const q = f.points.slice(0, -1), mid = (a, b) => P([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
    const shape = () => { g.beginPath(); g.moveTo(...mid(q.at(-1), q[0])); q.forEach((p, i) => g.quadraticCurveTo(...P(p), ...mid(p, q[(i + 1) % q.length]))); g.closePath(); };
    shape(); g.fillStyle = color('--forest'); g.fill();
    g.save(); g.clip(); // tree symbols
    const xs = q.map(p => p[0]), ys = q.map(p => p[1]);
    g.fillStyle = color('--tree');
    for (let row = 0, y = Math.min(...ys); y < Math.max(...ys); y += 1.1, row++)
      for (let x = Math.min(...xs) + (row % 2) * 0.6; x < Math.max(...xs); x += 1.2) {
        const [a, b] = P([x, y]), r = 0.28 * view.k;
        g.beginPath(); g.moveTo(a, b - r); g.lineTo(a + r * 0.75, b + r * 0.55); g.lineTo(a - r * 0.75, b + r * 0.55); g.fill();
      }
    g.restore();
    shape(); g.strokeStyle = color('--forestedge'); g.lineWidth = 2 * size; g.stroke();
  });
  localRoads(state).forEach(l => stroke(l, color('--street'), 2));
  find('highway').forEach(r => { stroke(r.points, color('--roadedge'), 7, [], true); stroke(r.points, color('--road'), 4, [], true); label('NH-48', [(r.points[2] || r.points[0])[0] + 1.3, (r.points[2] || r.points[0])[1]], color('--roadedge')); });
  find('railway').forEach(r => { stroke(r.points, color('--rail'), 5, [], true); stroke(r.points, color('--map'), 2.5, [8, 8], true); });
  // crossing order: water again, above the roads
  flows.forEach(r => {
    stroke(r.line, color('--water'), 13, [], true);
    if (r.name) label(r.name, [(r.points[2] || r.points[0])[0], (r.points[2] || r.points[0])[1] + (r.type === 'river' ? 0.9 : 1.2)], color('--watertext'));
  });
  find('protected_area').forEach(f => {
    if (small || w < 600 || f.points.length < 3) return;
    const n = f.points.length - 1, [x, y] = P([0, 1].map(i => f.points.slice(1).reduce((s, p) => s + p[i], 0) / n));
    g.font = '600 12px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 4; g.strokeStyle = color('--card'); g.fillStyle = color('--foresttext');
    (f.name === 'Sanjay' ? ['Sanjay Gandhi', 'National Park'] : ['Tungareshwar', 'Wildlife Sanctuary']).forEach((t, i) => { g.strokeText(t, x, y + i * 15); g.fillText(t, x, y + i * 15); });
  });
  if (!small && w >= 600) { // town names beside their neighbourhoods
    g.font = '600 12px system-ui, sans-serif'; g.textAlign = 'right'; g.textBaseline = 'middle'; g.fillStyle = color('--muted');
    for (const [town, match] of [['VIRAR', /^Virar/], ['NALASOPARA', /^Nalasopara/], ['VASAI', /^Vasai/], ['NAIGAON', /^Naigaon/], ['BHAYANDAR', /^Bhayandar/], ['MIRA ROAD', /^Mira/]]) {
      const own = state.home.filter((_, i) => match.test(state.names[i]));
      if (!own.length) continue;
      const y = own.reduce((a, p) => a + p[1], 0) / own.length; // left of every neighbourhood at this height
      g.fillText(town, P([Math.min(...state.home.filter(p => Math.abs(p[1] - y) < 2.5).map(p => p[0]), ...own.map(p => p[0])), 0])[0] - 55, P([0, y])[1]);
    }
  }

  const spans = []; // bridge positions on screen
  // metro lines follow their real track, including detours and bridges
  const rides = (a, b) => track(state.pos[a], state.pos[b], state.barriers, state.rivers);
  state.lines.forEach((line, l) => line.forEach((s, i) => {
    if (!i) return;
    const t = rides(line[i - 1], s), off = (l - 1) * 3 * size;
    const fresh = opts.prev && !opts.prev[l].some((x, n, a) => n && ((x === s && a[n - 1] === line[i - 1]) || (x === line[i - 1] && a[n - 1] === s)));
    if (fresh && opts.t < 1) { // newly chosen link: draw it part of the way
      const [a, b] = [state.pos[line[i - 1]], state.pos[s]];
      stroke([a, [a[0] + (b[0] - a[0]) * opts.t, a[1] + (b[1] - a[1]) * opts.t]], LINE_COLORS[l], 6); return;
    }
    g.save(); g.translate(off, off);
    stroke(t.pts, LINE_COLORS[l], 5);
    t.bridges.forEach(([x, y]) => {
      const gap = ([a, b]) => { const dx = b[0] - a[0], dy = b[1] - a[1], u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(a[0] + u * dx - x, a[1] + u * dy - y); };
      const [a, b] = t.pts.slice(1).map((p, n) => [t.pts[n], p]).sort((m, n) => gap(m) - gap(n))[0];
      spans.push([P([x, y])[0] + off, P([x, y])[1] + off, Math.atan2(b[1] - a[1], (b[0] - a[0]) * view.sx)]);
    });
    g.restore();
  }));

  // selected trip: walk or feeder legs (dotted) and the train ride (dashed)
  if (opts.route) {
    const { from, to, path } = opts.route, A = state.home[from], B = state.home[to];
    if (!path.length) stroke([A, B], color('--route'), 4, [3, 8]);
    else {
      const spot = n => n.rail ? state.rail.pos[n.s] : state.pos[n.s];
      const ride = path.flatMap((n, i) => i && n.l === path[i - 1].l && !n.rail ? rides(path[i - 1].s, n.s).pts : [spot(n)]);
      stroke(ride, color('--route'), 11);
      g.globalAlpha = opts.pulse ?? 1; stroke(ride, color('--blink'), 7); g.globalAlpha = 1;
      stroke([A, spot(path[0])], color('--route'), 3, [2, 6]);
      stroke([spot(path.at(-1)), B], color('--route'), 3, [2, 6]);
    }
    [[A, 'A'], [B, 'B']].forEach(([p, t]) => { const [x, y] = P(p); g.fillStyle = color('--route'); g.beginPath(); g.arc(x + 13, y + 11, 9, 0, 7); g.fill(); g.fillStyle = color('--card'); g.font = '700 11px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x + 13, y + 11); });
  }

  // bridge symbol: a deck carrying the line, with flared parapets
  spans.forEach(([x, y, angle]) => {
    g.save(); g.translate(x, y); g.rotate(angle); g.scale(size, size);
    g.strokeStyle = color('--ink'); g.lineWidth = 1.5;
    for (const d of [-1, 1]) { g.beginPath(); g.moveTo(-6, d * 6); g.lineTo(-4, d * 4); g.lineTo(4, d * 4); g.lineTo(6, d * 6); g.stroke(); }
    g.restore();
  });
  if (!small) { // scale bar and north arrow
    const km = [0.5, 1, 2, 5, 10, 20].find(d => d * kx >= 60) || 20, len = km * kx, x = w - 20 - len, y = h - 20;
    g.strokeStyle = g.fillStyle = color('--ink'); g.lineWidth = 2; g.font = '600 12px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.beginPath(); g.moveTo(x, y - 5); g.lineTo(x, y); g.lineTo(x + len, y); g.lineTo(x + len, y - 5); g.stroke(); g.fillText(km + ' km east–west', x + len / 2, y - 7);
    g.beginPath(); g.moveTo(w - 33, 176); g.lineTo(w - 26, 196); g.lineTo(w - 33, 191); g.lineTo(w - 40, 196); g.fill(); g.fillText('N', w - 33, 172);
  }

  const rail = state.rail, railBoxes = [];
  if (rail) { // local train stations: fixed squares with their indicator codes
    rail.pos.forEach((p, i) => {
      const [x, y] = P(p), r = 5 * size;
      g.fillStyle = color('--ink'); g.fillRect(x - r, y - r, 2 * r, 2 * r);
      g.strokeStyle = color('--card'); g.lineWidth = 1.5; g.strokeRect(x - r, y - r, 2 * r, 2 * r);
      if (small) return;
      g.font = '800 10px system-ui, sans-serif';
      const tw = g.measureText(rail.codes[i]).width + 8;
      // put the code on the first side that does not cover a neighbourhood dot or another code
      const sides = [[x - r - 3 - tw, y - 8], [x + r + 3, y - 8], [x - tw / 2, y - 27], [x - tw / 2, y + 11], [x - r - 25 - tw, y - 8], [x + r + 25, y - 8]];
      const clear = ([l, t]) => !state.pos.some(q => { const [a, b] = P(q); return a > l - 8 && a < l + tw + 8 && b > t - 8 && b < t + 24; }) && !railBoxes.some(o => l < o[0] + o[2] && o[0] < l + tw && t < o[1] + o[3] && o[1] < t + 16);
      const [bx, by] = sides.find(clear) || sides[0];
      g.fillStyle = color('--ink'); g.fillRect(bx, by, tw, 16);
      g.fillStyle = color('--card'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(rail.codes[i], bx + tw / 2, by + 8);
      railBoxes.push([bx, by, tw, 16]);
    });
  }

  const onLine = new Set(state.lines.flat()), boxes = [];
  boxes.push(...railBoxes);
  // Access trip for a moved station: population centre to station, same formula as the metrics.
  state.pos.forEach((p, i) => {
    const home = state.home[i];
    if (dist(home, p) < 0.05) return;
    const t = track(home, p, state.barriers, state.rivers);
    if (!t.pts.length) return;
    const walk = t.km / RULES.walkKmh * 60, feeder = t.km / RULES.feederKmh * 60 + 5;
    const min = Math.min(walk, feeder) + RULES.roadBridgeMin * (t.slow || 0), pts = t.pts.map(q => P(q));
    g.save(); g.setLineDash([5, 4]); g.lineWidth = 2; g.strokeStyle = color('--ink');
    g.beginPath(); pts.forEach(([x, y], k) => k ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); g.setLineDash([]);
    const [x, y] = pts[0], text = `${walk <= feeder ? 'walk' : 'feeder'} ${Math.round(min)} min`;
    g.beginPath(); g.arc(x, y, 3, 0, 7); g.fillStyle = color('--ink'); g.fill();
    g.font = '600 11px system-ui, sans-serif'; g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = color('--card');
    g.strokeText(text, x, y + 16); g.fillText(text, x, y + 16); g.restore(); // label sits by the population point
  });
  state.pos.forEach((p, i) => {
    if (dist(p, state.home[i]) > 0.1) stroke([state.home[i], p], color('--muted'), 2, [3, 4]);
    const [x, y] = P(p);
    g.beginPath(); g.arc(x, y, 6 * size, 0, 7);
    g.fillStyle = onLine.has(i) ? color('--card') : color('--lonely'); g.fill();
    g.strokeStyle = color('--ink'); g.lineWidth = 1.5; g.stroke();
    if (small) return;
    // label above the dot: name, then population; move it if it would overlap
    g.font = '600 11px system-ui, sans-serif';
    const name = state.names[i], pop = Math.round(state.pop[i] / 1000) + 'k ' + state.popNote[i];
    const bw = g.measureText(name).width + 4;
    const spots = [[0, -33], [0, 9], [bw / 2 + 9, -13], [-bw / 2 - 9, -13], [0, -59], [0, 35]];
    const box = ([dx, dy]) => [x + dx - bw / 2, y + dy, bw, 25];
    const free = b => !boxes.some(o => b[0] < o[0] + o[2] && o[0] < b[0] + b[2] && b[1] < o[1] + o[3] && o[1] < b[1] + b[3]);
    const spot = spots.find(s => free(box(s)));
    if (!spot && w < 600) return; // narrow screens: zoom in to see more names
    const b = box(spot || spots[0]);
    boxes.push(b);
    g.textAlign = 'center'; g.textBaseline = 'top';
    g.lineWidth = 3; g.strokeStyle = color('--map'); g.fillStyle = color('--ink');
    g.strokeText(name, b[0] + bw / 2, b[1]); g.fillText(name, b[0] + bw / 2, b[1]);
    g.font = '11px system-ui, sans-serif'; g.fillStyle = color('--muted');
    if (w < 600) return;
    g.strokeText(pop, b[0] + bw / 2, b[1] + 12); g.fillText(pop, b[0] + bw / 2, b[1] + 12);
  });
}

export function fit(canvas, points) {
  const xs = points.map(p => p[0]), ys = points.map(p => p[1]), pad = 45;
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs) + 2.5,  Math.min(...ys) - 2.5, Math.max(...ys) + 1.5];
  const k = Math.min((canvas.clientWidth - 2 * pad) / (x1 - x0), (canvas.clientHeight - 2 * pad) / (y1 - y0));
  // widen only: fill spare side room, never more than 2.2 times
  const sx = Math.max(1, Math.min(2.2, (canvas.clientWidth - 2 * pad - 190) / ((x1 - x0) * k)));
  return { k, sx, x: canvas.clientWidth / 2 - k * sx * (x0 + x1) / 2, y: canvas.clientHeight / 2 - k * (y0 + y1) / 2 };
}

export function control(canvas, app) {
  let drag = null;
  let pinch = null; // two-finger gesture in progress
  let lastTap = null;
  const at = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const world = ([x, y]) => [(x - app.view.x) / (app.view.k * app.view.sx), (y - app.view.y) / app.view.k];
  canvas.onpointerdown = e => {
    if (!e.isPrimary || pinch) return;
    canvas.setPointerCapture(e.pointerId);
    app.snapshot();
    const screen = at(e), p = world(screen);
    const gaps = app.state.pos.map(q => Math.hypot((p[0] - q[0]) * app.view.sx, p[1] - q[1]) * app.view.k), near = Math.min(...gaps);
    const s = near < (e.pointerType === 'touch' ? 18 : 12) ? gaps.indexOf(near) : -1;
    if (app.mode === 'river') { drag = { river: [p] }; app.state.rivers.push(drag.river); if (app.state.rivers.length > 50) app.state.rivers.shift(); }
    else if (app.mode === 'draw' && s >= 0) drag = { tap: s, start: screen };
    else if (app.mode === 'move' && s >= 0) drag = { s, from: app.state.pos[s] };
    else drag = { pan: screen };
  };
  canvas.onpointermove = e => {
    if (!e.isPrimary || pinch || !drag) return;
    const screen = at(e), p = world(screen);
    if (drag.tap !== undefined) { // a tap that turns into a swipe pans the map
      if (dist(screen, drag.start) > 8) drag = { s: drag.tap, from: app.state.pos[drag.tap] }; // swiping a station moves it
      return;
    }
    if (drag.river) { if (dist(p, drag.river.at(-1)) > 0.3 && drag.river.length < 500) { drag.river.push(p); app.changed(); } }
    else if (drag.pan) { app.view.x += screen[0] - drag.pan[0]; app.view.y += screen[1] - drag.pan[1]; drag.pan = screen; app.redraw(); }
    else if (!app.blocked(p)) { app.state.pos[drag.s] = p; app.changed(); }
  };
  canvas.onpointerup = canvas.onpointercancel = e => {
    if (!e.isPrimary) return;
    if (drag?.tap !== undefined && e.type === 'pointerup') app.toggle(drag.tap);
    if (drag?.river && drag.river.length < 2) { app.state.rivers.pop(); app.changed(); }
    if (e.type === 'pointerup' && e.pointerType === 'touch' && !pinch && drag?.pan) {
      const now = performance.now(), pos = at(e);
      if (lastTap && now - lastTap.time < 300 && dist(pos, lastTap.pos) < 30) {
        app.zoom(1.5, pos);
        lastTap = null;
      } else {
        lastTap = { time: now, pos };
      }
    } else if (e.type === 'pointercancel') {
      lastTap = null;
    }
    drag = null;
  };
  app.zoom = (f, [x, y] = [canvas.clientWidth / 2, canvas.clientHeight / 2]) => {
    const v = app.view;
    f = Math.min(200, Math.max(3, v.k * f)) / v.k; // keep the zoom within useful limits
    app.view = { k: v.k * f, sx: v.sx, x: x - (x - v.x) * f, y: y - (y - v.y) * f };
    app.redraw();
  };
  // Pinch zoom uses touch events, which phone browsers report reliably for two fingers.
  const measure = ([a, b]) => { const p = at(a), q = at(b); return { gap: dist(p, q) || 1, mid: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2] }; };
  const touch = e => {
    e.preventDefault(); // stop the browser zooming or scrolling the page instead
    if (e.touches.length < 2) { pinch = null; return; }
    const now = measure(e.touches);
    if (!pinch) { // undo whatever the first finger started
      if (drag?.river) { app.state.rivers.pop(); app.changed(); }
      if (drag?.from) { app.state.pos[drag.s] = drag.from; app.changed(); }
      drag = null;
    } else {
      app.view.x += now.mid[0] - pinch.mid[0]; app.view.y += now.mid[1] - pinch.mid[1];
      app.zoom(now.gap / pinch.gap, now.mid);
    }
    pinch = now;
  };
  canvas.addEventListener('touchstart', touch, { passive: false });
  canvas.addEventListener('touchmove', touch, { passive: false });
  const lift = e => { if (e.touches.length < 2) pinch = null; };
  canvas.addEventListener('touchend', lift);
  canvas.addEventListener('touchcancel', lift);
  for (const type of ['gesturestart', 'gesturechange']) canvas.addEventListener(type, e => e.preventDefault()); // iPhone Safari
  canvas.onwheel = e => { e.preventDefault(); app.zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15, at(e)); };
}