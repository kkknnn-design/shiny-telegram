// 配乐：每一关一首自己写的曲子，全部现场合成。这里先是谱子（纯数据），再是排谱，最后是乐器和跟着滑行变化的混音。
// 谱子的记法：一小节分成 st 格（十六分音符）；旋律写成「音名-几格」，| 是小节线，r 是休止；
// 节奏型每格一个字：数字 = 和弦里从低往高第几个音，b = 低音，c = 整个和弦，X / x = 鼓的重和轻，. = 不响。
(function music(g) {
  'use strict';
  const SKI = g.SKI, { clamp, lerp, sat, smooth } = SKI, R = Math.random, TAU = Math.PI * 2;
  const PC = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 }, ACC = s => s === '#' ? 1 : s === 'b' ? -1 : 0;
  // 音名 → 从 D3 往上数的半音（和 audio.js 里的琴同一套数法）
  const note = s => { const m = /^([a-g])([#b]?)(\d)$/.exec(s); if (!m) throw new Error('看不懂的音：' + s); return PC[m[1]] + ACC(m[2]) + (+m[3] + 1) * 12 - 50; };
  const KIND = { '': [0, 4, 7], m: [0, 3, 7], 5: [0, 7], m7: [0, 3, 7, 10], M7: [0, 4, 7, 11], 7: [0, 4, 7, 10], sus2: [0, 2, 7], sus4: [0, 5, 7], add9: [0, 2, 4, 7], m9: [0, 2, 3, 7, 10], M9: [0, 2, 4, 7, 11] };
  const chord = s => { const m = /^([A-G])([#b]?)(.*?)(?:\/([A-G])([#b]?))?$/.exec(s), k = m && KIND[m[3]]; if (!k) throw new Error('看不懂的和弦：' + s); const r = PC[m[1].toLowerCase()] + ACC(m[2]), b = m[4] ? PC[m[4].toLowerCase()] + ACC(m[5]) : r, w = x => ((x % 12) + 12) % 12; return { s, r: w(r), t: k.map(x => w(r + x)).sort((x, y) => x - y), b: w(b) }; };
  const pc = n => (((n + 50) % 12) + 12) % 12;
  // 从 lo 往上数 k 个和弦音：固定从同一个地方往上数，换和弦时每个声部自然只挪一点点
  const voice = (ch, lo, k) => { const o = []; for (let n = lo; o.length < k && n < lo + 40; n++) if (ch.t.includes(pc(n))) o.push(n); return o; };
  const low = (ch, lo) => { let n = lo; while (pc(n) !== ch.b) n++; return n; };
  const DRUM = { big: 1, tom: 1, mid: 1, stick: 1, crisp: 1, shake: 1, bowl: 1, gong: 1 }, HOLD = { pad: 1, trem: 1, horn: 1, choir: 1 };

  // ---------- 谱子 ----------
  // 每层：i 乐器，v 音量，p 节奏型（几小节一换），m 旋律，o 从哪个音往上排，on [从多快开始出现, 全开]，off [从多快开始让开, 全让]，
  // x 遇险时加多少，q 第几遍出现（一遍八小节，第五遍是歇口气），pg 滑到全程的多少才加进来
  const T = (i, v, p, o) => Object.assign({ i, v, p: [].concat(p) }, o), Mel = (i, v, m, o) => Object.assign({ i, v, m, q: '.x.x.' }, o), H = (i, v, o) => Object.assign({ i, v }, o);
  const SONGS = {
    // 世界之巅：只有你一个人。主题放慢一倍，一把低低的弓弦拉长音（原来是稀稀落落的钢琴，加上回声像山洞滴水）
    1: { g: 1.02, bpm: 58, st: 16, ch: 'Dadd9 | Bm7 | GM7 | Asus4 | D/F# | GM9 | Em7 | Asus4', wet: .55, L: [
      H('pad', .62, { o: 'a3', n: 3 }), Mel('bow', .66, 'd4-12 e4-4 | f#4-16 | d4-8 b3-8 | a3-16 | a3-12 b3-4 | d4-16 | e4-16 | e4-8 r-8', { q: 'xx.xx' }), T('bowl', .34, ['x...............', '................', '................', '................']),
      T('piano', .40, ['b...3...5...4...', 'b...3...4...3...'], { o: 'd3', on: [.12, .35], q: 'xxxx.' }), T('pluck', .40, ['..3...4...5...4.', '..4...3...4...3.'], { o: 'd3', on: [.05, .28], q: 'xxxxx' }), T('bass', .40, 'b.......b.......', { on: [.45, .75] }), T('big', .34, ['X.......x.......', 'X.........x.....'], { on: [.5, .85] })] },
    // 死亡地带：空气不够用。心跳、长号、一把孤零零的弓
    2: { g: 0.99, bpm: 54, st: 16, ch: 'Bm | Bm | GM7/B | F#m7 | Em9 | Bm | CM7 | F#sus4', wet: .6, L: [
      H('horn', .44, { o: 'b1' }), H('pad', .40, { o: 'f#3', n: 3 }), Mel('bow', .56, 'f#4-16 | e4-4 d4-12 | d4-8 b3-8 | c#4-16 | g4-12 f#4-4 | d4-16 | e4-8 g4-8 | f#4-16', { q: '.xxx.' }), T('big', .50, 'X..x............', { q: 'xxxxx' }),
      T('piano', .34, ['....5.......4...', '..........5.....', '......4.........', '....5.....3.....'], { o: 'f#3', q: 'x.xxx' }), T('bass', .46, 'b.b.b.b.b.b.b.b.', { on: [.35, .65] }), T('stac', .22, '1...2...3...2...', { o: 'b3', on: [.5, .8] }), H('trem', .22, { o: 'd5', n: 2, on: [.55, .95], x: .7 })] },
    // 洛子壁：陡，硬，快
    3: { g: 1.04, bpm: 132, st: 16, ch: 'Em | Em | CM7 | D | Em | G | CM7 | Bm7', wet: .28, L: [
      H('pad', .40, { o: 'g3', n: 3 }), T('arp', .56, ['1.2.3.4.3.2.4.3.', '1.2.3.5.4.3.2.3.'], { o: 'e3' }), T('bass', .58, ['b..b..b.b..b..b.', 'b..b..b.b.b.b.b.'], { on: [.12, .3] }), T('big', .58, ['X.......X.......', 'X.......X.....x.'], { on: [.15, .4] }), T('mid', .34, '....X.......X...', { on: [.35, .6] }), T('shake', .20, 'x.x.x.x.x.x.x.x.', { on: [.3, .6] }),
      Mel('bow', .50, 'b4-12 g4-4 | f#4-6 g4-2 b4-8 | e5-12 d5-4 | d5-8 a4-8 | b4-12 d5-4 | d5-8 b4-8 | c5-8 b4-4 g4-4 | f#4-12 r-4'), T('pluck', .34, ['4.534.5.4.534.3.', '4.534.5.6.545.3.'], { o: 'e3', on: [.6, .85], q: '.xxx.' }), T('tom', .30, ['................', '............x.xx'], { on: [.6, .9] })] },
    // 寂静冰斗：四面都是墙，什么声音也没有。六拍子，慢慢晃
    4: { g: 0.94, bpm: 84, st: 12, ch: 'FM7 | Am7 | Dm9 | C | BbM7 | F/A | Gm7 | Csus4', wet: .55, L: [
      H('pad', .52, { o: 'a3', n: 3 }), T('pluck', .46, ['1.3.2.5.4.3.', '1.3.2.4.3.2.'], { o: 'f3', q: 'xxxx.' }), T('wire', .24, ['......5.....', '..........4.', '....5.......', '........3...'], { o: 'c4', q: 'xxxxx' }), Mel('flute', .46, 'c5-8 a4-4 | g4-4 a4-8 | f5-6 e5-6 | e5-4 d5-2 c5-6 | d5-8 f5-4 | c5-12 | bb4-6 d5-6 | c5-12'),
      T('bass', .42, 'b.....b.....', { on: [.25, .55] }), T('big', .36, ['X.....x.....', 'X.......x...'], { on: [.4, .75] }), T('stick', .18, '..x...x...x.', { on: [.5, .8] }), Mel('piano', .34, 'a4-12 | r-12 | f4-12 | r-12 | f4-12 | r-12 | d4-12 | r-12', { q: 'x.x.x' })] },
    // 昆布冰瀑：七拍子，脚永远落不到你以为的地方；冰镐敲冰当节拍
    5: { g: 0.93, bpm: 116, st: 14, ch: 'Gm | Gm | EbM7 | F | Cm7 | Gm/Bb | AbM7 | Dsus4', wet: .34, L: [
      T('pluck', .50, ['1.3.1.4.2.3.4.', '1.3.1.4.5.4.3.'], { o: 'g3' }), T('crisp', .30, ['X...x...X..x..', 'X...x...X.x.x.']), H('pad', .34, { o: 'bb3', n: 3 }), T('bass', .54, ['b.....b.b...b.', 'b...b...b..b..'], { on: [.15, .4] }), T('big', .50, ['X.......x.....', 'X.......x...x.'], { on: [.2, .45] }), T('mid', .30, '....X.......X.', { on: [.4, .65] }), T('shake', .18, 'x.x.x.x.x.x.x.', { on: [.35, .6] }),
      Mel('bow', .48, 'd5-8 bb4-6 | a4-4 bb4-4 g4-6 | g4-8 bb4-6 | a4-8 c5-6 | eb5-8 c5-6 | d5-8 bb4-6 | c5-4 ab4-4 g4-6 | a4-14'), T('stac', .24, '3.3.4.4.5.5.4.', { o: 'g3', on: [.6, .85], x: .4 })] },
    // 跟着狗走：它一路小跑，不时回头看你
    21: { g: 0.93, bpm: 108, st: 12, ch: 'G | Em7 | C | D | G/B | C | Am7 | Dsus4', wet: .36, L: [
      T('pluck', .54, ['1...3.2...4.', '1...4.3...2.'], { o: 'g3', q: 'xxxxx' }), T('stick', .22, ['x...x.x...x.', 'x...x.x.x.x.']), Mel('flute', .52, 'd5-4 b4-2 a4-4 g4-2 | b4-6 r-6 | e5-4 c5-2 g4-6 | a4-6 r-6 | d5-4 b4-2 d5-4 g5-2 | e5-6 r-2 g5-2 e5-2 | c5-4 a4-2 g4-4 e4-2 | a4-6 r-6', { q: '.xxx.' }), H('pad', .28, { o: 'b3', n: 3 }),
      T('bass', .46, ['b.....b...b.', 'b.....b.....'], { on: [.1, .35] }), T('big', .34, 'X.....x.....', { on: [.3, .6] }), T('shake', .16, 'x...x.x...x.', { on: [.35, .6] }), Mel('wire', .22, 'r-6 g4-6 | r-12 | r-6 e4-6 | r-12 | r-6 d4-6 | r-12 | r-6 c4-6 | r-12', { q: 'x.x.x' })] },
    // 卡拉帕塔黑坡：靠动作拿分，松松垮垮的鼓点
    17: { g: 1.05, bpm: 90, st: 16, sw: .14, ch: 'Am7 | D/F# | Am7 | D/F# | FM7 | G | Am7 | Em7', wet: .24, L: [
      T('pluck', .56, ['1..3..4.5..4..3.', '1..3..4.3..2....'], { o: 'a3', q: 'xxxxx' }), T('bass', .66, ['b.....b...b.....', 'b.....b..b..b...'], { on: [.03, .22] }), T('big', .60, ['X.....x...X.....', 'X..x......X...x.'], { on: [.06, .28] }), T('mid', .44, ['....X.......X...', '....X.......X..x'], { on: [.12, .35] }), T('shake', .22, 'x.xxx.x.x.xxx.x.', { on: [.1, .3] }), T('piano', .34, ['..c.......c.....', '..c....c........'], { o: 'e4', n: 3, q: '.x.x.' }),
      Mel('flute', .46, 'e5-3 d5-3 c5-2 a4-8 | a4-3 c5-3 d5-10 | e5-3 g5-3 e5-2 d5-4 c5-4 | a4-16 | c5-6 a4-2 f4-8 | b4-6 d5-10 | c5-3 b4-3 g4-2 a4-8 | e4-12 r-4', { q: '..xx.' }), T('arp', .22, '..5...4...5...6.', { o: 'a3', on: [.5, .8] })] },
    // 洛子雪沟：两边是墙，只有往下一条路
    6: { g: 1.19, bpm: 126, st: 16, ch: 'Dm | BbM7 | F | C | Dm | BbM7 | Gm7 | A', wet: .34, L: [
      T('arp', .52, ['1234234534564323', '1234234534565432'], { o: 'd3' }), H('pad', .40, { o: 'a3', n: 3 }), T('big', .50, 'X...X...X...X...', { on: [.15, .4] }), T('bass', .54, 'b.bb..b.b.bb..b.', { on: [.2, .45] }), T('shake', .22, '..x...x...x...x.', { on: [.3, .55] }), T('mid', .28, '....X.......X...', { on: [.5, .75] }),
      Mel('bow', .48, 'a4-16 | f5-12 d5-4 | c5-16 | g4-8 c5-8 | d5-12 e5-4 | f5-16 | g5-8 f5-4 d5-4 | c#5-8 e5-8'), H('trem', .20, { o: 'd5', n: 2, on: [.65, .95] })] },
    // 月食西南壁：红月亮。降二级压在主音上，总有什么不对劲
    7: { g: 1.20, bpm: 76, st: 16, ch: 'Em | FM7/E | Em | Dm7 | Am/E | FM7 | Dm7 | Esus4', wet: .55, L: [
      H('horn', .40, { o: 'e2' }), T('bowl', .30, ['x...............', '................', '........x.......', '................']), H('choir', .40, { o: 'g3', n: 2, q: 'x.xxx' }), Mel('bow', .52, 'b4-16 | a4-4 c5-12 | b4-8 g4-8 | f4-12 a4-4 | c5-8 e5-8 | e5-4 c5-4 a4-8 | a4-8 d5-8 | b4-16', { q: '.xxx.' }), T('piano', .40, ['b.....5...3.....', 'b.....4...5.....'], { o: 'e3', q: 'x.xx.' }),
      T('big', .48, ['X.....x...x.....', 'X.....x.........'], { on: [.12, .4] }), T('bass', .44, 'b..b..b.b..b..b.', { on: [.4, .7] }), T('stac', .26, '3..2..3.4..3..2.', { o: 'e3', on: [.5, .8] }), T('tom', .30, ['..........x.x.x.', '................'], { on: [.55, .85] })] },
    // 努子刀脊：五拍子，走在刀刃上，重心永远差一点
    14: { g: 0.97, bpm: 126, st: 20, ch: 'F#m | DM7 | F#m | E | Bm7 | DM7 | A/C# | C#sus4', wet: .36, L: [
      T('pluck', .48, ['1.2.3.4.3.2.3.1.2.4.', '1.2.3.5.4.3.2.4.3.2.'], { o: 'f#3' }), H('pad', .34, { o: 'a3', n: 3 }), T('bass', .52, 'b.....b.....b...b...', { on: [.15, .4] }), T('big', .48, 'X.....x.....X...x...', { on: [.2, .5] }), T('shake', .18, 'x.x.x.x.x.x.x.x.x.x.', { on: [.35, .6] }), T('mid', .28, '............X.......', { on: [.45, .7] }),
      Mel('bow', .50, 'c#5-12 a4-8 | f#4-12 a4-8 | c#5-12 f#5-8 | e5-12 b4-8 | d5-12 b4-8 | a4-12 c#5-8 | e5-12 c#5-8 | f#4-8 g#4-12'), H('trem', .22, { o: 'f#5', n: 2, on: [.5, .9], x: .8 })] },
    // 洛子南壁：三千米一整面。大鼓、长号，慢而重
    20: { g: 1.10, bpm: 80, st: 16, ch: 'Cm | AbM7 | Eb | Bb | Fm7 | Ab | Cm/G | Gsus4', wet: .5, L: [
      H('horn', .46, { o: 'c2' }), T('big', .72, ['X.......x..xX...', 'X.......x.x.X.xx']), H('pad', .46, { o: 'g3', n: 3 }), Mel('bow', .60, 'g4-12 eb4-4 | c5-16 | bb4-12 g4-4 | f4-16 | ab4-8 c5-8 | eb5-12 c5-4 | d5-4 c5-4 g4-8 | c5-8 d5-8', { q: '.xxx.' }), T('piano', .44, ['b.......3.......', 'b.......4.......'], { o: 'c3', q: 'x.xxx' }),
      T('bass', .52, 'b..b..b.b..b..b.', { on: [.25, .5] }), T('arp', .30, '1.3.4.5.4.3.4.3.', { o: 'c3', on: [.35, .6] }), T('tom', .40, ['....x.x.....x.xx', '....x.x...x.xxxx'], { on: [.5, .8] }), H('trem', .24, { o: 'c5', n: 2, on: [.55, .9] }), T('gong', .30, ['x...............', '................', '................', '................', '................', '................', '................', '................'], { on: [.3, .5] })] },
    // 白茫茫：没有上下，没有拍子，只有几个悬着的音
    16: { full: 1, g: 0.88, bpm: 48, st: 16, ch: 'Csus2 | Csus2 | Ebsus2 | Ebsus2 | Bbsus2 | Bbsus2 | Fsus2 | Gsus4', wet: .75, L: [
      H('pad', .66, { o: 'g3', n: 3 }), T('wire', .24, ['1...3...4...3...', '1...3...5...3...'], { o: 'g3', q: 'xxxxx', on: [.10, .35] }), Mel('flute', .44, 'd5-16 | g4-16 | f5-16 | bb4-16 | c5-16 | f4-16 | g4-16 | c5-16', { q: 'xx.xx' }), T('bowl', .30, ['x...............', '................', '................', '................']), H('choir', .26, { o: 'c4', n: 2, q: '.x.x.' }),
      T('big', .40, 'X..x............', { on: [.35, .7] }), T('bass', .36, 'b.......b.......', { on: [.45, .8] }), T('pluck', .28, '1...3...2...4...', { o: 'c4', on: [.5, .8] })] },
    // 康雄粉雪：齐腰深的雪，整个人是飘的
    13: { g: 0.89, bpm: 104, st: 16, ch: 'Aadd9 | E/G# | F#m7 | DM7 | A/C# | DM9 | Bm7 | Esus4', wet: .42, L: [
      T('wire', .28, ['1.3.5.4.3.5.4.3.', '1.3.5.6.5.4.3.4.'], { o: 'a4', q: 'xxxxx' }), H('pad', .46, { o: 'c#4', n: 3 }), T('pluck', .44, ['1..2..3.4..3..2.', '1..2..3.5..4..3.'], { o: 'a3', on: [.05, .25] }), T('bass', .50, 'b.....b.b.....b.', { on: [.15, .4] }), T('big', .44, 'X.....x.X.....x.', { on: [.2, .45] }), T('stick', .22, '....x.......x...', { on: [.25, .5] }), T('shake', .16, '..x...x...x...x.', { on: [.35, .6] }),
      Mel('flute', .50, 'e5-6 c#5-2 a4-8 | b4-6 g#4-2 e5-8 | c#5-6 a4-2 f#4-8 | a4-8 d5-4 f#5-4 | e5-12 c#5-4 | f#5-6 e5-2 d5-8 | d5-6 b4-2 f#4-8 | b4-12 r-4', { q: '.xxx.' }), Mel('bow', .30, 'a4-16 | g#4-16 | f#4-16 | f#4-16 | e4-16 | f#4-16 | f#4-16 | e4-16', { q: '..xx.', on: [.4, .7] })] },
    // 风暴北山脊：三连音一刻不停
    8: { g: 1.08, bpm: 99, st: 12, ch: 'Dm | Dm | Bb | C | Dm | F | Gm | A', wet: .34, L: [
      T('stac', .42, ['135135246246', '135135246543'], { o: 'd3', q: 'xxxxx' }), H('horn', .42, { o: 'd2' }), T('big', .66, ['X.....X..x..', 'X.....X..x.x'], { q: 'xxxx.' }), T('tom', .38, ['..x..x..x..x', '..x..x..xxxx'], { on: [.25, .5], x: .3 }), T('bass', .52, 'b..b..b..b..', { on: [.1, .35] }), T('mid', .38, '......X.....', { on: [.35, .6] }), T('shake', .18, 'xxxxxxxxxxxx', { on: [.45, .7] }),
      Mel('bow', .56, 'd5-9 a4-3 | f5-6 e5-3 d5-3 | d5-6 bb4-6 | c5-9 e5-3 | f5-9 d5-3 | c5-6 a4-6 | bb4-6 d5-6 | c#5-6 a4-6', { q: '.xxx.' }), H('trem', .24, { o: 'a4', n: 2, on: [.45, .85], x: .6 })] },
    // 冰塔大道：两边全是透亮的冰，每一根敲起来音都不一样
    12: { g: 0.88, bpm: 108, st: 16, ch: 'E | F#/E | C#m7 | B | AM7 | G#m7 | F#m7 | Bsus4', wet: .5, L: [
      T('wire', .36, ['5..3..4.5..3..2.', '5..3..4.6..5..4.'], { o: 'b3', q: 'xxxxx' }), T('crisp', .20, ['x..x..x.x..x..x.', 'x..x..x.x..x....'], { on: [.1, .3] }), H('pad', .44, { o: 'g#3', n: 3 }), T('pluck', .42, '1..3..2.1..3..4.', { o: 'e3', on: [.1, .3], q: 'xxxx.' }), T('bass', .48, 'b..b..b.....b...', { on: [.2, .45] }), T('big', .40, 'X.....x...x.....', { on: [.3, .55] }), T('shake', .15, 'x.x.x.x.x.x.x.x.', { on: [.45, .7] }),
      Mel('flute', .46, 'g#4-4 b4-12 | a#4-4 c#5-12 | b4-4 g#4-12 | f#4-16 | c#5-6 e5-10 | d#5-6 b4-10 | a4-6 c#5-10 | b4-16')] },
    // 冻住的河：冰上的圆舞曲
    15: { g: 0.66, bpm: 104, st: 12, ch: 'BbM7 | Gm7 | EbM7 | F | Dm7 | Gm7 | Cm9 | Fsus4', wet: .42, L: [
      T('piano', .54, ['b...c...c...', 'b...c...c.4.'], { o: 'bb3', n: 3, q: 'xxxxx' }), H('pad', .36, { o: 'd4', n: 2 }), Mel('flute', .48, 'd5-8 f5-4 | d5-8 bb4-4 | g4-4 bb4-4 d5-4 | c5-12 | a4-8 d5-4 | f5-8 d5-4 | eb5-4 d5-4 c5-4 | c5-8 bb4-4'), T('wire', .22, ['..5...4...5.', '..4...5...3.'], { o: 'bb3', on: [.15, .4] }), T('pluck', .38, '1.3.2.4.3.2.', { o: 'bb3', on: [.3, .55] }),
      T('bass', .44, 'b.......b...', { on: [.25, .5] }), T('big', .36, 'X...........', { on: [.4, .65] }), T('shake', .15, '....x...x...', { on: [.4, .65] }), Mel('bow', .34, 'f4-12 | g4-12 | g4-12 | a4-12 | a4-12 | bb4-12 | g4-12 | f4-12', { q: '..xx.', on: [.3, .6] })] },
    // 没电了：先只剩心跳；眼睛慢慢认得出星光，和声才一点点亮起来（x = 眼睛适应了多少）
    18: { full: 1, g: 1.23, bpm: 56, st: 16, ch: 'Cm9 | AbM7 | Cm9 | Fm7 | AbM7 | EbM7 | Fm9 | Gsus4', wet: .65, L: [
      T('big', .54, 'X..x............', { q: 'xxxxx' }), T('bowl', .30, ['x...............', '................', '................', '................']), Mel('piano', .56, 'eb5-16 | c5-16 | d5-8 eb5-8 | c5-16 | g5-16 | g5-8 bb4-8 | ab4-8 c5-8 | d5-16', { q: 'xxxxx' }), H('horn', .30, { o: 'c2', off: [.7, 1], x: .3 }),
      H('pad', .56, { o: 'g3', n: 3, on: [.35, 1], x: 1 }), T('wire', .30, ['5...4.....3.....', '..4.....5.......'], { o: 'c4', on: [.6, 1.1], x: 1 }), Mel('bow', .36, 'g4-16 | ab4-16 | g4-16 | f4-16 | eb4-16 | g4-16 | ab4-16 | g4-16', { on: [.5, 1], x: 1 }), T('bass', .40, 'b.b.b.b.b.b.b.b.', { on: [.45, .75] })] },
    // 章子峰大回转：左一下右一下，重音跟着板刃走
    19: { g: 0.93, bpm: 118, st: 16, ch: 'Bm7 | GM7 | D | A | Bm7 | Em7 | F#m7 | GM7', wet: .24, L: [
      T('bass', .66, ['b..b..b.b..b..b.', 'b..b..b.b..b.bb.']), T('pluck', .48, ['..3..4.3..4..5..', '..3..4.3..5..4..'], { o: 'b3', q: 'xxxxx' }), T('big', .56, ['X..x..X...X..x..', 'X..x..X...X..x.x'], { on: [.08, .3] }), T('stick', .32, '....X.......X..x', { on: [.12, .35] }), T('shake', .20, 'x.xxx.xxx.xxx.xx', { on: [.25, .5] }), H('pad', .30, { o: 'd4', n: 3 }), T('arp', .28, '5.4.3.4.5.4.3.2.', { o: 'b2', on: [.5, .75] }),
      Mel('flute', .46, 'f#5-3 d5-3 b4-10 | b4-3 d5-3 g5-10 | f#5-6 d5-2 a4-8 | c#5-6 e5-10 | f#5-3 d5-3 b4-10 | g4-3 b4-3 e5-10 | c#5-6 a4-2 f#4-8 | b4-6 d5-10')] },
    // 北壁雪崩：它就在身后（x = 它离你多近）
    9: { g: 1.03, bpm: 156, st: 16, ch: 'Fm | Fm | Db | Eb | Fm | Ab | Bbm | C', wet: .28, L: [
      T('stac', .62, ['1.11.11.1.11.131', '1.11.11.1.11.543'], { o: 'f3', q: 'xxxxx' }), T('big', .62, 'X...X...X...X...', { on: [.1, .35], x: .5 }), T('bass', .58, 'b.b.b.b.b.b.b.b.', { on: [.15, .4], x: .4 }), T('tom', .44, ['X.xxX.xxX.xxXxxx', 'X.xxX.xxXxxxXxxx'], { on: [.4, .75], x: .7 }), H('horn', .46, { o: 'f2', on: [.3, .8], x: .9 }), T('mid', .36, '....X.......X...', { on: [.35, .6], x: .3 }), H('trem', .28, { o: 'c5', n: 2, on: [.4, .9], x: .8 }),
      Mel('bow', .54, 'c5-16 | ab4-8 f4-8 | f5-12 db5-4 | eb5-16 | f5-8 c5-8 | eb5-8 c5-8 | db5-8 bb4-8 | g4-8 c5-8', { q: '.xxx.' })] },
    // 霍恩拜因：最窄最陡的一道，一口气到底
    10: { g: 1.08, bpm: 144, st: 16, ch: 'Gm | Eb | Bb | F | Cm | Gm/D | Eb | D', wet: .32, L: [
      T('arp', .56, ['1234543212345432', '1234565432345432'], { o: 'g2' }), H('pad', .38, { o: 'g3', n: 3 }), T('bass', .56, 'b.b.b.b.b.b.b.b.', { on: [.1, .35] }), T('big', .60, ['X...x..xX...x...', 'X...x..xX...x.xx'], { on: [.15, .4] }), T('mid', .38, '....X.......X...', { on: [.35, .6] }), T('shake', .19, 'x.x.x.x.x.x.x.x.', { on: [.4, .65] }),
      Mel('bow', .54, 'd5-12 bb4-4 | g5-12 eb5-4 | f5-12 d5-4 | c5-16 | eb5-8 g5-8 | d5-16 | g5-4 f5-4 eb5-8 | d5-8 f#5-8', { q: '.xxx.' }), T('tom', .36, ['................', '........x.x.xxxx'], { on: [.6, .85] }), H('trem', .24, { o: 'd5', n: 2, on: [.6, .9] })] },
    // 一滑到底：主题回来了。峰顶只有一把扎木聂，往下每过一段就多一个人加进来
    11: { full: 1, g: 0.67, bpm: 76, st: 16, ch: 'D | Bm7 | GM7 | Asus4 | D | Bm7 | GM7 | A', wet: .42, L: [
      Mel('pluck', .86, 'd5-6 e5-2 f#5-8 | d5-4 b4-12 | a4-6 b4-2 d5-8 | e5-14 r-2 | f#5-6 a5-2 f#5-4 e5-4 | d5-6 b4-10 | a4-4 b4-4 d5-6 c#5-2 | b4-4 a4-10 r-2', { q: 'xxxxx' }), H('pad', .46, { o: 'a3', n: 3, pg: .04 }), T('piano', .44, ['b.3.2.4.3.2.4.3.', 'b.3.2.5.4.3.2.3.'], { o: 'd3', pg: .10 }), T('bass', .52, ['b.....b.b.......', 'b.....b.b...b...'], { pg: .20 }), T('big', .50, ['X.....x.X.......', 'X.....x.X.....x.'], { pg: .30 }), T('shake', .16, 'x.x.x.x.x.x.x.x.', { pg: .36, on: [.2, .5] }),
      Mel('bow', .42, 'f#4-16 | f#4-8 b4-8 | b4-16 | a4-16 | a4-16 | b4-8 f#4-8 | g4-16 | e4-16', { q: 'xxxx.', pg: .45 }), T('stick', .22, '....x.......x...', { pg: .5, on: [.2, .5] }), T('wire', .22, '5.3.4.3.5.3.4.3.', { o: 'd4', pg: .60 }), Mel('flute', .46, 'd5-6 e5-2 f#5-8 | d5-4 b4-12 | a4-6 b4-2 d5-8 | e5-14 r-2 | f#5-6 a5-2 f#5-4 e5-4 | d5-6 b4-10 | a4-4 b4-4 d5-6 c#5-2 | b4-4 a4-10 r-2', { q: '.x.xx', pg: .66 }), H('choir', .46, { o: 'd4', n: 3, pg: .78 })] },
  };
  // 自由滑和自己画的线：按脚下有多难分四档，每档一组曲子
  const TIERS = [[4, 15, 21, 16], [13, 12, 17, 1], [19, 3, 5, 14, 6], [10, 20, 8, 9]];

  // 把谱子展开成「第几小节第几格响什么」。写错一格这里就报错
  const compile = S => {
    if (S.ready) return S; const ch = S.ch.split('|').map(x => chord(x.trim())), st = S.st;
    const L = S.L.map((l, li) => {
      const ev = ch.map(() => ({})), put = (b, k, e) => { (ev[b][k] = ev[b][k] || []).push(e); };
      if (l.m) { const bars = l.m.split('|'); if (bars.length !== ch.length) throw new Error(`${l.i} 的旋律是 ${bars.length} 小节`); bars.forEach((x, b) => { let k = 0; for (const w of x.trim().split(/\s+/)) { const [n, d] = w.split('-'); if (n !== 'r') put(b, k, { n: [note(n)], d: +d, v: k ? .92 : 1 }); k += +d; } if (k !== st) throw new Error(`${l.i} 第 ${b + 1} 小节有 ${k} 格`); }); }
      else if (HOLD[l.i]) { const lo = note(l.o); for (let b = 0; b < ch.length; b++) { if (b && ch[b].s === ch[b - 1].s && l.i !== 'trem') continue; let n = 1; while (l.i !== 'trem' && b + n < ch.length && ch[b + n].s === ch[b].s) n++; put(b, 0, { n: l.i === 'horn' ? [low(ch[b], lo)] : voice(ch[b], lo, l.n || 3), d: n * st, v: 1 }); } }
      else ch.forEach((c, b) => { const p = l.p[b % l.p.length]; if (p.length !== st) throw new Error(`${l.i} 的节奏型有 ${p.length} 格：${p}`); const lo = l.o ? note(l.o) : 0; let next = st; const hits = []; for (let k = st - 1; k >= 0; k--) if (p[k] !== '.') { hits.push([k, next - k]); next = k; } for (const [k, d] of hits.reverse()) { const x = p[k]; put(b, k, DRUM[l.i] ? { n: [0], d, v: x === 'X' ? 1 : .58 } : x === 'b' ? { n: [low(c, l.i === 'bass' ? -22 : lo - 12)], d, v: k ? .84 : 1 } : { n: x === 'c' ? voice(c, lo, l.n || 3) : [voice(c, lo, +x)[+x - 1]], d, v: k % 4 ? .74 : k ? .86 : 1 }); } });
      return Object.assign({ li, q: 'xxxx.', on: null, off: null, x: 0, pg: 0 }, l, { ev });
    });
    S.chords = ch; S.layers = L; S.ready = true; return S;
  };
  // 一层现在该多响：e 多快（0..1）、x 多险（0..1）、pg 滑了多少、pass 第几遍、air 在不在空中
  const gain = (l, s) => { const e = s.e + l.x * s.x, q = l.q[s.pass % 5]; let k = l.on ? smooth(l.on[0], l.on[1], e) : 1; if (l.off) k *= 1 - smooth(l.off[0], l.off[1], e); if (q === '.') k *= HOLD[l.i] || l.m ? 0 : l.on ? .35 * smooth(.45, .75, e) : 0; if (l.pg) k *= smooth(l.pg, l.pg + .03, s.pg); if (s.rest) k *= smooth(.3, .5, e); if (s.air && (DRUM[l.i] || l.i === 'bass') && l.i !== 'bowl') k *= .06; return k * l.v; };
  // 脚下有多难：坡度为主，再加上快慢和冰。0 缓坡 … 3 险坡
  const tierOf = (deg, v, ice, bad) => { const h = deg + Math.max(0, v - 16) * .55 + (ice || 0) * 6 + (bad || 0) * 22; return h < 15 ? 0 : h < 26 ? 1 : h < 38 ? 2 : 3; };
  SKI.SONGS = SONGS; SKI.Score = { note, chord, voice, low, compile, gain, tierOf, TIERS, DRUM, HOLD, pc };

  // ---------- 乐器：算好的素材 ----------
  const rng = s => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  // 一堆各自衰减的泛音：[频率, 音量, 衰减到千分之一要几秒, 相位]
  const modes = (d, sr, list) => { for (const _ of slow(d, sr, list)); return d; };
  const slow = function* (d, sr, list) { for (const [f, v, t60, ph] of list) {   // 一条泛音算完歇一下，好让画面插进来
    if (f > sr * .45) continue; const w = TAU * f / sr, c = Math.cos(w), s = Math.sin(w), q = Math.pow(.001, 1 / (t60 * sr)); let x = Math.cos(ph || 0) * v, y = Math.sin(ph || 0) * v; const n = Math.min(d.length, t60 * sr * 1.3 | 0); for (let i = 0; i < n; i++) { d[i] += y; const a = (x * c - y * s) * q; y = (x * s + y * c) * q; x = a; } yield; } };
  const finish = (d, sr) => { let m = 0; for (const x of d) m = Math.max(m, Math.abs(x)); const e = Math.min(d.length, sr * .08 | 0); for (let i = 0; i < d.length; i++) d[i] /= m || 1; for (let i = 0; i < e; i++) d[d.length - 1 - i] *= i / e; for (let i = 0; i < 24; i++) d[i] *= i / 24; return d; };
  const hiss = (d, sr, r, f, v, rate) => { const B = SKI.Snd.biquad, h = new Float32Array(d.length); for (let i = 0; i < h.length; i++) { const a = v * Math.exp(-i / sr * rate); if (a < 1e-4) break; h[i] = (r() * 2 - 1) * a; } for (const [t, fr, q] of f) B(h, t, fr, q, sr); for (let i = 0; i < d.length; i++) d[i] += h[i]; return d; };
  const F0 = n => 146.83 * Math.pow(2, n / 12);
  const INS = {
    // 毡锤钢琴：泛音留够（只剩基音再加回声，听着像山洞滴水），锤子落下有一点闷响；三根弦差一点点，所以会慢慢起伏
    piano: function* (sr, n, r) { const f = F0(n), len = lerp(4.2, 1.9, sat((n + 14) / 52)), one = function* (k) { const d = new Float32Array(sr * len | 0), L = []; for (let h = 1; h <= 11; h++) { const fr = f * h * Math.sqrt(1 + .00032 * h * h), v = Math.exp(-(h - 1) * lerp(.30, .46, sat((n + 14) / 46))) * (h === 7 ? .35 : 1), t = lerp(9, 2.6, sat((n + 14) / 52)) / Math.pow(h, .55); for (const e of [-1, 0, 1]) L.push([fr * (1 + e * .00052 + (k ? .00016 : -.00016)), v * .34, t * (1 - .12 * Math.abs(e)), r() * .4]); } yield* slow(d, sr, L); hiss(d, sr, r, [['lp', 420, .7]], .55, 62); hiss(d, sr, r, [['bp', 1500, .8]], .05, 90); return d; }, a = yield* one(0), b = yield* one(1); for (let i = 0; i < a.length; i++) { const x = a[i], y = b[i]; a[i] = x * .8 + y * .34; b[i] = x * .34 + y * .8; } return [finish(a, sr), finish(b, sr)]; },
    // 钢丝琴：竹锤敲在一对钢弦上，像扬琴。泛音要铺满——只剩一条纯音、又短又高，配上回声听着就是滴水
    wire: (sr, n, r) => { const f = F0(n), d = new Float32Array(sr * 2.2 | 0), L = []; for (let h = 1; h <= 18; h++) { const fr = f * h * Math.sqrt(1 + .00036 * h * h), v = Math.abs(Math.sin(Math.PI * h * .117)) / Math.pow(h, .32) / (1 + Math.pow(fr / 6200, 2)), t = 2.7 / Math.pow(h, .55); for (const e of [-.0009, .0009]) L.push([fr * (1 + e), v, t * (1 + e * 90), r() * 6]); } modes(d, sr, L); return [finish(hiss(d, sr, r, [['bp', 2900, .6]], .9, 190), sr)]; },
    bowl: (sr, n, r) => { const f = 293.66, d = new Float32Array(sr * 7 | 0); return [finish(modes(d, sr, [[f, 1, 9], [f * 1.0026, .8, 8.5], [f * 2.74, .42, 5.5], [f * 2.746, .34, 5], [f * 5.18, .16, 2.6], [f * 8.2, .06, 1.2]].map(q => q.concat(r() * 6))), sr)]; },
    gong: function* (sr, n, r) { const d = new Float32Array(sr * 6 | 0), L = []; for (let k = 0; k < 46; k++) { const f = 58 * Math.pow(1 + k * .62, 1.12) * (1 + (r() - .5) * .05); L.push([f, 1 / (1 + k * .32) * (.5 + r()), lerp(8, 1.1, Math.pow(k / 46, .6)), r() * 6]); } yield* slow(d, sr, L); const a = sr * .05; for (let i = 0; i < a; i++) d[i] *= .35 + .65 * i / a; return [finish(d, sr)]; },
    // 大鼓：皮面往下沉的那一下
    big: (sr, n, r) => { const d = new Float32Array(sr * 1.5 | 0); let p = 0, p2 = 0; for (let i = 0; i < d.length; i++) { const t = i / sr, f = 50 + 44 * Math.exp(-t * 24); p += TAU * f / sr; p2 += TAU * f * 1.593 / sr; d[i] = Math.sin(p) * Math.exp(-t * 4.4) + .34 * Math.sin(p2) * Math.exp(-t * 9); } return [finish(hiss(d, sr, r, [['lp', 1100, .7]], .85, 60), sr)]; },
    tom: (sr, n, r) => { const d = new Float32Array(sr * .7 | 0), b = 88 * (1 + n * .16); let p = 0, p2 = 0; for (let i = 0; i < d.length; i++) { const t = i / sr, f = b * (1 + .5 * Math.exp(-t * 34)); p += TAU * f / sr; p2 += TAU * f * 1.62 / sr; d[i] = Math.sin(p) * Math.exp(-t * 8.5) + .28 * Math.sin(p2) * Math.exp(-t * 15); } return [finish(hiss(d, sr, r, [['bp', 1300, .6]], .8, 80), sr)]; },
    mid: (sr, n, r) => { const d = new Float32Array(sr * .4 | 0); modes(d, sr, [[192, .7, .20], [318, .35, .12], [476, .2, .08]]); hiss(d, sr, r, [['bp', 1750, .5]], 1.6, 26); return [finish(hiss(d, sr, r, [['hp', 3000, .6]], .5, 44), sr)]; },
    // 木棍碰木棍、脚踩碎雪：只有噪声，一点音高都不能有
    stick: (sr, n, r) => { const d = new Float32Array(sr * .12 | 0); hiss(d, sr, r, [['bp', 2100 + n * 260, .55]], 1, 150); return [finish(hiss(d, sr, r, [['hp', 3800, .6]], .5, 420), sr)]; },
    crisp: (sr, n, r) => { const d = new Float32Array(sr * .22 | 0), h = new Float32Array(d.length); for (let k = 0, m = 7 + (r() * 5 | 0); k < m; k++) { const at = (k ? r() * r() * .11 : 0) * sr | 0, q = k ? .25 + .5 * r() : 1, e = 260 + r() * 500; for (let i = at; i < h.length; i++) { const a = q * Math.exp(-(i - at) / sr * e); if (a < 1e-3) break; h[i] += (r() * 2 - 1) * a; } } SKI.Snd.biquad(h, 'hp', 1900, .6, sr); SKI.Snd.biquad(h, 'lp', 9000, .6, sr); for (let i = 0; i < d.length; i++) d[i] = h[i]; return [finish(d, sr)]; },
    shake: (sr, n, r) => { const d = new Float32Array(sr * .14 | 0), m = d.length; for (let i = 0; i < m; i++) { const t = i / sr; d[i] = (r() * 2 - 1) * Math.min(1, t / .014) * Math.exp(-Math.max(0, t - .014) * 46) * (r() < .5 ? 1 : .4); } return [finish(SKI.Snd.biquad(d, 'hp', 5200, .7, sr), sr)]; },
  };
  const STEP = { piano: 4, wire: 5 }, VAR = { big: 2, tom: 3, mid: 3, stick: 3, crisp: 4, shake: 4, bowl: 1, gong: 1 };
  SKI.Score.INS = INS; SKI.Score.src = music.toString();
  const seedOf = (name, k) => rng(500 + k * 17 + name.length * 91); SKI.Score.make = (name, k, sr) => { let it = INS[name](sr, k, seedOf(name, k)); if (Array.isArray(it)) return it; for (;;) { const q = it.next(); if (q.done) return q.value; } };
  if (!SKI.Audio) return;

  // ---------- 演奏 ----------
  Object.assign(SKI.Audio.prototype, {
    // 取一份素材：有音高的每隔几个半音算一份，中间的变速。没算好就排队，这一下先不响
    samp(name, n) { const st = STEP[name], k = st ? Math.round(n / st) * st : n, id = name + k, B = this.mSmp = this.mSmp || {}; if (B[id] === undefined) { B[id] = null; const sr = this.c.sampleRate, put = q => { const b = this.c.createBuffer(q.length, q[0].length, sr); q.forEach((d, i) => b.copyToChannel(d, i)); B[id] = b; }; if (this.wk) this.calc('ins', [name, k], put); else { let it; const go = () => { it = it || INS[name](sr, k, seedOf(name, k)); if (Array.isArray(it)) return put(it); const q = it.next(); if (q.done) put(q.value); else this.jobs.unshift(go); }; this.job(go); if (this.jobs.length === 1) this.work(); } } return B[id] && { b: B[id], r: st ? Math.pow(2, (n - k) / 12) : 1 }; },
    shot(q, v, t, out, lp, rate) { if (!q) return; const c = this.c, s = c.createBufferSource(), a = this.G(v, lp ? this.F('lowpass', lp, .5, out) : out); s.buffer = q.b; s.playbackRate.value = q.r * (rate || 1); s.connect(a); s.start(t); },
    // 一首曲子要用到的素材先排上队
    prep(id) { const S = compile(SONGS[id]); for (const l of S.layers) { if (VAR[l.i]) for (let k = 0; k < VAR[l.i]; k++) this.samp(l.i, k); else if (STEP[l.i]) for (const b of l.ev) for (const k in b) for (const e of b[k]) for (const n of e.n) this.samp(l.i, n); else if (l.i === 'pluck') for (const b of l.ev) for (const k in b) for (const e of b[k]) for (const n of e.n) { const m = n > 12 ? n - 12 * Math.ceil((n - 12) / 12) : n; if (!this.strings[m] && !(this.strQ = this.strQ || {})[m]) { this.strQ[m] = 1; this.calc('pluck', SKI.Snd.str(m), q => this.string(m, q)); if (this.jobs.length === 1) this.work(); } } } return S; },
    voiceOf(l, e, v, t, sp, out) {
      const d = e.d * sp, n = e.n[0];
      switch (l.i) {
        case 'piano': for (const m of e.n) this.shot(this.samp('piano', m), v * .50 / Math.sqrt(e.n.length), t + R() * .012, out, 1700 + 3600 * v); break;
        case 'wire': this.shot(this.samp('wire', n), v * .42, t + R() * .010, out); break;
        case 'pluck': { const m = n > 12 ? n - 12 * Math.ceil((n - 12) / 12) : n; if (this.strings[m]) this.pluck(n, v * .46, t + R() * .010, out, 2600 + R() * 900); break; }
        case 'flute': this.out = out; this.blow(n, v * .22, t + R() * .015, d * .96); this.out = null; break;
        case 'pad': this.out = out; for (const m of e.n) this.pad(m, .078 * v, t, d); this.out = null; break;
        case 'choir': this.out = out; e.n.forEach((m, k) => { this.humF = 0; this.hum(m + 12, .070 * v / Math.sqrt(e.n.length), t + k * .03, d * .98); }); this.out = null; break;
        case 'bass': this.sub(n, v * .24, t, Math.min(d, 1.1), out); break;
        case 'arp': this.saw(n, v * .40, t, out); break;
        case 'bow': this.bow(n, v * .23, t, d, out); break;
        case 'stac': this.stac(n, v * .34, t, out); break;
        case 'trem': this.trem(e.n, v * .10, t, d, sp * 2, out); break;
        case 'horn': this.horn(n, v * .30, t, d, out); break;
        case 'bowl': case 'gong': { const S = this.sc.S, k = pc(0) === S.chords[0].r ? 0 : ((S.chords[0].r - pc(0) + 18) % 12) - 6; this.shot(this.samp(l.i, 0), v * .34, t, out, 0, l.i === 'bowl' ? Math.pow(2, k / 12) : 1); break; }
        default: this.shot(this.samp(l.i, R() * VAR[l.i] | 0), v * { big: .36, tom: .30, mid: .30, stick: .22, crisp: .20, shake: .24 }[l.i], t + R() * .006, out, l.i === 'big' ? 700 + 2600 * v : 0, .985 + R() * .03);
      }
    },
    sub(n, v, t, d, out) { const c = this.c, f = F0(n), a = this.G(0, out), lp = this.F('lowpass', 900, .8, a), T1 = t + d + .06; lp.frequency.setValueAtTime(900, t); lp.frequency.exponentialRampToValueAtTime(210, t + Math.min(.35, d)); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(v, t + .008); a.gain.exponentialRampToValueAtTime(v * .32, t + d * .9); a.gain.linearRampToValueAtTime(0, T1); for (const [ty, k, w] of [['sine', 1, .55], ['triangle', 1, .55], ['sawtooth', 2, .22]]) { const o = c.createOscillator(); o.type = ty; o.frequency.value = f * k; o.connect(this.G(w, lp)); o.start(t); o.stop(T1); } },
    saw(n, v, t, out) { const c = this.c, f = F0(n), a = this.G(0, out), lp = this.F('lowpass', 600, .7, a); lp.frequency.setValueAtTime(lerp(1100, 3600, sat(v * 3)), t); lp.frequency.exponentialRampToValueAtTime(900, t + .24); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(v, t + .004); a.gain.exponentialRampToValueAtTime(.0004, t + .34); for (const e of [-6, 5]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = e; o.connect(this.G(.5, lp)); o.start(t); o.stop(t + .36); } },
    // 一把弓：从上一个音滑过来，长音后半才揉弦；几个琴箱共鸣峰
    body(to, k) { const inp = this.F('lowpass', 3400, .4); for (const [f, q, w] of [[290, 1.6, .9], [560, 2.2, .7], [1180, 2.4, .42], [2500, 2, .20]]) inp.connect(this.F('bandpass', f, q, this.G(w * (k || 1), to))); return inp; },
    bow(n, v, t, d, out) { const c = this.c, f = F0(n), a = this.G(0, out), b = this.body(a, 1.5), T1 = t + d + .14, from = this.bowF && Math.abs(this.bowT - t) < .25 ? this.bowF : f * .985, vb = c.createOscillator(), vg = this.G(0); this.bowF = f; this.bowT = t + d; vb.frequency.value = 5.1 + R() * .5; vg.gain.setValueAtTime(0, t + Math.min(.3, d * .35)); vg.gain.linearRampToValueAtTime(17, t + Math.min(1.2, d * .8)); vb.connect(vg); for (const [e, w] of [[-4, .5], [5, .42]]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.detune.value = e; o.frequency.setValueAtTime(from, t); o.frequency.setTargetAtTime(f, t, .035); vg.connect(o.detune); o.connect(this.G(w, b)); o.start(t); o.stop(T1); } const h = Math.min(.16, d * .3); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(v * .8, t + h); a.gain.linearRampToValueAtTime(v, t + d * .6); a.gain.linearRampToValueAtTime(v * .75, t + d * .94); a.gain.linearRampToValueAtTime(0, T1 - .01); vb.start(t); vb.stop(T1); this.noise(this.pink, 'bandpass', 2300, .9, v * .16, h, d, a, t); },
    stac(n, v, t, out) { const c = this.c, f = F0(n), a = this.G(0, out), b = this.body(a, .30); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(v, t + .012); a.gain.setTargetAtTime(v * .30, t + .02, .05); a.gain.setTargetAtTime(0, t + .13, .05); const br = this.F('highpass', Math.min(f * 2.2, 820), .5, this.F('lowpass', 5200, .5, this.G(1.3, a))); for (const e of [-11, 1, 12]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = e; const g = this.G(.34); o.connect(g); g.connect(b); g.connect(br); o.start(t); o.stop(t + .42); } this.noise(this.pink, 'bandpass', 2400, .7, v * .42, .006, .11, out, t); },
    trem(ns, v, t, d, per, out) { const c = this.c, a = this.G(0, out), T1 = t + d + .10, rate = 1 / Math.max(.08, per * .5), lp = this.F('lowpass', 3000, .5, this.F('highpass', 340, .5, a)); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(v, t + Math.min(.12, d * .2)); a.gain.setValueAtTime(v, t + d * .94); a.gain.linearRampToValueAtTime(0, T1); for (const n of ns) for (const e of [-9, 8]) { const m = this.G(.66, lp), lf = c.createOscillator(); lf.type = 'triangle'; lf.frequency.value = rate * (.88 + R() * .24); lf.connect(this.G(.26, m.gain)); lf.start(t); lf.stop(T1); const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = F0(n); o.detune.value = e + R() * 3; o.connect(this.G(.4, m)); o.start(t); o.stop(T1); } },
    // 铜长号：两米多长的那种，低得像山在喘气
    horn(n, v, t, d, out) { const c = this.c, f = F0(n), a = this.G(0, out), lp = this.F('lowpass', 180, 1.1, a), T1 = t + d + .5, am = c.createOscillator(), up = Math.min(1.4, d * .4); lp.frequency.setValueAtTime(160, t); lp.frequency.linearRampToValueAtTime(520, t + up); lp.frequency.linearRampToValueAtTime(230, T1); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(v, t + up); a.gain.linearRampToValueAtTime(v * .7, t + d); a.gain.linearRampToValueAtTime(0, T1 - .01); am.frequency.value = 21 + R() * 5; am.connect(this.G(v * .07, a.gain)); am.start(t); am.stop(t + d * .8); for (const [k, e, w] of [[1, -4, .6], [1, 5, .5], [2, 0, .16]]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f * k * .97, t); o.frequency.linearRampToValueAtTime(f * k, t + .25); o.detune.value = e; o.connect(this.G(w, lp)); o.start(t); o.stop(T1); } },
    // 每隔一会儿叫一次。id = 该放哪一首（0 = 不放）；s = { e, x, pg, air, dull }
    score(id, s) {
      if (!this.on) return; const c = this.c, now = c.currentTime;
      if (!this.sBus) { this.sBus = this.G(1); this.sLP = this.F('lowpass', 16000, .5, this.music); this.sDry = this.G(1, this.sLP); this.sBus.connect(this.sDry); this.sWet = this.G(.30, this.musVerb); }
      const old = this.sc; if (old && old.id !== id) { old.g.forEach(q => this.to(q.gain, 0, .8)); const z = old; setTimeout(() => z.g.forEach(q => { try { q.disconnect(); } catch (e) { /* 已断开 */ } }), 9000); this.sc = null; }
      const ahead = this.ahead(); if (!id || !SONGS[id]) return; if (!this.sc) { const S = this.prep(id), w = S.wet; this.sc = { id, S, bar: 0, k: 0, t: now + (old ? 1.6 : .5), g: S.layers.map(l => { const n = this.G(0, this.sBus), far = DRUM[l.i] && l.i !== 'bowl' && l.i !== 'gong' ? .35 : l.i === 'bass' ? .05 : 1; n.connect(this.G(w * far, this.sWet)); return n; }), lv: S.layers.map(() => 0) }; }
      const q = this.sc, S = q.S, st = S.st, sp = 60 / S.bpm / 4; q.pass = Math.floor(q.bar / S.chords.length); q.e = s.e; const m = { rest: !S.full && q.pass % 5 === 4, e: s.e, x: s.x || 0, pg: s.pg || 0, air: s.air, pass: q.pass };
      S.layers.forEach((l, i) => { const v = q.stop ? 0 : gain(l, m), up = v > q.lv[i]; if (Math.abs(v - q.lv[i]) > .004) { q.lv[i] = v; this.to(q.g[i].gain, v * (S.g || 1), s.air || DRUM[l.i] ? .07 : up ? .5 : .9); } });
      this.to(this.sLP.frequency, s.dull ? 420 : 16000, s.dull ? .05 : .4); this.to(this.sWet.gain, s.air ? .7 : .30, .15);
      if (q.stop) return; if (q.t < now - .5) q.t = now + .1;
      while (q.t < now + ahead) { const b = q.bar % S.chords.length, t = Math.max(now + .005, q.t + (S.sw && q.k % 2 ? S.sw * sp : 0)); S.layers.forEach((l, i) => { const v = q.lv[i]; if (v < .02 * l.v) return; const ev = l.ev[b][q.k]; if (ev) for (const e of ev) this.voiceOf(l, e, e.v * (.93 + R() * .10), t, sp, q.g[i]); }); q.k++; if (q.k === st) { q.k = 0; q.bar++; q.pass = m.pass = Math.floor(q.bar / S.chords.length); } q.t += sp; }
    },
    // 冲线：不再往下排，落在主和弦上收住
    cadence() { const q = this.sc; if (!q || q.stop) return; q.stop = 1; q.g.forEach(n => this.to(n.gain, 0, .35)); const c0 = q.S.chords[0], t = this.c.currentTime + .12, out = this.G(1, this.sBus); out.connect(this.G(.8, this.sWet)); for (const [k, n] of voice(c0, 7, 4).entries()) this.shot(this.samp('piano', n), .30, t + k * .07, out, 2600); this.sub(low(c0, -22), .20, t, 1.8, out); this.shot(this.samp('big', 0), .24, t, out, 1400); this.shot(this.samp('bowl', 0), .16, t + .1, out, 0, Math.pow(2, (((c0.r - pc(0) + 18) % 12) - 6) / 12)); },
    // 第五遍是歇口气的：这时候远处营地的琴才听得见
    resting() { const q = this.sc; return !q || (!q.stop && !q.S.full && q.pass % 5 === 4 && q.e < .4); },
  });
})(typeof window !== 'undefined' ? window : globalThis);
