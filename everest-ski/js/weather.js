// 随机天气。每次滑都掷一个数，天气全由它算出来：同一个数，天气一模一样，所以追以前的自己、和朋友比的时候，两边碰上的是同一场雪。
// 变天按“滑到哪儿”算，不按时间算：两个人快慢不同，在同一处遇到的还是同样的天气。
(function (g) {
  'use strict';
  const SKI = g.SKI, { lerp, smooth } = SKI;
  const rng = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const HALF = 110;   // 变天前后各一百来米慢慢过渡
  // B 是这一关本来的天气；vis 是能看多远（米），st 是冷得快不快
  const KIND = {
    own: B => B,
    clear: B => ({ wind: B.wind * .7, gusts: B.gusts * .6, snow: 260, flake: .7, drift: B.drift * .5, cover: 0, halo: 0, haze: .22, vis: 30000, st: 0 }),
    halo: B => ({ wind: B.wind, gusts: B.gusts, snow: 2200, flake: .62, drift: B.drift, cover: .08, halo: 1, haze: .45, vis: 24000, st: 0 }),
    snow: B => ({ wind: Math.min(.3, B.wind * .6), gusts: B.gusts * .5, snow: 10500, flake: 1.45, drift: .12, cover: .55, halo: 0, haze: .6, vis: 1200, milk: .12, st: .1 }),
    wind: B => ({ wind: Math.max(.95, B.wind + .45), gusts: Math.max(.7, B.gusts + .5), snow: 6500, flake: .66, drift: 2.4, cover: .1, halo: 0, haze: .75, vis: 1900, st: .5 }),
    fog: B => ({ wind: Math.min(.35, B.wind * .6), gusts: B.gusts * .4, snow: 1200, flake: .8, drift: .1, cover: 1, halo: 0, haze: .9, vis: 58, milk: .85, st: .1 }),
    squall: B => ({ wind: Math.max(1.15, B.wind + .5), gusts: Math.max(.9, B.gusts + .6), snow: 14000, flake: 1.35, drift: 1.8, cover: .95, halo: 0, haze: 1, vis: 95, milk: .6, st: .8 }),
    dust: B => ({ wind: Math.min(.22, B.wind * .5), gusts: B.gusts * .2, snow: 8500, flake: .5, drift: .06, cover: 0, halo: .9, haze: .6, vis: 30000, st: .2 }),
  };
  const NAME = { clear: '晴', halo: '月晕', snow: '飘雪', wind: '大风', fog: '云雾', squall: '暴雪', dust: '冰晶' };
  const TURN = { clear: '云散了，星星又出来了。', halo: '薄云上来了，月亮外面多了一圈。', snow: '下雪了。', wind: '起风了，雪贴着地面跑。', fog: '钻进云里了。', squall: '暴雪来了。', dust: '风停了，空气里全是冰晶。' };
  // 哪一关可能碰上什么。窄刀脊上没有云雾和暴雪：本来就容易掉下去；月食那晚不会阴天；雪崩那关得看得见后面
  const ANY = { own: 2.2, clear: 1, halo: 1.2, snow: 1.6, wind: 1.5, fog: 1, squall: 1, dust: 1 };
  const POOL = { 7: { own: 2, clear: 1.5, halo: .8, wind: 1, dust: 1.5 }, 8: { own: 4, squall: 1, wind: 1.6, clear: .8, dust: .5 }, 9: { own: 2, clear: 1, halo: .8, snow: 1, wind: 1.2, dust: 1 }, 10: { own: 2, clear: 1, halo: 1.2, snow: 1.4, wind: 1.4, dust: 1 }, 14: { own: 1.6, clear: 1, halo: 1.2, snow: 1.4, wind: 1, dust: 1 }, 16: { own: 3, squall: 1, wind: 1, snow: 1 }, 17: { own: 2, clear: 1, halo: 1, snow: 1.6, dust: 1 }, 18: { own: 2, clear: 1.2, snow: 1.2, wind: 1.2, dust: .8 }, 19: { own: 2, clear: 1, halo: 1, snow: 1.2, wind: 1 }, 20: { own: 2, clear: 1, halo: 1, snow: 1.2, wind: 1.4, dust: .8 }, 21: { own: 3, snow: 1, dust: .8 } };
  const CAP = { 14: 1.35, 10: 1.0 };   // 太窄的地方，横风再大人就站不住了
  const LIKE = { 2: 'halo', 5: 'snow', 8: 'squall', 13: 'snow', 14: 'wind', 16: 'squall', 20: 'wind', 21: 'fog' };   // “本来的天气”该叫什么
  const base = lv => { const x = lv.wx || (SKI.WEATHER || {})[lv.id] || {}; return { wind: lv.wind || .3, gusts: lv.gusts || 0, snow: x.snow || 300, flake: x.flake || .8, drift: x.drift || 0, cover: x.cover || 0, halo: x.halo || 0, haze: x.haze || .25, vis: lv.storm ? 5200 : 30000, st: lv.storm ? 1 : 0 }; };
  const pick = (r, W, not) => { let s = 0; for (const k in W) if (!not.includes(k)) s += W[k]; let q = r() * s; for (const k in W) if (!not.includes(k) && (q -= W[k]) <= 0) return k; return Object.keys(W)[0]; };
  // w = 0：不随机，就是这一关本来的天气
  SKI.weather = function (lv, w) {
    const B = base(lv), P = { w: w | 0, B, seg: [{ k: 'own', at: -1e9 }], like: lv.free ? 'clear' : LIKE[lv.id] || 'clear', cap: CAP[lv.id] || 9 }; if (!P.w) return P;
    const r = rng(P.w * 7919 + (lv.id || 0) * 104729 + 3), W = POOL[lv.id] || ANY, a = lv.free ? 0 : lv.s0, L = lv.free ? 26000 : lv.s1 - lv.s0, hard = ['fog', 'squall'], nm = k => k === 'own' ? P.like : k; r();
    let n = lv.free ? 24 : lv.ending ? 4 + (r() * 2 | 0) : r() < .28 ? 1 : r() < .62 ? 2 : 3, last = pick(r, W, []); if (n === 1 && hard.includes(last)) n = 2; P.seg[0].k = last;
    for (let i = 1; i < n; i++) { const u = a + L * (i + (r() - .5) * .5) / n, not = Object.keys(KIND).filter(k => nm(k) === nm(last)); if (hard.includes(last) || lv.id === 8) not.push(...hard); last = pick(r, W, not); P.seg.push({ k: last, at: u }); }
    if (lv.ending) P.seg.push({ k: 'clear', at: a + L * .86 });   // 走到人多的地方，天总是晴的
    return P;
  };
  const mixOf = (P, k) => { const o = P['_' + k] || (P['_' + k] = Object.assign({}, KIND[k](P.B))); o.gusts = Math.min(o.gusts, Math.max(P.cap, P.B.gusts)); return o; };
  // 滑到 u 这儿是什么天气
  SKI.weatherAt = function (P, u) {
    let i = 0; while (i + 1 < P.seg.length && u > P.seg[i + 1].at) i++; const S = P.seg, n = S[i + 1]; let a = mixOf(P, S[i].k), b = a, t = 0; if (n && n.at - u < HALF) { b = mixOf(P, n.k); t = .5 * smooth(-HALF, 0, u - n.at); } else if (i && u - S[i].at < HALF) { b = a; a = mixOf(P, S[i - 1].k); t = .5 + .5 * smooth(0, HALF, u - S[i].at); }
    const o = { i }; for (const k in a) o[k] = k === 'vis' ? Math.exp(lerp(Math.log(a.vis), Math.log(b.vis), t)) : lerp(a[k], b[k], t); o.milk = lerp(a.milk || 0, b.milk || 0, t); return o;
  };
  SKI.weatherKind = (P, i) => { const k = P.seg[Math.min(i, P.seg.length - 1)].k; return k === 'own' ? P.like : k; };
  SKI.weatherNames = P => P.seg.map((q, i) => SKI.weatherKind(P, i)).filter((k, i, A) => k !== A[i - 1]).map(k => NAME[k]);
  SKI.weatherTurn = (P, i) => TURN[SKI.weatherKind(P, i)];
  SKI.rollWeather = () => 1 + (Math.random() * 65535 | 0);
  SKI.okWeather = w => Number.isInteger(w) && w > 0 && w <= 65535 ? w : 0;
  SKI.WX_TEXT = [NAME, TURN];
})(typeof window !== 'undefined' ? window : globalThis);
