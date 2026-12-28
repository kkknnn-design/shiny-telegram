// “和朋友比”：互传成绩（一段代码换一个幻影）和两个人连线同时出发。界面、流程都在这里，算数在 share.js / live.js。
(function (g) {
  'use strict';
  const SKI = g.SKI, $t = (k, v) => SKI.t(k, v), esc = SKI.esc, T = SKI.fmtTime, q1 = (r, s) => r.querySelector(s), now = () => performance.now(), num = v => typeof v === 'number' && isFinite(v);
  const EQ = 4;   // “一样的装备”：两个人都用第五档
  const RACE = () => SKI.LEVELS.filter(l => l.id !== 11);

  class Duo {
    constructor(app) { this.app = app; this.tab = 'live'; this.sel = null; this.code = {}; this.msg = ''; this.st = 'idle'; this.link = null; this.score = [0, 0]; this.rn = 0; this.lv = 1; this.eq = 1; this.rd = [false, false]; this.live = null; this.at = 0; this.him = null; this.me = null; this.sendT = 0; }
    get P() { return this.app.P; } get d() { return this.app.ui.s.duo; }
    myName() { return SKI.cleanName(this.P.S.set.name) || $t('朋友'); }
    raw() { return this.him && this.him.n ? this.him.n : $t('朋友'); } who() { return esc(this.raw()); }

    // ---------- 界面 ----------
    show(tab) { if (tab) { if (tab !== this.tab) this.msg = ''; this.tab = tab; } const d = this.d; d.querySelectorAll('.tabs button').forEach((b, i) => b.classList.toggle('at', ['live', 'out', 'in'][i] === this.tab)); d.dataset.tab = this.tab; this[this.tab + 'Page'](); this.app.ui.show('duo'); }
    put(l, r) { const d = this.d, k = q1(d, '.list').scrollTop; q1(d, '.list').innerHTML = l; q1(d, '.side').innerHTML = r + (this.msg ? `<p class="tell">${this.msg}</p>` : ''); q1(d, '.list').scrollTop = k; }
    nameBox() { return `<label class="who"><span>${$t('你的名字')}</span><input class="nm me" maxlength="16" spellcheck="false" value="${esc(this.P.S.set.name || '')}" placeholder="${$t('朋友')}"></label>`; }
    codeBox(c, cls) { return `<textarea class="code ${cls || ''}" readonly spellcheck="false" aria-label="${$t('代码')}">${c || ''}</textarea>`; }

    // 发给朋友
    mine() { const S = this.P.S, o = []; for (const l of SKI.LEVELS) { const q = S.levels[l.id]; if (q && q.time && q.ghost && !Array.isArray(q.ghost)) o.push({ id: 'L' + l.id, name: l.name, lv: l.id, t: q.time, g: q.ghost, land: q.land }); } (S.lines || []).forEach((q, i) => { if (q.time && q.ghost && q.pts.length > 1) o.push({ id: 'P' + i, name: q.name, pts: q.pts, sp: SKI.specOf(q), ln: q.name, t: q.time, g: q.ghost, land: q.land }); }); { const q = S.day; if (q && q.time && q.ghost) o.push({ id: 'D', name: `${$t('今天的线')} ${q.d.slice(5)}`, pts: q.pts, sp: SKI.specOf(q), ln: `${$t('今天的线')} ${q.d.slice(5)}`, t: q.time, g: q.ghost, land: q.land }); } return o; }
    outPage() {
      let L = this.mine(); const x = this.extra; if (x) L = [x].concat(L); if (!L.length) { this.put('', `<h4>${$t('还没有能发的')}</h4><p>${$t('先滑完一关，才有东西可发。')}</p>`); return; }
      const e = L.find(q => q.id === this.sel) || L[0]; this.sel = e.id; const key = e.id + e.t + this.myName(), c = this.code.key === key ? this.code.c : '';
      this.put(`<h3>${$t('你的滑行')}</h3>` + L.map(q => `<button data-a="duo:pick:${q.id}" class="${q === e ? 'at' : ''}">${esc(q.name)}<span>${T(q.t)}</span></button>`).join(''), `<h4>${esc(e.name)}</h4><div class="sub n">${T(e.t)}</div>${this.nameBox()}${this.codeBox(c)}<div class="acts"><button class="go" data-a="duo:copy" ${c ? '' : 'disabled'}>${$t('复制代码')}</button><button class="ghost" data-a="duo:save" ${c ? '' : 'disabled'}>${$t('存成文件')}</button></div><p class="past">${$t('朋友在自己的游戏里点“收下朋友的”，把它贴进去，你的幻影就会在前面等着。代码里只有名字、用时和滑过的轨迹。')}</p>`);
      if (!c) SKI.packRun(Object.assign({}, e, { n: this.P.S.set.name })).then(s => { this.code = { key, c: s, name: e.name }; if (this.tab === 'out' && this.app.mode() === 'duo') this.outPage(); }).catch(x => { this.msg = $t(x.message); this.code = { key, c: '', name: e.name }; const p = q1(this.d, '.side'); if (this.tab === 'out' && !q1(p, '.tell')) p.insertAdjacentHTML('beforeend', `<p class="tell">${this.msg}</p>`); });
    }
    // 收下朋友的
    where(f) { if (f.lv) { const l = SKI.level(f.lv); return l ? l.name : ''; } const q = (this.P.S.lines || []).find(l => l.pts.length > 1 && 'P' + this.app.lineKey(l.pts, SKI.specOf(l)) === f.k); return q ? q.name : f.ln || $t('自己画的线'); }
    inPage() {
      const F = this.P.S.friends; this.put(`<h3>${$t('收到的幻影')}</h3>` + (F.length ? F.map(f => `<div class="ln"><button data-a="duo:chase:${f.id}"><em>${esc(f.n || $t('朋友'))}<i>${esc(this.where(f))}</i></em><span>${T(f.t)}</span></button><button class="x" data-a="duo:drop:${f.id}" title="${$t('删掉')}" aria-label="${$t('删掉')}">×</button></div>`).join('') : `<p class="none">${$t('还没有收到过。')}</p>`), `<h4>${$t('收下朋友的')}</h4><p>${$t('把朋友发来的代码贴在这里，或者把文件拖进来。')}</p><textarea class="code paste" spellcheck="false" aria-label="${$t('代码')}"></textarea><div class="acts"><button class="go" data-a="duo:take">${$t('收下')}</button><button class="ghost" data-a="duo:file">${$t('从文件里读')}</button></div>`);
    }
    async take(text) {
      try {
        const r = await SKI.openRun(text), A = this.app, S = this.P.S; let k, p0; if (r.pts) { k = 'P' + A.lineKey(r.pts, r.sp); p0 = A.lineAt(r.pts); if (!p0) throw new Error('这段代码读不出来，可能没复制全。'); } else { k = 'L' + r.lv; p0 = A.startOf(r.lv); }
        if (!SKI.fits(r, p0.x, p0.z)) throw new Error('它的起点跟你的山对不上，两边的游戏版本不一样。');
        const had = S.friends.find(f => f.k === k && f.n === r.n && Math.abs(f.t - r.t) < .006); if (r.pts && !S.lines.some(l => l.pts.length > 1 && 'P' + A.lineKey(l.pts, SKI.specOf(l)) === k)) { if (S.lines.length >= 40) throw new Error('画过的线已经有四十条了，先删掉一条再收。'); const e = S.lines.findIndex(l => !l.pts.length); if (e >= 0) S.lines.splice(e, 1); S.lines.push({ name: r.ln || $t('朋友的线'), pts: r.pts, time: 0, it: r.sp.it, g: r.sp.g, s: r.sp.s, r: r.sp.r }); }
        const f = had || this.P.addFriend({ k, lv: r.lv || 0, ln: r.ln || '', n: r.n, t: r.t, g: r.g, land: r.land }); this.P.save(); this.app.au.play(had ? 'tick' : 'relic', 1);
        this.msg = `${had ? $t('这一份已经有了。') : $t('收下了：{n}，{l}，{t}。', { n: esc(f.n || $t('朋友')), l: esc(this.where(f)), t: T(f.t) })}${f.lv && !this.P.unlocked(f.lv) ? ' ' + $t('这一关还没解锁，解锁以后它会在那儿等你。') : ` <button class="lnk" data-a="duo:chase:${f.id}">${$t('现在就去追')}</button>`}`; this.inPage();
      } catch (e) { this.app.au.play('no', 1); this.msg = $t(e.message); const v = q1(this.d, '.paste'), t = v ? v.value : ''; this.inPage(); const w = q1(this.d, '.paste'); if (w) w.value = t.slice(0, 400000); }
    }

    // ---------- 连线 ----------
    livePage() {
      const s = this.st, step = (a, b) => `<p class="stp"><b>${a}</b>${b}</p>`, warn = `<p class="past">${$t('不在同一个 Wi‑Fi 也能连。代码里带着这台电脑的网络地址，只发给信得过的人。为了找到对方，会向公共服务器问一次自己的外网地址。')}</p>`, off = `<button class="ghost" data-a="duo:leave">${$t('不连了')}</button>`;
      if (s === 'room') { this.roomPage(); return; }
      let r = ''; if (s === 'idle') r = `<h4>${$t('连线比赛')}</h4><p>${$t('两个人同时出发，看得见对方滑到哪儿。不用注册，比赛内容在两台电脑之间直接传。')}</p>${this.nameBox()}<div class="acts"><button class="go" data-a="duo:host">${$t('我来开局')}</button><button class="ghost" data-a="duo:join">${$t('朋友开好了，我加入')}</button></div>${warn}`;
      if (s === 'host') r = `<h4>${$t('我来开局')}</h4>${step(1, $t('把这段代码发给朋友。'))}${this.codeBox(this.offer, 'sm')}<button class="lnk" data-a="duo:copy" ${this.offer ? '' : 'disabled'}>${$t('复制代码')}</button>${step(2, $t('把朋友回给你的代码贴进来。'))}<textarea class="code sm paste" spellcheck="false" aria-label="${$t('代码')}"></textarea><div class="acts"><button class="go" data-a="duo:accept" ${this.offer ? '' : 'disabled'}>${$t('连上')}</button>${off}</div>`;
      if (s === 'join') r = `<h4>${$t('加入朋友的局')}</h4>${step(1, $t('把朋友发来的代码贴进来。'))}<textarea class="code sm paste" spellcheck="false" aria-label="${$t('代码')}"></textarea><div class="acts"><button class="go" data-a="duo:answer">${$t('写回信')}</button>${off}</div>`;
      if (s === 'reply') r = `<h4>${$t('加入朋友的局')}</h4>${step(2, $t('把这段代码发回给朋友，等对方贴进去就连上了。'))}${this.codeBox(this.offer, 'sm')}<div class="acts"><button class="go" data-a="duo:copy">${$t('复制代码')}</button>${off}</div><p class="wt">${$t('正在等对方…')}</p>`;
      if (s === 'wait') r = `<h4>${$t('连线比赛')}</h4><p class="wt">${$t('正在连…')}</p><div class="acts">${off}</div>`;
      this.put('', r);
    }
    roomPage() {
      const can = this.can(), host = this.role === 'host', L = SKI.level(this.lv), me = this.rd[0], he = this.rd[1], W = this.who();
      this.put(`<h3>${host ? $t('选一关') : $t('{n}来选关', { n: W })}</h3>` + RACE().map(l => { const o = can.includes(l.id); return `<button ${host && o ? `data-a="duo:lv:${l.id}"` : 'disabled'} class="${l.id === this.lv ? 'at' : ''} ${o ? '' : 'shut'}">${l.name}<span>${l.hour}</span></button>`; }).join(''),
        `<h4>${L.name}</h4><div class="sub">${L.sub}</div><div class="vs"><div class="${me ? 'ok' : ''}"><b>${esc(this.myName())}</b><span>${me ? $t('准备好了') : $t('还没准备')}</span></div><i>${this.score[0]} : ${this.score[1]}</i><div class="${he ? 'ok' : ''}"><b>${W}</b><span>${he ? $t('准备好了') : $t('还没准备')}</span></div></div><div class="opt"><span>${$t('装备')}</span>${[[1, $t('两个人一样')], [0, $t('各用各的')]].map(([v, n]) => `<button ${host ? `data-a="duo:eq:${v}"` : 'disabled'} class="${this.eq === v ? 'at' : ''}">${n}</button>`).join('')}</div>${this.app.ui.feet()}<div class="acts"><button class="go" data-a="duo:ready">${me ? $t('再等一下') : $t('准备好了')}</button><button class="ghost" data-a="duo:leave">${$t('断开')}</button></div><p class="past">${$t('延迟 {n} 毫秒', { n: Math.round(this.rtt || 0) })}　${$t('只剩解锁过的关能选。这里的成绩不记进纪录。')}</p>`);
    }
    can() { const a = RACE().filter(l => this.P.unlocked(l.id)).map(l => l.id), b = this.him && this.him.un; return b ? a.filter(i => b.includes(i)) : a; }
    refresh() { if (this.app.mode() === 'duo' && this.tab === 'live') this.livePage(); }
    act(v) {
      const i = v.indexOf(':'), a = i < 0 ? v : v.slice(0, i), x = i < 0 ? '' : v.slice(i + 1), A = this.app; this.keepName();
      switch (a) {
        case 'live': case 'out': case 'in': this.show(a); break;
        case 'pick': this.sel = x; this.msg = ''; this.outPage(); break;
        case 'copy': this.copy(); break;
        case 'save': { const b = new Blob([this.code.c], { type: 'text/plain' }), l = document.createElement('a'); l.href = URL.createObjectURL(b); l.download = `${$t('夜下珠峰')}-${this.code.name}-${this.myName()}.txt`.replace(/[\\/:*?"<>|]/g, '_'); l.click(); setTimeout(() => URL.revokeObjectURL(l.href), 4000); break; }
        case 'take': { const t = q1(this.d, '.paste').value; if (t.trim()) this.take(t); break; }
        case 'file': { const f = document.createElement('input'); f.type = 'file'; f.accept = '.txt,text/plain'; f.onchange = () => this.file(f.files[0]); f.click(); break; }
        case 'drop': this.P.S.friends = this.P.S.friends.filter(f => f.id !== +x); this.P.save(); this.msg = ''; this.inPage(); break;
        case 'chase': { const f = this.P.S.friends.find(q => q.id === +x); if (f) { this.P.S.set.rival = 'f' + f.id; this.P.save(); this.msg = ''; A.goto(f); } break; }
        case 'host': case 'join': this.open(a); break;
        case 'answer': case 'accept': { const t = q1(this.d, '.paste').value; if (t.trim()) this.meet(a, t); break; }
        case 'leave': this.leave(); this.msg = ''; this.livePage(); break;
        case 'lv': if (this.role === 'host' && this.can().includes(+x)) { this.lv = +x; this.rd = [false, false]; this.tell(); this.roomPage(); } break;
        case 'eq': if (this.role === 'host') { this.eq = +x ? 1 : 0; this.rd = [false, false]; this.tell(); this.roomPage(); } break;
        case 'ready': this.rd[0] = !this.rd[0]; this.tell(); this.msg = ''; this.roomPage(); this.check(); break;
        case 'room': this.again(); A.toDuo(); this.show('live'); this.check(); break;
      }
    }
    keepName() { const n = this.d && q1(this.d, 'input.me'); if (n) { const v = SKI.cleanName(n.value); if (v !== (this.P.S.set.name || '')) { this.P.S.set.name = v; this.P.save(); return true; } } return false; }
    file(f) { if (!f) return; if (f.size > 400000) { this.msg = $t('这不是滑行代码。它应该以 EBN1 开头。'); this.inPage(); return; } f.text().then(t => this.take(t)); }
    copy() { const c = this.tab === 'out' ? this.code.c : this.offer, ok = () => { this.app.au.play('ok', 1); const b = q1(this.d, '[data-a="duo:copy"]'); if (b) { const s = b.textContent; b.textContent = $t('复制好了'); setTimeout(() => { if (b.isConnected) b.textContent = s; }, 1600); } }, old = () => { const t = q1(this.d, '.code[readonly]'); if (t) { t.focus(); t.select(); if (document.execCommand('copy')) ok(); } }; if (!c) return; if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(c).then(ok, old); else old(); }

    async open(role) {
      this.leave(); this.msg = ''; this.role = role; this.score = [0, 0]; this.rn = 0; this.rd = [false, false]; this.him = null;
      try { const l = this.link = new SKI.Link({ open: () => l === this.link && this.linked(), msg: o => l === this.link && this.hear(o), pose: a => l === this.link && this.live && a[0] === this.rn && this.live.push(a), drop: () => l === this.link && this.lost() }); this.st = role; this.offer = ''; this.livePage(); if (role === 'host') { const c = await l.host(); if (l !== this.link) return; this.offer = c; this.refresh(); } } catch (e) { this.leave(); this.msg = $t(e.message); this.livePage(); }
    }
    async meet(a, t) { const l = this.link; if (!l) return; try { if (a === 'answer') { const c = await l.join(t); if (l !== this.link) return; this.offer = c; this.st = 'reply'; } else { await l.accept(t); if (l !== this.link) return; if (this.st !== 'room') { this.st = 'wait'; clearTimeout(this.wt); this.wt = setTimeout(() => { if (l === this.link && !l.open) this.lost(); }, 40000); } } this.msg = ''; } catch (e) { this.app.au.play('no', 1); this.msg = $t(e.message); } this.refresh(); }
    leave() { clearTimeout(this.wt); clearTimeout(this.lt); clearInterval(this.pi); const l = this.link; this.link = null; if (l) { l.send({ k: 'bye' }); setTimeout(() => l.close(), 60); } this.st = 'idle'; this.rd = [false, false]; this.at = 0; this.phase = ''; }
    lost() { const was = this.st, ph = this.phase, at = this.at; this.leave(); this.msg = was === 'room' ? $t('连线断了。') : $t('没连上。有些公司、校园和手机网络不让直接连：换个网络，或者两台电脑连同一个 Wi‑Fi，再从头来一次。'); if (ph === 'race' || ph === 'count') this.app.say($t('连线断了。这一趟你可以自己滑完。')); else if (ph === 'load') this.app.toDuo(); if (ph === 'count' || ph === 'race') { this.alone = true; this.phase = ph; this.at = at; } if (this.app.mode() === 'duo') this.show(this.tab); }
    linked() { clearTimeout(this.wt); this.st = 'room'; this.msg = ''; this.off = 0; this.rtt = 0; this.best = 1e9; this.heard = now(); this.lv = this.can().includes(this.lv) ? this.lv : 1; this.link.send({ k: 'hi', v: 1, n: SKI.cleanName(this.P.S.set.name), land: SKI.LAND, un: RACE().filter(l => this.P.unlocked(l.id)).map(l => l.id), ride: this.P.S.gear.ride ? 1 : 0 }); clearInterval(this.pi); this.pi = setInterval(() => this.ping(), 1000); this.ping(); this.app.au.play('relic', 1); this.refresh(); }
    ping() { if (!this.link) return; if (now() - this.heard > 12000) { this.lost(); return; } this.link.send({ k: 'ping', a: now() }); }
    tell() { if (this.link) this.link.send({ k: 'set', lv: this.lv, eq: this.eq, rd: this.rd[0] ? 1 : 0, host: this.role === 'host' ? 1 : 0, ride: this.P.S.gear.ride ? 1 : 0 }); }
    hear(o) {
      this.heard = now(); const host = this.role === 'host';
      switch (o.k) {
        case 'ping': if (num(o.a)) this.link.send({ k: 'pong', a: o.a, b: now() }); break;
        case 'pong': if (num(o.a) && num(o.b)) { const t = now(), r = t - o.a; if (r >= 0 && r < 5000) { this.rtt = this.rtt ? this.rtt * .7 + r * .3 : r; if (r <= this.best * 1.15) { this.best = Math.min(r, this.best); this.off = o.b - (o.a + t) / 2; } } } break;
        case 'hi': if (o.v !== 1 || o.land !== SKI.LAND) { this.leave(); this.msg = $t('两边的游戏版本不一样，都更新到最新再连。'); this.refresh(); return; } this.him = { n: SKI.cleanName(o.n), un: Array.isArray(o.un) ? o.un.filter(Number.isInteger).slice(0, 60) : [1], ride: o.ride ? 1 : 0 }; if (host) { if (!this.can().includes(this.lv)) this.lv = 1; this.tell(); } this.refresh(); break;
        case 'set': if (this.him) this.him.ride = o.ride ? 1 : 0; if (!host && o.host) { if (SKI.LEVELS.some(l => l.id === o.lv)) { if (this.lv !== o.lv || this.eq !== (o.eq ? 1 : 0)) this.rd[0] = false; this.lv = o.lv; this.eq = o.eq ? 1 : 0; } } this.rd[1] = !!o.rd; this.refresh(); this.check(); break;
        case 'load': if (!host && this.app.mode() === 'duo' && Number.isInteger(o.rn) && SKI.LEVELS.some(l => l.id === o.lv)) { this.lv = o.lv; this.eq = o.eq ? 1 : 0; this.wx = SKI.okWeather(o.wx); this.load(o.rn); } break;
        case 'loaded': if (host && o.rn === this.rn && this.phase === 'load') { this.hl = true; this.count(); } break;
        case 'go': if (!host && o.rn === this.rn && this.phase === 'load' && num(o.at)) this.arm(Math.min(now() + 9000, Math.max(now() + 400, o.at - this.off))); break;
        case 'fin': if (o.rn === this.rn && num(o.t) && o.t > 0 && o.t < 7200 && this.ht === null) { this.ht = o.t; this.judge(); if (this.phase === 'race' && this.mt === null) this.app.say($t('{n}已经到了。', { n: this.who() })); } break;
        case 'out': if (o.rn === this.rn && this.ht === null) { this.ht = -1; this.judge(); if (this.phase === 'race' && this.mt === null) this.app.say($t('{n}不滑了。', { n: this.who() })); } break;
        case 'bye': this.lost(); break;
      }
    }
    check() { if (this.role === 'host' && this.st === 'room' && this.rd[0] && this.rd[1] && !['load', 'count', 'race'].includes(this.phase) && this.app.mode() === 'duo') { const n = this.rn + 1; this.wx = SKI.rollWeather(); this.link.send({ k: 'load', rn: n, lv: this.lv, eq: this.eq, wx: this.wx }); this.load(n); } }

    // ---------- 比赛 ----------
    load(rn) {
      this.keepName(); this.rn = rn; this.rd = [false, false]; this.phase = 'load'; this.mt = this.ht = null; this.done = false; this.alone = false; this.at = 0; this.sendT = 0; this.hl = false; this.ml = false; this.side = 0; this.sideT = 0; const me = this.P.S.gear, G = this.eq ? Object.assign(Object.fromEntries(SKI.GEAR.map(q => [q.id, EQ])), { ride: me.ride, cut: me.cut }) : me;
      clearTimeout(this.lt); this.lt = setTimeout(() => { if (this.phase === 'load' && this.rn === rn) { this.phase = ''; this.app.toDuo(); this.msg = $t('对方没准备好，再来一次。'); this.show('live'); } }, 40000);
      this.app.wait($t('等{n}…', { n: this.who() })); setTimeout(() => { if (this.phase !== 'load' || this.rn !== rn) return; const s = this.app.race(this.lv, G, this.role === 'host' ? -1 : 1, this.wx); this.live = s; s.now = () => this.clock(); s.board = !!(this.him && this.him.ride); this.ml = true; if (this.link) this.link.send({ k: 'loaded', rn }); if (this.role === 'host') this.count(); }, 60);
    }
    count() { if (!this.hl || !this.ml) return; const at = now() + 3900; this.link.send({ k: 'go', rn: this.rn, at }); this.arm(at); }
    arm(at) { clearTimeout(this.lt); this.at = at; this.phase = 'count'; this.app.ready(); this.cn = 9; }
    clock() { return this.at ? (now() - this.at) / 1000 : -4; }
    get going() { return this.phase === 'race'; }
    // 每一帧都叫一次，暂停、看结算的时候也一样：对方的表不会因为你停下
    tick(s) {
      if (!this.phase || this.phase === 'load') return; const t = this.clock();
      if (this.phase === 'count') { const n = Math.ceil(-t); if (t >= 0) { this.phase = 'race'; this.app.num($t('走'), 1); this.app.start(); } else if (n < this.cn && n <= 3) { this.cn = n; this.app.num(n); } }
      if (this.phase === 'race' && this.mt === null) { if (s.phase === 'done') { this.mt = t; if (this.link) this.link.send({ k: 'fin', rn: this.rn, t }); this.judge(); } else if (s.phase === 'fail') { this.mt = -1; if (this.link) this.link.send({ k: 'out', rn: this.rn }); this.judge(); } }
      if (this.link && now() >= this.sendT) { this.sendT = now() + 48; const lean = Math.max(-.8, Math.min(.8, Math.atan(s.steer * s.v / 9.8) * .85)); this.link.put([this.rn, t, s.x, s.y, s.z, SKI.wrap(s.yaw), SKI.wrap(s.flip || 0), (s.phase === 'crash' ? 1 : 0) | (s.tuck > .5 ? 2 : 0) | (s.grounded ? 0 : 4) | (s.phase === 'done' && s.v < 2 ? 8 : 0), Math.min(110, s.v), lean, s.main]); }
    }
    quit() { if (this.mt === null && this.link) { this.mt = -1; this.link.send({ k: 'out', rn: this.rn }); this.judge(); } this.again(); }
    gap(s) { const L = this.live; if (!L || this.alone || !L.seen || s.phase !== 'run') return null; const m = Math.round(L.progress() - s.main), n = Math.abs(m), k = m > 0 ? 1 : -1; if (n > 3) { if (this.side && k !== this.side && s.time > this.sideT) { this.sideT = s.time + 7; this.app.say(k < 0 ? $t('超过{n}了。', { n: this.who() }) : $t('{n}又到前面去了。', { n: this.who() }), 2200); this.app.au.play(k < 0 ? 'sight' : 'push', 1); } this.side = k; } return { text: n < 2 ? $t('并排') : $t(m > 0 ? $t('{w}在前 {n} 米') : $t('{w}在后 {n} 米'), { w: this.raw(), n }), ahead: m < 0 }; }
    // 0 还没分出来，1 我赢，-1 我输，2 同时到或都没到
    verdict() { const a = this.mt, b = this.ht; if (a === null || b === null) return 0; if (a < 0 && b < 0) return 2; if (b < 0) return 1; if (a < 0) return -1; return Math.abs(a - b) < .005 ? 2 : a < b ? 1 : -1; }
    judge() { if (this.mt !== null && this.ht !== null && !this.done) { this.done = true; const v = this.verdict(); if (v === 1) this.score[0]++; else if (v === -1) this.score[1]++; if (this.phase === 'end') this.app.au.play(v === 1 ? 'medal' : 'chime', v === 1 ? 3 : 1); } if (this.phase === 'end') this.resultText(); }
    end() { this.phase = 'end'; this.resultText(true); }
    resultText(first) {
      const c = q1(this.app.ui.s.res, '.col'), v = this.verdict(), W = this.who(), d = Math.abs((this.mt || 0) - (this.ht || 0)).toFixed(2); let h, p = ''; if (this.alone) h = this.mt > 0 ? $t('滑到了') : $t('没能滑到底'); else if (!this.done) { h = this.mt > 0 ? $t('你先到了') : $t('没能滑到底'); p = $t('{n}还在滑。', { n: W }); } else if (v === 2) h = this.mt > 0 ? $t('同时到') : $t('谁都没到'); else if (v === 1) { h = $t('你赢了'); p = this.ht > 0 ? $t('快了 {n} 秒', { n: d }) : $t('{n}没能滑到底', { n: W }); } else { h = $t('{n}赢了', { n: W }); p = this.mt > 0 ? $t('慢了 {n} 秒', { n: d }) : $t('没能滑到底'); }
      const row = (n, t, w) => `<tr class="${w ? 'w' : ''}"><td>${n}</td><td class="n">${t === null ? '…' : t > 0 ? T(t) : '—'}</td></tr>`, L = SKI.level(this.lv);
      c.innerHTML = `<div class="body"><div class="sub">${L.name}</div><h2>${h}</h2><div class="sub">${p}</div><table class="two">${row(esc(this.myName()), this.mt, v === 1)}${this.alone ? '' : row(W, this.ht, v === -1)}</table>${this.alone ? '' : `<div class="sub">${$t('比分')}　${this.score[0]} : ${this.score[1]}</div>`}</div><div class="acts"><button class="go" data-a="duo:room">${this.link ? $t('回房间') : $t('返回')}</button></div>`; if (first) { this.app.ui.seen([]); this.app.ui.show('res'); }
    }
    again() { this.phase = ''; this.at = 0; this.rd = [false, false]; if (this.link) this.tell(); }
  }
  SKI.Duo = Duo;
})(typeof window !== 'undefined' ? window : globalThis);
