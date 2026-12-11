/* Приложение I (#107): язык скринера собран в docs/appendix-i-screener-language.md и совпадает с ядром.
   Запуск: node test/screener.js */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const E = require('../js/engine.js');

const md = fs.readFileSync(path.join(__dirname, '..', 'docs', 'appendix-i-screener-language.md'), 'utf8');
const has = (s, why) => assert(md.includes(s), 'в приложении I нет: ' + why + ' («' + s + '»)');

// стадии конвейера
['POOL', 'SHORTLIST', 'VALIDATE', 'BOOK', 'MONITOR'].forEach((s) => has(s, 'стадия ' + s));

// входные условия: пороги по умолчанию берутся из ядра
const ok = { histDays: 1000, depthLots: 20, expDays: 40, hedgeResidPct: 1, netEdgeBps: 30 };
const lim = (key, lo, hi, field) => {
  // порог находим бисекцией по поведению evalHardGates, а не копируем из текста
  let a = lo, b = hi;
  for (let i = 0; i < 60; i++) {
    const m = (a + b) / 2;
    const r = E.evalHardGates(Object.assign({}, ok, { [field]: m })).passed;
    if (field === 'hedgeResidPct' ? r : !r) a = m; else b = m;
  }
  return (a + b) / 2;
};
const near = (x, y) => Math.abs(x - y) < 1e-6;
assert(near(lim('hist', 0, 1000, 'histDays'), 250), 'история');
assert(near(lim('liq', 0, 20, 'depthLots'), 8), 'стакан');
assert(near(lim('exp', 0, 40, 'expDays'), 10), 'экспирация');
assert(near(lim('hedge', 0, 20, 'hedgeResidPct'), 8), 'хедж');
assert(near(lim('edge', -50, 30, 'netEdgeBps'), 8), 'край');
['250 дней', '8 лотов', '10 дней', '8,0 %', '+8 б.п.'].forEach((s) => has(s, 'порог входного условия'));

// веса балла
const cs = E.calcCompositeScore([1, 1, 1, 1, 1]);
assert.deepStrictEqual(cs.parts.map((p) => +p.weight.toFixed(2)), [0.25, 0.25, 0.15, 0.2, 0.15]);
['0,25', '0,15', '0,20'].forEach((s) => has(s, 'вес оси'));

// вердикт допуска
const pass = { dsr: 0.95, pbo: 0.5, plateau: 0.7, oosBlocksPos: 4, stress2022Pos: true };
assert.strictEqual(E.evalPromotionGate(pass).verdict, 'PASS');
assert.strictEqual(E.evalPromotionGate(Object.assign({}, pass, { dsr: 0.9 })).verdict, 'BORDERLINE');
assert.strictEqual(E.evalPromotionGate(Object.assign({}, pass, { dsr: 0.89 })).verdict, 'REJECT');
assert.strictEqual(E.evalPromotionGate(Object.assign({}, pass, { pbo: 0.55 })).verdict, 'BORDERLINE');
assert.strictEqual(E.evalPromotionGate(Object.assign({}, pass, { plateau: 0.62 })).verdict, 'BORDERLINE');
assert.strictEqual(E.evalPromotionGate(Object.assign({}, pass, { oosBlocksPos: 3 })).verdict, 'BORDERLINE');
assert.strictEqual(E.evalPromotionGate(Object.assign({}, pass, { hasThesis: false })).verdict, 'REJECT');
['0,95', '0,90', '0,50', '0,55', '70 %', '62 %', 'PASS', 'BORDERLINE', 'REJECT'].forEach((s) => has(s, 'порог вердикта'));

// бейджи состояния — ровно те, что использует выборка ядра
const badges = new Set();
E.SCREENER_POOL_SAMPLE.forEach((c) => c.badges.forEach((b) => badges.add(b)));
badges.forEach((b) => has('| ' + b + ' |', 'бейдж ' + b));

// предторговая проверка и сверка с живым исполнением
const chk = E.evalPreTradeChecklist({});
assert.strictEqual(chk.items.length, 6);
assert(chk.canSend);
assert(!E.evalPreTradeChecklist({ signalAgeMin: 46 }).canSend, 'TTL 45 мин');
assert(E.evalPreTradeChecklist({ signalAgeMin: 45 }).canSend, 'TTL 45 мин, граница');
assert(!E.evalPreTradeChecklist({ liveSlipRatio: 1.36 }).canSend, 'сверка 1,35');
assert(E.evalPreTradeChecklist({ liveSlipRatio: 1.35 }).canSend, 'сверка 1,35, граница');
['45 минут', '1,35 раза', 'шесть пунктов', 'QUIK', 'Transaq', 'FIX', 'SHA-256'].forEach((s) => has(s, 'Monitor и тикет'));

// словарь соответствия
['воронка отбора', 'входное условие', 'взвешенный балл', 'метка состояния связи', 'заявка-заготовка'].forEach((s) => has(s, 'строка словаря соответствия'));

// главы не говорят языком продукта: он живёт только в приложении I
const jsDir = path.join(__dirname, '..', 'js');
const PRODUCT = /скринер(?!-)|тикет|бейдж|конвейер|SHORTLIST|POOL →|\bMonitor\b|Skeptical Mode|[Тt]akeaway-|ромоушн|досье/i;
const leaks = [];
fs.readdirSync(jsDir).filter((f) => /^(screens-.*|strategies|glossary|engine.*)\.js$/.test(f)).forEach((f) => {
  fs.readFileSync(path.join(jsDir, f), 'utf8').split('\n').forEach((line, i) => {
    // внутренние идентификаторы и ссылка на приложение — не текст для читателя
    const text = line.replace(/appendix-i-screener-language\.md|программе-скринере|id: 'screener[a-z-]*'/g, '');
    if (PRODUCT.test(text)) leaks.push(f + ':' + (i + 1));
  });
});
assert.deepStrictEqual(leaks, [], 'язык скринера в главах: ' + leaks.join(', '));

console.log('OK: приложение I сверено с ядром');
