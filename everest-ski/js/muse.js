// 自言自语：一个人滑雪时冒出来的话，没什么用。平时隔一阵子念叨一句，落地、摔倒、变天的时候有时会接一句。
// 越高越安静；别的提示在说话、或者正忙着躲东西的时候不出声。一句拆成两半的，中间停一会儿再说后半句。
(function (g) {
  'use strict';
  const SKI = g.SKI;
  const SAY = {
    idle: ['有点想吃火锅。', '刚才那块石头长得像我舅舅。', '出门前煤气关了没有……关了吧。', '上山的人都往上看，就我一个往下看。', '要是现在有人打电话来，我就说我在楼下。', '雪是白的，夜是黑的，我是冷的。', '这么大一座山，连个便利店都没有。', '月亮一直跟着我。是不是也没地方去。', '明天开始早睡。', '刚才我是不是在哼歌？哼的什么来着。', '左脚说想回家，右脚没意见。', '鼻子摸不到了，但应该还在。', '有没有一种可能，是山在往上跑，我没动。', '包子，豆浆，油条。包子，豆浆，油条。', ['数到一百就到了。一，二……', '算了。'], ['我妈要是知道我在这儿，会先问我穿秋裤了没有。', '穿了。'], '袜子里进了一粒沙子。它也算登过珠峰了。', '冰箱里那半个西瓜，该坏了吧。', '雪花每片都不一样。谁一片一片看过啊。', '谁把星星开得这么亮，还让不让人睡了。', '如果雪是糖霜，我现在就是个甜甜圈。', ['我给这座山唱首歌吧。', '它好像不太想听。'], '滑到底才发现忘带东西的话，我可不回去拿。', '两条腿都在抖，抖得还挺整齐。', '这个点，楼下烧烤摊该收了。', '有人问我为什么来滑雪。我也想问。', '羽绒服里有好几百只鹅的努力。谢谢鹅。', ['我决定给左边那座山起个名字，叫老王。', '老王，回见。'], '别人通宵打游戏，我通宵下山。差不多。', ['想打喷嚏。', '……没了。'], '等下了山，先躺一会儿，再躺一会儿。', '头灯照到哪儿，哪儿就是全世界。', '我说一句，山也不回。聊得挺好。', '耳朵冻得脆脆的，像薯片。'],
    high: ['好安静。', '能听见自己眨眼。', '上面没人了。下面也没有。', '喘一口，滑一段。喘一口，滑一段。', '世界上最高的地方，也没有信号。', '这儿的星星，好像伸手就能关掉。'],
    low: ['闻到饭味了。……可能是我想多了。', '有灯就有人，有人就有汤。', '要是有土豆饼，我先吃两个再说话。', '腿，再坚持一下，回去给你泡热水。', '底下有人咳嗽。真好听。'],
    land: ['膝盖发来投诉。', '刚才我是不是飞了？', '胃还在上面，等它一下。', '再来一次。不，先别。', '鸟每天过的就是这种日子啊。'],
    trick: ['有人看见吗？没有。可惜了。', '天和地换了一下位置，又换回来了。', ['转晕了。哪边是下来着。', '哦，都是下。']],
    fall: ['没事，是雪先动的手。', '第 {n} 次了。地心引力一次都没输过。', '我就是想凑近看看雪。', '摔得挺圆的，打九分。', '帽子里灌进去半斤珠峰。', '刚才那一下不算。'],
    fast: ['眼泪是横着飞的。', '这个速度，罚单能贴满一块板。', ['风把我想说的话吹走了。', '想说什么来着。']],
    stop: ['歇会儿。山又不会跑。', '停下来才发现，心跳比风还响。', ['要不就住这儿吧。', '算了，没插座。'], '站着也挺好。反正没人催。'],
    wind: ['风说了好多话，一句也没听懂。', '风再大点就能放风筝了。我当风筝。'], snow: ['下雪了。山也在换被子。', '张嘴接到一片。没味道。'], fog: ['什么都看不见，正好省得害怕。', '白茫茫一片，像还没加载出来。'], squall: ['像有人把冰箱倒过来抖。'], halo: ['月亮戴了个圈。它也怕冷。'], dust: ['空气在闪。这个居然不要钱。'],
    dark: ['灯灭了。没事，反正睁眼闭眼差不多。'], slide: ['它刚才是想抱我一下吧。', '山打了个哈欠。'], beast: ['它看我，我看它，谁都没带吃的。'], dog: ['狗跑得比我快，也没见它买装备。', '跟着狗走准没错，它知道哪儿有饭。'], board: ['横着下山。螃蟹也是这么想的。'], rival: ['以前的我滑得真丑。……怎么还追不上。'],
    start: ['来都来了。', '好，下去吃饭。', ['就滑这一趟，滑完就睡。', '……嗯。'], '鞋扣好了，灯也亮了。走。'], again: ['真的，最后一趟。'], end: ['腿说谢谢，膝盖没说话。', '到了。有点舍不得。'],
  };
  SKI.SAY = SAY; SKI.sayAll = () => Object.values(SAY).flat(2);
  // 每一堆话洗好牌一张张发，发完一轮才重来；最近说过的七句不会再出现
  const bags = {}, late = [];
  const deal = k => {
    const L = SAY[k]; let b = bags[k]; if (!b || !b.length) { b = bags[k] = L.map((_, i) => i); for (let i = b.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [b[i], b[j]] = [b[j], b[i]]; } }
    let at = b.length - 1; while (at >= 0 && late.includes(L[b[at]])) at--; if (at < 0) { if (k !== 'idle') return deal('idle'); at = b.length - 1; }   // 刚说过的先放一放
    const q = L[b.splice(at, 1)[0]]; late.push(q); if (late.length > 7) late.shift(); return q;
  };
  // 遇到事情接一句的机会：[多大可能, 等几秒再说]
  const ODDS = { land: [.45, 1.1], trick: [.5, 1.3], fall: [.6, .9], dark: [.8, 3.4], slide: [.8, 1.5], beast: [.7, 7.5], end: [.7, .3] };
  let runs = 0;
  class Muse {
    constructor() { this.t = 0; this.next = 9e9; this.wait = null; this.q = null; this.quiet = 0; }
    begin(o) { runs++; this.t = 0; this.o = o || {}; this.wait = null; this.fastT = this.stopT = 0; this.did = {}; this.next = 34 + Math.random() * 22; if (!this.o.mute && Math.random() < .6) this.plan(runs > 2 && Math.random() < .3 ? 'again' : 'start', 2.6); }
    plan(k, dt) { this.wait = { k, at: this.t + dt }; }
    // 出了什么事：摔倒、落地、动作、灯灭、雪崩过去……
    on(k) { const p = ODDS[k]; if (!p || Math.random() > p[0]) return; if (this.quiet > 0 && k !== 'dark' && k !== 'end') return; if (this.wait && this.wait.rest) return; this.plan(k, p[1]); }
    // c：{ alt 海拔, v 速度, still 停着没有, wx 天气, busy 别的字幕占着或者正忙, falls 摔了几次, dog, board, rival }。该开口时返回一句
    step(dt, c) {
      this.t += dt; this.quiet -= dt; if (this.o && this.o.mute) return '';
      this.fastT = c.v > 31 ? this.fastT + dt : 0; this.stopT = c.still ? this.stopT + dt : 0;
      if (!this.wait && this.quiet <= 0) { if (this.fastT > 3 && !this.did.fast) { this.did.fast = 1; if (Math.random() < .6) this.plan('fast', 0); } else if (this.stopT > 7 && !this.did.stop) { this.did.stop = 1; this.plan('stop', 0); } }
      if (!this.wait && this.t > this.next) this.plan(this.pick(c), 0);
      const w = this.wait; if (!w || this.t < w.at) return ''; if (c.busy) { if (this.t > w.at + 6) this.wait = null; else w.at = Math.max(w.at, this.t + .4); return ''; }
      this.wait = null; let s = w.rest || deal(w.k); if (Array.isArray(s)) { this.plan(w.k, 3.4 + Math.random() * .8); this.wait.rest = s[1]; s = s[0]; }
      const top = c.alt > 7600; this.quiet = top ? 26 : 13; this.next = this.t + (top ? 75 + Math.random() * 60 : c.alt < 5750 ? 24 + Math.random() * 18 : 32 + Math.random() * 26); return s;
    }
    pick(c) { const L = []; const R = Math.random(); if (c.alt > 7600) return R < .72 ? 'high' : c.wx && SAY[c.wx] ? c.wx : 'idle'; if (SAY[c.wx]) L.push(c.wx); if (c.dog) L.push('dog', 'dog'); if (c.board) L.push('board'); if (c.rival) L.push('rival'); if (c.alt < 5750) L.push('low', 'low', 'low'); const k = L.filter(k => !this.did[k] || k === 'low'); if (k.length && R < .42) { const x = k[Math.random() * k.length | 0]; this.did[x] = 1; return x; } return 'idle'; }
  }
  SKI.Muse = Muse;
})(typeof window !== 'undefined' ? window : globalThis);
