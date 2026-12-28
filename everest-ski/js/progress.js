// 存档：金钱、装备、每关纪录、目标、成就、旧物、见闻。只有数据和规则，不碰界面。
(function (g) {
  'use strict';
  const SKI = g.SKI, KEY = 'everest-ski-v1';
  const $t = (s, o) => SKI.t(s, o);
  const MEDAL_K = [.5, 1, 1.3, 1.6];

  // ---------- 成就 ----------  t(存档, 这一局的结果)
  const lv = (S, id) => S.levels[id] || {}, all = (S, f) => SKI.LEVELS.every(l => f(lv(S, l.id))), lineN = S => SKI.LEVELS.reduce((n, l) => n + (l.id === 11 ? 0 : (lv(S, l.id).lines || []).filter(k => k !== l.route).length), 0);
  const ACH = SKI.ACHIEVEMENTS = [
    ['first', '走下峰顶', '第一次滑完任意一关', (S, r) => r.finished],
    ['south', '南坡之夜', '滑完南坡五关', S => [1, 2, 3, 4, 5].every(i => lv(S, i).medal)],
    ['north', '翻到北边', '滑完北坡三关', S => [8, 9, 10].every(i => lv(S, i).medal)],
    ['home', '第一口热乎的', '滑到大本营，坐下来吃完那顿饭', S => S.ended > 0],
    ['gold1', '干净利落', '拿到第一块金牌', S => SKI.LEVELS.some(l => lv(S, l.id).medal === 3)],
    ['goldall', '一夜无眠', '每一关都拿到金牌', S => all(S, q => q.medal === 3)],
    ['v120', '120', '时速超过 120 公里', (S, r) => r.maxSpeed >= 120],
    ['v140', '贴着声音走', '时速超过 140 公里', (S, r) => r.maxSpeed >= 140],
    ['v155', '比风快', '时速超过 155 公里', (S, r) => r.maxSpeed >= 155],
    ['air2', '两秒钟的安静', '一次腾空超过 2 秒', (S, r) => r.maxAir >= 2],
    ['air3', '脚下没有东西', '一次腾空超过 3 秒', (S, r) => r.maxAir >= 3],
    ['flip', '星空在脚下', '落稳一个空翻', (S, r) => r.flips >= 1],
    ['spin', '转一圈看风景', '落稳一次 720 度转体', (S, r) => r.maxSpin >= 700],
    ['chain', '一口气', '单次连段 10000 分', (S, r) => r.chain >= 10000],
    ['nobrake', '刹车是什么', '不踩刹车滑完任意一关', (S, r) => r.finished && r.brakeTime < .3],
    ['o2full', '省着喘气', '死亡地带到终点时余氧超过 70%', (S, r) => r.finished && r.level === 2 && r.o2 >= .7],
    ['warm', '还热着', '风暴关到终点时体温高于六成', (S, r) => r.finished && r.level === 8 && r.warm >= .6],
    ['lead', '它追不上我', '始终领先雪崩 70 米滑完北壁', (S, r) => r.finished && r.level === 9 && r.minLead >= 70],
    ['ice', '冰瀑医生的学徒', '昆布冰瀑里不掉缝、不摔倒', (S, r) => r.finished && r.level === 5 && !r.crevasse && !r.falls],
    ['arch', '穿针', '一局里钻过 2 道冰拱', (S, r) => r.arches >= 2],
    ['lines9', '没有唯一的路', '滑过 9 条不同的岔线', S => lineN(S) >= 9],
    ['linesall', '整座山都认得', '滑遍每一关的每一条岔线', S => lineN(S) >= SKI.LEVELS.reduce((n, l) => n + (l.id === 11 ? 0 : l.alts.length), 0)],
    ['relic3', '有人来过', '找到 3 件旧物', S => Object.keys(S.relics).length >= 3],
    ['relicall', '他们留下的', '找到全部旧物', S => Object.keys(S.relics).length >= SKI.RELICS.length],
    ['clean', '带下山去', '捡回 20 只废氧气瓶和空罐', S => S.stats.junk >= 20],
    ['see6', '抬头看看', '记下 6 条见闻', S => Object.keys(S.seen).length >= 6],
    ['seeall', '守夜人', '记满见闻录', S => !!SKI.SIGHTS && Object.keys(S.seen).length >= SKI.SIGHTS.length],
    ['gear', '该换的都换了', '每件装备都升到第三档', S => SKI.GEAR.every(q => (q.id === 'ski' || q.id === 'board' ? Math.max(S.gear.ski || 0, S.gear.board || 0) : S.gear[q.id] || 0) >= 2)],
    ['gearmax', '远征级', '任意一件装备升到顶', S => SKI.GEAR.some(q => S.gear[q.id] >= SKI.TOP)],
    ['board1', '侧着身下山', '踩单板滑完任意一关', (S, r) => r.finished && r.ride === 1],
    ['airbag', '浮在雪上', '被雪崩追上，靠气囊逃出来，还滑到了终点', (S, r) => r.finished && r.saved > 0],
    ['maker', '造山的人', '滑完一条自己摆了八处地形的线', (S, r) => !!r.line && r.line.tier === undefined && r.line.mk >= 8],
    ['gold3', '自己的赛场', '自己的线上拿满五枚金牌', S => (S.lines || []).filter(l => l.medal === 3).length >= 5],
    ['streak3', '每晚一趟', '今天的线连着滑三天', S => !!S.days && S.days.best >= 3],
    ['fall50', '雪是软的', '累计摔倒 50 次', S => S.stats.falls >= 50],
    ['drop', '一座珠峰的落差', '累计下降 8848 米', S => S.stats.drop >= 8848],
    ['drop10', '滑穿了', '累计下降 50000 米', S => S.stats.drop >= 50000],
  ].map(([id, name, text, test]) => ({ id, name, text, test }));

  const fresh = () => ({ v: 1, money: 0, gear: Object.assign({ ride: 0, cut: 0 }, Object.fromEntries(SKI.GEAR.map(q => [q.id, 0]))), levels: {}, relics: {}, ach: {}, seen: {}, tips: {}, lines: [], day: null, days: { d: '', n: 0, best: 0 }, friends: [], ended: 0, last: 1, stats: { runs: 0, time: 0, drop: 0, dist: 0, falls: 0, junk: 0, tricks: 0, maxSpeed: 0, maxAir: 0, bestChain: 0, earned: 0 },
    set: { lang: '', vol: .8, music: .7, sens: 1, keys: 1, wx: 'same', quality: 'auto', lv: 0, gpu: 0, goggle: true, shake: 1, fov: 0, lights: 1, invert: false, radio: true, rival: 'best', point: true, name: '' } });

  const clampI = (v, m) => Math.max(0, Math.min(m, v | 0));
  // 今天的线连着滑了几天：隔一天就从头数
  SKI.streak = (S, today) => { const D = S.days; if (!D || !D.d) return 0; const g = SKI.dayGap(D.d, today); return g === 0 || g === 1 ? D.n : 0; };

  class Progress {
    constructor(store) { this.store = store || null; this.S = fresh(); this.load(); }
    load() { let o = null; try { o = JSON.parse(this.store && this.store.getItem(KEY)); } catch (e) { o = null; } if (o && o.v === 1) this.S = this.merge(o); }
    merge(o) { const f = fresh(), S = Object.assign(f, o); S.gear = Object.assign(fresh().gear, o.gear); S.stats = Object.assign(fresh().stats, o.stats); S.set = Object.assign(fresh().set, o.set); if (S.set.ghost === false) S.set.rival = 'off'; delete S.set.ghost; for (const k of ['levels', 'relics', 'ach', 'seen', 'tips']) S[k] = o[k] || {}; const num = v => typeof v === 'number' && isFinite(v); const ln = q => { const e = Object.assign({}, q, { name: String(q.name || '').slice(0, 40), pts: q.pts.filter(a => Array.isArray(a) && num(a[0]) && num(a[1])).slice(0, 200), time: num(q.time) ? q.time : 0 }); if (e.it !== undefined || e.g || e.s || e.r) { e.it = SKI.cleanItems ? SKI.cleanItems(e.it) : []; e.g = e.g ? 1 : 0; e.s = clampI(e.s, 3); e.r = clampI(e.r, 2); e.medal = clampI(e.medal, 3); e.got = (Array.isArray(e.got) ? e.got : []).slice(0, 3).map(Boolean); e.top = num(e.top) ? e.top : 0; if (e.tr && !(num(e.tr.k) && num(e.tr.t) && num(e.tr.falls))) delete e.tr; if (e.tier !== undefined) e.tier = clampI(e.tier, 2); } return e; }; S.lines = (Array.isArray(o.lines) ? o.lines : []).filter(q => q && Array.isArray(q.pts)).slice(0, 40).map(ln); S.day = o.day && typeof o.day.d === 'string' && /^\d{4}-\d\d-\d\d$/.test(o.day.d) && Array.isArray(o.day.pts) && o.day.pts.length > 1 ? ln(o.day) : null; { const D = o.days || {}; S.days = { d: typeof D.d === 'string' && /^\d{4}-\d\d-\d\d$/.test(D.d) ? D.d : '', n: clampI(D.n, 9999), best: clampI(D.best, 9999) }; } S.set.name = SKI.cleanName ? SKI.cleanName(S.set.name) : ''; S.friends = (Array.isArray(o.friends) ? o.friends : []).filter(f => f && typeof f.k === 'string' && num(f.t) && num(f.id) && f.g && Array.isArray(f.g.d)).slice(-30).map(f => ({ id: f.id | 0, k: f.k.slice(0, 24), lv: f.lv | 0, ln: String(f.ln || '').slice(0, 40), n: String(f.n || '').slice(0, 16), t: f.t, g: f.g, land: f.land | 0 })); for (const k in S.gear) S.gear[k] = Math.max(0, Math.min(k === 'ride' ? 1 : k === 'cut' ? 3 : SKI.TOP, S.gear[k] | 0)); return S; }
    // 朋友的幻影：每条路最多留八个，一共三十个，满了先去掉最旧的
    addFriend(f) { const F = this.S.friends; f.id = F.reduce((m, q) => Math.max(m, q.id), 0) + 1; F.push(f); const on = F.filter(q => q.k === f.k); if (on.length > 8) F.splice(F.indexOf(on[0]), 1); while (F.length > 30) F.shift(); return f; }
    save() {
      const put = () => { try { this.store && this.store.setItem(KEY, JSON.stringify(this.S)); return true; } catch (e) { return false; } }; if (put()) return true;
      // 浏览器给的地方满了：先丢自己画的线的旧影子，再丢各关的，成绩和最快的那次不动
      for (const L of [this.S.lines || [], Object.values(this.S.levels || {})]) { for (const q of L) { delete q.first; delete q.last; } if (put()) return true; } while ((this.S.friends || []).length) { this.S.friends.shift(); if (put()) return true; } return false;
    }
    reset() { const set = this.S.set; this.S = fresh(); this.S.set = set; this.save(); }
    export() { return JSON.stringify(this.S); }
    import(t) { const o = JSON.parse(t); if (!o || o.v !== 1 || !o.gear) throw new Error('这不是存档文件'); this.S = this.merge(o); this.save(); }
    unlocked(id) { const need = SKI.need({ id }); return !need || need.every(k => !!lv(this.S, k).time); }
    had(id) { const q = lv(this.S, id); return { relic: !!this.S.relics[(SKI.RELICS.find(r => r.level === id) || {}).id], lines: (q.lines || []).slice() }; }
    price(id) { const t = this.S.gear[id]; return t >= SKI.TOP ? null : SKI.PRICES[t + 1]; }
    buy(id) { const p = this.price(id); if (p === null || this.S.money < p) return false; this.S.money -= p; this.S.gear[id]++; const a = this.check({}); this.save(); return { tier: this.S.gear[id], ach: a }; }
    check(r) { const out = []; for (const a of ACH) if (!this.S.ach[a.id] && a.test(this.S, r)) { this.S.ach[a.id] = Date.now(); out.push(a); } return out; }
    see(id) { if (this.S.seen[id]) return false; this.S.seen[id] = Date.now(); const a = this.check({}); this.save(); return { ach: a }; }
    ending() { this.S.ended++; const a = this.check({}); this.save(); return a; }
    // 一局结束：算钱、改纪录、给成就
    // 自己画的线。没压雪的只记最快；压过雪的（x 有值）还有奖牌、三个目标和报酬。线改过，旧成绩就不算这条线的了
    settleLine(q, key, r, ghost, x) {
      const S = this.S, st = S.stats, same = q.key === key, old = same ? q.time || 0 : 0, items = []; let isNew = false, goals = [], up = 0, top = 0; st.runs++; st.time += r.time; st.drop += r.drop; st.dist += r.dist; st.falls += r.falls; st.junk += r.junk; st.tricks += r.tricks; st.maxSpeed = Math.max(st.maxSpeed, r.maxSpeed); st.maxAir = Math.max(st.maxAir, r.maxAir); st.bestChain = Math.max(st.bestChain, r.chain);
      if (r.score > 0) items.push([$t('滑行得分'), Math.round(r.score / 10)]); if (r.junk) items.push([$t('带下山 {n} 件垃圾', { n: r.junk }), r.junk * 40]); if (r.finished) { q.runs = (q.runs || 0) + 1; if (!same) { q.ghost = q.first = q.last = null; q.time = 0; q.medal = 0; q.got = []; q.top = 0; } SKI.keepSelf(q, r.time, ghost); if (!old || r.time < old) { isNew = true; q.key = key; q.time = r.time; q.ghost = ghost || null; q.land = SKI.LAND; } }
      if (x) {
        const M = [0, .35, .65, 1], got = q.got || (q.got = []), had = r.finished ? q.medal || 0 : 0;
        goals = x.goals.map((g, i) => { const ok = !!(r.goals && r.goals[i]), isNew = ok && !got[i]; if (isNew) { got[i] = true; items.push([SKI.goalText(g), Math.round(x.pay * .15 / 5) * 5]); } return { text: SKI.goalText(g), ok, done: !!got[i], isNew }; });
        if (r.finished) {
          if (r.medal > had) { up = r.medal; q.medal = r.medal; items.push([$t(['', '铜牌', '银牌', '金牌'][r.medal]), Math.round(x.pay * (M[r.medal] - M[had]) / 5) * 5]); } top = q.top || 0; if (r.score0 > top) q.top = r.score0;
          if (x.day) { const D = S.days, g = D.d ? SKI.dayGap(D.d, x.day) : 99; if (g !== 0) { D.n = g === 1 ? D.n + 1 : 1; D.d = x.day; D.best = Math.max(D.best, D.n); items.push([$t('今天的线，连着第 {n} 天', { n: D.n }), 150 + Math.min(6, D.n - 1) * 50]); } }
        }
      }
      const pay = items.reduce((n, i) => n + i[1], 0); S.money += pay; st.earned += pay; const ach = this.check(Object.assign({}, r, { finished: false, line: r.finished && x ? { mk: x.mk, tier: x.tier, medal: r.medal } : null })); this.save(); return { items, pay, ach, old, isNew, goals, up, top };
    }
    settle(r, ghost) {
      const S = this.S, L = SKI.LEVELS.find(l => l.id === r.level), q = S.levels[r.level] = Object.assign({ medal: 0, runs: 0, goals: L.goals.map(() => false), lines: [] }, S.levels[r.level]), wasOpen = SKI.LEVELS.filter(l => this.unlocked(l.id)).map(l => l.id), firstClear = r.finished && !q.time, items = [], recs = [];
      q.runs++; const st = S.stats; st.runs++; st.time += r.time; st.drop += r.drop; st.dist += r.dist; st.falls += r.falls; st.junk += r.junk + (r.bottles || 0) * 0; st.tricks += r.tricks; st.maxSpeed = Math.max(st.maxSpeed, r.maxSpeed); st.maxAir = Math.max(st.maxAir, r.maxAir); st.bestChain = Math.max(st.bestChain, r.chain);
      if (r.finished) { items.push([[$t('滑到终点'), $t('铜牌'), $t('银牌'), $t('金牌')][r.medal], Math.round(L.pay * MEDAL_K[r.medal])]); if (firstClear) items.push([$t('第一次滑通'), L.pay]); if (r.medal > q.medal && !firstClear) items.push([$t('奖牌提升'), Math.round(L.pay * .5 * (r.medal - q.medal))]); }
      if (r.score > 0) items.push([$t('滑行得分'), Math.round(r.score / 10)]); if (r.junk) items.push([$t('带下山 {n} 件垃圾', { n: r.junk }), r.junk * 40]);
      const goals = r.goals.map((ok, i) => { const isNew = ok && !q.goals[i]; if (isNew) { q.goals[i] = true; if (i) items.push([SKI.goalText(L.goals[i]), Math.round(L.pay * .45)]); } return { text: SKI.goalText(L.goals[i]), ok: !!ok, done: q.goals[i], isNew }; });
      for (const k of r.lines) if (!q.lines.includes(k)) q.lines.push(k);
      if (r.relic) { const x = SKI.RELICS.find(o => o.level === r.level); if (x && !S.relics[x.id]) { S.relics[x.id] = Date.now(); recs.push({ k: 'relic', name: x.name }); } }
      if (r.finished) {
        SKI.keepSelf(q, r.time, ghost); if (!q.time || r.time < q.time) { recs.push({ k: 'time', old: q.time || 0, now: r.time }); q.time = r.time; if (ghost) { q.ghost = ghost; q.land = SKI.LAND; } } q.medal = Math.max(q.medal, r.medal);
        if (L.points && r.score0 > (q.top || 0)) q.top = r.score0;
        for (const [k, v] of [['score', r.score], ['speed', r.maxSpeed], ['air', r.maxAir], ['chain', r.chain]]) if (v > (q[k] || 0) * 1.0001) { if (q[k]) recs.push({ k, old: q[k], now: v }); q[k] = v; }
      }
      const pay = items.reduce((n, i) => n + i[1], 0); S.money += pay; st.earned += pay; S.last = r.level;
      const ach = this.check(r), open = SKI.LEVELS.filter(l => this.unlocked(l.id) && !wasOpen.includes(l.id)); this.save();
      return { items, pay, recs, goals, ach, open, firstClear, money: S.money, best: q };
    }
  }
  // 影子：每秒 5 个点 [x, y, z, 朝向, 翻转, 状态]，压成小整数存。老存档是四个一组、精度 20 厘米的数组，照样能读
  const GQ = [20, 20, 20, 50, 20, 1];
  SKI.packGhost = (a, bd) => { const o = [], p = GQ.map(() => 0); for (const q of a) for (let i = 0; i < 6; i++) { const n = Math.round((q[i] || 0) * GQ[i]); o.push(n - p[i]); p[i] = n; } return bd ? { v: 2, d: o, b: 1 } : { v: 2, d: o }; };
  SKI.unpackGhost = o => { if (!o) return null; const old = Array.isArray(o), d = old ? o : o.d, Q = old ? [5, 5, 5, 50] : GQ, m = Q.length, p = Q.map(() => 0), a = []; if (!Array.isArray(d)) return null; for (let i = 0; i + m <= d.length; i += m) { const q = [0, 0, 0, 0, 0, 0]; for (let k = 0; k < m; k++) { p[k] += d[i + k]; q[k] = p[k] / Q[k]; } a.push(q); } return a; };
  SKI.fmtTime = t => { if (!t && t !== 0) return '—'; const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(2); };
  SKI.LAND = 5;   // 地形版本：改过山的形状就加一，旧影子会重新贴到地面上
  // 第 4 版改了努子西山脊的路：更早的努子影子走的是老路，不能再用。第 5 版把所有雪坎、裂缝改成了自然的样子：旧影子贴回新的雪面
  SKI.oldLand = (land, id) => land === SKI.LAND ? '' : id === 14 && !(land >= 4) ? 'gone' : 'snap';
  SKI.Progress = Progress;
})(typeof window !== 'undefined' ? window : globalThis);
