// The rest-end reminder (notify:start … notify:end in training/index.html), run against a fake phone and a fake Worker.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const html = fs.readFileSync(new URL('../training/index.html', import.meta.url), 'utf8');
const code = html.slice(html.indexOf('/* notify:start'), html.indexOf('/* notify:end */'));
const good = o => ({ok: true, status: 200, json: async () => o});
const settle = () => new Promise(r => setTimeout(r, 10));

function phone({reply = async () => good({ok: true}), nt = {on: true, ask: false, url: 'https://w.example', key: 'B' + 'A'.repeat(86)}} = {}) {
  const P = {calls: [], toasts: [], receipt: null, subs: 0, ids: 0, dropped: 0, now: Date.now(), timers: []};
  const make = () => { const n = ++P.subs; return {toJSON: () => ({endpoint: 'https://push/' + n, keys: {auth: 'a' + n, p256dh: 'p' + n}}), unsubscribe: async () => { P.sub = null; P.dropped++; }}; };
  P.sub = make();
  const pushManager = {getSubscription: async () => P.sub, subscribe: async o => { P.key = o.applicationServerKey; return P.sub = make(); }};
  const Notification = {permission: 'granted'};
  class FakeDate extends Date { static now() { return P.now; } }
  const ctx = {navigator: {serviceWorker: {ready: Promise.resolve({pushManager})}}, Notification, PushManager: class {}, uid: () => 'id' + ++P.ids, atob, AbortController, Date: FakeDate,
    setTimeout: (f, ms) => { P.timers.push(f); return P.timers.length; }, clearTimeout: i => { P.timers[i - 1] = null; },
    localStorage: {setItem: (k, v) => { P.stored = v; }}, readJSON: () => structuredClone(nt), toast: m => P.toasts.push(m),
    caches: {match: async () => P.receipt && {json: async () => P.receipt}},
    fetch: (url, o) => { const c = {path: new URL(url).pathname, method: o.method, body: o.body && JSON.parse(o.body), signal: o.signal}; P.calls.push(c);
      return new Promise((ok, no) => { o.signal.addEventListener('abort', () => no(new Error('aborted'))); Promise.resolve(reply(c, P)).then(ok, no); }); }};
  ctx.window = ctx; P.ctx = vm.createContext(ctx);
  P.run = src => vm.runInContext(src, P.ctx);
  vm.runInContext(code, P.ctx);
  P.posts = () => P.calls.filter(c => c.method === 'POST');
  return P;
}
const never = () => new Promise(() => {});

test('the request leaves at once, so locking the phone right after a set loses nothing', async () => {
  const P = phone({reply: never});
  await P.run('ntSubscribe()');
  P.run('void ntSchedule(Date.now() + 180e3)'); await settle();
  const [a] = P.posts();
  assert.equal(a.path, '/rest'); assert.equal(a.body.end, P.now + 180e3); assert.equal(a.body.sub.endpoint, 'https://push/1');
});

test('a request that hangs is given up and does not block the next reminder', async () => {
  let hang = true;
  const P = phone({reply: () => hang ? never() : good({ok: true})});
  P.run('void ntSchedule(Date.now() + 180e3)'); await settle();
  hang = false; P.now += 5000;
  assert.equal(await P.run('ntSchedule(Date.now() + 240e3)'), true);
  assert.equal(P.toasts.length, 0);
});

test('a short remaining rest is still reminded on time; cancelling sends end = 0', async () => {
  const P = phone();
  assert.equal(await P.run('ntSchedule(Date.now() + 4e3)'), true);
  assert.equal(P.posts()[0].body.end, P.now + 4e3);
  await P.run('ntSchedule(0)');
  assert.equal(P.posts()[1].body.end, 0);
});

test('a delivered push counts as delivered', async () => {
  const P = phone(); await P.run('ntSchedule(Date.now() + 60e3)');
  P.receipt = {id: P.run('NT.wait.id'), t: P.now + 60e3}; P.now += 200e3;
  await P.run('ntRefresh()');
  assert.equal(P.run('NT.miss'), 0); assert.equal(P.dropped, 0);
});

test('a lost push makes the app get a new push address', async () => {
  const P = phone(); await P.run('ntSchedule(Date.now() + 60e3)');
  P.now += 70e3; await P.run('ntRefresh()'); assert.equal(P.run('NT.miss || 0'), 0); // may still arrive
  P.now += 130e3; await P.run('ntRefresh()');
  assert.equal(P.run('NT.miss'), 1); assert.equal(P.dropped, 1);
  await P.run('ntSchedule(Date.now() + 60e3)');
  assert.equal(P.posts().at(-1).body.sub.endpoint, 'https://push/2');
});

test('an address the Worker reports dead is replaced on the retry', async () => {
  const P = phone({reply: async c => good(c.body.sub.endpoint === 'https://push/1' ? {ok: false, gone: true} : {ok: true})});
  assert.equal(await P.run('ntSchedule(Date.now() + 60e3)'), true);
  assert.equal(P.toasts.length, 0); assert.equal(P.subs, 2);
});

test('a failure is reported with its reason', async () => {
  const P = phone({reply: async () => { throw new Error('offline'); }});
  assert.equal(await P.run('ntSchedule(Date.now() + 60e3)'), false);
  assert.match(P.toasts[0], /连不上/); assert.match(P.run('NT.err'), /连不上/);
});

test('settings from the ntfy.sh days are recognised as needing a new service', async () => {
  const P = phone({nt: {on: true, ask: false}});
  assert.equal(P.run('ntOld() && !ntActive() && !ntBlocked()'), true);
  assert.equal(await P.run('ntSchedule(Date.now() + 60e3)'), false); assert.equal(P.calls.length, 0);
});
