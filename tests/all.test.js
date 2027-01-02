import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { toKm, dist, buildBarriers, track, dijkstra, inside } from '../js/graph.js';
import { evaluate, trip, weights, NESTED } from '../js/metrics.js';
import { design, connected } from '../js/designer.js';

const city = JSON.parse(readFileSync(new URL('../data/city-data.json', import.meta.url)));
const home = city.locations.map(l => toKm(l.position.latitude, l.position.longitude));
const state = { names: city.locations.map(l => l.name), pop: city.locations.map(l => l.population.value), home, pos: home, barriers: buildBarriers(city), rivers: [], budget: 80, lines: [[], [], []] };
const areas = state.barriers.filter(b => b.type === 'protected_area');
const toy = { names: ['a', 'b', 'c'], pop: [1, 1, 1], home: [[0, 0], [10, 0], [10, 10]], pos: [[0, 0], [10, 0], [10, 10]], barriers: [], rivers: [], lines: [[0, 1], [1, 2], []] };

test('24 entries, none inside a protected area', () => {
  assert.equal(home.length, 24);
  assert.deepEqual(state.names.filter((_, i) => areas.some(a => inside(home[i], a.points))), []);
});
test('nested populations are counted once', () => {
  const sum = a => a.reduce((x, y) => x + y, 0), child = sum(Object.keys(NESTED).filter(n => state.names.includes(n) && state.names.includes(NESTED[n])).map(n => state.pop[state.names.indexOf(n)]));
  assert.equal(sum(weights(state.names, state.pop)), sum(state.pop) - child);
});
test('Dijkstra takes the shorter way', () => {
  const e = (to, min) => ({ to, min, change: 0 });
  assert.deepEqual(dijkstra({ adj: [[e(1, 9), e(2, 1)], [], [e(1, 2)]] }, [0, Infinity, Infinity]).d, [0, 3, 1]);
});
test('transfer count and time', () => {
  const t = trip(toy, 0, 2);
  assert.equal(t.changes, 1);
  assert.ok(Math.abs(t.time - (4 + 2 * (10 / 33 * 60 + 0.5) + 6)) < 1e-9);
});
test('route goes round a protected square; km matches geometry', () => {
  const sq = { type: 'protected_area', points: [[4, -1], [6, -1], [6, 1], [4, 1], [4, -1]] };
  const t = track([0, 0], [10, 0], [sq], []);
  assert.ok(t.km > 10 && t.pts.length > 2);
  assert.equal(t.km, t.pts.reduce((s, p, i) => i ? s + dist(t.pts[i - 1], p) : 0, 0));
  assert.equal(track([0, 0], [5, 0], [sq], []).km, Infinity);
});
test('drawn river: bridge when long, detour when short', () => {
  assert.equal(track([0, 0], [10, 0], [], [[[5, -9], [5, 9]]]).bridges.length, 1);
  assert.equal(track([0, 0], [10, 0], [], [[[5, -9], [5, 0.5]]]).bridges.length, 0);
});
test('moving a station changes the metrics', () => {
  assert.notEqual(evaluate(toy).used, evaluate({ ...toy, pos: [[0, 1], [10, 0], [10, 10]] }).used);
});
for (const budget of [30, 80, 150]) test(`designer: 3 lines within ${budget} km`, () => {
  const s = { ...state, budget }, lines = design(s), m = evaluate({ ...s, lines });
  assert.equal(lines.length, 3);
  assert.ok(connected(lines));
  assert.ok(lines.every(l => l.length > 1));
  assert.ok(m.used <= budget, `${m.used}`);
  console.log(budget, m.used.toFixed(1), m.score.toFixed(2), m.unserved.length);
});

test('a drawn river crossing adds time', () => {
  assert.ok(trip({ ...toy, rivers: [[[5, -30], [5, 30]]] }, 0, 1).time > trip(toy, 0, 1).time);
});
test('a longer walk is never a faster trip', () => {
  const at = d => trip({ ...toy, home: [[0, 0], [d, 0], [d + 20, 0]], pos: [[0, 50], [d, 0], [d + 20, 0]], lines: [[1, 2], [], []] }, 0, 2).time;
  assert.ok(at(1.21) >= at(1.2));
});

test('a drawn river slows road trips even with no metro', async () => {
  const fs = await import('node:fs');
  const g = await import('../js/graph.js'), m = await import('../js/metrics.js');
  const c = JSON.parse(fs.readFileSync(new URL('../data/city-data.json', import.meta.url)));
  const home = c.locations.map(l => g.toKm(l.position.latitude, l.position.longitude));
  const s = { names: c.locations.map(l => l.name), pop: c.locations.map(l => l.population.value), home, pos: home.slice(), barriers: g.buildBarriers(c), rivers: [], budget: 80, lines: [[], [], []] };
  const before = m.evaluate(s).time;
  const after = m.evaluate({ ...s, rivers: [[[0, 12], [25, 12]]] }).time;
  if (!(after > before)) throw new Error(`river had no effect: ${before} -> ${after}`);
});

test('metro-train interchange only within 800 m, and trains are off by default', async () => {
  const fs = await import('node:fs');
  const g = await import('../js/graph.js'), m = await import('../js/metrics.js');
  const c = JSON.parse(fs.readFileSync(new URL('../data/city-data.json', import.meta.url)));
  const names = c.locations.map(l => l.name), home = c.locations.map(l => g.toKm(l.position.latitude, l.position.longitude));
  const rail = g.buildRail(c.railway), a = names.indexOf('Vasai Road W'), b = names.indexOf('Vasai West');
  const far = [names.indexOf('Arnala'), names.indexOf('Agashi')];
  const s = { names, pop: c.locations.map(l => l.population.value), home, pos: home.slice(), barriers: g.buildBarriers(c), rivers: [], budget: 80, lines: [far, [], []], rail, trains: true };
  if (m.evaluate(s).links.length) throw new Error('linked beyond 800 m');
  const near = { ...s, lines: [[a, b], [], []] };
  const pos = home.slice(); pos[a] = [rail.pos[2][0] - 0.2, rail.pos[2][1]];
  if (m.evaluate({ ...near, pos }).links.length !== 1) throw new Error('no link within 800 m');
  if (m.evaluate({ ...near, pos, trains: false }).links.length) throw new Error('linked while off');
  if (!(m.evaluate({ ...s, lines: [[], [], []] }).share > 0)) throw new Error('trains not usable on their own');
});
