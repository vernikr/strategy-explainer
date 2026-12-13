/* Известная ошибка #149. Диагностическая проверка, не включена в CI до исправления.
   Запуск: node tools/repro-coint-149.js. Пока ошибка есть, код выхода — 1. */
'use strict';
const E = require('../js/engine.js');
let failures = 0;
function check(name, condition, observed) {
  if (condition) console.log('OK: ' + name);
  else { failures++; console.log('FAIL: ' + name + '; получено ' + JSON.stringify(observed)); }
}
const exact = (phi) => Array.from({length: 12}, (_, i) => phi ** i);
const positive = E.dfTest(exact(0.5));
const stableOsc = E.dfTest(exact(-0.5));
const edge = E.dfTest(exact(-1));
const explosive = E.dfTest(exact(-1.1));
check('φ=0,5: полувозврат 1 бар', Math.abs(positive.halfLife - 1) < 1e-9, positive.halfLife);
check('φ=−0,5: амплитуда уменьшается вдвое за 1 бар', Math.abs(stableOsc.halfLife - 1) < 1e-9, stableOsc.halfLife);
check('φ=−1: амплитуда не затухает', edge.halfLife === null, edge.halfLife);
check('φ=−1,1: амплитуда растёт', explosive.halfLife === null, explosive.halfLife);
const e = Array.from({length: 35}, (_, t) => (-1.1) ** t + 0.1 * Math.sin(1.7 * t));
const b = e.map((_, t) => 100 + t / 2), a = e.map((v, t) => 2 * b[t] + v);
const cutA = a.slice(0, 30), cutB = b.slice(0, 30), c = E.cointTest(cutA, cutB);
// Контроль данных: бета возврата меньше −2, t_DF пробивает порог.
if (!(c.b < -2 && c.tau !== null && c.tau <= c.crit5)) throw Error('пример больше не воспроизводит нужный случай; проверьте регрессию');
const rolling = E.rollingCoint(cutA, cutB, 30, {maxHalfLife: 2});
const explanation = E.explainCoint(cutA, cutB, 30, 0, 29, {maxHalfLife: 2});
const pre = E.backtestCoint(a, b, {filterMode: 'prescreen', cointWin: 30, n: 10, maxHalfLife: 2});
check('расходящийся остаток: нет положительного вердикта пары', !c.passed, {b:c.b, tau:c.tau, passed:c.passed});
check('ограничение полувозврата: скользящее окно закрыто', !rolling.ok[29], rolling.ok[29]);
check('пошаговое объяснение совпадает со скользящим фильтром и блокирует вход', !explanation.ok && explanation.ok === rolling.ok[29], explanation.ok);
check('предварительный отбор с ограничением полувозврата блокирует вход', !pre.prescreen.filterOk, pre.prescreen.filterOk);
if (failures) { console.log('\nИзвестная ошибка #149: не прошло проверок — ' + failures); process.exitCode = 1; }
else console.log('\nПримеры #149 прошли; дополнительные численные и браузерные регрессии входят в CI.');
