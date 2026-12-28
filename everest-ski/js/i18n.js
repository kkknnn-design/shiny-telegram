// 语言。中文原句就是键；译文在 js/lang/<语言>.js（由 tools/build_lang.py 从 tools/lang/*.txt 生成），用到哪种才载入哪种。
(function (g) {
  'use strict';
  const SKI = g.SKI, HAN = /[\u4e00-\u9fff]/;
  SKI.LANGS = [['zh', '中文'], ['en', 'English'], ['ru', 'Русский'], ['ja', '日本語'], ['ko', '한국어'], ['fr', 'Français'], ['de', 'Deutsch'], ['es', 'Español'], ['ne', 'नेपाली']];
  const LOC = { zh: 'zh-CN', en: 'en-US', ru: 'ru-RU', ja: 'ja-JP', ko: 'ko-KR', fr: 'fr-FR', de: 'de-DE', es: 'es-ES', ne: 'ne-NP-u-nu-latn' };
  SKI.lang = 'zh'; SKI.DICTS = SKI.DICTS || {};
  SKI.num = n => Math.round(n).toLocaleString(LOC[SKI.lang]);
  // 关卡、装备、见闻这些数据表直接换成当前语言；原句留底，随时能换回来
  let slots = null;
  const collect = () => { slots = []; const walk = (o, d) => { if (!o || typeof o !== 'object' || d > 5) return; for (const k of Object.keys(o)) { if (typeof o[k] === 'string') { if (HAN.test(o[k])) slots.push([o, k, o[k]]); } else if (k !== 'sections') walk(o[k], d + 1); } }; [SKI.LEVELS, SKI.PLACES, SKI.RELICS, SKI.GEAR, SKI.SIGHTS, SKI.ACHIEVEMENTS].forEach(t => walk(t, 0)); for (const k in SKI.ROUTES) if (HAN.test(SKI.ROUTES[k].name)) slots.push([SKI.ROUTES[k], 'name', SKI.ROUTES[k].name]); };
  const need = l => l === 'zh' || SKI.DICTS[l] ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'); s.src = `js/lang/${l}.js`; s.onload = () => ok(); s.onerror = () => no(new Error(l)); document.head.appendChild(s); });
  SKI.useLang = l => { if (!slots) collect(); SKI.lang = l; SKI.dict = l === 'zh' ? null : SKI.DICTS[l]; for (const [o, k, zh] of slots) o[k] = SKI.t(zh); };
  SKI.setLang = async l => { if (!SKI.LANGS.some(q => q[0] === l)) l = 'en'; try { await need(l); } catch (e) { return false; } SKI.useLang(l); const h = document.documentElement; h.lang = l === 'zh' ? 'zh-CN' : l; document.title = SKI.titleName(l); return true; };
  SKI.guessLang = () => { for (const q of navigator.languages || [navigator.language || 'en']) { const k = String(q).slice(0, 2).toLowerCase(); if (SKI.LANGS.some(v => v[0] === k)) return k; } return 'en'; };
})(typeof window !== 'undefined' ? window : globalThis);
