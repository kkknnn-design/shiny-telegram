// 主程序：输入、流程切换、把各部分接到一起。
(function (g) {
  'use strict'; const $t = (s, o) => g.SKI.t(s, o);
  const SKI = g.SKI, { clamp, lerp, sat, smooth, wrap, damp, noise, toAlt } = SKI, $ = s => document.querySelector(s), canvas = $('#c'), ui = new SKI.UI($('#ui')), au = new SKI.Audio();
  let store = null; try { store = g.localStorage; store.getItem('x'); } catch (e) { store = null; }
  const P = new SKI.Progress(store), set = () => P.S.set; ui.gearOf = () => P.S.gear; let R, W, stage, camp, supper = null, mode = 'load', where = '', back = 'home', level = null, plan = null, freePick = null, gearId = 'suit', fitT = 0, bookFrom = 'home', seenRun = [], ending = null, why = '';
  const HOURS = [['00:10', [238, 37], 17.0, 0], ['01:20', [252, 33], 18.2, 0], ['02:30', [258, 29], 19.3, .03], ['03:30', [264, 24], 20.3, .12], ['04:20', [268, 20], 21.1, .28], ['05:00', [272, 16], 21.8, .46]], SKIES = [
    ['晴', { wind: .28, cloud: 5650, wx: { snow: 260, flake: .7, drift: .35, mist: [6000, 260, .0003, .6], haze: .22 } }], ['月晕', { wind: .5, cloud: 5700, wx: { snow: 2400, flake: .62, drift: .8, halo: 1, mist: [6300, 500, .0002, .4], haze: .5 } }], ['飘雪', { wind: .2, cloud: 5500, wx: { snow: 5200, flake: 1.35, drift: .1, soft: 1, cover: .35, mist: [6200, 900, .0004, .8], haze: .55 } }], ['云海涨上来', { wind: .22, cloud: 7050, wx: { snow: 300, flake: .8, drift: .2, mist: [7050, 160, .0008, .9], haze: .3 } }], ['风暴', { wind: 1.1, gusts: .8, storm: true, cloud: 6400, wx: { snow: 9000, flake: 1.15, drift: 1.6, cover: .8, mist: [7400, 1500, .001, 1.2], haze: 1 } }], ['月食', { wind: .3, cloud: 5650, eclipse: true, wx: { snow: 260, flake: .7, drift: .35, mist: [6300, 260, .0003, .4], haze: .25 } }], ['说变就变', { rnd: 1, wind: .4, gusts: .25, cloud: 5400, wx: { snow: 700, flake: .8, drift: .5, mist: [6200, 300, .0003, .5], haze: .3 } }]];
  const DROPS = [['S', 4, '峰顶'], ['S', 860, '阳台'], ['S', 1900, '南坳'], ['L', 6, '洛子峰顶'], ['S', 3080, '洛子壁中段'], ['W', 40, '西南壁上沿'], ['H', 30, '霍恩拜因入口'], ['R', 1300, '第一台阶上面'], ['R', 2900, '北坳'], ['S', 4760, '寂静冰斗'], ['S', 7560, '冰瀑顶上'], ['S', 9950, '冰瀑脚下'], ['K', 60, '康雄壁顶'], ['U', 8, '努子峰'], ['E', 40, '冰塔大道入口'], ['I', 40, '融水河上游'], ['P', 20, '普莫里山坡']];
  const free = { hour: 1, sky: 0 }, pen = { i: 0, undo: [], L: null, ask: -1, gone: null, tab: 0, tool: '', day: false, job: 0, roll: null, p: 0, say: '' }; let flag = null, lineRun = null;

  // ---------- 画质：自动档盯着显卡耗时，太慢就一次跳到够快的档；滑行时只降不升，稳定下来的档位记在存档里 ----------
  // 滑行、营地、结算回放三处轻重不一样，各记各的档
  const Q = { lv: null, k: 0, t: 0, n: 0, dt: 0, up: 0, fast: 0, wait: [8, 8, 8], ok: 0 };
  const place = () => mode === 'res' && where === 'stage' ? 2 : where === 'stage' ? 0 : 1, gpuId = () => { let h = 7; for (const c of R.gpu || '') h = (h * 31 + c.charCodeAt(0)) >>> 0; return h % 1e6; };
  const quality = () => {
    const s = set(), S = SKI.STEPS; if (!Q.lv) { const L = s.lv; Q.lv = s.gpu === gpuId() && Array.isArray(L) && L.length === 3 && L.every(v => v >= 0 && v < S.length) ? L.map(v => v | 0) : [1, 0, 1].map(d => { const b = SKI.startStep(R.gpu); return b > 4 ? b + d : b; }); }
    Q.k = place(); const f = s.quality !== 'auto', q = S[f ? SKI.FIXED[s.quality] || 0 : Q.lv[Q.k]]; if (R.quality !== q[0] || !R.tShad) R.setQuality(q[0]); R.mp = q[1]; R.cmp = q[2];
  };
  const step = lv => { Q.lv[Q.k] = lv; Q.t = Q.n = Q.dt = Q.up = Q.fast = Q.ok = 0; R.gpuMs = 0; quality(); };
  const pace = dt => {
    if (document.hidden || !Q.lv) return; if (place() !== Q.k) { Q.t = Q.n = Q.dt = Q.up = Q.fast = Q.ok = 0; R.gpuMs = 0; quality(); return; } if (set().quality !== 'auto') return;
    const w = mode === 'ready' ? .5 : 0; Q.t += dt; if (Q.t > .9 - w) { Q.n++; Q.dt += dt; } if (Q.t < 1.7 - w * 1.4) return;   // 换档要重建画布，会停几十毫秒，所以尽量在出发前那张卡后面换好
    const lv = Q.lv[Q.k], n = SKI.STEPS.length - 1, avg = Q.dt / Math.max(1, Q.n) * 1000, ms = R.gpuMs, slow = ms ? ms > 16 || (avg > 24 && ms > 9) : avg > 22; Q.t = .9 - w; Q.n = Q.dt = 0;
    if (slow && lv < n) { Q.wait[Q.k] = Math.min(240, Q.wait[Q.k] * 2); step(SKI.slower(lv, Math.max(ms || avg, 13.5), R.px || 2)); return; }
    Q.fast = ms && ms < 6.5 && avg < 19 ? Q.fast + 1 : 0; if (Q.fast > Q.wait[Q.k] && lv > 0) Q.up = ms; if (Q.up && mode !== 'run') { const st = SKI.startStep(R.gpu); step(Math.min(SKI.quicker(lv, Q.up, R.px || 2), st < lv ? st : lv)); return; }   // 先回到这块显卡本来的起步档：显卡闲着会自己降频，光看耗时会低估它；升上去真慢了，一秒内会再降，下次要等更久才试
    if (++Q.ok === 6) { const s = set(), id = gpuId(); if (s.gpu !== id || String(s.lv) !== String(Q.lv)) { s.gpu = id; s.lv = Q.lv.slice(); P.save(); } }
  };
  const lampN = () => { const n = +set().lights; return n >= 0 && n <= 4 ? n : 1; };   // 路边灯选到几档
  const apply = () => { const s = set(); if (stage) stage.opt = { shake: s.shake, fov: s.fov, goggle: s.goggle ? 1 : 0, blur: 1 }; if (stage && stage.sim) stage.sim.lampN = lampN(); au.volume(s.vol, s.music); quality(); };

  // 电脑版（desktop/ 里的外壳）：退出、全屏由窗口来做；关窗口之前它会先叫 __leave 存档
  const host = g.__desk && g.chrome && g.chrome.webview, toHost = m => { if (host) host.postMessage(m); }; g.__leave = () => P.save();
  if (host) host.addEventListener('message', e => { const m = String(e.data).split(':'); if (m[0] === 'full') { g.__desk.full = +m[1]; if (mode === 'book' && document.querySelector('[data-a^="desk:full"]')) ui.book(P, 'set'); } });

  // ---------- 输入 ----------
  const K = {}, M = { dx: 0, dy: 0, free: false, down: false }; let locked = false, wantLock = false;
  const lock = () => { wantLock = true; try { const p = canvas.requestPointerLock({ unadjustedMovement: true }); if (p && p.catch) p.catch(() => { try { const q = canvas.requestPointerLock(); if (q && q.catch) q.catch(() => 0); } catch (e) { /* 键盘也能玩 */ } }); } catch (e) { try { canvas.requestPointerLock(); } catch (e2) { /* 键盘也能玩 */ } } }, unlock = () => { wantLock = false; if (document.pointerLockElement) document.exitPointerLock(); };
  document.addEventListener('pointerlockchange', () => { const was = locked; locked = document.pointerLockElement === canvas; if (was && !locked && wantLock && mode === 'run') pause(); });
  document.addEventListener('mousemove', e => { if (locked || mode === 'home') { const k = locked ? .0021 * set().sens : .0009; M.dx += clamp(e.movementX, -400, 400) * k; M.dy += clamp(e.movementY, -400, 400) * k * (set().invert ? -1 : 1); } });
  document.addEventListener('mousedown', e => { au.start(); if (e.button === 2) M.free = true; if (e.button === 0) M.down = true; if (mode === 'ready' && e.button === 0) go(); else if (mode === 'run' && !locked) lock(); else if (mode === 'eat') { if (!locked) lock(); supper.click(); } else if (mode === 'credits' && ending.t > 6) endCredits(); }); document.addEventListener('mouseup', e => { if (e.button === 2) M.free = false; if (e.button === 0) M.down = false; }); document.addEventListener('contextmenu', e => { if (!(e.target.matches && e.target.matches('input, textarea'))) e.preventDefault(); });
  // 换装页：按住拖动让他转身，滚轮拉近；左右方向键换一档试
  const kitDrag = () => { const el = ui.s.gear; let id = null, x = 0; el.addEventListener('pointerdown', e => { if (e.button || e.target.closest('button, .rows')) return; id = e.pointerId; x = e.clientX; el.setPointerCapture(id); el.classList.add('drag'); }); el.addEventListener('pointermove', e => { if (e.pointerId !== id || !camp.kit) return; camp.kit.drag((e.clientX - x) * .0085); x = e.clientX; }); for (const n of ['pointerup', 'pointercancel']) el.addEventListener(n, () => { id = null; el.classList.remove('drag'); }); el.addEventListener('wheel', e => { if (e.target.closest('.rows') || !camp.kit) return; e.preventDefault(); camp.kit.wheel(Math.sign(e.deltaY) * .10); }, { passive: false }); };
  const GAME = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'ShiftLeft', 'ShiftRight', 'KeyE', 'KeyQ', 'KeyX', 'KeyC', 'Tab'];
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || (e.target && e.target.matches && e.target.matches('input:not([type=range]):not([type=file]), textarea'))) { if (e.key === 'Enter' && e.target.matches && e.target.matches('input')) e.target.blur(); return; } if (mode === 'run' && GAME.includes(e.code)) e.preventDefault(); if (e.repeat) return; K[e.code] = true; au.start(); const c = e.code;
    if (mode === 'run') { if (c === 'Escape') pause(); else if (c === 'KeyF') { stage.lampOn = !stage.lampOn; au.play('tick', 1); } else if (c === 'KeyR') { if (lineRun && !level.R) stage.sim.recall(lineRun.back()); else if (level.free && flag) stage.sim.recall(flag); else stage.sim.recall(); } else if (c === 'KeyT' && level.free && !level.line) { const s = stage.sim; flag = { x: s.x, z: s.z, yaw: s.yaw }; stage.plantFlag(flag); ui.say($t('旗子插在这儿了。'), 2000); au.play('plant', 1); } else if (c === 'KeyM' && level.free) act('map', level.line ? 'pen' : 'free'); else if (c === 'KeyP') shot = true; return; }
    if (mode === 'ready' && (c === 'KeyW' || c === 'Space' || c === 'Enter' || c === 'ArrowUp')) { e.preventDefault(); go(); return; } if (mode === 'ready' && c === 'Escape') return act('quit');
    if (mode === 'eat') { if (c === 'Space' || c === 'Enter' || c === 'KeyE') { e.preventDefault(); supper.click(); M.down = true; } if (c === 'Escape') act('quit'); return; } if (mode === 'credits') { if (ending.t > 6) endCredits(); return; }
    if (mode === 'map' && ui.s.map.classList.contains('pen')) { if (c === 'Escape' && pen.ask >= 0) return act('pen', 'keep'); if (c === 'Escape' && pen.tool) return act('pen', 'tool:'); if ((c === 'Delete' || c === 'Backspace') && !pen.day && line() && line().pts.length) { e.preventDefault(); return act('pen', pen.ask >= 0 ? 'del:' + pen.ask : 'ask:' + pen.i); } }
    if (mode === 'gear' && (c === 'ArrowLeft' || c === 'ArrowRight' || c === 'KeyA' || c === 'KeyD')) { e.preventDefault(); return act('fit', clamp(fitT + (c === 'ArrowLeft' || c === 'KeyA' ? -1 : 1), 0, SKI.TOP)); }
    if (c === 'KeyP') shot = true; if (c === 'Escape') { if (mode === 'pause') resume(); else if (mode !== 'home' && mode !== 'res') { const b = ui.s[ui.cur] && ui.s[ui.cur].querySelector('.back'); if (b) b.click(); } return; }
    const k = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', Enter: 'ok', Space: 'ok' }[c]; if (k && !(e.target.tagName === 'INPUT') && !(k === 'ok' && e.target.tagName === 'BUTTON') && ui.key(k)) { e.preventDefault(); au.play('tick', 1); }
  });
  addEventListener('keyup', e => { K[e.code] = false; if (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyE') M.down = false; }); addEventListener('blur', () => { for (const k in K) K[k] = false; M.down = M.free = false; if (mode === 'run' && !g.__noPause) pause(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'run' && !g.__noPause) pause(); if (au.on) au.fade(document.hidden ? 0 : 1); }); addEventListener('resize', () => { if (mode === 'map') { ui.drawMap(W); if (ui.s.map.classList.contains('free')) showFree(); } });
  let idleT = 0, idleS = 0;
  const input = () => { const L = K.KeyA || K.ArrowLeft, r = K.KeyD || K.ArrowRight, i = { keys: set().keys, turn: (r ? 1 : 0) - (L ? 1 : 0), go: !!(K.KeyW || K.ArrowUp), brake: !!(K.KeyS || K.ArrowDown), edge: !!(K.ShiftLeft || K.ShiftRight), jump: !!K.Space, grab: !!K.KeyE, truck: !!K.KeyQ, eagle: !!K.KeyX, free: M.free || !!K.KeyC, dx: M.dx, dy: M.dy, hold: M.down }; M.dx = M.dy = 0; return i; };

  // ---------- 流程 ----------
  const doneN = () => SKI.LEVELS.filter(l => (P.S.levels[l.id] || {}).time).length;
  // 换装：选中哪一类、正在试第几档。板只能试脚下踩的那种，不然人手里没处拿
  function dress(id, t, jump) { const G = P.S.gear; gearId = id; fitT = t === undefined ? G[id] || 0 : t; const lv = Object.assign({}, G); if (id === 'board') lv.ride = 1; if (id === 'ski' || id === 'pole') lv.ride = 0; camp.wear(lv, id, fitT, jump); ui.gear(P, id, fitT); }
  function toCamp() { noRep(); if (where !== 'camp') { where = 'camp'; camp.enter({ done: doneN(), ended: P.S.ended, gear: P.S.gear }); } supper = null; }
  function home() { if (duo && duo.rd[0]) { duo.rd[0] = false; duo.tell(); } unlock(); toCamp(); camp.gear = null; mode = 'home'; ui.home(P); }
  function load(L) { // 载入一关；先盖一层黑，免得看见换景
    level = L; const had = L.free ? {} : P.had(L.id); stage.load(L, P.S.gear, had); where = 'stage'; supper = null; ready();
  }
  function ready() {
    noRep(); flag = level.at && level.free ? Object.assign({}, level.at) : null; const L = level.line ? level.L : null, q = L ? (level.line.key === L.key() ? level.line : {}) : P.S.levels[level.id] || {}, E = !level.live && (!level.free || L) ? SKI.pickSelf(q, set().rival, P.S.friends.filter(f => f.k === (L ? 'P' + L.key() : 'L' + level.id))) : null; let G = E ? SKI.unpackGhost(E.g) : null; if (G && G.length < 10) G = null; { const o = G ? SKI.oldLand(E.land, L ? 0 : level.id, L || level.id === 11 || level.id === 6 ? G : null) : ''; if (o === 'gone') G = null; else if (o) for (const p of G) p[1] = W.height(p[0], p[2]); }   // 山改过形状以后，旧影子贴回地面
    stage.ghostRun = G; stage.plan = L; stage.setLine(L); stage.plantFlag(null); lineRun = L ? new SKI.LineRun(L) : null; ghostS = null;
    if (G && L) { const r = new SKI.LineRun(L); ghostS = G.map((p, i) => { r.update({ x: p[0], z: p[2], v: 1, time: i / 5 }, .2); return r.p; }); } else if (G) { const o = {}; let m = 0; ghostS = G.map(p => { for (const r of stage.course.routes) if (r.locate(p[0], p[2], o) && Math.abs(o.d) < 40) { m = Math.max(m, r.toMain(o.s)); break; } return m; }); }
    rival = G && ghostS ? E : null; stage.race = rival ? new SKI.Rival(W, G, E.t, ghostS) : null; if (rival) stage.race.board = !!E.g.b; stage.rivalC = RIVAL[rival ? SKI.rivalKind(E.id) : 'best']; stage.rivalWho = rival ? SKI.rivalName(E) : ''; side = 0; sideT = 0; wxI = 0;
    // 今晚的天气：追影子时默认用影子那一晚的；第一次来，是这一关本来的样子；别的时候随便掷
    { const same = rival && SKI.okWeather(E.g.w), w = level.live ? SKI.okWeather(level.w) : level.free ? (level.rnd ? same || SKI.rollWeather() : 0) : same && set().wx !== 'new' ? same : q.time ? SKI.rollWeather() : 0; stage.sim.lampN = lampN(); stage.sim.wx0 = level.wx0 || 0; stage.setWeather(level.plan || SKI.weather(level, w)); }
    subT = 0; why = ''; onward = false; ui.clear(); apply(); mode = 'ready'; if (level.live) ui.show('num'); else ui.card(level, P.S.stats.runs < 2, rival, stage.sim.wx); doneT = 0; seenRun = []; resT = 0; band.tier = -1; band.e = band.x = 0; if (au.on) { if (au.sc && au.sc.stop) au.score(0); if (SKI.SONGS[level.id]) au.prep(level.id); }
  }
  const RIVAL = { best: [.25, .75, 1], last: [.30, 1, .66], first: [1, .70, .32], friend: [1, .46, .66] };   // 三个以前的自己，三种光；朋友是玫红
  let wxI = 0, ghostS = null, rival = null, side = 0, sideT = 0, subT = 0, doneT = 0, onward = false, shot = false, musT = 0, resT = 0, passed = {};
  function go() { if (level.live && !duo.going) { lock(); return; } mode = 'run'; lock(); stage.sim.start(); ui.show('hud'); au.play('push', 1); }
  function pause() { if (mode !== 'run') return; mode = 'pause'; unlock(); ui.pause(level, seenRun); } function resume() { mode = 'run'; ui.show('hud'); lock(); }
  let rep = null; const noRep = () => { if (rep) { rep.close(); rep = null; } };
  const duel = r => rival && r.finished ? { id: rival.id, n: rival.n, f: rival.f, t: rival.t, d: rival.t - r.time } : null;
  function finish() {
    if (level.live) { unlock(); mode = 'res'; last = lastRun = null; const G = duo.alone ? null : duo.live.track(); stage.ghostRun = G && G.length > 20 ? G : null; duo.end(); noRep(); rep = new SKI.Replay(stage, ui.s.res.querySelector('.trk')); return; }
    lastRun = stage.sim.phase === 'done' && stage.sim.ghost ? { t: stage.sim.time, g: packed(stage.sim), level } : null;
    if (lineRun) { const s = stage.sim, r = Object.assign(s.result(), { drop: lineRun.drop, off: lineRun.off }, level.R ? {} : { medal: 0, goals: [] }), z = P.settleLine(level.line, level.L.key(), r, s.ghost && r.finished ? packed(s) : null, level.R ? { goals: level.goals, pay: SKI.linePay(level.L, level.L.spec), day: level.line === P.S.day ? P.S.day.d : '', mk: level.L.spec.it.length, tier: level.line.tier } : null); z.duel = duel(r); z.seen = seenRun; unlock(); mode = 'res'; last = [r, z]; ui.lineResult(level, r, z); noRep(); rep = new SKI.Replay(stage, ui.s.res.querySelector('.trk')); au.play('medal', level.R ? r.medal : z.isNew ? 3 : 1); if (z.ach.length) setTimeout(() => au.play('relic', 1), 900); return; }
    const s = stage.sim, r = s.result(), z = P.settle(r, s.ghost && r.finished ? packed(s) : null); z.S = P.S; z.open2 = id => P.unlocked(id); z.duel = duel(r); z.seen = seenRun; unlock(); mode = 'res'; last = [r, z]; ui.result(level, r, z, why); noRep(); rep = new SKI.Replay(stage, ui.s.res.querySelector('.trk')); if (r.finished) au.play('medal', r.medal); if (z.ach.length) setTimeout(() => au.play('relic', 1), 900); }
  const packed = s => { const g = SKI.packGhost(s.ghost, s.board); if (s.wx && s.wx.w && !level.plan) g.w = s.wx.w; return g; };   // 影子记着那一晚的天气
  let last = null, lastRun = null;
  // 停不下来：从终点那一刻接着滑
  function keepOn() { const s = stage.sim, L = level, wx = L.wx || SKI.WEATHER[L.id], at = { x: s.x, z: s.z, yaw: s.yaw }, v = Math.max(s.v, 6); load(SKI.freeLevel({ route: L.route, at, hour: L.hour, moon: L.moon, lst: L.lst, sky: L.sky1 || L.sky, cloud: L.cloud, wind: L.wind, storm: L.storm, eclipse: L.eclipse, wx, plan: s.wx && s.wx.w ? s.wx : null, wx0: s.main, name: $t('接着往下'), sub: L.sub, brief: $t('这一段已经算完了。后面随便滑。') })); go(); s.phase; const n = stage.sim, f = n.frame(); n.vx = f.d[0] * v; n.vy = f.d[1] * v; n.vz = f.d[2] * v; n.v = v; onward = true; }

  // ---------- 自由滑：点哪儿算哪儿 ----------
  const near = (x, z) => { let best = null; const o = {}; for (const k in SKI.ROUTES) { const Rt = SKI.getRoute(W, k); for (let i = 0; i < Rt.n; i += 6) { const d = Math.hypot(Rt.x[i] - x, Rt.z[i] - z); if (!best || d < best.d) best = { k, d, s: i * (Rt.length / (Rt.n - 1)), R: Rt }; } } void o; return best; };
  function choose(x, z, name) { const rs = W.routes; W.routes = []; const h = (a, b) => W.height(a, b), e = 14, gx = (h(x + e, z) - h(x - e, z)) / (2 * e), gz = (h(x, z + e) - h(x, z - e)) / (2 * e), alt = toAlt(h(x, z)); W.routes = rs; const b = near(x, z), yaw = Math.atan2(-gx, gz), ps = SKI.PLACES[b.k] || []; let pl = null; if (!name) for (const p of ps) if (!pl || Math.abs(p.s - b.s) < Math.abs(pl.s - b.s)) pl = p; const top = SKI.PEAKS.find(q => Math.hypot(q[2] - x, q[3] - z) < 420); freePick = { x, z, alt, slope: Math.atan(Math.hypot(gx, gz) / SKI.VX) * 57.3, face: [$t('北'), $t('东北'), $t('东'), $t('东南'), $t('南'), $t('西南'), $t('西'), $t('西北')][Math.round(((yaw * 57.3 + 360) % 360) / 45) % 8], route: b.k.slice(0, 1), at: b.d < 30 ? { x, z, yaw: b.R.point(b.s, 0).yaw } : { x, z }, name: name || (b.d < 60 && pl ? $t('{n}附近', { n: pl.name }) : top ? $t('{n}附近', { n: $t(top[0]) }) : $t('没有名字的地方')) }; }
  function showFree() { ui.drawMap(W); ui.free(Object.assign({ hours: HOURS.map(h => h[0]), skies: SKIES.map(s => $t(s[0])), drops: DROPS.map(([k, s, n]) => ({ name: $t(n), alt: Math.round(toAlt(SKI.getRoute(W, k).at(SKI.getRoute(W, k).y, s))) })) }, free, freePick || {})); }
  function freeGo() { const f = freePick, h = HOURS[free.hour], s = SKIES[free.sky]; load(SKI.freeLevel(Object.assign({ route: f.route, at: f.at, hour: h[0], moon: h[1], lst: h[2], sky: h[3], name: f.name, sub: `${SKI.family(f.route)}　${$t('{n} 米', { n: SKI.num(f.alt) })}　${$t(s[0])}`, brief: $t('没有终点，也没有人等。') }, s[1]))); }

  // ---------- 自己画线 ----------
  const lines = () => P.S.lines, line = () => pen.day ? P.S.day : lines()[pen.i];
  function newLine() { const e = lines().findIndex(l => !l.pts.length); if (e >= 0) pen.i = e; else { let n = 1; while (lines().some(l => l.name === $t('我的线 {n}', { n }))) n++; if (lines().length >= 40) return false; lines().push({ name: $t('我的线 {n}', { n }), pts: [], time: 0, it: [], g: 1, s: 0, r: 0 }); pen.i = lines().length - 1; } pen.undo = []; pen.day = false; return true; }
  const FAM = {}, famOf = p => { const k = near(p[0], p[1]).k.slice(0, 1); return FAM[k] || (FAM[k] = Object.keys(SKI.ROUTES).filter(q => q[0] === k).sort((a, b) => a.length - b.length).map(q => SKI.getRoute(W, q))); };   // 坡度按滑行时真正的雪面量，所以要带上那一带的雪道
  let famAt = null; const measure = keep => { const q = line().pts; if (!q.length) famAt = null; else if (!keep || !famAt) famAt = famOf(q[0]); const sp = SKI.specOf(line()); pen.L = new SKI.Line(W, q, sp.g ? [] : famAt, sp); };
  function showPen() {
    ui.drawMap(W); if (!lines().length) newLine(); if (pen.day && !P.S.day) pen.day = false; pen.i = Math.min(pen.i, lines().length - 1); measure(); const q = line(), l = pen.L, sp = l.spec || SKI.specOf(q), on = l.n > 1, key = on ? l.key() : 0, mine = q.time && on && q.key === key, fr = on ? P.S.friends.filter(f => f.k === 'P' + key) : [], g1 = on && sp.g && l.length > 260, cross = g1 && SKI.crosses(l), tr = q.tr && q.tr.k === key ? q.tr : null;
    const lock = pen.day, D = P.S.day, today = SKI.dayOf();
    ui.pen({ lines: lines(), i: pen.day ? -1 : pen.i, q, L: l, tab: pen.tab, tool: pen.tool, roll: pen.roll, lock, say: pen.say, spec: sp, lay: on ? SKI.layout(l, sp.it) : [], cross, tr, busy: g1 && !cross && !tr, p: pen.p, medal: g1 && !cross ? SKI.lineMedal(l, tr) : null, points: g1 && !cross && sp.r === 1 ? SKI.linePoints(l, sp, tr) : null, goals: g1 && !cross ? SKI.lineGoals(l, sp, tr) : null, got: q.key === key ? q : {}, day: { on: pen.day, ok: !!(D && D.d === today), time: D && D.d === today ? D.time : 0, n: SKI.streak(P.S, today), tier: D && D.d === today ? D.tier : SKI.daySeed(today).tier },
      best: mine ? q.time : 0, rival: mine ? ui.rivals(q, set().rival, fr) : fr.length ? ui.rivals({}, set().rival, fr) : '', undo: pen.undo.length, ask: pen.ask, gone: pen.gone && pen.gone.q.name, hour: free.hour, sky: free.sky, hours: HOURS.map(h => h[0]), skies: SKIES.map(s => $t(s[0])), here: live,
      edit: lock ? null : { begin: snap, move: (i, x, z) => { const p = line().pts[i], B = SKI.LINE_BOX; if (!p) return; p[0] = clamp(x, B[0], B[1]); p[1] = clamp(z, B[2], B[3]); measure(true); ui.map.setLine(pen.L, line().pts, ui.map.edit, SKI.layout(pen.L, line().it || [])); }, slide: (i, x, z) => { const n = pen.L.near(x, z), e = line().it[i]; if (!e) return; e[1] = Math.round(pen.L.k[n.i] * 1000) / 1000; ui.map.setLine(pen.L, line().pts, ui.map.edit, SKI.layout(pen.L, line().it)); }, end: () => { P.save(); showPen(); } } }); scout();
  }
  const snap = () => { const q = line(); pen.undo.push(JSON.stringify([q.pts, q.it || []])); if (pen.undo.length > 80) pen.undo.shift(); };
  // 加点、删点、倒过来以后，地形按它原来在山上的位置重新挂到线上
  function rehang(f) { const q = line(), L = pen.L, w = L && L.n > 1 ? (q.it || []).map(([k, t]) => { const i = SKI.itemAt(L, t); return [k, L.x[i], L.z[i]]; }) : []; f(); if (!w.length) return; measure(); const n = pen.L; q.it = n.n > 1 ? w.map(([k, x, z]) => { const b = n.near(x, z); return b.d < 80 ? [k, Math.round(n.k[b.i] * 1000) / 1000] : null; }).filter(Boolean) : []; }
  const tell = t => { pen.say = t; clearTimeout(pen.st); pen.st = setTimeout(() => { pen.say = ''; if (mode === 'map') ui.penSay(''); }, 4200); };
  function addPoint(x, z) {
    const B = SKI.LINE_BOX, q = line(); if (pen.day) { au.play('no', 1); tell($t('今天的线改不了。想改就先收进“画过的线”。')); showPen(); return; }
    if (pen.tool) { addItem(x, z); return; }
    if (x < B[0] || x > B[1] || z < B[2] || z > B[3] || q.pts.length >= 160) return; snap(); if (!q.g) { const b = near(x, z); if (b.d < Math.min(26, ui.map.view.m * 8)) { const p = b.R.point(b.s, 0); x = p.x; z = p.z; } } const n = pen.L && pen.L.n > 1 ? pen.L.near(x, z) : null;
    rehang(() => { if (n && n.d < ui.map.view.m * 9) q.pts.splice(Math.min(n.seg + 1, q.pts.length - 1), 0, [x, z]); else q.pts.push([x, z]); }); au.play('plant', .6); P.save(); showPen();
  }
  function addItem(x, z) {
    const q = line(), L = pen.L, no = t => { au.play('no', 1); tell(t); showPen(); }; if (!L || L.n < 2) return no($t('先画出线，再往线上摆。')); const n = L.near(x, z); if (n.d > ui.map.view.m * 26) return no($t('点在线上才放得住。'));
    const had = q.it || [], old = SKI.layout(L, had).filter(p => p.ok).length, it = had.concat([[pen.tool, Math.round(L.k[n.i] * 1000) / 1000]]); if (it.length > 60) return no($t('最多放六十个。')); if (SKI.crosses(L)) return no($t('线和自己交叉了，滑不通。')); { const p = SKI.layout(L, it).find(p => p.i === it.length - 1); if (p.why) return no($t(p.why)); } if (!SKI.layout(L, it).find(p => p.i === it.length - 1).ok || SKI.layout(L, it).filter(p => p.ok).length <= old) return no(pen.tool === 'av' ? $t('雪崩只能放一处，后面还要留够路。') : $t('这里放不下：离别的东西或线的两头太近。'));
    snap(); q.it = it; q.g = 1; au.play('plant', 1); P.save(); showPen();
  }
  function penGo() {
    const q = line(), l = pen.L, h = HOURS[free.hour], s = SKIES[free.sky], b = near(l.x[0], l.z[0]), g1 = l.spec.g && !SKI.crosses(l), o = Object.assign({ route: b.k.slice(0, 1), line: q, L: l, hour: h[0], moon: h[1], lst: h[2], sky: h[3], name: SKI.esc(q.name), sub: `${$t('{n} 公里', { n: (l.real / 1000).toFixed(2) })}　${$t('落差 {n} 米', { n: SKI.num(l.drop) })}　${$t(s[0])}`, brief: $t('顺着竹竿上的小灯往下滑，蓝灯是终点。') }, s[1]);
    if (g1) Object.assign(o, SKI.lineLevel(W, q, l), { brief: $t(SKI.RULE_TEXT[l.spec.r]) }); else o.at = { x: l.x[0], z: l.z[0], yaw: l.yaw(0) }; load(SKI.freeLevel(o));
  }
  // 慢活切成小段做，地图照样能拖
  function chew(it, done, tick) { const id = ++pen.job, f = () => { if (id !== pen.job || mode !== 'map') { if (pen.roll && id === pen.job) pen.roll = null; return; } const t = performance.now(); let r; do r = it.next(); while (!r.done && performance.now() - t < 14); if (r.done) done(r.value); else { tick(r.value); setTimeout(f, 0); } }; setTimeout(f, 0); }
  function scout() { // 停手半秒，试滑员就去滑一遍
    const q = line(), L = pen.L; clearTimeout(pen.tt); if (pen.roll) return; pen.job++; pen.p = 0; if (!q || !L || L.n < 2 || !L.spec.g || L.length < 260 || (q.tr && q.tr.k === L.key()) || SKI.crosses(L)) return;
    pen.tt = setTimeout(() => { if (mode !== 'map' || L !== pen.L) return; const lv = SKI.freeLevel(SKI.lineLevel(W, q, L, { route: near(L.x[0], L.z[0]).k.slice(0, 1) })); chew(SKI.trial(W, lv), v => { if (L !== pen.L) return; q.tr = Object.assign({ k: L.key() }, SKI.pickTr(v)); P.save(); showPen(); }, v => { pen.p = v.p; ui.trialAt(v.p); }); }, 420);
  }
  function rollLine(tier) {
    if (lines().filter(l => l.pts.length).length >= 40) { au.play('no', 1); tell($t('画过的线已经有四十条了，先删掉一条。')); showPen(); return; } pen.roll = { tier }; pen.tool = ''; const seed = Math.floor(Math.random() * 1e6); showPen();
    chew(SKI.roll(W, seed, tier), d => { pen.roll = null; if (!d) { au.play('no', 1); tell($t('这回没踩出能滑的线，再掷一次。')); showPen(); return; } newLine(); const q = line(); Object.assign(q, d, { name: $t('随机线 {n}', { n: seed % 9000 + 1000 }), tier, time: 0 }); free.hour = d.hour; free.sky = d.sky; pen.tab = 1; P.save(); au.play('ok', 1); showPen(); ui.map.frame(pen.L); }, () => 0);
  }
  function dayLine() {
    const d = SKI.dayOf(); pen.tool = ''; pen.ask = -1; pen.gone = null; const open = () => { pen.day = true; pen.undo = []; free.hour = P.S.day.hour | 0; free.sky = P.S.day.sky | 0; showPen(); ui.map.frame(pen.L); }; if (P.S.day && P.S.day.d === d && P.S.day.pts) { open(); return; }
    const D = SKI.daySeed(d); pen.roll = { tier: D.tier, day: 1 }; showPen(); chew(SKI.roll(W, D.seed, D.tier), v => { pen.roll = null; if (!v) { au.play('no', 1); showPen(); return; } P.S.day = Object.assign({}, v, { d, tier: D.tier, name: $t('今天的线'), time: 0 }); P.save(); open(); }, () => 0);
  }
  function penAct(v) {
    const [a, i] = v.split(':'), q0 = line(); if (a !== 'ask' && a !== 'keep') pen.ask = -1; if (a !== 'keep' && a !== 'back' && a !== 'tab' && a !== 'tool') pen.gone = null; if (pen.roll && a !== 'tab') return;
    if (a === 'tab') { pen.tab = +i; if (pen.tab !== 1) pen.tool = ''; showPen(); return; } if (a === 'tool') { pen.tool = pen.tool === i ? '' : i; au.play('tick', 1); showPen(); return; }
    if (a === 'day') { dayLine(); return; } if (a === 'roll') { rollLine(+i); return; }
    if (a === 'copy') { const d = P.S.day; if (!newLine()) { au.play('no', 1); return; } Object.assign(line(), JSON.parse(JSON.stringify({ pts: d.pts, it: d.it, g: 1, s: d.s, r: d.r, tr: d.tr, tier: d.tier })), { name: `${$t('今天的线')} ${d.d.slice(5)}` }); P.save(); showPen(); return; }
    if (pen.day && !['pick', 'new', 'go', 'keep', 'back'].includes(a)) { au.play('no', 1); tell($t('今天的线改不了。想改就先收进“画过的线”。')); showPen(); return; }
    if (a === 'pick') { pen.i = +i; pen.day = false; pen.undo = []; pen.tool = ''; } else if (a === 'new') { if (!newLine()) { au.play('no', 1); return; } pen.tab = 0; pen.tool = ''; } else if (a === 'undo') { const u = pen.undo.pop(); if (u) { const w = JSON.parse(u); q0.pts = w[0]; q0.it = w[1]; } } else if (a === 'flip') { snap(); rehang(() => q0.pts.reverse()); } else if (a === 'clear') { snap(); q0.pts = []; q0.it = []; }
    else if (a === 'wipe') { snap(); q0.it = []; } else if (a === 'groom') { snap(); if (+i) q0.g = 1; else { q0.g = 0; q0.it = []; } } else if (a === 'snow') { q0.s = +i; q0.g = 1; } else if (a === 'rule') { q0.r = +i; q0.g = 1; }
    else if (a === 'ask') { pen.ask = +i; showPen(); return; } else if (a === 'keep') { pen.ask = -1; showPen(); return; }
    else if (a === 'del') { const k = +i, q = lines()[k]; if (!q) return; lines().splice(k, 1); if (k < pen.i || pen.i >= lines().length) pen.i = Math.max(0, pen.i - 1); pen.undo = []; pen.gone = { q, k }; }
    else if (a === 'back') { if (pen.gone) { const k = Math.min(pen.gone.k, lines().length), e = lines().findIndex(l => !l.pts.length); if (e >= 0) lines().splice(e, 1); lines().splice(Math.min(k, lines().length), 0, pen.gone.q); pen.i = Math.min(k, lines().length - 1); pen.gone = null; pen.undo = []; } }
    else if (a === 'go') { live = false; P.save(); penGo(); return; } P.save(); showPen();
  }

  // ---------- 按钮 ----------
  let live = false;   // 自由滑途中打开的地图：关掉就回到原地接着滑
  function act(a, v, ev) {
    au.start(); if (a === 'hover') { au.play('tick', 1); return; } if (a !== 'set') au.play(a === 'buy' ? 'zip' : 'ok', 1);
    switch (a) {
      case 'duo': if (v === 'share') share(); else if (!v || mode !== 'duo') { if (v === 'room') { duo.act(v); break; } toDuo(); duo.show(v || (duo.st === 'idle' ? null : 'live')); } else duo.act(v); break;
      case 'home': case 'quit': if (a === 'quit' && level && level.live && where === 'stage') { duo.quit(); toDuo(); duo.show('live'); break; } if (a === 'home' && mode === 'duo') duo.keepName(); if (a === 'home' && mode === 'map' && live) { live = false; resume(); break; } if (mode === 'run' || mode === 'pause') au.hush(0); ui.fin('say', ''); ui.fin('do', ''); ui.fin('roll', ''); home(); break;
      case 'continue': plan = ui.next(P); load(plan); break;
      case 'map': unlock(); if (mode !== 'map') live = (mode === 'run' || mode === 'pause') && level.free; mode = 'map'; if (live && ui.cur !== 'map') { const s = stage.sim; choose(s.x, s.z, $t('你在这儿')); } if (!live) toCamp(); ui.s.map.querySelector('.back').textContent = live ? $t('接着滑') : $t('回营地'); if (v === 'free') { if (!freePick) { const p = SKI.getRoute(W, 'S').point(4, 0); choose(p.x, p.z, $t('峰顶')); free.pick = 0; } showFree(); } else if (v === 'pen') { pen.ask = -1; pen.gone = null; pen.tool = ''; pen.roll = null; if (level && level.line) { const k = lines().indexOf(level.line); pen.day = level.line === P.S.day; if (k >= 0) pen.i = k; } showPen(); if (live) ui.map.pin(stage.sim.x, stage.sim.z); } else { ui.drawMap(W); plan = plan || ui.next(P); ui.levels(P, plan.id); } break;
      case 'level': plan = SKI.LEVELS.find(l => l.id === +v); ui.levels(P, plan.id); break;
      case 'play': plan = SKI.LEVELS.find(l => l.id === +v); if (P.unlocked(plan.id)) load(plan); else au.play('no', 1); break;
      case 'drop': { const [k, s, n] = DROPS[+v], p = SKI.getRoute(W, k).point(s, 0); free.pick = +v; choose(p.x, p.z, $t(n)); showFree(); break; }
      case 'fh': case 'fs': free[a === 'fh' ? 'hour' : 'sky'] = +v; if (ui.s.map.classList.contains('pen')) showPen(); else showFree(); break; case 'pen': penAct(v); break; case 'freego': freeGo(); break;
      case 'gear': back = mode === 'res' ? 'res' : mode === 'map' ? 'map' : 'home'; toCamp(); mode = 'gear'; dress(gearId, undefined, back !== 'home'); break;
      case 'ride': case 'cut': { P.S.gear[a] = +v; P.save(); au.play('tick', 1); if (mode === 'gear') dress(a === 'ride' ? (+v ? 'board' : 'ski') : gearId); else if (mode === 'duo') { duo.tell(); duo.refresh(); } else if (ui.s.map.classList.contains('pen')) showPen(); else if (ui.s.map.classList.contains('free')) showFree(); else ui.levels(P, plan.id); break; }
      case 'gearpick': dress(v); break; case 'fit': dress(gearId, +v); au.play('tick', 1); break;
      case 'buy': { const r = P.buy(v); if (r) { dress(v); if (r.ach.length) au.play('relic', 1); } else au.play('no', 1); break; }
      case 'gearback': camp.unwear(P.S.gear); if (back === 'res' && last) { stage.revive(); where = 'stage'; mode = 'res'; if (level.line) ui.lineResult(level, last[0], last[1]); else ui.result(level, last[0], last[1], why); rep = new SKI.Replay(stage, ui.s.res.querySelector('.trk')); rep.t = rep.dur; } else if (back === 'map') act('map', 'levels'); else home(); break;
      case 'book': if (mode === 'pause') bookFrom = 'pause'; else if (mode !== 'book') { bookFrom = 'home'; toCamp(); camp.gear = null; } mode = 'book'; ui.book(P, v || 'seen'); break;
      case 'bookback': P.save(); apply(); if (bookFrom === 'pause') { mode = 'run'; pause(); } else home(); break;
      case 'resume': resume(); break;
      case 'retry': if (where !== 'stage') { load(level); go(); } else { stage.retry(P.S.gear, level.free ? {} : P.had(level.id)); if (level.free && flag && !level.line) level.at = flag; ready(); go(); } break;
      case 'onward': if (where !== 'stage') { load(level); go(); } else keepOn(); break;
      case 'supper': eat(); break;
      case 'lang': if (v !== SKI.lang) SKI.setLang(v).then(ok => { if (!ok) return; P.S.set.lang = v; P.save(); freePick = null; ui.relang(); wireMap(); wireDuo(); if (mode === 'book') ui.book(P, 'set'); else home(); }); break;
      case 'zoom': if (+v) ui.map.zoom(+v, innerWidth * .5, innerHeight * .5); else ui.map.reset(); break;
      case 'set': { const i = v.indexOf(':'), k = v.slice(0, i), x = +v.slice(i + 1); set()[k] = x; ui.setVal(k, x); apply(); break; }
      case 'wx': set().wx = v; P.save(); au.play('tick', 1); ui.levels(P, plan.id); break;
      case 'rival': set().rival = v; P.save(); au.play('tick', 1); if (ui.s.map.classList.contains('pen')) showPen(); else ui.levels(P, plan.id); break;
      case 'opt': { const [k, x] = v.split(':'); set()[k] = x === 'true' ? true : x === 'false' ? false : x; if (k === 'quality') { Q.t = 0; set().gpu = 0; Q.lv = null; } apply(); P.save(); ui.book(P, 'set'); break; }
      case 'desk': toHost(v === 'quit' ? 'quit' : v === 'full1' ? 'full:1' : 'full:0'); break;
      case 'export': { const b = new Blob([P.export()], { type: 'application/json' }), l = document.createElement('a'); l.href = URL.createObjectURL(b); l.download = $t('夜下珠峰-存档') + '.json'; l.click(); setTimeout(() => URL.revokeObjectURL(l.href), 4000); break; }
      case 'import': { const f = document.createElement('input'); f.type = 'file'; f.accept = '.json,application/json'; f.onchange = () => { const q = f.files[0]; if (q) q.text().then(t => { try { P.import(t); apply(); ui.book(P, 'set'); alert($t('存档导入好了。')); } catch (e) { alert($t('没能导入：') + e.message); } }); }; f.click(); break; }
      case 'wipe': if (confirm($t('清空全部存档？纪录、装备、见闻都会没有，而且找不回来。'))) { P.reset(); where = ''; home(); } break;
      default:
    } void ev;
  }
  const wireDuo = () => { const d = ui.s.duo; d.addEventListener('change', e => { if (e.target.matches('input.me') && duo.keepName() && duo.tab === 'out') duo.outPage(); }); d.addEventListener('dragover', e => e.preventDefault()); d.addEventListener('drop', e => { e.preventDefault(); const f = e.dataTransfer && e.dataTransfer.files[0]; if (f && duo.tab === 'in') duo.file(f); }); d.addEventListener('focusin', e => { if (e.target.matches('textarea[readonly]')) e.target.select(); }); };
  ui.act = act; const wireMap = () => { const pp = ui.s.map.querySelector('.paper'); if (pp._wired) return; pp._wired = 1; pp.addEventListener('contextmenu', e => { e.preventDefault(); if (!ui.s.map.classList.contains('pen') || pen.day) return; const h = e.target.closest && e.target.closest('.hd g'), t = e.target.closest && e.target.closest('.it g'); if (t) { snap(); line().it.splice(+t.dataset.i, 1); au.play('tick', 1); P.save(); showPen(); } else if (h) { snap(); rehang(() => line().pts.splice(+h.dataset.i, 1)); au.play('tick', 1); P.save(); showPen(); } }); ui.s.map.addEventListener('change', e => { if (e.target.matches('input.nm')) { const t = e.target.value.trim(); if (t && !pen.day) line().name = t; P.save(); showPen(); } }); pp.addEventListener('click', e => { if (ui.s.map.classList.contains('pen')) { addPoint(...ui.toWorld(e)); return; } if (!ui.s.map.classList.contains('free')) { const [x, z] = ui.toWorld(e), b = near(x, z); if (b.d < 260) { const L = SKI.LEVELS.filter(l => l.route === b.k || l.alts.includes(b.k)); const q = L.find(l => l.route === b.k && b.s >= l.s0 && b.s <= l.s1) || L[0]; if (q) act('level', q.id); } return; } const [x, z] = ui.toWorld(e); if (x < -9900 || x > 5900 || z < -7400 || z > 8400) return; free.pick = -1; choose(x, z); au.play('ok', 1); showFree(); }); };

  // ---------- 和朋友比 ----------
  let duo = null; 
  function toDuo() { unlock(); if (where === 'stage') au.hush(0); toCamp(); camp.gear = null; mode = 'duo'; }
  function share() { const r = lastRun; toDuo(); duo.extra = null; if (r) { const L = r.level, q = L.line ? L.line : P.S.levels[L.id] || {}, id = L.line ? L.line === P.S.day ? 'D' : 'P' + P.S.lines.indexOf(L.line) : 'L' + L.id; if (Math.abs((q.time || 0) - r.t) < .006) duo.sel = id; else { duo.extra = Object.assign({ id: 'X', name: (L.line ? L.line.name : L.name) + '　' + $t('这一次'), t: r.t, g: r.g, land: SKI.LAND }, L.line ? { pts: L.line.pts, sp: SKI.specOf(L.line), ln: L.line.name } : { lv: L.id }); duo.sel = 'X'; } } duo.show('out'); }
  const app = {
    P, ui, au, mode: () => mode, toDuo, lineKey: (pts, sp) => new SKI.Line(W, pts, sp && sp.g ? [] : famOf(pts[0]), sp).key(), lineAt: pts => { const l = new SKI.Line(W, pts, famOf(pts[0])); return l.n > 1 && l.length > 60 ? { x: l.x[0], z: l.z[0] } : null; }, startOf: id => { const L = SKI.level(id); return SKI.getRoute(W, L.route).point(L.s0 + (L.s0 === 0 ? 3 : 0), 0); },
    goto(f) { if (f.lv) { plan = SKI.level(f.lv); act('map', 'levels'); } else { const i = lines().findIndex(l => l.pts.length > 1 && 'P' + app.lineKey(l.pts, SKI.specOf(l)) === f.k); if (i >= 0) { pen.i = i; pen.day = false; } act('map', 'pen'); } },
    wait: t => { ui.num('…', t); }, num: (n, end) => { ui.num(n, end ? '' : locked ? '' : $t('点一下画面，鼠标就能转向')); au.play(end ? 'chime' : 'tick', 1); if (end) setTimeout(() => ui.s.num.classList.remove('on'), 700); }, say: (t, ms) => ui.say(t, ms || 3200),
    race(id, G, k, w) { level = Object.assign({}, SKI.level(id), { live: 1, w }); noRep(); supper = null; stage.load(level, G, {}); where = 'stage'; const s = stage.sim, r = stage.course.route, s0 = s.s, p = r.point(s0, -k * 1.3); s.place(r, s0, k * 1.3, 0); stage.reset(); stage.gaze = null; ready(); const L = new SKI.Live(W, p, () => 0); stage.race = L; stage.rivalC = RIVAL.friend; stage.rivalWho = duo.who(); return L; },
    ready: () => 0, start() { if (mode === 'ready') { go(); ui.s.num.classList.add('on'); } },
  };

  // ---------- 早饭 ----------
  function eat() { if (where !== 'stage' || level.id !== 11) { stage.load(SKI.level(11), P.S.gear, {}); level = SKI.level(11); where = 'stage'; } supper = new SKI.Supper(stage, ui, au, { suit: P.S.gear.suit, done: credits }); mode = 'eat'; ui.show('fin'); ui.fin('roll', ''); lock(); }
  function credits() { mode = 'credits'; const a = P.ending(), S = P.S, q = S.levels[11] || {}, st = S.stats; ui.fin('say', ''); ui.fin('do', ''); ending = { t: 0, i: -1, a, L: [[`<div class="logo">${SKI.title(SKI.lang)}</div>`, 5], [`${$t('从 8848.86 米到 5364 米')}<br><small>${q.time ? $t('最快的一次，用了 {n}', { n: SKI.fmtTime(q.time) }) : ''}</small>`, 5], [$t('这些天你一共下降了 {n} 米，摔了 {k} 次', { n: `<b>${SKI.num(st.drop)}</b>`, k: `<b>${st.falls}</b>` }), 5], [$t('看见了 {a} 样东西，捡回 {b} 件旧物，带下山 {c} 件垃圾', { a: `<b>${Object.keys(S.seen).length}</b>`, b: `<b>${Object.keys(S.relics).length}</b>`, c: `<b>${st.junk}</b>` }), 5.5], [`<small>${$t('山形来自 Copernicus DEM')}<br>${SKI.DEM[0]}</small>`, 5], [$t('睡吧。锅里还有。'), 6]] }; }
  function endCredits() { ui.fin('roll', ''); au.hush(0); where = ''; home(); }

  // ---------- 滑行中的事件 ----------
  const WHY = { crevasse: '掉进冰裂缝了', cliff: '前面是悬崖', wall: '撞上了岩壁', slip: '板刃没咬住', balance: '重心丢了', impact: '落得太重', twist: '没转回来', flip: '没翻过来', serac: '撞上冰塔', cornice: '雪檐断了', ice: '被落冰砸中', rock: '撞上石头', climber: '撞到人了', tent: '撞上帐篷' }; SKI.whyText = w => $t(WHY[w] || '摔倒');
  const muse = new SKI.Muse(); let tip = {};
  const dirTo = p => { const C = stage.cam, d = [p[0] - C[0], p[1] - C[1], p[2] - C[2]], l = Math.hypot(...d) || 1; return d.map(x => x / l * 7); };   // 只要方向，不要远近
  const once = (k, t, ms) => { if (tip[k] || P.S.stats.runs > 6) return; tip[k] = 1; ui.say(t, ms || 4200); };
  const teach = (k, t) => { const T = P.S.tips; if ((T[k] || 0) >= 3) return; T[k] = (T[k] || 0) + 1; ui.say(t, 4200); };   // 每种危险只提醒头三回
  function events(ev) {
    const s = stage.sim; for (const e of ev) switch (e.t) {
      case 'breath': au.play('breath', e.k); break; case 'push': au.play(e.board ? 'scoot' : 'push', .8); break; case 'switch': au.play('switch', 1); break; case 'airbag': au.play('airbag', 1); ui.say(e.n ? $t('气囊鼓起来了，把你托在雪面上。还能再用 {n} 次。', { n: e.n }) : $t('气囊鼓起来了，把你托在雪面上。这是最后一次。'), 4200); break; case 'plant': au.play('plant', .9, [e.side * .8, -1, -.6]); break; case 'sound': au.play(e.name, e.k, e.rel); break;
      case 'bump': au.play('bump', sat(.3 + e.v * .1)); break; case 'pop': au.play('pop', 1); break; case 'land': au.play('land', sat(.25 + e.hit / 10)); if (e.air > 1.2) muse.on('land'); break; case 'pole': au.play('metal', .5); break; case 'gate': if (e.ok) au.play('gate', 1, [0, 0, 0], e.n); break;
      case 'dogfar': ui.say($t('跟丢了。听着叫声往那边滑，它停下来等你了。'), 3400); break; case 'dogback': ui.say($t('跟上了。'), 1600); break;
      case 'batt': au.play('o2', 1); once('batt', $t('换上一节电池。')); break; case 'low': au.play('breath', .6); ui.say($t('头灯快没电了。前面有发绿光的电池。'), 3000); break; case 'dark': au.play('no', 1); ui.say(level.dark ? $t('灯灭了。只剩星光。') : $t('灯灭了。只剩月光。'), 3000); muse.on('dark'); break;
      case 'crash': au.play(e.why === 'crevasse' || e.why === 'cliff' ? 'fall' : 'crash', 1); if (WHY[e.why]) ui.say(SKI.whyText(e.why), 2200); break; case 'serac': au.play('crack', 1); once('serac', $t('听见裂响就赶紧过去。')); break; case 'thud': au.play('thud', sat(1.3 - e.near / 80)); break; case 'avalanche': au.play('boom', 1); ui.say($t('整面坡都松了。别停。'), 3600); break;
      case 'act': au.play(e.k === 'blast' ? 'boom' : 'crack', e.k === 'blast' ? 1 : .9, e.k === 'blast' ? undefined : [-.8, -.4, .6]); teach(e.k, { cornice: $t('雪檐裂开了。往里靠，或者比它快。'), ice: $t('上面在掉冰。看准了再过。'), blast: $t('那边整面山壁塌了。气浪几秒就到，按住 W，别停。') }[e.k]); break; case 'blast': au.play('thud', 1); muse.on('slide'); break;
      case 'o2': au.play('o2', 1); break; case 'relic': { au.play('relic', 1); const x = SKI.RELICS.find(q => q.level === level.id); if (x && !P.S.relics[x.id]) ui.note($t('捡到一件旧物'), x.name, x.text); break; } case 'junk': au.play('pick', 1); break;
      case 'skill': case 'trick': ui.skill(e); break; case 'bank': ui.chainEnd(e); if (e.sum > 400) { au.play('chime', sat(e.sum / 4000)); muse.on('trick'); } break; case 'chainlost': if (e.sum) ui.chainEnd(e, true); break;
      case 'rope': au.play('rope', 1); ui.say($t('安全绳把你拉回了刀脊上。'), 2600); break;
      case 'noroad': ui.say($t('从这儿往下接不上路。再按一次 R，直接回到最近的路上。'), 5200); break; case 'past': ui.say($t('歇了口气，从坎下面接着滑。'), 3200); break;
      case 'stuck': ui.say($t('卡住了？按 R 回到好滑的地方。'), 4200); break;
      case 'line': if (e.R && SKI.ROUTES[e.R.key]) ui.say(SKI.ROUTES[e.R.key].name, 2600); break; case 'place': if (!passed[e.name + stage.sim.time]) ui.place(e.name, Math.round(e.alt || toAlt(s.y))); break; case 'off': if (!level.free) once('off', $t('离开路线也没关系，哪儿都能滑。按 R 能回去。'), 4200); break;
      case 'sight': { const q = SKI.SIGHTS.find(x => x.id === e.id); if (!q) break; const at = stage.life.at[e.id]; ui.spot.show(q.id, q.name); if (P.see(e.id)) { au.play('sight', 1, at ? dirTo(at.p) : null); ui.note($t('见闻') + `　${Object.keys(P.S.seen).length} / ${SKI.SIGHTS.length}`, q.name, SKI.firstLine(q.text), SKI.sightIcon(q.id, 1, 72)); seenRun.push(q.id); if (BEAST.includes(q.id)) muse.on('beast'); } break; }
      case 'start': muse.begin({ mute: ends(level) }); break; case 'respawn': muse.on('fall'); break; case 'dry': once('dry', $t('氧气用完了。冰坡上那些发蓝光的瓶子能换。'), 4600); break; case 'cold': once('cold', $t('手开始发僵。少摔，早点往下走。'), 4200); break; case 'buried': why = 'buried'; break; case 'frozen': why = 'cold'; break; case 'finish': doneT = .001; resT = 0; au.play('chime', .5); if (!ends(level)) { au.cadence(); muse.on('end'); } break; default:
    }
  }
  const BASE = [-6860, SKI.toY(5330), -1700], ends = lv => lv.id === 11;
  function run(dt) {
    const s = stage.sim, i = input(); if (g.__bot && (s.phase === 'run' || s.phase === 'crash')) Object.assign(i, g.__bot(s)); if (doneT) { i.turn = 0; i.go = !lineRun; i.brake = lineRun ? doneT > 1 : ends(level) ? s.v > 3 : false; } events(stage.update(dt, i)); au.ski(dt, stage); if (lineRun && s.phase === 'run' && s.went && lineRun.update(s, dt)) { s.finish(); doneT = .001; resT = 0; au.play('chime', .5); au.cadence(); }
    let gap = '', ahead = false; if (rival && (!level.free || lineRun) && s.phase === 'run') { const at = lineRun ? lineRun.p : s.main; const m = Math.round((stage.race.progress(stage.race.tau(s.time)) - at) * (lineRun ? SKI.LINE_DS : 1)), n = Math.abs(m); gap = n < 2 ? $t('并排') : $t(m > 0 ? $t('幻影在前 {n} 米') : $t('幻影在后 {n} 米'), { n }); ahead = m < 0; if (s.went && n > 3) { const k = m > 0 ? 1 : -1; if (side && k !== side && s.time > sideT) { sideT = s.time + 7; ui.say(rival.f ? $t(k < 0 ? $t('超过{n}了。') : $t('{n}又到前面去了。'), { n: SKI.rivalName(rival) }) : k < 0 ? $t('超过以前的自己了。') : $t('它又到前面去了。'), 2200); au.play(k < 0 ? 'sight' : 'push', 1); } side = k; } } if (level.live) { const q = duo.gap(s); if (q) { gap = q.text; ahead = q.ahead; } } ui.hud(s, { free: level.free, line: !!lineRun, off: lineRun ? lineRun.d : 0, gap, ahead });
    const alt = toAlt(s.y), low = sat((7900 - alt) / 2500), fin = ends(level) ? smooth(9300, 10500, s.main) : 0; ui.s.hud.style.opacity = fin ? 1 - fin * .92 : ''; 
    music(dt, s, fin, low);
    if (set().radio && !level.live) { const w = muse.step(dt, { alt, v: s.v, still: s.went && s.v < .6 && s.grounded, wx: s.wx ? SKI.weatherKind(s.wx, stage.wxI) : '', busy: ui.h.say.classList.contains('on') || !s.grounded || s.phase !== 'run' && !doneT, dog: !!level.dog, board: !!P.S.gear.ride, rival: !!(rival && !rival.f && gap && !ahead) }); if (w) { ui.mutter($t(w, { n: s.falls })); au.play('breath', .3); } }
    if (s.time > 1.5 && s.time < 1.6 && level.id === 1) once('turn', $t('看哪儿就往哪儿滑。按住 W 才往前走，松开会慢慢停下，S 急刹。'), 5200);
    if (s.phase === 'run' && s.v < .6 && s.grounded && !i.go) { if ((idleT += dt) > 2.2 && !idleS) { idleS = 1; ui.say(s.went ? $t('按住 W 接着滑。') : $t('按住 W 出发。'), 3600); } } else if (i.go) idleT = idleS = 0;
    if (!s.grounded && s.airT > .38 && s.left > .3 && (P.S.tips.air || 0) < 3 && !tip.air) { tip.air = 1; P.S.tips.air = (P.S.tips.air || 0) + 1; ui.say(P.S.tips.air < 2 ? $t('腾空了：S 后空翻，W 前空翻，A D 转体，E Q X Shift 摆动作。落地前松手。') : $t('腾空时试试 S、W、A D、E、Q、X、Shift。'), 5200); }
    if (doneT) { doneT += dt; if (onward) doneT = 0; if (doneT > (ends(level) ? 5.2 : 2.7)) { doneT = 0; finish(); return; } } if (s.phase === 'fail') { failT += dt; if (failT > 2.2) { failT = 0; finish(); return; } } else failT = 0; stage.draw(dt); { const nm = level.live ? !duo.alone && duo.raw() : rival && rival.f ? rival.n || $t('朋友') : '', G = nm && stage.vw && stage.vw.ghost; ui.tag(nm, G ? R.project([G.p[0], G.p[1] + 2.15 + G.far * .012, G.p[2]]) : null, G ? G.far : 0); } if (s.wx && s.wx.w && stage.wxI !== wxI) { if (SKI.weatherKind(s.wx, wxI) !== SKI.weatherKind(s.wx, stage.wxI) && s.phase === 'run' && !doneT) ui.say($t(SKI.weatherTurn(s.wx, stage.wxI)), 3000); wxI = stage.wxI; } ui.spot.guide(stage, doneT ? null : s.guide(dt)); ui.spot.update(stage, dt, set().point !== false && s.phase === 'run' && s.time > 3 && !doneT ? stage.life.hint(P.S.seen) : null, p => { au.play('look', 1, dirTo(p)); teach('way', $t('镜片边上亮起的箭头：那边有你还没见过的东西。')); });
  } let failT = 0;

  // ---------- 主循环 ----------
  let lastT = 0; const frame = now => {
    requestAnimationFrame(frame); const raw = Math.min(.1, (now - lastT) / 1000) || .016; lastT = now; if (g.__hold) return; tick(Math.min(.05, raw)); pace(raw);
  };
  function tick(dt) {
    if (mode === 'load') return; if (level && level.live && where === 'stage') duo.tick(stage.sim); if (mode === 'run') run(dt); else if (mode === 'ready') { const i = input(); events(stage.update(dt, { turn: 0, go: false, brake: false, edge: false, jump: false, grab: false, dx: 0, dy: 0, free: false })); void i; au.ski(dt, stage); music(dt, stage.sim, 0, 0); stage.draw(dt); } else if (mode === 'pause' || (mode === 'book' && bookFrom === 'pause')) { M.dx = M.dy = 0; stage.draw(0); au.calm(.2, 0); } else if (mode === 'res' && where === 'stage') { events(stage.update(dt, { turn: 0, free: false, dx: M.dx * 0, dy: 0 })); M.dx = M.dy = 0; if (rep && rep.on) rep.draw(dt); else stage.draw(dt); au.ski(dt, stage); campMusic((resT += dt) > 2.4 ? 1 : 0); }
    else if (mode === 'eat' || mode === 'credits') { const i = input(); au.score(0); supper.update(dt, i); if (mode === 'eat') supper.draw(dt); else { ending.t += dt; roll(dt); if (supper) supper.draw(dt); } } else if (mode === 'map') { M.dx = M.dy = 0; au.calm(.3, .1); campMusic(); }
    else { camp.update(dt, { dx: M.dx, dy: M.dy }); M.dx = M.dy = 0; camp.draw(dt); au.calm(.32, .55); if (au.on) au.ears(camp.yaw, .1); campMusic(); } if (shot) { shot = false; photo(); }
  }
  // 配乐：每一关放自己的曲子；自由滑和自己画的线看脚下有多陡，越难换越紧的曲子，每首放一阵子也会换
  const band = { e: 0, x: 0, deg: 0, tier: -1, want: 0, wT: 0, T: 0, id: 0, last: [] };
  function pickSong(t) { const all = SKI.Score.TIERS[t], q = all.filter(i => !band.last.includes(i)), id = (q.length ? q : all)[Math.random() * (q.length || all.length) | 0]; band.tier = t; band.T = band.wT = 0; band.id = id; band.last = [id, ...band.last].slice(0, 3); }
  function music(dt, s, fin, low) {
    if ((musT -= dt) > 0) return; const T = .1; musT = T; if (!au.on) return; const B = band, h = (x, z) => W.height(s.x + x, s.z + z), deg = Math.atan(Math.hypot(h(12, 0) - h(-12, 0), h(0, 12) - h(0, -12)) / 24) * 57.3, live = mode === 'run' && s.phase !== 'fail', v = live ? s.v : 0;
    B.deg = B.tier < 0 ? deg : damp(B.deg, deg, .45, T); const e = sat((v - 1.5) / 27) * .82 + .18 * smooth(18, 42, B.deg) * sat(v / 6); B.e = damp(B.e, e, e > B.e ? .9 : .45, T);
    const x = level.dark ? stage.eyes || 0 : Math.max(s.ava ? sat(1.15 - s.lead / 230) : 0, .7 * s.hypoxia, .8 * (stage.quake || 0)); B.x = level.dark ? x : damp(B.x, x, x > B.x ? 3 : .5, T);
    let id = level.id; if (level.free || lineRun) { const t = SKI.Score.tierOf(B.deg, v, s.ice, s.ava ? 1 : 0); B.T += T; if (t !== B.want) { B.want = t; B.wT = 0; } else B.wT += T; if (B.tier < 0) { pickSong(t); B.T = 9; } else if (t !== B.tier && B.wT > (t > B.tier ? 3.5 : 7) && B.T > 16) pickSong(t); else if (B.T > 150 && au.sc && au.sc.k === 0) pickSong(B.tier); id = B.id; }
    au.score(!live && mode === 'run' || fin > .15 ? 0 : id, { e: B.e, x: B.x, pg: sat((s.main - (level.s0 || 0)) / ((level.s1 || 1) - (level.s0 || 0))), air: live && !s.grounded && s.airT > .3 && s.phase === 'run', dull: s.phase === 'crash' && s.crashT < 1.2 });
    // 曲子歇气的时候才听得见远处的琴：越往下越清楚，方向就是大本营
    const C = stage.cam, rel = [BASE[0] - C[0], BASE[1] - C[1], BASE[2] - C[2]], w = au.resting() ? smooth(.05, .45, noise(stage.time * .021, 5) + .3) * (1 - .6 * sat(s.v / 34)) : 0; if (!w && !fin) for (const k in au.layers) au.layers[k] *= .8; au.setMusic(fin > .6 ? 'near' : 'far', rel); au.tune({ pluck: w * lerp(.10, .55, low) + fin * .5, lead: w * smooth(.45, .9, low) * .5 + fin * .4, pad: fin * .3, hum: fin * .35 }, 64);
  }
  function campMusic(k0) { au.score(0); if (k0 !== undefined) { au.setMusic('near'); au.tune({ pluck: .46 * k0, lead: 0, pad: .30 * k0, hum: 0 }, 60); return; } const n = doneN(), k = P.S.ended ? 1 : 0; au.setMusic('near'); au.tune({ pluck: .60, lead: k ? .7 : smooth(2, 7, n) * .55, pad: k ? .5 : smooth(4, 10, n) * .4, hum: k ? .55 : 0 }, 60); }
  function roll() { const E = ending; let t = 1.6, i = 0; for (; i < E.L.length; i++) { if (E.t < t + E.L[i][1]) break; t += E.L[i][1]; } if (E.t > 1.6 && i !== E.i) { E.i = i; if (i >= E.L.length) { endCredits(); return; } ui.fin('roll', ''); setTimeout(() => mode === 'credits' && ending.i === i && ui.fin('roll', E.L[i][0], (E.L[i][1] - 1.9) * 1000), 700); } }
  function photo() { try { canvas.toBlob(b => { if (!b) return; const l = document.createElement('a'), d = new Date(); l.href = URL.createObjectURL(b); l.download = `${$t('夜下珠峰')}-${d.getMonth() + 1}${String(d.getDate()).padStart(2, '0')}-${d.getHours()}${String(d.getMinutes()).padStart(2, '0')}${String(d.getSeconds()).padStart(2, '0')}.png`; l.click(); setTimeout(() => URL.revokeObjectURL(l.href), 4000); }); ui.say($t('拍下来了。'), 1600); } catch (e) { /* 没有就算了 */ } }

  async function boot() {
    await SKI.setLang(P.S.set.lang || SKI.guessLang()); if (SKI.lang !== 'zh') ui.relang(); wireMap(); ui.show('load'); ui.loading(0, $t('正在上山')); const nap = ms => new Promise(r => setTimeout(r, ms || 0));
    try {
      if (!g.TERRAIN) throw new Error($t('地形数据没有读到。')); await nap(30); W = await SKI.World.create(g.TERRAIN); ui.loading(.18, $t('展开地形')); await nap(10);
      R = new SKI.Renderer(canvas); ui.gpu = R.gpu; let Ms; await R.init(W, async (p, t, ms) => { ui.loading(.18 + p * .62, t); await nap(ms || 0); }, async () => { ui.loading(.27, $t('收拾装备')); await nap(10); Ms = await SKI.People.load(SKI.buildModels()); await nap(0); SKI.HERO.core(SKI.HERO.styOf(P.S.gear.suit || 0)); }); for (const k in Ms) R.addMesh(k, Ms[k]); ui.loading(.95, $t('点上火')); await nap(10);
      stage = new SKI.Stage(R, W); camp = new SKI.Camp(R, W); duo = new SKI.Duo(app); wireDuo(); kitDrag(); apply(); ui.loading(1, $t('到了')); toCamp(); camp.update(.016, {}); camp.draw(.016); await nap(350); home(); requestAnimationFrame(t => { lastT = t; frame(t); });
      g.__ski = { get mode() { return mode; }, get stage() { return stage; }, get camp() { return camp; }, get supper() { return supper; }, get level() { return level; }, R, W, P, ui, au, act, tick, go, eat, finish, get rep() { return rep; }, Q, K, M, choose, free, pen, addPoint, get lineRun() { return lineRun; }, get duo() { return duo; }, SKI };
    } catch (e) { console.error(e); ui.fail(`${$t('没能打开。')}\n${/webgl/i.test(e.message) ? $t('这台设备的浏览器不支持 WebGL2，换新版 Chrome 或 Edge，并打开硬件加速试试。') : e.message}`); }
  }
  boot(); void wrap;
})(window);
