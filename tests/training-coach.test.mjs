import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {check, coachApply} from '../tools/training-review.mjs';

const tool = path.join(path.dirname(fileURLToPath(import.meta.url)), '../tools/training-review.mjs');
const sets = (n, w, r) => Array.from({length: n}, () => ({w, r, done: true}));
const plan = [
  {key: 'bench5', day: 'mon', name: '杠铃卧推', sets: 5, reps: [5, 5], rir: 2, rest: [180, 240], kind: 'bb'},
  {key: 'row', day: 'wed', name: '杠铃划船', sets: 3, reps: [8, 10], rir: 2, rest: [120, 180], kind: 'bb'},
  {key: 'dl', day: 'fri', name: '传统硬拉', sets: 2, reps: [5, 5], rir: 3, rest: [180, 240], kind: 'bb'},
];
function fixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sanlian-'));
  fs.mkdirSync(path.join(dir, 'photos/2026-12-05'), {recursive: true});
  fs.writeFileSync(path.join(dir, 'photos/2026-12-05/front-abc12345.jpg'), 'x');
  const state = {v: 1, settings: {}, cycles: [{n: 1, start: '2026-11-30'}], photos: [{id: 'abc12345', date: '2026-12-05', pose: 'front', path: 'photos/2026-12-05/front-abc12345.jpg', up: true}],
    sessions: [{id: 's1', date: '2026-11-30', day: 'mon', cycle: 1, week: 1, done: true, finishedAt: 1, feel: 4, pain: ['肩'], note: '睡得少', ex: {bench5: {sets: sets(5, 57.5, 5), rir: 1, q: 'form', bad: true, pain: ['肩'], t: {sets: 5, lo: 5, hi: 5, rir: 2}}}}]};
  fs.writeFileSync(path.join(dir, 'data.json'), JSON.stringify({v: 1, app: 'sanlian', exportedAt: '2026-12-05T20:00:00Z', state, plan, next: {cycle: 1, week: 2, monday: '2026-12-07', items: []}}));
  return dir;
}
const base = () => ({id: '2026-12-06', date: '2026-12-06', summary: '测试', weak: [], changes: [], posture: {none: '照片只作基线'}, photosSeen: [], next: ['睡够']});
const ch = x => ({what: '改动', why: '原因', basis: [{from: '训练', text: '依据'}], ...x});

test('a sound review passes, is published once, and shows up in the summary', () => {
  const dir = fixture(), r = {...base(), changes: [ch({op: 'set', key: 'bench5', fields: {rest: [210, 270]}}), ch({op: 'weight', key: 'bench5', w: 55})]};
  assert.deepEqual(check(dir, r), []);
  const f = path.join(dir, 'draft.json'); fs.writeFileSync(f, JSON.stringify(r));
  execFileSync('node', [tool, 'publish', dir, f]);
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'reviews.json'))).reviews.length, 1);
  assert.throws(() => execFileSync('node', [tool, 'publish', dir, f], {stdio: 'pipe'}));
  fs.writeFileSync(path.join(dir, 'notes.md'), '- 不做某动作\n');
  const out = execFileSync('node', [tool, 'summary', dir]).toString();
  assert.match(out, /不做某动作/);
  assert.match(out, /未达标/); assert.match(out, /不适：肩/); assert.match(out, /感受：动作变形，肩不舒服/); assert.match(out, /上次复盘：2026-12-06/); assert.match(out, /新记录：训练 0 次/);
});

test('unsafe or unfounded changes are refused', () => {
  const dir = fixture(), errs = c => check(dir, {...base(), changes: [].concat(c)}).join('\n');
  assert.match(errs(ch({op: 'weight', key: 'bench5', w: 70})), /加重幅度过大/);
  assert.match(errs(ch({op: 'weight', key: 'bench5', w: 58.75})), /2\.5 kg 的倍数/);
  assert.match(errs(ch({op: 'weight', key: 'row', w: 50})), /还没有/);
  assert.match(errs(ch({op: 'set', key: 'bench5', fields: {name: 'x'}})), /不能改/);
  assert.match(errs(ch({op: 'set', key: 'row', fields: {sets: 6}})), /最多增减 2 组/);
  assert.match(errs(ch({op: 'off', key: 'dl'})), /没有动作了/);
  assert.match(errs(ch({op: 'set', key: 'row', fields: {sets: 4}, basis: [{from: '照片', text: '看起来'}]})), /只有照片依据/);
  assert.match(errs(ch({op: 'set', key: '"><img', fields: {sets: 4}})), /代号不对/);
  assert.match(check(dir, {...base(), posture: {findings: [{view: '侧面', area: '头颈', text: 'x', confidence: '中'}], limits: 'x'}}).join(), /没看照片/);
});

test('bad operations are skipped one by one, the rest still applies', () => {
  const r = coachApply(plan, {}, {date: '2026-12-06', changes: [ch({op: 'off', key: 'nope'}), ch({op: 'set', key: 'row', fields: {sets: 4}})]}, () => 50);
  assert.equal(r.skipped.length, 1); assert.equal(r.plan.find(x => x.key === 'row').sets, 4); assert.equal(plan[1].sets, 3);
});
