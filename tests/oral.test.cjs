// 俄语口述“每日两题”的排课与内容检查：node --test tests/oral.test.cjs
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const Plan = require('../tools/library/oral.js');
const data = JSON.parse(fs.readFileSync(path.join(root, 'tools/library/oral/oral-data.json'), 'utf8'));
const day = n => `d${n}`;

test('没学完就不换题，学完后第二天才换', () => {
  const order = ['a', 'b', 'c', 'd'], st = Plan.blank();
  assert.deepEqual(Plan.today(st, order, day(1)), ['a', 'b']);
  Plan.mark(st, 'a', 'ok');
  assert.deepEqual(Plan.today(st, order, day(2)), ['a', 'b']);
  Plan.mark(st, 'b', 'hard');
  assert.ok(Plan.done(st));
  assert.deepEqual(Plan.today(st, order, day(3)), ['c', 'd']);
  Plan.mark(st, 'c', 'ok'); Plan.mark(st, 'd', 'ok');
  assert.deepEqual(Plan.today(st, order, day(3)), ['c', 'd']);
});

test('第一轮不漏题、不重复；第二轮先出还不熟的，全会了就从头再来', () => {
  for (const s of data.subjects) {
    const st = Plan.blank(), seen = [];
    for (let i = 0; i < s.order.length / 2; i++) {
      const p = Plan.today(st, s.order, day(i));
      seen.push(...p); p.forEach(id => Plan.mark(st, id, id === s.order[3] ? 'hard' : 'ok'));
    }
    assert.deepEqual([...seen].sort(), [...s.order].sort());
    assert.deepEqual(Plan.today(st, s.order, 'x'), [s.order[3]]);
    assert.equal(st.round, 2);
    Plan.mark(st, s.order[3], 'ok');
    assert.deepEqual(Plan.today(st, s.order, 'y'), s.order.slice(0, 2));
  }
});

test('再点一次取消标记；复习旧题时第一次点击不会把标记取消', () => {
  const st = Plan.blank(), order = ['a', 'b'];
  st.marks.a = 'ok'; Plan.today(st, order, day(1));
  Plan.mark(st, 'a', 'ok'); assert.equal(st.cur.a, 'ok'); assert.equal(st.marks.a, 'ok');
  Plan.mark(st, 'a', 'ok'); assert.equal(st.cur.a, undefined);
});

test('物理课题覆盖讲义全部 44 节', () => {
  const src = data.subjects[0].groups.map(g => g[1].map(id => +data.topics[id].src.slice(1)));
  assert.deepEqual(src[0], [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 16, 17, 18, 19, 20, 21]);
  assert.deepEqual(src[1], Array.from({length: 24}, (_, i) => i + 1));
});

// 讲义每一节的知识点清单（对照 Козловский 讲义中译本逐节整理）：俄语词干，空格表示相邻的词，| 表示任选其一。
// 精简或改写课题时，删掉了清单里的知识点这里就会报出来。
const CHECK = {
  m1: 'механик|кинематик; траектор; радиус-вектор; уравнени движени; перемещен; путь; скорост; ускорен; средн скорост; равноускорен',
  m2: 'тангенциальн; нормальн; радиус кривизн; углов скорост; углов ускорен; радиан; период; частот; аксиальн',
  m3: 'свободн тел; инерци; инерциальн; масс; импульс; трет закон|третьего закона; принцип галиле; преобразовани галиле; инвариант',
  m4: 'тяготени; тяжест; вес; невесом; гук; юнг; трени поко; скольжени; качени; реакци связ; кулон; деформаци; освобождени от связ',
  m5: 'неинерциальн; сил инерци; центробежн; кориолис; эквивалентн; инертн; гравитационн; фуко',
  m6: 'замкнут; импульс; упруг; центр масс; однородност; приведенн масс; интеграл движени',
  m7: 'работ; мощност; кинетическ энерги; джоул; ватт',
  m8: 'консервативн; потенциальн энерги; диссипативн; гироскопическ; градиент; эквипотенциальн; пут; устойчив',
  m9: 'сохранени энерги|энергия сохраня; полн механическ энерги|полная энергия; однородност времени; гюйгенс; петл',
  m10: 'момент сил; плеч; момент импульса; уравнени моментов; изотропн; кеплер; центральн; степен свобод; секториальн',
  m11: 'абсолютно тверд; поступательн; вращательн; равновеси; неустойчив; безразличн; пар сил',
  m12: 'момент инерци; неподвижн ос; жуковск',
  m13: 'штейнер; кенига; обруч; диск; шар; стерж',
  m14: 'гироскоп; прецесси; неподвижн точк|точка неподвижн; навигац',
  m15: 'гармоническ; амплитуд; период; частот; фаз; циклическ; свободн колебани; пружинн; математическ маятник; противофаз',
  m16: 'затухающ; вынужденн; резонанс; добротност; логарифмическ декремент; вязк; полос пропускани',
  m17: 'майкельсон; бертоцци; физо; эфир; постулат; эйнштейн; предельн; дальнодействи',
  m18: 'собственн врем; собственн длин; синхрониз; одновременност; замедлени; сокращени',
  m19: 'лоренц; галиле; сложени скоросте; пространств',
  m20: 'релятивистск; масс поко; энерги поко; полн энерги; инвариант; фотон',
  t1: 'термодинамическ систем; динамическ; статистическ; макросостояни|состояни; равновесн; обратим; процесс; агрегатн',
  t2: 'идеальн газ; менделеев; клапейрон; моль; авогадро; дальтон; бойл; шарл; гей-люссак; кельвин',
  t3: 'внутренн энерги; перв начал; вечн двигател; функци состояни; аддитивн; калори',
  t4: 'теплоемкост; майер; удельн; молярн; джоул',
  t5: 'адиабат; пуассон; политроп; дизел; необратим',
  t6: 'тепловы машин|тепловая машина; кпд; нагревател; холодильник; цикл',
  t7: 'карно; изотерм; адиабат; холодильн; теорем',
  t8: 'втор начал; вечн двигател второго рода; клаузиус; томсон; необратим',
  t9: 'клаузиус; приведенн; цикл; обратим',
  t10: 'энтропи; нернст; изолированн; функци состояни; ле шателье',
  t11: 'молекулярно-кинетическ; давлени; концентраци; постоянн больцман; среднеквадратичн; температур',
  t12: 'степен свобод; равнораспределени; поступательн; вращательн; колебательн',
  t13: 'теплоемкост; кристалл; дюлонг; квантов; водород',
  t14: 'вероятност; функци распределени; средн значени|среднее; нормировк|равен единице|равна единице; независим; частот',
  t15: 'гаусс; дисперси; доверительн; стьюдент; среднеквадратичн',
  t16: 'максвелл; наиболее вероятн|вероятнейш; средн скорост|средняя; среднеквадратичн; пространств скоросте',
  t17: 'штерн; серебр; цилиндр; вакуум',
  t18: 'барометрическ; больцман; потенциальн энерги; высотомер; гиббс',
  t19: 'макросостояни; микросостояни; статистическ вес; вероятност; беспорядк; логарифм',
  t20: 'ван-дер-ваальс; реальн газ; притяжени; отталкивани; леннард; собственн объем',
  t21: 'изотерм; критическ; метастабильн; перегрет; переохлажденн; насыщенн; бинодал',
  t22: 'внутренн энерги; джоул; томсон; энтальпи; инверси; сжижени',
  t23: 'фаз; фазов переход; перв рода; втор рода; тройн точк; критическ точк; диаграмм; теплот; полиморфизм',
  t24: 'насыщенн пар; влажност; абсолютн; относительн; точк рос; психрометр; кипени',
};
const norm = s => s.normalize('NFD').replace(/\u0301/g, '').normalize('NFC').toLowerCase().replace(/ё/g, 'е');
const ruText = t => norm([t.ru, t.gist[0], ...t.secs.flatMap(s => s.items.map(x => x.r)), ...t.qa.flatMap(x => [x.q[0], x.a[0]]), ...t.terms.map(x => x[0])].join(' \n '));

test('物理每一节的讲义知识点都在（对照讲义整理的清单）', () => {
  const ids = data.subjects[0].order;
  assert.deepEqual(Object.keys(CHECK).sort(), [...ids].sort());
  const miss = [];
  for (const id of ids) {
    const text = ruText(data.topics[id]);
    for (const key of CHECK[id].split('; ')) {
      const re = new RegExp(key.split('|').map(alt => alt.split(' ').map(w => w.replace(/[-]/g, '\\-')).join('\\S*\\s+')).join('|'));
      if (!re.test(text)) miss.push(`${id}: ${key}`);
    }
  }
  assert.deepEqual(miss, []);
});

test('老师要求背的公式（Шп）都出现了', () => {
  const tags = id => new Set(data.subjects[0].groups[id][1].flatMap(t => data.topics[t].secs.flatMap(s => s.items.map(x => x.n).filter(Boolean)))
    .flatMap(n => n.replace('Шп-', '').split(', ').map(Number)));
  const miss = (set, list) => list.filter(n => !set.has(n));
  assert.deepEqual(miss(tags(0), Array.from({length: 37}, (_, i) => i + 1)), []);
  assert.deepEqual(miss(tags(1), [...Array.from({length: 18}, (_, i) => i + 1), 35, 36]), []);
});

test('每条公式都有俄语读法的中文', () => {
  const miss = Object.values(data.topics).flatMap(t => t.secs.flatMap(s => s.items.filter(x => x.f && !x.z).map(x => `${t.id}: ${x.r.slice(0, 40)}`)));
  assert.deepEqual(miss, []);
});

test('页面上每个俄语词点开都有释义，构词各段都有含义', () => {
  const nrm = s => s.normalize('NFD').replace(/́/g, '').normalize('NFC').toLowerCase().replace(/ё/g, 'е');
  const texts = Object.values(data.topics).flatMap(t => [t.ru, t.gist[0], ...t.secs.flatMap(s => s.items.map(x => x.r)), ...t.qa.flatMap(x => [x.q[0], x.a[0]]), ...t.terms.map(x => x[0])])
    .concat(data.phrases.flatMap(p => p.items.map(i => i[0])));
  const words = new Set(texts.flatMap(s => s.match(/[А-Яа-яЁё́]+(?:-[А-Яа-яЁё́]+)*/g) || []).map(nrm));
  assert.deepEqual([...words].filter(w => !(w in data.dict.w)), []);
  const bad = data.dict.e.filter(e => !e[1] || e[2].some(p => p[0] !== 'e' && !p[2])).map(e => e[0]);
  assert.deepEqual(bad, []);
  // 常见词形要落到正确的原形上
  const lemma = w => nrm(data.dict.e[data.dict.w[w]][0]);
  assert.match(lemma('ускорения'), /^ускорение/);
  assert.match(lemma('производной'), /^производная/);
  assert.match(lemma('газов'), /^газ$/);
  assert.match(lemma('скоростью'), /^скорость/);
});
