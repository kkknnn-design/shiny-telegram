// Every barbell weight the app plans must be loadable: the smallest plate is 1.25 kg, so totals move in 2.5 kg steps.
// Runs the plan and progression code of training/index.html without its page. All numbers here are made up.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const html = fs.readFileSync(new URL('../training/index.html', import.meta.url), 'utf8');
const code = html.slice(html.indexOf("const KEY = 'sanlian-v1'"), html.indexOf('/* ---------- view state'));
function app(bbInc, sessions = [], extra = {}) {
  const S = {v: 1, settings: {bbInc, dbInc: 2}, cycles: [{n: 1, start: '2026-01-05', backoff: false}, ...(extra.cycles || [])], sessions, draft: null, ...extra.state};
  const ctx = vm.createContext({localStorage: {getItem: () => JSON.stringify(S), setItem() {}}, queueSync() {}, toast() {}, document: {}});
  vm.runInContext(code + '\nfixBarStep(); globalThis.A = {suggest, EXMAP, S, warmup};', ctx);
  return ctx.A;
}
const D = {mon: '05', wed: '07', fri: '09'}, day = k => /^(bench5|squat3|rdl)$/.test(k) ? 'mon' : /^(squat4|ohp|row)$/.test(k) ? 'wed' : 'fri';
const sess = (k, i, w, r, n, rir = 3) => ({id: 's' + i, date: `2026-01-${String(+D[day(k)] + 7 * i).padStart(2, '0')}`, day: day(k), cycle: 1, week: i + 1, done: true, finishedAt: i, ex: {[k]: {sets: Array.from({length: n}, () => ({w, r, done: true})), rir}}});
const probe = (k, i, week, cycle = 1) => ({id: 'p', date: `2026-0${i > 3 ? 2 : 1}-${String((+D[day(k)] + 7 * i - 1) % 31 + 1).padStart(2, '0')}`, day: day(k), cycle, week, done: false, ex: {}});
const BB = ['bench5', 'squat3', 'rdl', 'squat4', 'ohp', 'row', 'dl', 'bench8'];

test('whatever the saved step or the logged weight, every planned barbell weight can be loaded', () => {
  let n = 0;
  for (const inc of [1, 1.25, 2, 2.5, 5]) for (const k of BB) for (let w = 20; w <= 120; w += 1.25) for (const [r1, r2, week, cycle, cycles] of [[12, 12, 3, 1], [1, 1, 3, 1], [12, 1, 3, 1], [12, 12, 5, 1], [12, 12, 1, 2, [{n: 2, start: '2026-01-19', backoff: true}]]]) {
    const A = app(inc, [sess(k, 0, w, r1, 5), sess(k, 1, w, r2, 5)], {cycles}), g = A.suggest(A.EXMAP[k], probe(k, 2, week, cycle));
    assert.ok(g.w % 2.5 === 0 && g.w >= 20, `${k} step ${inc}, last ${w} → ${g.w}: ${g.text}`); n++;
  }
  assert.ok(n > 5000);
});

test('a saved 1.25 step becomes 2.5: the next bench is +2.5, not +1.25', () => {
  const A = app(1.25, [sess('bench5', 0, 50, 5, 5)]), g = A.suggest(A.EXMAP.bench5, probe('bench5', 1, 2));
  assert.equal(A.S.settings.bbInc, 2.5); assert.equal(g.w, 52.5); assert.match(g.text, /加到 52\.5 kg/);
});

test('a weight that could not have been loaded is explained and left behind', () => {
  const A = app(1.25, [sess('bench5', 0, 51.25, 5, 5)]), g = A.suggest(A.EXMAP.bench5, probe('bench5', 1, 2));
  assert.equal(g.w, 52.5); assert.match(g.text, /51\.25 kg 杠铃配不出/);
});

test('lowering: 7.5% after two misses, about 12% in a deload, 5% for a new round', () => {
  let A = app(2.5, [sess('bench5', 0, 60, 3, 5), sess('bench5', 1, 60, 3, 5)]);
  assert.equal(A.suggest(A.EXMAP.bench5, probe('bench5', 2, 3)).w, 55);
  A = app(2.5, [sess('bench5', 0, 60, 5, 5)]);
  const g = A.suggest(A.EXMAP.bench5, probe('bench5', 4, 5)); assert.equal(g.w, 52.5); assert.match(g.text, /约降 13%/);
  A = app(2.5, [sess('bench5', 0, 60, 5, 5)], {cycles: [{n: 2, start: '2026-01-12', backoff: true}]});
  assert.equal(A.suggest(A.EXMAP.bench5, probe('bench5', 1, 1, 2)).w, 55);
});

test('a workout already prefilled with an impossible weight is planned again, finished sets stay', () => {
  const draft = {id: 'd', date: '2026-01-12', day: 'mon', cycle: 1, week: 2, done: false, ex: {bench5: {sets: [{w: 51.25, r: 5, done: false}], rir: null}, rdl: {sets: [{w: 41.25, r: 8, done: true}], rir: null}}};
  const A = app(1.25, [sess('bench5', 0, 50, 5, 5)], {state: {draft}});
  assert.equal(A.S.draft.ex.bench5.sets[0].w, 52.5); assert.equal(A.S.draft.ex.rdl.sets[0].w, 41.25);
});

test('dumbbells keep their own step; warm-ups never go below the bar', () => {
  const s = {...sess('bench8', 0, 9, 15, 2)}; s.ex = {skull: s.ex.bench8};
  const A = app(1.25, [s]); assert.equal(A.suggest(A.EXMAP.skull, probe('bench8', 1, 2)).w, 11);
  for (const w of A.warmup(A.EXMAP.bench5, 42.5).matchAll(/([\d.]+) kg/g)) assert.ok(+w[1] >= 20 && w[1] % 2.5 === 0);
});

test('first open after the 1.25 → 2.5 fix keeps what a weekly review set, in either order', () => {
  const block = (a, b) => html.slice(html.indexOf(a), html.indexOf(b, html.indexOf(a)));
  const more = block('/* coach:start', '/* coach:end') + '\n' + block('const coachState = ', 'function undoReview');
  const add = (key, dayOf, name, start) => ({op: 'add', key, why: 'x', ex: {day: dayOf, name, kind: 'db', sets: 3, reps: [12, 20], rir: 2, rest: [60, 90], start}});
  const w = {bench5: 57.5, bench8: 45, dl: 75, squat3: 55, rdl: 57.5};
  const review = {id: 'r1', date: '2026-01-18', changes: [...Object.entries(w).map(([key, x]) => ({op: 'weight', key, w: x, why: 'made up'})), {op: 'set', key: 'squat3', fields: {sets: 2}}, add('c_lateral_wed', 'wed', 'A', 6), add('c_reardelt', 'fri', 'B', 5)]};
  // logged in 1.25 steps, every set done: the app's own rule would add weight to each of them
  const logged = {bench5: 58.75, bench8: 46.25, dl: 80, squat3: 60, rdl: 60};
  const sessions = Object.entries(logged).flatMap(([k, x]) => [sess(k, 0, x, 12, 5), sess(k, 1, x, 12, 5)]).map((s, i) => ({...s, id: 's' + i}));
  const draft = () => ({...probe('dl', 2, 3), id: 'd', ex: {dl: {sets: [{w: 81.25, r: 5, done: false}], t: {w: 81.25}}}});
  const run = steps => {
    const S = {v: 1, settings: {bbInc: 1.25, dbInc: 2}, cycles: [{n: 1, start: '2026-01-05', backoff: false}], sessions, draft: draft()};
    const ctx = vm.createContext({localStorage: {getItem: () => JSON.stringify(S), setItem() {}}, queueSync() {}, toast() {}, document: {}, R: [review]});
    vm.runInContext(code + '\n' + more + '\nconst REVIEWS = R;' + steps + '; globalThis.A = {suggest, EXMAP, S};', ctx);
    return ctx.A;
  };
  const upgradeFirst = run('fixBarStep(); applyReviews()'), syncFirst = run('applyReviews(); fixBarStep()'), again = run('fixBarStep(); applyReviews(); fixBarStep(); applyReviews()');
  const strip = A => JSON.parse(JSON.stringify(A.S, (k, v) => k === 'at' ? 0 : v));
  assert.deepEqual(strip(syncFirst), strip(upgradeFirst)); assert.deepEqual(strip(again), strip(upgradeFirst));
  for (const A of [upgradeFirst, syncFirst]) {
    assert.deepEqual([...A.S.coach.applied.r1.skipped], []); assert.equal(A.S.settings.bbInc, 2.5);
    for (const k in w) { assert.equal(A.S.coach.w[k].w, w[k]); assert.equal(A.suggest(A.EXMAP[k], probe(k, 2, 3)).w, w[k], k); }
    assert.equal(A.EXMAP.squat3.sets, 2); assert.equal(A.suggest(A.EXMAP.squat3, probe('squat3', 2, 3)).sets, 2);
    for (const k of ['c_lateral_wed', 'c_reardelt']) assert.ok(A.EXMAP[k] && !A.EXMAP[k].off, k);
    assert.equal(A.S.draft.ex.dl.sets[0].w, 75); // an opened but untouched workout follows the review
  }
});
