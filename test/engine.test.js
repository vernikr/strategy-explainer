// Запуск: node test/engine.test.js
const assert = require('assert');
const E = require('../js/engine.js');
const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

// 1. Ручной пример: числа посчитаны на бумаге.
const s = [10, 10, 10, 10, 13, 11, 8, 12];
const base = { n: 3, entryZ: 1, exitZ: 0, stopZ: null, maxHold: 0, cost: 0, delay: 0 };
let r = E.backtest(s, base);
close(r.z[4], 2 / Math.sqrt(2));
close(r.z[5], (11 - 34 / 3) / Math.sqrt(14 / 9));
assert.strictEqual(r.trades.length, 2);
assert.deepStrictEqual([r.trades[0].dir, r.trades[0].entryIdx, r.trades[0].exitIdx, r.trades[0].net], [-1, 4, 5, 2]);
assert.deepStrictEqual([r.trades[1].dir, r.trades[1].entryIdx, r.trades[1].exitIdx, r.trades[1].net], [1, 6, 7, 4]);
close(r.equity[7], 6);

// 2. Исполнение на следующий день.
r = E.backtest(s, Object.assign({}, base, { delay: 1 }));
assert.deepStrictEqual([r.trades[0].entryIdx, r.trades[0].exitIdx, r.trades[0].net], [5, 6, 3]);
assert.strictEqual(r.trades[1].reason, 'end');

// 3. Издержки вычитаются из каждой сделки.
r = E.backtest(s, Object.assign({}, base, { cost: 0.5 }));
close(r.metrics.total, 5);

// 4. Окно считается по тем же числам, что показывает пошаговый разбор.
const g = E.generate({ seed: 3 });
const roll = E.rolling(g.spread, 20);
for (const t of [19, 100, 250, 319]) {
  const ex = E.explainBar(g.spread, 20, t);
  close(ex.mean, roll.mean[t]); close(ex.std, roll.std[t]); close(ex.z, roll.z[t]);
}
assert.strictEqual(roll.z[18], null);

// 5. Нет заглядывания в будущее: смена будущих данных не меняет прошлые z.
const t0 = 150;
const changed = g.spread.slice(); for (let i = t0 + 1; i < changed.length; i++) changed[i] += 50;
const roll2 = E.rolling(changed, 20);
for (let t = 0; t <= t0; t++) assert.strictEqual(roll.z[t], roll2.z[t]);

// 6. Детерминизм и согласованность итогов.
assert.deepStrictEqual(E.generate({ seed: 5 }).spread, E.generate({ seed: 5 }).spread);
for (const seed of [1, 2, 3, 4, 5]) {
  const d = E.generate({ seed });
  for (const delay of [0, 1]) {
    const res = E.backtest(d.spread, { delay, maxHold: 15 });
    close(res.equity[res.equity.length - 1], res.metrics.total, 1e-6);
    res.trades.forEach((x) => close(x.net, x.dir * (x.exitS - x.entryS) - x.cost, 1e-9));
  }
}

// 7. Нормальные вероятности хвостов.
close(E.tailTwoSided(1), 0.3173, 1e-3); close(E.tailTwoSided(2), 0.0455, 1e-3); close(E.tailTwoSided(3), 0.0027, 1e-3);

// 9. EWMA: ручной пример x = [10, 12, 14], N = 3 (alpha = 0,5, веса 1; 0,5; 0,25).
{
  const x = [10, 12, 14];
  const W = 1.75, m = 22.5 / W; // 14 + 0,5·12 + 0,25·10 = 22,5
  const v = (1 * (14 - m) ** 2 + 0.5 * (12 - m) ** 2 + 0.25 * (10 - m) ** 2) / W;
  const r = E.ewma(x, 3);
  close(E.alphaOf(3), 0.5); close(r.mean[2], m); close(r.std[2], Math.sqrt(v)); close(r.z[2], (14 - m) / Math.sqrt(v));
  assert.strictEqual(r.z[1], null);
  close(E.halfLife(3), 1); // при alpha = 0,5 вес падает вдвое за один день
  close(E.weightShare(3, 1), 0.5);
}

// 10. Рекурсия совпадает с прямой формулой по всей истории.
for (const n of [5, 20, 60]) {
  const r = E.ewma(g.spread, n);
  for (const t of [n - 1, n + 7, 150, 319]) {
    const ex = E.explainEwma(g.spread, n, t, 12);
    close(ex.mean, r.mean[t], 1e-8); close(ex.std, r.std[t], 1e-6); close(ex.z, r.z[t], 1e-6);
    // строки таблицы и блок «более ранние дни» вместе дают полные суммы
    const w = ex.rows.reduce((a, q) => a + q.w, 0) + ex.earlier.w;
    const wsq = ex.rows.reduce((a, q) => a + q.wsq, 0) + ex.earlier.wsq;
    close(w, ex.W, 1e-9); close(wsq, ex.Wsq, 1e-9);
    close(ex.rows.reduce((a, q) => a + q.share, 0) + ex.earlierShare, 1, 1e-9);
  }
}

// #143: центрированная EWMA устойчива к большим уровням и малым колебаниям.
for (const n of [3, 30, 120]) {
  for (const level of [0, 1, 5, 100, -1000000]) {
    const series = Array(320).fill(level), r = E.ewma(series, n);
    for (let t = n - 1; t < series.length; t++) {
      assert.strictEqual(r.mean[t], level);
      assert.strictEqual(r.std[t], 0, `константа ${level}, N=${n}, t=${t}`);
      assert.strictEqual(r.z[t], null);
    }
    for (const t of [n - 1, 150, 319]) {
      const ex = E.explainEwma(series, n, t, 12);
      assert.strictEqual(ex.mean, level);
      assert.strictEqual(ex.std, 0);
      assert.strictEqual(ex.z, null);
    }
    assert.strictEqual(E.backtest(series, {mode:'ewma', n}).trades.length, 0);
  }
  for (const amp of [1e-6, 1e-7, 1e-8, 1e-10]) {
    const series = Array.from({length:320}, (_, i) => 100 + (i % 2 ? amp : -amp));
    const r = E.ewma(series, n);
    for (const t of [n - 1, 150, 319]) {
      const ex = E.explainEwma(series, n, t, 12);
      assert.ok(Math.abs(r.std[t] - ex.std) <= Math.max(2e-14, ex.std * 3e-6), `std ${r.std[t]} != ${ex.std}, N=${n}, t=${t}`);
      assert.strictEqual(r.z[t] === null, ex.z === null, `z/null, N=${n}, t=${t}, amp=${amp}`);
      if (ex.z !== null) assert.ok(Math.abs(r.z[t] - ex.z) < 4e-5, `z ${r.z[t]} != ${ex.z}`);
    }
  }
}

// 11. EWMA не заглядывает в будущее и даёт согласованный бэктест.
{
  const a = E.ewma(g.spread, 20), b = E.ewma(changed, 20);
  for (let t = 0; t <= t0; t++) close(a.z[t], b.z[t], 1e-9);
  assert.strictEqual(a.z[18], null);
  for (const seed of [1, 2, 3, 4, 5]) {
    const d = E.generate({ seed });
    for (const delay of [0, 1]) {
      const res = E.backtest(d.spread, { mode: 'ewma', delay, maxHold: 15 });
      close(res.equity[res.equity.length - 1], res.metrics.total, 1e-6);
      res.trades.forEach((x) => close(x.net, x.dir * (x.exitS - x.entryS) - x.cost, 1e-9));
    }
  }
  // режим по умолчанию остаётся простым окном
  assert.deepStrictEqual(E.backtest(g.spread, {}).z, E.backtest(g.spread, { mode: 'sma' }).z);
  assert.notDeepStrictEqual(E.backtest(g.spread, { mode: 'ewma' }).z, E.backtest(g.spread, {}).z);
}

// 12. Когда всплеск покидает окно, σ окна падает скачком, а σ EWMA — плавно.
{
  const sp = g.spread.slice(); sp[100] += 40;
  const w = E.rolling(sp, 30).std, e = E.ewma(sp, 30).std;
  const dropW = w[129] - w[130], dropE = e[129] - e[130];
  assert.ok(dropW > 1 && dropE < dropW / 3, `окно ${dropW}, ewma ${dropE}`);
}

// 13. Сценарий выбросов детерминирован и меняет только малую долю дней.
{
  const a = E.spiky(g.spread, 5), b = E.spiky(g.spread, 5);
  assert.deepStrictEqual(a, b);
  const changed2 = a.filter((v, i) => v !== g.spread[i]).length;
  assert.ok(changed2 > 3 && changed2 < 30, 'изменено дней: ' + changed2);
  assert.deepStrictEqual(a.slice(0, 40), g.spread.slice(0, 40));
}

// 14. Робастный z: ручной пример [1, 2, 3, 4, 100], N = 5.
{
  const x = [1, 2, 3, 4, 100];
  const r = E.robust(x, 5);
  close(r.mean[4], 3);                    // медиана
  close(r.std[4], 1.4826 * 1);            // отклонения 2, 1, 0, 1, 97 → по порядку 0, 1, 1, 2, 97 → MAD = 1
  close(r.z[4], 97 / 1.4826);
  // обычные среднее и σ на тех же числах «обмануты» выбросом
  const cl = E.rolling(x, 5);
  close(cl.mean[4], 22);
  assert.ok(cl.z[4] < 2.1 && r.z[4] > 60, `классический z ${cl.z[4]}, робастный ${r.z[4]}`);
  close(E.median([4, 1, 3, 2]), 2.5);     // чётное число значений: среднее двух средних
  close(E.median([5]), 5);
}

// 15. Робастный z: пошаговый разбор совпадает с расчётом, нет заглядывания в будущее, бэктест согласован.
{
  for (const n of [5, 20, 31]) {
    const r = E.robust(g.spread, n);
    for (const t of [n - 1, 120, 319]) {
      const ex = E.explainRobust(g.spread, n, t);
      close(ex.median, r.mean[t]); close(ex.std, r.std[t]); close(ex.z, r.z[t]);
      assert.strictEqual(ex.sorted.length, n);
    }
  }
  const a = E.robust(g.spread, 20), b = E.robust(changed, 20);
  for (let t = 0; t <= t0; t++) close(a.z[t], b.z[t], 1e-12);
  assert.strictEqual(a.z[18], null);
  for (const seed of [1, 2, 3, 4, 5]) {
    const d = E.generate({ seed });
    for (const delay of [0, 1]) {
      const res = E.backtest(d.spread, { mode: 'robust', delay, maxHold: 15 });
      close(res.equity[res.equity.length - 1], res.metrics.total, 1e-6);
      res.trades.forEach((q) => close(q.net, q.dir * (q.exitS - q.entryS) - q.cost, 1e-9));
    }
  }
}

// 16. Один выброс почти не меняет робастную σ, а обычную раздувает.
{
  const clean = g.spread.slice(0, 200), spiked = clean.slice(); spiked[150] += 60;
  const c = E.robust(clean, 30), sp = E.robust(spiked, 30), c0 = E.rolling(clean, 30), s0 = E.rolling(spiked, 30);
  const robustJump = Math.max(...[150, 160, 170, 179].map((t) => Math.abs(sp.std[t] - c.std[t])));
  const plainJump = Math.max(...[150, 160, 170, 179].map((t) => s0.std[t] - c0.std[t]));
  assert.ok(plainJump > 4 * robustJump + 3, `обычная +${plainJump}, робастная +${robustJump}`);
}

// 17. Регрессия: ручной пример. B = 101…105, A = 214, 216, 217, 218, 220.
// Средние: B̄ = 103, Ā = 217. Σ(x−x̄)² = 10, Σ(x−x̄)(y−ȳ) = 14 → k = 1,4; alpha = 217 − 1,4·103 = 72,8.
{
  const B = [101, 102, 103, 104, 105], Aa = [214, 216, 217, 218, 220];
  const f = E.ols(B, Aa);
  close(f.mx, 103); close(f.my, 217); close(f.sxx, 10); close(f.sxy, 14); close(f.syy, 20);
  close(f.k, 1.4); close(f.alpha, 72.8);
  close(f.rss, 0.4);                           // остатки −0,2; 0,4; 0; −0,4; 0,2 → квадраты 0,04+0,16+0+0,16+0,04
  close(f.se, Math.sqrt(0.4 / 3 / 10));        // √(0,4 ÷ (5−2) ÷ 10)
  close(f.r, 14 / Math.sqrt(200)); close(f.r2, 0.98);
  const res = B.map((x, i) => Aa[i] - f.alpha - f.k * x);
  close(res.reduce((q, v) => q + v, 0), 0);    // остатки в сумме дают ноль
  [-0.2, 0.4, 0, -0.4, 0.2].forEach((v, i) => close(res[i], v));
  // z-score на последний день: спред A − 1,4·B = 73,0; среднее окна = alpha = 72,8; σ = √(0,4 ÷ 5) = √0,08
  const h = E.hedgeStats(Aa, B, 5);
  close(h.k[4], 1.4); close(h.kUsed[4], 1.4); close(h.mean[4], 72.8); close(h.std[4], Math.sqrt(0.08));
  close(h.spread[4], 73); close(h.z[4], 0.2 / Math.sqrt(0.08));
  assert.strictEqual(h.z[3], null);
  // округление до целых контрактов: на lots контрактов A берём round(k·lots) контрактов B
  close(E.roundK(1.4, 0), 1.4); close(E.roundK(1.4, 1), 1); close(E.roundK(1.4, 2), 1.5); close(E.roundK(1.4, 5), 1.4); close(E.roundK(1.4, 10), 1.4);
  close(E.roundK(1.46, 10), 1.5);
  const hr = E.hedgeStats(Aa, B, 5, { lots: 1 });
  close(hr.kUsed[4], 1); close(hr.spread[4], 220 - 105);
  // B не меняется: регрессия невозможна, z нет
  const flat = E.hedgeStats(Aa, [100, 100, 100, 100, 100], 5);
  assert.strictEqual(flat.k[4], null); assert.strictEqual(flat.z[4], null);
}

// 18. Генератор: при beta = 1 данные те же, что раньше; beta плавно меняется; хедж «снимает» beta.
{
  const old = E.generate({ seed: 3 }), nw = E.generate({ seed: 3, beta: 1 });
  assert.deepStrictEqual(old.a, nw.a); assert.deepStrictEqual(old.spread, nw.spread);
  const dr = E.genHedge(3, E.HEDGE_SCENARIOS[2]);
  close(dr.beta[0], 1); close(dr.beta[80], 1); close(dr.beta[160], 1.4); close(dr.beta[240], 1.8); close(dr.beta[319], 1.8);
  // A − B при beta = 1,6 уходит намного дальше, чем спред с верным k
  const cs = E.genHedge(3, E.HEDGE_SCENARIOS[1]);
  const range = (x) => Math.max(...x) - Math.min(...x);
  assert.ok(range(cs.spread) > 3 * range(cs.a.map((v, i) => v - 1.6 * cs.b[i])), 'A−B должен уходить намного дальше');
  // хедж не зависит от beta: при beta = 1 и beta = 1,6 спред с пересчётом k почти один и тот же
  const h1 = E.hedgeStats(E.genHedge(3, E.HEDGE_SCENARIOS[0]).a, E.genHedge(3, E.HEDGE_SCENARIOS[0]).b, 30);
  const h2 = E.hedgeStats(cs.a, cs.b, 30);
  for (let t = 29; t < 320; t += 17) { close(h2.k[t] - h1.k[t], 0.6, 0.02); close(h1.z[t], h2.z[t], 0.02); }
  // k действительно следует за beta
  const hd = E.hedgeStats(dr.a, dr.b, 40);
  let err = 0, cnt = 0;
  for (let t = 39; t < 320; t++) { err += Math.abs(hd.k[t] - dr.beta[t]); cnt++; }
  assert.ok(err / cnt < 0.35, 'средняя ошибка k ' + err / cnt);
  close(hd.k[319], 1.8, 0.4);
}

// 19. Разбор дня совпадает с расчётом; нет заглядывания в будущее.
{
  const d = E.genHedge(4, E.HEDGE_SCENARIOS[2]);
  for (const lots of [0, 3]) {
    for (const n of [10, 30, 61]) {
      const h = E.hedgeStats(d.a, d.b, n, { lots });
      for (const t of [n - 1, 120, 319]) {
        const ex = E.explainHedge(d.a, d.b, n, t, { lots });
        close(ex.k, h.k[t]); close(ex.kUsed, h.kUsed[t]); close(ex.alpha, h.alpha[t]); close(ex.se, h.se[t]);
        close(ex.mean, h.mean[t]); close(ex.std, h.std[t]); close(ex.z, h.z[t]); close(ex.value, h.spread[t]);
        close(ex.rows.reduce((q, r) => q + r.dxy, 0), ex.sxy, 1e-6); close(ex.rows.reduce((q, r) => q + r.dxx, 0), ex.sxx, 1e-6);
        close(ex.rows.reduce((q, r) => q + r.res, 0), 0, 1e-6);
        close(ex.rows.reduce((q, r) => q + r.res2, 0), ex.rss, 1e-6);
        if (!lots) close(ex.mean, ex.alpha, 1e-6); // без округления среднее спреда равно alpha
      }
    }
  }
  const a2 = d.a.slice(), b2 = d.b.slice();
  for (let i = 151; i < 320; i++) { a2[i] += 40; b2[i] -= 25; }
  const h = E.hedgeStats(d.a, d.b, 25), g2 = E.hedgeStats(a2, b2, 25);
  for (let t = 0; t <= 150; t++) { assert.strictEqual(h.z[t], g2.z[t]); assert.strictEqual(h.k[t], g2.k[t]); }
}

// 20. Бэктест хеджа: P&L пересчитывается независимо по ногам с k на момент решения (он заморожен в сделке).
{
  for (const seed of [1, 2, 3, 4, 5]) {
    const d = E.genHedge(seed, E.HEDGE_SCENARIOS[2]);
    for (const delay of [0, 1]) {
      for (const lots of [0, 4]) {
        const res = E.backtestHedge(d.a, d.b, { delay, lots, maxHold: 15 });
        close(res.equity[res.equity.length - 1], res.metrics.total, 1e-6);
        assert.ok(res.trades.length > 3);
        res.trades.forEach((q) => {
          close(q.k, res.hedge.kUsed[q.signalIn], 1e-12);   // k взят в день решения, а не в день исполнения
          const legsPnl = q.dir * ((d.a[q.exitIdx] - d.a[q.entryIdx]) - q.k * (d.b[q.exitIdx] - d.b[q.entryIdx]));
          close(q.gross, legsPnl, 1e-9);
          close(q.net, q.dir * (q.exitS - q.entryS) - q.cost, 1e-9);
          if (lots) close(q.k * lots, Math.round(q.k * lots), 1e-9); // число контрактов B — целое
        });
      }
    }
  }
  // сценарий без заглядывания: тот же бэктест на обрезанных данных даёт те же первые сделки
  const d = E.genHedge(2, E.HEDGE_SCENARIOS[1]);
  const full = E.backtestHedge(d.a, d.b, { delay: 0 }), cut = E.backtestHedge(d.a.slice(0, 200), d.b.slice(0, 200), { delay: 0 });
  const done = (r) => r.trades.filter((q) => q.reason !== 'end' && q.exitIdx < 190);
  assert.deepStrictEqual(done(full).map((q) => [q.entryIdx, q.exitIdx, q.net]), done(cut).map((q) => [q.entryIdx, q.exitIdx, q.net]));
}

// 21. Старые стратегии не изменились после выделения simulate(): ручной пример из теста 1 даёт прежние сделки.
{
  const r2 = E.backtest(s, base);
  assert.strictEqual(r2.trades.length, 2); assert.strictEqual(r2.trades[0].k, null);
}

// 22. Сводка по хеджу (смотрим глазами).
for (const sc of E.HEDGE_SCENARIOS) {
  let pl = 0, hg = 0;
  [1, 2, 3, 4, 5, 6, 7, 11, 13, 21, 42].forEach((sd) => {
    const d = E.genHedge(sd, sc);
    pl += E.backtest(d.spread, {}).metrics.total; hg += E.backtestHedge(d.a, d.b, {}).metrics.total;
  });
  console.log('хедж, сценарий «' + sc.name + '»: простой A−B ' + pl.toFixed(0) + ', с хеджем ' + hg.toFixed(0));
}

// 8. Сводка по учебным данным (смотрим глазами, что сделок достаточно).
for (const seed of [7, 11]) {
  const m = E.backtest(E.generate({ seed }).spread, {}).metrics;
  console.log('seed', seed, 'сделок', m.count, 'итог', m.total.toFixed(1), 'винрейт', (m.winRate * 100).toFixed(0) + '%', 'просадка', m.maxDD.toFixed(1));
}
const br = E.backtest(E.generate({ seed: 7, breakAt: 200 }).spread, {}).metrics;
console.log('со сломом связи: сделок', br.count, 'итог', br.total.toFixed(1), 'просадка', br.maxDD.toFixed(1));

// 23. Коинтеграция: ручной пример на 6 днях — все промежуточные числа точные!
// B = [104, 101, 103, 103, 102, 105], A = [260, 253, 254, 255, 254, 260].
// Шаг 1: B̄ = 103, Ā = 256, Σ(B−B̄)² = 10, Σ(B−B̄)(A−Ā) = 20 → k = 2, c = 50, остатки e = [2, 1, −2, −1, 0, 0].
// Шаг 2: вчера = [2, 1, −2, −1, 0] (среднее 0), шаг = [−1, −3, 1, 1, 0] (среднее −0,4),
// Σx² = 10, Σxy = −8 → b = −0,8, RSS = 4,8, se = √(4,8 ÷ 3 ÷ 10) = 0,4, t_DF = −0,8 ÷ 0,4 = −2,0.
{
  const B6 = [104, 101, 103, 103, 102, 105], A6 = [260, 253, 254, 255, 254, 260];
  const ct = E.cointTest(A6, B6);
  close(ct.k, 2); close(ct.alpha, 50); close(ct.seK, 0.5); close(ct.r2, 0.8);
  [2, 1, -2, -1, 0, 0].forEach((v, i) => close(ct.res[i], v));
  close(ct.mx, 0); close(ct.my, -0.4); close(ct.sxx, 10); close(ct.sxy, -8);
  close(ct.b, -0.8); close(ct.a, -0.4); close(ct.rss, 4.8); close(ct.se, 0.4);
  close(ct.tau, -2.0); close(ct.halfLife, Math.log(0.5) / Math.log(0.2));
  assert.strictEqual(ct.passed, false); // на 6 точках порог Энгла — Грейнджера около −4,02, t_DF = −2,0 не проходит
  // Если ряд не сжимается (b >= 0), полувозврат не определён (null)
  const up = E.dfTest([1, 2, 5, 9, 18]);
  assert.ok(up.b > 0 && up.tau > 0);
  assert.strictEqual(up.halfLife, null);
  assert.strictEqual(E.dfTest([1, 2, 4, 8, 16]).tau, null); // нулевые остатки → se = 0 → делить не на что
  // Критические пороги Энгла — Грейнджера строже (меньше) Дики — Фуллера, а на коротком окне строже, чем на длинном
  assert.ok(E.egCrit(100, 5) < E.dfCrit(100, 5));
  assert.ok(E.egCrit(50, 5) < E.egCrit(300, 5));
  assert.ok(E.egCrit(100, 1) < E.egCrit(100, 5) && E.egCrit(100, 5) < E.egCrit(100, 10));
}

// 24. Свойства теста на учебных сценариях и отсутствие заглядывания в будущее у rollingCoint / explainCoint.
{
  const seeds = [1, 2, 3, 4, 5, 6, 7, 11, 13, 21, 42];
  const passTrue = seeds.filter((sd) => { const d = E.genCoint(sd, E.COINT_SCENARIOS[0]); return E.cointTest(d.a, d.b).passed; }).length;
  const passFake = seeds.filter((sd) => { const d = E.genCoint(sd, E.COINT_SCENARIOS[1]); return E.cointTest(d.a, d.b).passed; }).length;
  assert.strictEqual(passTrue, 11);
  assert.ok(passFake <= 2, 'ложных срабатываний не должно быть много: ' + passFake);

  const d = E.genCoint(7, E.COINT_SCENARIOS[2]);
  const rc = E.rollingCoint(d.a, d.b, 90);
  assert.strictEqual(rc.tau[88], null);
  for (const t of [89, 150, 319]) {
    const ex = E.explainCoint(d.a, d.b, 90, 30, t);
    close(ex.coint.tau, rc.tau[t]);
    close(ex.coint.b, rc.b[t]);
    assert.strictEqual(ex.ok, rc.ok[t]);
    assert.strictEqual(ex.steps.length, 89);
    close(ex.steps.reduce((q, r) => q + r.dxx, 0), ex.coint.sxx, 1e-6);
    close(ex.steps.reduce((q, r) => q + r.dxy, 0), ex.coint.sxy, 1e-6);
  }
  // проверка отсутствия заглядывания в будущее: испортим данные после 180-го дня
  const a2 = d.a.slice(), b2 = d.b.slice();
  for (let i = 181; i < a2.length; i++) { a2[i] += 90; b2[i] -= 50; }
  const rc2 = E.rollingCoint(a2, b2, 90);
  for (let t = 0; t <= 180; t++) assert.strictEqual(rc.tau[t], rc2.tau[t]);
}

// 25. backtestCoint: согласованность P&L, отсутствие заглядывания в будущее, блокировка входов на ложной паре.
{
  for (const mode of ['none', 'prescreen', 'rolling']) {
    for (const sd of [1, 3, 7]) {
      const d = E.genCoint(sd, E.COINT_SCENARIOS[0]);
      const res = E.backtestCoint(d.a, d.b, { filterMode: mode, cointWin: 90, delay: 1 });
      close(res.equity[res.equity.length - 1], res.metrics.total, 1e-6);
      res.trades.forEach((q) => {
        const legsPnl = q.dir * ((d.a[q.exitIdx] - d.a[q.entryIdx]) - q.k * (d.b[q.exitIdx] - d.b[q.entryIdx]));
        close(q.gross, legsPnl, 1e-9);
        if (mode !== 'none') assert.ok(q.signalIn >= 89);
      });
    }
  }
  // На обрезанных данных первые завершённые сделки у скользящего фильтра те же самые
  const d = E.genCoint(2, E.COINT_SCENARIOS[0]);
  const full = E.backtestCoint(d.a, d.b, { filterMode: 'rolling', cointWin: 80 });
  const cut = E.backtestCoint(d.a.slice(0, 220), d.b.slice(0, 220), { filterMode: 'rolling', cointWin: 80 });
  const done = (r) => r.trades.filter((q) => q.reason !== 'end' && q.exitIdx < 210);
  assert.deepStrictEqual(done(full).map((q) => [q.entryIdx, q.exitIdx, q.net]), done(cut).map((q) => [q.entryIdx, q.exitIdx, q.net]));

  // Корзина из 16 пар детерминирована
  const p1 = E.genCointPool(7), p2 = E.genCointPool(7);
  assert.strictEqual(p1.length, 16);
  assert.deepStrictEqual(p1[0].a, p2[0].a);
}

// 26. Сводка по коинтеграции (смотрим глазами).
for (const sc of E.COINT_SCENARIOS) {
  let no = 0, pr = 0, rl = 0;
  [1, 2, 3, 4, 5, 6, 7, 11, 13, 21, 42].forEach((sd) => {
    const d = E.genCoint(sd, sc);
    no += E.backtestCoint(d.a, d.b, { filterMode: 'none', startAt: 100 }).metrics.total;
    pr += E.backtestCoint(d.a, d.b, { filterMode: 'prescreen', cointWin: 100 }).metrics.total;
    rl += E.backtestCoint(d.a, d.b, { filterMode: 'rolling', cointWin: 100, startAt: 100 }).metrics.total;
  });
  console.log('коинтеграция, «' + sc.name + '»: без фильтра ' + no.toFixed(0) + ', отбор ' + pr.toFixed(0) + ', скользящий ' + rl.toFixed(0));
}

// 27. Календарный спред: ручная проверка формулы стоимости переноса (carryFair).
// Спот = 1000, ставка r = 15%, хранение u = 5%, выгода владения y = 0%, разница сроков = 73 дня (ровно 0,2 года):
// 1000 × (0,15 + 0,05 − 0) × 0,2 = +40 пунктов (контанго). При дефиците y = 25% → −10 пунктов (бэквордация).
{
  close(E.carryFair(1000, 0.15, 0.05, 0, 73), 40);
  close(E.carryFair(1000, 0.15, 0.05, 0.25, 73), -10);
  close(E.carryFair(1000, 0.12, 0.03, 0.15, 90), 0);
}

// 28. Календарный спред: бесшовная склейка без заглядывания в будущее и точное совпадение P&L по сериям при ролле.
{
  const c = E.genCalScenario(7, E.CAL_SCENARIOS[0]);
  assert.strictEqual(c.raw.length, 320);
  // Внутри одной серии изменение stitched за день равно изменению raw; на переходе через день ролла — изменению новой серии (raw[t] − nextRaw[t−1])
  for (let t = 1; t < c.raw.length; t++) {
    const expectedStep = c.isRoll[t - 1] ? c.raw[t] - c.nextRaw[t - 1] : c.raw[t] - c.raw[t - 1];
    close(c.stitched[t] - c.stitched[t - 1], expectedStep, 1e-9);
    close(c.far[t] - c.near[t], c.raw[t], 1e-9);
  }
  // Для каждой сделки с роллом валовая прибыль равна сумме прибылей отдельных серий в legs!
  for (const mode of ['naive', 'close', 'roll']) {
    for (const seasonal of [false, true]) {
      const bt = E.backtestCalendar(c, { expiryMode: mode, seasonal, rollCost: 0.7 });
      close(bt.equity[bt.equity.length - 1], bt.metrics.total, 1e-6);
      bt.trades.forEach((tr) => {
        const legSum = tr.legs.reduce((s, lg) => s + tr.dir * (lg.rawOut - lg.rawIn), 0);
        close(tr.gross, legSum, 1e-6);
        close(tr.net, tr.gross - (bt.params.cost + tr.rolls * 0.7), 1e-6);
        if (mode === 'close') assert.strictEqual(tr.rolls, 0);
      });
    }
  }
  // explainCalendar совпадает с расчётом backtestCalendar и не заглядывает в будущее
  const btR = E.backtestCalendar(c, { expiryMode: 'roll', seasonal: true, n: 30 });
  for (const t of [29, 63, 128, 319]) {
    const ex = E.explainCalendar(c, 30, t, { expiryMode: 'roll', seasonal: true });
    close(ex.mean, btR.mean[t]); close(ex.std, btR.std[t]); close(ex.z, btR.z[t]);
  }
}

// 29. Сводка по календарному спреду (смотрим глазами).
for (const sc of E.CAL_SCENARIOS) {
  let nv = 0, cl = 0, rl = 0, rs = 0;
  [1, 2, 3, 4, 5, 6, 7, 11, 13, 21, 42].forEach((sd) => {
    const c = E.genCalScenario(sd, sc);
    nv += E.backtestCalendar(c, { expiryMode: 'naive', seasonal: false }).metrics.total;
    cl += E.backtestCalendar(c, { expiryMode: 'close', seasonal: false }).metrics.total;
    rl += E.backtestCalendar(c, { expiryMode: 'roll', seasonal: false }).metrics.total;
    rs += E.backtestCalendar(c, { expiryMode: 'roll', seasonal: true }).metrics.total;
  });
  console.log('календарный, «' + sc.name + '»: наивная ' + nv.toFixed(0) + ', выход до эксп. ' + cl.toFixed(0) + ', ролл ' + rl.toFixed(0) + ', ролл+сезон ' + rs.toFixed(0));
}

// 30. Приёмы (#35): эквивалентность базе при выключенных флагах, ручные проверки лог-спреда, разворота, лесенки и фильтра σ.
{
  const g = E.generate({ seed: 21 });
  const baseBt = E.backtest(g.spread, { n: 30, entryZ: 2, exitZ: 0.5, stopZ: 3.5, cost: 0.5 });
  const tacBt = E.backtestTactics(g, { n: 30, entryZ: 2, exitZ: 0.5, stopZ: 3.5, cost: 0.5 });
  assert.strictEqual(tacBt.metrics.count, baseBt.metrics.count);
  close(tacBt.metrics.total, baseBt.metrics.total, 1e-9);
  for (let i = 0; i < g.spread.length; i++) close(tacBt.equity[i], baseBt.equity[i], 1e-9);

  // Лог-спред с выравниванием денежного объёма: при пропорциональном росте обеих цен на +50% прибыль = 0!
  const dScale = {
    a: [150, 150, 150, 150, 120, 225],
    b: [100, 100, 100, 100, 100, 150],
    spread: [50, 50, 50, 50, 20, 75]
  };
  const btNotional = E.backtestTactics(dScale, { n: 5, entryZ: 1.5, exitZ: 0.2, stopZ: 10, cost: 0, delay: 0, logMode: 'notional', notionalBase: 100 });
  assert.strictEqual(btNotional.trades.length, 1);
  // На входе A=120, B=100 (ln(1,2)); на выходе A=225 (+87,5%), B=150 (+50%) → чистый процентный возврат = 87,5% − 50% = +37,5 п.
  close(btNotional.trades[0].gross, 37.5, 1e-6);

  // Отсутствие заглядывания в будущее для всех 4 режимов
  const dFull = E.genTacticScenario(7, E.TACTIC_SCENARIOS[2]);
  const cut = 180;
  const dCut = { a: dFull.a.slice(0, cut), b: dFull.b.slice(0, cut), spread: dFull.spread.slice(0, cut) };
  for (const cfg of [
    { logMode: 'notional' },
    { reversal: true, reboundZ: 0.45 },
    { scaleIn: true, entryZ1: 1.65, addZ: 0.85, partialExit: true },
    { volFilter: true, volLong: 90, volRatioMax: 1.35 }
  ]) {
    const f1 = E.backtestTactics(dFull, cfg);
    const f2 = E.backtestTactics(dCut, cfg);
    for (let i = 0; i < cut - 1; i++) {
      assert.strictEqual(f1.pos[i], f2.pos[i]);
      close(f1.equity[i], f2.equity[i], 1e-9);
    }
  }
}

// 31. Сводка по 4 приёмам (смотрим глазами).
for (const sc of E.TACTIC_SCENARIOS) {
  let b = 0, lg = 0, rv = 0, sl = 0, vf = 0;
  [1, 2, 3, 4, 5, 6, 7, 11, 13, 21, 42].forEach((sd) => {
    const d = E.genTacticScenario(sd, sc);
    b += E.backtestTactics(d, {}).metrics.total;
    lg += E.backtestTactics(d, { logMode: 'notional' }).metrics.total;
    rv += E.backtestTactics(d, { reversal: true, reboundZ: 0.45 }).metrics.total;
    sl += E.backtestTactics(d, { scaleIn: true, entryZ1: 1.65, addZ: 0.85, partialExit: true }).metrics.total;
    vf += E.backtestTactics(d, { volFilter: true, volLong: 100, volRatioMax: 1.35 }).metrics.total;
  });
  console.log('приёмы, «' + sc.name + '»: база ' + b.toFixed(0) + ', лог ' + lg.toFixed(0) + ', разворот ' + rv.toFixed(0) + ', лесенка ' + sl.toFixed(0) + ', фильтр_σ ' + vf.toFixed(0));
}

// 32. Межбиржевой и валютный спред (#40): паритет, тождество 3 ног и отсутствие заглядывания в будущее.
{
  // Золото: 2650 $/унц × 90 ₽/$ ÷ 31,1035 г/унц ≈ 7667,95 ₽/г
  close(E.fxParity(2650, 90, 31.1035), (2650 * 90) / 31.1035, 1e-9);
  close(E.fxParity(100, 92, 100), 92, 1e-9);

  const fxD = E.genFxScenario(7, E.FX_SCENARIOS[1]);
  for (const mode of ['noFx', 'stale', 'hedged']) {
    const bt = E.backtestFx(fxD, { fxMode: mode, cost: 0.6, fxCostMult: 1.35 });
    close(bt.equity[bt.equity.length - 1], bt.metrics.total, 1e-6);
    bt.trades.forEach((tr) => {
      close(tr.gross, tr.pnlDom + tr.pnlWorldRub + tr.pnlFxRub, 1e-9);
      if (mode !== 'noFx') {
        // Сумма трёх ног с точностью до копеечного округления паритета равна изменению синхронного спреда
        const exactSIn = tr.domIn - (tr.worldIn * tr.fxIn) / 100;
        const exactSOut = tr.domOut - (tr.worldOut * tr.fxOut) / 100;
        close(tr.gross, tr.dir * (exactSOut - exactSIn), 1e-9);
      } else {
        assert.strictEqual(tr.pnlFxRub, 0);
      }
    });
  }

  // Отсутствие заглядывания в будущее
  const cut = 175;
  const sub = {};
  ['pWorld', 'fx', 'parity', 'pDom', 'syncSpread', 'pWorldObs', 'obsSpread', 'isStale'].forEach((k) => { sub[k] = fxD[k].slice(0, cut); });
  for (const mode of ['noFx', 'stale', 'hedged']) {
    const b1 = E.backtestFx(fxD, { fxMode: mode });
    const b2 = E.backtestFx(sub, { fxMode: mode });
    for (let i = 0; i < cut - 1; i++) {
      assert.strictEqual(b1.pos[i], b2.pos[i]);
      close(b1.equity[i], b2.equity[i], 1e-9);
    }
  }
}

// 33. Сводка по межбиржевому и валютному спреду (смотрим глазами).
for (const sc of E.FX_SCENARIOS) {
  let nf = 0, st = 0, hg = 0;
  [1, 2, 3, 4, 5, 6, 7, 11, 13, 21, 42].forEach((sd) => {
    const d = E.genFxScenario(sd, sc);
    nf += E.backtestFx(d, { fxMode: 'noFx' }).metrics.total;
    st += E.backtestFx(d, { fxMode: 'stale' }).metrics.total;
    hg += E.backtestFx(d, { fxMode: 'hedged' }).metrics.total;
  });
  console.log('межбиржевой FX, «' + sc.name + '»: 2 ноги без FX ' + nf.toFixed(0) + ', несинхр. ' + st.toFixed(0) + ', 3 ноги ' + hg.toFixed(0));
}

// 34. Корзины из 3+ инструментов (#43): множественная регрессия, лоты, пороги Маккиннона и отсутствие заглядывания в будущее.
{
  // Точное восстановление плоскости y = 5 + 2*x1 - 0.5*x2
  const x1 = [10, 12, 15, 11, 18, 20];
  const x2 = [8, 14, 10, 16, 12, 6];
  const y = x1.map((v, i) => 5 + 2 * v - 0.5 * x2[i]);
  const fit = E.olsMulti(y, [x1, x2]);
  close(fit.c, 5, 1e-6);
  close(fit.weights[0], 2, 1e-6);
  close(fit.weights[1], -0.5, 1e-6);
  close(fit.r2, 1, 1e-9);

  // Пороги Маккиннона ужесточаются с ростом числа ног
  assert(E.basketCrit(5, 80) < E.basketCrit(3, 80) && E.basketCrit(3, 80) < E.basketCrit(2, 80));

  // Подбор целых лотов для пропорции крэка 2/3 и 1/3 -> [3, 2, 1]
  const lots = E.roundBasketLots([2 / 3, 1 / 3], 6);
  assert.strictEqual(lots.qA, 3);
  assert.deepStrictEqual(lots.qs, [2, 1]);

  // Сверка счёта сделок и отсутствие заглядывания в будущее
  const bkD = E.genBasketScenario(7, E.BASKET_SCENARIOS[0]);
  const cut = 185;
  const sub = { a: bkD.a.slice(0, cut), b: bkD.b.slice(0, cut), c: bkD.c.slice(0, cut), trueSpread: bkD.trueSpread.slice(0, cut), extras: [] };
  for (const mode of ['pair', 'fixed', 'ols', 'ols_coint']) {
    const b1 = E.backtestBasket(bkD, { basketMode: mode });
    close(b1.equity[b1.equity.length - 1], b1.metrics.total, 1e-6);
    b1.trades.forEach((tr) => {
      close(tr.gross, tr.pnlA + tr.pnlB + tr.pnlC, 1e-9);
      close(tr.gross, tr.dir * (tr.exitS - tr.entryS), 1e-9);
    });
    const b2 = E.backtestBasket(sub, { basketMode: mode });
    for (let i = 0; i < cut - 1; i++) {
      assert.strictEqual(b1.pos[i], b2.pos[i]);
      close(b1.equity[i], b2.equity[i], 1e-9);
    }
  }
}

// 35. Сводка по корзинам из 3+ инструментов (смотрим глазами).
for (const sc of E.BASKET_SCENARIOS) {
  let pr = 0, fx = 0, ol = 0, oc = 0;
  [1, 2, 3, 4, 5, 6, 7, 11, 13, 21, 42].forEach((sd) => {
    const d = E.genBasketScenario(sd, sc);
    pr += E.backtestBasket(d, { basketMode: 'pair' }).metrics.total;
    fx += E.backtestBasket(d, { basketMode: 'fixed' }).metrics.total;
    ol += E.backtestBasket(d, { basketMode: 'ols' }).metrics.total;
    oc += E.backtestBasket(d, { basketMode: 'ols_coint' }).metrics.total;
  });
  console.log('корзины 3+, «' + sc.name + '»: пара ' + pr.toFixed(0) + ', фикс ' + fx.toFixed(0) + ', OLS ' + ol.toFixed(0) + ', OLS+Маккиннон ' + oc.toFixed(0));
}

// 36. Микроструктура MOEX (#53): формула VM, выравнивание full/mini, 4 слоя издержек, RoM и честность симулятора.
{
  // USDRUBF: шаг R = 0.01, стоимость шага W = 10 ₽ -> рост с 90.20 до 91.45 даёт +1250 ₽ на 1 лот
  close(E.calcVM(90.20, 91.45, 0.01, 10, 1), 1250, 1e-9);
  // MIX против MXI (номиналы 300 000 ₽ и 30 000 ₽) -> 1 MIX : 10 MXI
  const mm = E.matchContractLots(300000, 30000, 5);
  assert.strictEqual(mm.qA, 1);
  assert.strictEqual(mm.qB, 10);
  close(mm.relErr, 0, 1e-12);

  // Нативный стакан в штиль дешевле ручного леггирования, а в стресс сравнивается с ним
  const cNat = E.decomposeCosts({ nativeBook: true, stressed: false });
  const cLeg = E.decomposeCosts({ nativeBook: false, stressed: false });
  assert(cNat.total < cLeg.total && cNat.usedNative === true);
  const cStr = E.decomposeCosts({ nativeBook: true, stressed: true });
  assert.strictEqual(cStr.usedNative, false);

  // RoM со скидкой 72% выше стрессового RoM
  const rom = E.calcRoM(25, 90, 0.72, 1.7, 0.15);
  assert(rom.calmGo < rom.stressGo && rom.romCalmPct > rom.romStressPct);

  // Проверка отсутствия заглядывания в будущее и точного баланса сделок
  const mxD = E.genMoexScenario(7, E.MOEX_SCENARIOS[3]);
  const cut = 180;
  const sub = { opts: mxD.opts };
  ['spPerp', 'spQuart', 'spRaw', 'lastRaw', 'fairBasis', 'cleanSpread', 'swapPaid', 'swapExtraDay', 'carryDays', 'isWeekend', 'isDivDay', 'divGapArr', 'inStress', 'reqGo'].forEach((k) => { sub[k] = mxD[k].slice(0, cut); });
  for (const mode of ['naive_last', 'raw_sp', 'clean_leg', 'moex_pro']) {
    const b1 = E.backtestMoex(mxD, { moexMode: mode });
    close(b1.equity[b1.equity.length - 1], b1.metrics.total, 1e-6);
    b1.trades.forEach((tr) => {
      close(tr.gross, tr.priceVm + tr.divComp + tr.swapFlow, 1e-9);
      close(tr.net, tr.gross - tr.cost, 1e-9);
    });
    const b2 = E.backtestMoex(sub, { moexMode: mode });
    for (let i = 0; i < cut - 1; i++) {
      assert.strictEqual(b1.pos[i], b2.pos[i]);
      close(b1.equity[i], b2.equity[i], 1e-9);
    }
  }
}

// 37. Сводка по микроструктуре MOEX (смотрим глазами).
for (const sc of E.MOEX_SCENARIOS) {
  let nl = 0, rs = 0, cl = 0, mp = 0, mc = 0;
  [1, 2, 3, 4, 5, 6, 7, 11, 13, 21, 42].forEach((sd) => {
    const d = E.genMoexScenario(sd, sc);
    nl += E.backtestMoex(d, { moexMode: 'naive_last' }).metrics.total;
    rs += E.backtestMoex(d, { moexMode: 'raw_sp' }).metrics.total;
    const rcl = E.backtestMoex(d, { moexMode: 'clean_leg' });
    cl += rcl.metrics.total; mc += rcl.marginCalls;
    mp += E.backtestMoex(d, { moexMode: 'moex_pro' }).metrics.total;
  });
  console.log('MOEX, «' + sc.name + '»: ласт ' + nl.toFixed(0) + ', сырой SP ' + rs.toFixed(0) + ', чистый+легг ' + cl.toFixed(0) + ' (MC ' + mc + '), MOEX Pro ' + mp.toFixed(0));
}

// 38. Фильтр Калмана, TLS, Theil–Sen, KPSS, Хёрст, CUSUM и ERT (#56, #47).
{
  const dg = E.genDiagScenario(7, E.DIAG_SCENARIOS[1]);
  const ortXY = E.tls(dg.b, dg.a), ortYX = E.tls(dg.a, dg.b);
  close(ortXY.k * ortYX.k, 1.0, 1e-9);

  const cleanX = [10, 20, 30, 40, 50, 60, 70, 80];
  const cleanY = cleanX.map((v) => 5 + 1.5 * v);
  const dirtyY = cleanY.slice();
  dirtyY[7] += 250;
  close(E.theilSen(cleanX, dirtyY).k, 1.5, 1e-9);
  assert.ok(Math.abs(E.ols(cleanX, dirtyY).k - 1.5) > 0.4);

  const kfFull = E.kalmanHedge(dg.b, dg.a, { huberK: 2.1 });
  const kfCut = E.kalmanHedge(dg.b.slice(0, 150), dg.a.slice(0, 150), { huberK: 2.1 });
  for (let i = 0; i < 150; i++) {
    close(kfFull.priorBeta[i], kfCut.priorBeta[i], 1e-12);
    close(kfFull.innov[i], kfCut.innov[i], 1e-12);
  }

  const dgClean = E.genDiag({ seed: 11, n: 220, beta0: 1.2, beta1: 1.2, ouRho: 0.55, ouSd: 1.5, xNoise: 0.05 });
  const cleanRes = dgClean.a.map((v, i) => v - 12 - 1.2 * dgClean.b[i]);
  const rwSeries = [];
  let acc = 0;
  for (let i = 0; i < 220; i++) { acc += cleanRes[i] * 0.6; rwSeries.push(acc); }
  const smOu = E.stationarityMatrix(cleanRes);
  const smRw = E.stationarityMatrix(rwSeries);
  assert.strictEqual(smOu.verdict, 'confirmed');
  assert.ok(smOu.hurst < 0.45);
  assert.strictEqual(smRw.verdict, 'random_walk');
  assert.ok(smRw.hurst > 0.48);

  const hlDist = E.halfLifeDist(cleanRes, 50, 10);
  assert.ok(hlDist.values.length >= 15 && hlDist.p25 <= hlDist.median && hlDist.median <= hlDist.p75);

  const ertFast = E.calcERT(cleanRes, { sigmaMin: 0.8 });
  const ertTiny = E.calcERT(cleanRes.map((v) => v * 0.02), { sigmaMin: 0.8 });
  assert.ok(ertFast.valid && ertFast.ert < 8);
  assert.ok(!ertTiny.valid);
}

// 39. Каузальность backtestDiag и сводка 4 сценария × 11 историй (#56, #47).
{
  const dg = E.genDiagScenario(7, E.DIAG_SCENARIOS[2]);
  ['ols_plain', 'robust_tls', 'kalman_only', 'kalman_health'].forEach((md) => {
    const full = E.backtestDiag(dg, { diagMode: md });
    const cutDg = {
      a: dg.a.slice(0, 190), b: dg.b.slice(0, 190),
      aExec: dg.aExec.slice(0, 190), bExec: dg.bExec.slice(0, 190),
      trueBeta: dg.trueBeta.slice(0, 190), trueAlpha: dg.trueAlpha.slice(0, 190),
      isGlitch: dg.isGlitch.slice(0, 190), opts: dg.opts
    };
    const part = E.backtestDiag(cutDg, { diagMode: md });
    for (let i = 0; i < 189; i++) {
      assert.strictEqual(full.pos[i], part.pos[i]);
      close(full.z[i] || 0, part.z[i] || 0, 1e-9);
    }
  });

  const seeds = [1, 2, 3, 4, 5, 6, 7, 11, 13, 21, 42];
  E.DIAG_SCENARIOS.forEach((sc) => {
    let tOls = 0, tRob = 0, tKal = 0, tPro = 0;
    seeds.forEach((sd) => {
      const d = E.genDiagScenario(sd, sc);
      tOls += E.backtestDiag(d, { diagMode: 'ols_plain' }).metrics.total;
      tRob += E.backtestDiag(d, { diagMode: 'robust_tls' }).metrics.total;
      tKal += E.backtestDiag(d, { diagMode: 'kalman_only' }).metrics.total;
      tPro += E.backtestDiag(d, { diagMode: 'kalman_health' }).metrics.total;
    });
    console.log('диагностика, «' + sc.name + '»: OLS ' + tOls.toFixed(0) + ', TLS/TS ' + tRob.toFixed(0) + ', Калман ' + tKal.toFixed(0) + ', Калман+Здоровье ' + tPro.toFixed(0));
  });
}

// 40. Модель OU, оптимальные границы Бертрама, волю-адаптивные полосы и carry-overlay (#59, #48).
{
  const bLow = E.bertramBands(0.18, 2.0, 0.20);
  const bMid = E.bertramBands(0.18, 2.0, 0.90);
  const bHigh = E.bertramBands(0.18, 2.0, 2.40);
  assert.ok(bLow.entryZ <= bMid.entryZ && bMid.entryZ <= bHigh.entryZ && bLow.entryZ < bHigh.entryZ);
  assert.ok(bLow.rate100d > bHigh.rate100d && bHigh.hystZ >= 0.35);

  const bd = E.genBand({ seed: 11, n: 260, phi: 0.80, sdCalm: 1.6, sdStorm: 1.6 });
  const ou = E.ouFit(bd.clean);
  assert.ok(ou.theta > 0.12 && ou.theta < 0.35 && ou.halfLife > 1.5 && ou.halfLife < 6.0);

  const ov = E.carryOverlayBands(1.5, 0.3, 0.38, 1.4, 6.0);
  assert.ok(ov.shortEntry < 1.5 && ov.longEntry > 1.5 && ov.blockLong);
  assert.strictEqual(ov.label, 'drift_against_long');
}

// 8и. Инструмент: σ с N и N − 1, квантиль, доли нормального закона, ln объяснён один раз (#103).
{
  const w = [8, 10, 12, 10, 15];
  const sq = w.reduce((s, x) => s + (x - 11) ** 2, 0);
  assert.strictEqual(sq, 28);
  assert.ok(Math.abs(E.rolling(w, 5).std[4] - Math.sqrt(sq / 5)) < 1e-9);
  assert.ok(Math.abs(Math.sqrt(sq / 5) - 2.37) < 0.005 && Math.abs(Math.sqrt(sq / 4) - 2.65) < 0.005);
  assert.deepStrictEqual(w.slice().sort((a, b) => a - b), [8, 10, 10, 12, 15]);
  const fs = require('fs'), path = require('path');
  const dir = path.join(__dirname, '..', 'js');
  const hits = fs.readdirSync(dir).filter((f) => /^screens-/.test(f))
    .reduce((n, f) => n + (fs.readFileSync(path.join(dir, f), 'utf8').match(/степень, в которую нужно возвести/g) || []).length, 0);
  assert.strictEqual(hits, 1);
}

// 104б. Разбор по шаблону: все поля на месте, числа примеров сходятся с ядром (#104).
{
  const win = {};
  const vm0 = require('vm');
  vm0.runInNewContext(require('fs').readFileSync(require('path').join(__dirname, '..', 'js/chapters.js'), 'utf8'), { window: win });
  Object.entries(win.CHAPTER_NOTES).forEach(([id, n]) => {
    assert.ok(win.CHAPTERS[id], id);
    ['ex', 'av', 'as', 'alt', 'br', 'q', 'a'].forEach((k) => assert.ok(n[k] && !n[k].includes('!'), id + '.' + k));
  });
  vm0.runInNewContext(require('fs').readFileSync(require('path').join(__dirname, '..', 'js/strategies.js'), 'utf8'), { window: win });
  win.STRATEGIES.filter((c) => c.ready).forEach((c) => assert.ok(win.CHAPTER_NOTES[c.id], 'нет разбора: ' + c.id));
  const near = (x, y) => assert.ok(Math.abs(x - y) < 0.006, x + ' ≠ ' + y);
  assert.deepStrictEqual(Array.from(E.cusumBreak([0.5, 1.75, 2.75, 2.75, 1.75, 2.75], { startAt: 0 }).score), [0, 1, 3, 5, 6, 8]);
  near(E.kmCurve([2, 3, 3, 5, 7], [1, 1, 1, 1, 1], 5).hazard[2], 0.5);
  near(0.2 * 0.6 / (0.2 * 0.6 + 0.8 * 0.1), 0.6);
  near((1 - 1 + 0.5 + 2 - 1) / 5, 0.3);
  let storm = 0.2;
  const seq = [false, true, true, false, false].map((big, i) => {
    if (i) storm = 0.9 * storm + 0.1 * (1 - storm);
    const s = big ? 0.6 : 0.4, c = big ? 0.1 : 0.9;
    storm = storm * s / (storm * s + (1 - storm) * c);
    return storm.toFixed(2).replace('.', ',');
  });
  assert.ok(win.CHAPTER_NOTES.regime.ex.includes(seq.join('; ')));
  near(E.rolling([8, 10, 12, 10, 15], 5).z[4], 1.69);
  near(E.ewma([10, 12, 11, 15, 13], 3).mean[4], 13.10);
  near(E.robust([8, 10, 12, 10, 40], 5).z[4], 10.12);
  near(E.rolling([8, 10, 12, 10, 40], 5).z[4], 1.99);
  const fit = E.ols([1, 2, 3, 4, 5], [3, 5, 6, 9, 10]);
  near(fit.k, 1.8); near(fit.alpha, 1.2);
  near((12 + 11 + 15) / 3, 12.67);
  const smoothing3 = E.smoothingSnapshot([10, 12, 11, 15, 13], 2, 1);
  const smoothing4 = E.smoothingSnapshot([10, 12, 11, 15, 13], 3, 1);
  near(smoothing3.trailing[2], 11);
  assert.strictEqual(smoothing3.centered[2], null);
  near(smoothing4.centered[2], 12.67);
  assert.notStrictEqual(E.smoothingSnapshot([10, 12, 100, 15, 13], 2, 1).trailing[2], smoothing3.trailing[2]);
  assert.ok(win.CHAPTER_NOTES.smoothing.ex.includes('включая день 3') && win.CHAPTER_NOTES.smoothing.ex.includes('после закрытия дня 3'));
  assert.ok(win.CHAPTER_NOTES.smoothing.av.includes('по бар {{t}} включительно') && win.CHAPTER_NOTES.smoothing.av.includes('если данные не исправляют'));

}

// 104а. Сквозная нить: числа остановок считает ядро (#104).
{
  const win = {};
  require('vm').runInNewContext(require('fs').readFileSync(require('path').join(__dirname, '..', 'js/chapters.js'), 'utf8'), { window: win });
  const t = win.THREAD(E);
  const { ideal, late, net, train, test, link, cut } = t.metrics;
  assert.strictEqual((62 - 52) * -10, -100);
  assert.strictEqual(80 - 2 * 180, -280);
  assert.strictEqual((52 - 64) * 10 - 20, -140);
  assert.strictEqual((52 - 62) * 0.125 * 88 - 20, -130);
  assert.ok(ideal.total > late.total && late.total > net.total);
  assert.ok(Math.abs(late.total - net.total - net.count * 0.5) < 1e-9);
  assert.ok(link.passed && cut === 192 && train.count + test.count > 0);
  assert.ok(t.zscore.includes('+31,8 п.') && t.zscore.includes('+26,0 п.'));
  assert.ok(t.zscore.includes('результат зависит от цен и издержек') && !t.zscore.includes('выход с убытком'));
  assert.ok(t.coint.includes('−4,32') && t.valid.includes('+21,9 п.') && t.valid.includes('+4,2 п.'));
  assert.ok(typeof t.data === 'string' && t.data.includes('учебные цены'));
  Object.keys(t).filter((k) => k !== 'metrics').forEach((k) => {
    assert.strictEqual(typeof t[k], 'string', 'текст нити главы должен быть строкой: ' + k);
    assert.ok(!/NaN|undefined|!/.test(t[k]), k);
  });
}

// 45и. Инструмент ML: логистическая вероятность пульта и оценка Брайера (#103).
{
  const w = [-1.05, -1.15, -1.20, -1.10, -0.95, 0.35], model = { bias: 1.15, weights: w };
  assert.ok(Math.abs(E.predictMetaProb(model, [0, 0, 0, 0, 0, 0]).prob - 0.76) < 0.005);
  const one = E.predictMetaProb(model, [1, 0, 0, 0, 0, 0]);
  assert.ok(Math.abs(one.logit - 0.10) < 1e-9 && Math.abs(one.prob - 0.52) < 0.01);
  const p = [0.8, 0.6, 0.3, 0.9], y = [1, 0, 0, 1];
  assert.ok(Math.abs(p.reduce((s, v, i) => s + (v - y[i]) ** 2, 0) / 4 - 0.125) < 1e-12);
}

// 30и. Инструмент: правило Байеса и произведение условных долей (#103).
{
  const post = (p) => 0.6 * p / (0.6 * p + 0.05 * (1 - p));
  assert.ok(Math.abs(post(0.1) - 60 / 105) < 1e-12 && Math.abs(post(0.1) - 0.57) < 0.005);
  assert.ok(Math.abs(post(0.01) - 0.11) < 0.005);
  assert.ok(Math.abs((1 - 0.2) * (1 - 0.25) - 0.6) < 1e-12);
}

// 21и. Инструмент проверки гипотез: монета, интервал, мощность, множественные проверки (#103).
{
  assert.ok(Math.abs(11 / 1024 - 0.011) < 0.0005);
  const se = 4 / Math.sqrt(100);
  assert.ok(Math.abs(0.5 - 1.96 * se + 0.28) < 0.005 && Math.abs(0.5 + 1.96 * se - 1.28) < 0.005);
  // мощность: интеграл нормальной плотности без внешних функций
  const cdf = (x) => { let s = 0; const h = 0.001; for (let u = -8; u < x; u += h) s += Math.exp(-((u + h / 2) ** 2) / 2) * h; return s / Math.sqrt(2 * Math.PI); };
  const power = (n) => { const z = 0.5 / (4 / Math.sqrt(n)); return cdf(z - 1.96) + cdf(-z - 1.96); };
  assert.ok(Math.abs(power(100) - 0.24) < 0.01);
  assert.ok(Math.abs(power(500) - 0.8) < 0.01);
}

// 20и. Инструмент AR(1): числа экрана и единая цепочка φ → b → θ → t½ (#103).
{
  const path = (shocks) => shocks.reduce((s, e) => s.concat(0.8 * s[s.length - 1] + e), [10]);
  [10, 9, 6.2, 5.96, 3.768].forEach((v, i) => assert.ok(Math.abs(path([1, -1, 1, -1])[i] - v) < 1e-9));
  assert.ok(Math.abs(path([0, 0, 0, 0])[4] - 4.096) < 1e-9);
  assert.ok(Math.abs(-Math.log(0.8) - 0.22) < 0.005);
  assert.ok(Math.abs(Math.LN2 / -Math.log(0.8) - 3.1) < 0.05);
  assert.ok(Math.abs(Math.LN2 / -Math.log(0.9) - 6.6) < 0.05);
  assert.ok(Math.LN2 / -Math.log(0.97) > 3 * Math.LN2 / -Math.log(0.9));
}

// 40а. Полосы: что двигает порог и куда смещены оценки на коротком окне (#102).
{
  // порог в сигмах задаётся отношением C/σ: числа таблицы главы
  [[0.10, 0.7], [0.45, 1.2], [1.20, 1.9]].forEach(([ratio, z]) => {
    [2, 5].forEach((sigma) => {
      const b = E.bertramBands(Math.LN2 / 4, sigma, ratio * sigma);
      assert.strictEqual(b.entryZ, z);
      assert.strictEqual(b.exitZ, 0);
    });
  });
  // AR(1) с φ = 0,9 (θ ≈ 0,105, σ = 1), окно 60: θ завышена, σ занижена
  let seed = 1;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const gauss = () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd());
  const M = 3000, phi = 0.9, sd = Math.sqrt(1 - phi * phi);
  let theta = 0, sigma = 0;
  for (let k = 0; k < M; k++) {
    let x = gauss();
    const series = [x];
    for (let i = 1; i < 60; i++) series.push(x = phi * x + sd * gauss());
    const fit = E.ouFit(series);
    theta += fit.theta / M;
    sigma += fit.sigmaEq / M;
  }
  assert.ok(Math.abs(theta - 0.19) < 0.01, 'θ̂ = ' + theta);
  assert.ok(Math.abs(sigma - 0.84) < 0.01, 'σ̂ = ' + sigma);
}

// 41. Каузальность backtestBands и сводка 4 сценария × 11 историй (#59, #48).
{
  const bd = E.genBandScenario(7, E.BAND_SCENARIOS[2]);
  ['no_hyst', 'fixed_2s', 'vol_adapt', 'ou_carry_pro'].forEach((md) => {
    const full = E.backtestBands(bd, { bandMode: md });
    const cutBd = {
      clean: bd.clean.slice(0, 185), raw: bd.raw.slice(0, 185),
      inStorm: bd.inStorm.slice(0, 185), opts: bd.opts
    };
    const part = E.backtestBands(cutBd, { bandMode: md });
    for (let i = 0; i < 184; i++) {
      assert.strictEqual(full.pos[i], part.pos[i]);
      close(full.upBand[i] || 0, part.upBand[i] || 0, 1e-9);
    }
  });

  const seeds = [1, 2, 3, 4, 5, 6, 7, 11, 13, 21, 42];
  E.BAND_SCENARIOS.forEach((sc) => {
    let tNh = 0, tFx = 0, tVa = 0, tOu = 0;
    seeds.forEach((sd) => {
      const d = E.genBandScenario(sd, sc);
      tNh += E.backtestBands(d, { bandMode: 'no_hyst' }).metrics.total;
      tFx += E.backtestBands(d, { bandMode: 'fixed_2s' }).metrics.total;
      tVa += E.backtestBands(d, { bandMode: 'vol_adapt' }).metrics.total;
      tOu += E.backtestBands(d, { bandMode: 'ou_carry_pro' }).metrics.total;
    });
    console.log('полосы OU, «' + sc.name + '»: без гист. ' + tNh.toFixed(0) + ', 2σ ' + tFx.toFixed(0) + ', волю-адапт. ' + tVa.toFixed(0) + ', Бертрам+Carry ' + tOu.toFixed(0));
  });
}

// 42. Математика HMM-режимов (фильтр Гамильтона, энтропия неуверенности) и копул (хвостовая зависимость, dC/dv)
{
  // Проверка обратной нормальной функции и t-распределения
  for (const z of [-2.3, -1.1, 0, 0.85, 2.1]) {
    close(E.normInv(E.normCdf(z)), z, 1e-5);
  }
  close(E.t2Inv(0.5), 0, 1e-9);
  close(E.t3Cdf(0), 0.5, 1e-9);

  // Аналитическая производная dC(u,v)/dv = copulaH совпадает с разностной
  const u = 0.24, v = 0.43, eps = 1e-6;
  const cClay = (uu, vv, th) => Math.pow(Math.pow(uu, -th) + Math.pow(vv, -th) - 1, -1 / th);
  const cGumb = (uu, vv, th) => Math.exp(-Math.pow(Math.pow(-Math.log(uu), th) + Math.pow(-Math.log(vv), th), 1 / th));
  close(E.copulaH(u, v, 'clayton', 2.4), (cClay(u, v + eps, 2.4) - cClay(u, v - eps, 2.4)) / (2 * eps), 1e-7);
  close(E.copulaH(u, v, 'gumbel', 2.2), (cGumb(u, v + eps, 2.2) - cGumb(u, v - eps, 2.2)) / (2 * eps), 1e-7);

  // Хвостовая зависимость: у Гауссовой 0/0, у Клейтона нижний хвост > 0, у Гамбеля верхний > 0, у Стьюдента оба > 0
  const tdG = E.copulaTailDep('gaussian', 0.75);
  const tdC = E.copulaTailDep('clayton', 2.5);
  const tdGu = E.copulaTailDep('gumbel', 2.5);
  const tdSt = E.copulaTailDep('student', 0.75);
  assert.strictEqual(tdG.lower, 0);
  assert.strictEqual(tdG.upper, 0);
  assert(tdC.lower > 0.70 && tdC.upper === 0);
  assert(tdGu.upper > 0.65 && tdGu.lower === 0);
  assert(tdSt.lower > 0.50 && Math.abs(tdSt.lower - tdSt.upper) < 1e-9);

  // Энтропия и режимный гейт: максимальная неуверенность при [1/3, 1/3, 1/3] ставит паузу
  close(E.hmmEntropy([1 / 3, 1 / 3, 1 / 3]), 1.0, 1e-6);
  assert(E.hmmEntropy([0.90, 0.06, 0.04]) < 0.40);
  assert.strictEqual(E.regimeGate([0.34, 0.34, 0.32]).state, 'paused_uncertain');
  assert.strictEqual(E.regimeGate([0.34, 0.34, 0.32]).sizeMult, 0);
  assert.strictEqual(E.regimeGate([0.15, 0.20, 0.65]).state, 'blocked_break');
  assert.strictEqual(E.regimeGate([0.15, 0.20, 0.65]).forceExit, true);
  assert.strictEqual(E.regimeGate([0.82, 0.11, 0.07]).sizeMult, 1.0);
}

// 43. Отсутствие заглядывания в будущее и сравнение 4 схем × 11 историй в разделе «Режимы HMM и копулы»
{
  const rg = E.genRegimeScenario(7, E.REGIME_SCENARIOS[2]);
  ['naive_z', 'hmm_gate', 'copula_only', 'hmm_copula'].forEach((md) => {
    const full = E.backtestRegimeCopula(rg, { mode: md });
    const cutRg = {
      legA: rg.legA.slice(0, 190), legB: rg.legB.slice(0, 190),
      spread: rg.spread.slice(0, 190), execSpread: rg.execSpread.slice(0, 190),
      trueState: rg.trueState.slice(0, 190), opts: rg.opts
    };
    const part = E.backtestRegimeCopula(cutRg, { mode: md });
    for (let i = 0; i < 189; i++) {
      close(full.pos[i], part.pos[i], 1e-9);
      close(full.signalArr[i] || 0, part.signalArr[i] || 0, 1e-9);
    }
  });

  const seeds = [1, 2, 3, 4, 5, 6, 7, 11, 13, 21, 42];
  const agg = {};
  E.REGIME_SCENARIOS.forEach((sc) => {
    let tNz = 0, tHm = 0, tCo = 0, tHc = 0;
    seeds.forEach((sd) => {
      const d = E.genRegimeScenario(sd, sc);
      const feat = E.prepareRegimeFeatures(d, 45);
      tNz += E.backtestRegimeCopula(d, { mode: 'naive_z', precomputed: feat }).metrics.total;
      tHm += E.backtestRegimeCopula(d, { mode: 'hmm_gate', precomputed: feat }).metrics.total;
      tCo += E.backtestRegimeCopula(d, { mode: 'copula_only', precomputed: feat }).metrics.total;
      tHc += E.backtestRegimeCopula(d, { mode: 'hmm_copula', precomputed: feat }).metrics.total;
    });
    agg[sc.id] = { tNz, tHm, tCo, tHc };
    console.log('режимы и копулы, «' + sc.name + '»: Z ' + tNz.toFixed(0) + ', HMM ' + tHm.toFixed(0) + ', копула ' + tCo.toFixed(0) + ', HMM+копула ' + tHc.toFixed(0));
  });
  assert(agg.quiet_break.tHm > 50 && agg.quiet_break.tNz < -300 && agg.quiet_break.tCo < -300);
  assert(agg.storm_grey.tHm > 0 && agg.storm_grey.tHc > 0 && agg.storm_grey.tNz < 0);
  assert(agg.clayton_tails.tHc > 30 && agg.clayton_tails.tHm < 10 && agg.clayton_tails.tCo < 0);
  assert(agg.short_sample_v3.tHm > agg.short_sample_v3.tHc && agg.short_sample_v3.tHm > agg.short_sample_v3.tCo);
}

// 44. Метрики честной валидации: PSR, DSR (плата за попытки и хвосты), CPCV (C(6,3)=20), PBO, стресс и гейт PASS
{
  assert.strictEqual(E.CPCV_SPLITS_6_3.length, 20);
  assert.strictEqual(E.expectedMaxSR(1, 0.6), 0);
  assert(E.expectedMaxSR(100, 0.6) > E.expectedMaxSR(10, 0.6));

  // DSR монотонно падает с ростом числа попыток N и при утяжелении эксцесса kurt
  const d1 = E.calcDSR(1.8, 360, 0, 3, 1, 0.55);
  const d20 = E.calcDSR(1.8, 360, 0, 3, 20, 0.55);
  const d300 = E.calcDSR(1.8, 360, 0, 3, 300, 0.55);
  const dFat = E.calcDSR(1.8, 360, -0.9, 9.0, 20, 0.55);
  assert(d1.dsr > 0.96 && d1.dsr > d20.dsr && d20.dsr > d300.dsr);
  assert(d20.dsr > dFat.dsr);

  // Проверка 6 условий промоушн-гейта PASS / BORDERLINE / REJECT (разд. 7.4)
  const gPass = E.evalPromotionGate({ dsr: 0.98, pbo: 0.18, plateau: 0.78, oosBlocksPos: 4, stress2022Pos: true, hasThesis: true, enoughData: true });
  assert.strictEqual(gPass.verdict, 'PASS');
  const gBord = E.evalPromotionGate({ dsr: 0.92, pbo: 0.52, plateau: 0.65, oosBlocksPos: 3, stress2022Pos: true, hasThesis: true, enoughData: true });
  assert.strictEqual(gBord.verdict, 'BORDERLINE');
  const gNoThesis = E.evalPromotionGate({ dsr: 0.99, pbo: 0.10, plateau: 0.85, oosBlocksPos: 5, stress2022Pos: true, hasThesis: false, enoughData: true });
  assert.strictEqual(gNoThesis.verdict, 'REJECT');
  const gDeepFail = E.evalPromotionGate({ dsr: 0.98, pbo: 0.70, plateau: 0.80, oosBlocksPos: 4, stress2022Pos: true, hasThesis: true, enoughData: true });
  assert.strictEqual(gDeepFail.verdict, 'REJECT');

  // Стресс издержек и блочный бутстрап
  const vdRob = E.genValidScenario(7, E.VALID_SCENARIOS[3]);
  const stCost = E.costStressTest(vdRob.spread.slice(0, 360), 35, 1.85, 0.30, 0.45);
  assert(stCost.breakEvenCost > 0.9 && stCost.survives2x);
  const runRob = E.quickSpreadRun(vdRob.spread.slice(0, 360), 35, 1.85, 0.30, 0.45);
  const boot = E.blockBootstrapCI(runRob.diffs.slice(35), { blockLen: 12, reps: 120, seed: 7 });
  assert(boot.hi90 > boot.medianSR && boot.medianSR > boot.lo90 && boot.probPos > 0.80);
}

// 45. Сравнение 4 подходов к отбору параметров на неприкосновенном Holdout (4 сценария × 11 историй)
{
  const seeds = [1, 2, 3, 4, 5, 6, 7, 11, 13, 21, 42];
  const agg = {};
  E.VALID_SCENARIOS.forEach((sc) => {
    let tPk = 0, tLk = 0, tPl = 0, tAu = 0, rej = 0;
    seeds.forEach((sd) => {
      const vd = E.genValidScenario(sd, sc);
      const r = E.backtestValidApproaches(vd);
      if (r.gate.verdict === 'REJECT') rej++;
      tPk += r.holdout.naive_peak.total;
      tLk += r.holdout.leaky_wfo.total;
      tPl += r.holdout.plateau_wfo.total;
      tAu += r.holdout.full_audit.total;
    });
    agg[sc.id] = { tPk, tLk, tPl, tAu, rej };
    console.log('валидация holdout, «' + sc.name + '»: пик ' + tPk.toFixed(0) + ', без чистки ' + tLk.toFixed(0) + ', плато ' + tPl.toFixed(0) + ', полный аудит ' + tAu.toFixed(0) + ' (REJECT ' + rej + '/11)');
  });
  // Исполнение на следующем баре (#97) срезает край: пороги пересчитаны под честную схему, а не подогнаны под идеализацию.
  assert(agg.spurious_peak.tPl > 50 && agg.spurious_peak.tPk < -100);
  assert.strictEqual(agg.noise_mirage.rej, 11);
  assert.strictEqual(agg.noise_mirage.tAu, 0);
  assert(agg.noise_mirage.tPk < -200);
  assert(agg.leak_overlap.tPl > 150 && agg.leak_overlap.tLk < 0);
  // Эталонная пара при задержке 1 бар проходит гейт не всегда: большинство историй не REJECT, итог аудита положителен.
  assert(agg.robust_pass.tAu > 50 && agg.robust_pass.rej <= 5 && agg.robust_pass.tPk > 0);
}

// 46. Размер позиции (дробный Келли, vol-targeting, вместимость, целые лоты) и субмодулярность отбора книги (#51)
{
  const kc = E.kellyCurve({ srEst: 1.25, volAnn: 0.25, edgeHaircut: 0.72, tailKurt: 3.0, kClones: 1, rho: 0 });
  assert(Math.abs(kc.paperRetentionHalf - 0.75) < 1e-6);
  assert(kc.growthAtHalf > 0.25 && kc.growthAtFull < 0);
  const kcClones = E.kellyCurve({ srEst: 1.25, volAnn: 0.25, edgeHaircut: 0.72, tailKurt: 3.0, kClones: 4, rho: 0.85 });
  assert(kcClones.optMTrue <= kc.optMTrue && kcClones.growthAtFull < -2.0);

  const cap = E.capacityCurve({ grossEdgeRub: 960, fixedFeeRub: 180, impactCoeffRub: 410, depthLots: 24 });
  assert(cap.safeCapQ > 0 && cap.safeCapQ <= cap.optQ && cap.optQ < cap.maxViableQ);

  const ih = E.integerHedgeResiduals({ beta: 0.37, priceA: 32000, priceB: 32000, maxLotsA: 12 });
  assert(!ih.naive1to1.passesGate && ih.bestPair.passesGate && ih.bestPair.residualPct < 0.02);

  const szCalm = E.sizePosition({ capitalRub: 5000000, targetVolAnn: 0.06, spreadSigmaDayRub: 1400, depthLots: 40 });
  const szStorm = E.sizePosition({ capitalRub: 5000000, targetVolAnn: 0.06, spreadSigmaDayRub: 4200, depthLots: 40 });
  assert(szStorm.qFinal < szCalm.qFinal && szStorm.qFinal >= 1);

  // Строгая проверка свойства субмодулярности (убывающей отдачи): F(A ∪ {e}) − F(A) ≥ F(B ∪ {e}) − F(B) для A ⊆ B
  const univ = E.genBookUniverse(7, E.BOOK_SCENARIOS[0]);
  const sub = E.greedySubmodularSelect(univ.pairs, { t0: 0, t1: univ.splitIdx, maxK: 4 });
  const A = [0];
  const B = [0, 4, 6];
  for (let e = 0; e < 8; e++) {
    if (B.indexOf(e) !== -1) continue;
    const gainA = sub.evalSubmodularF(A.concat([e])) - sub.evalSubmodularF(A);
    const gainB = sub.evalSubmodularF(B.concat([e])) - sub.evalSubmodularF(B);
    assert(gainA >= gainB - 1e-9);
  }
  assert(sub.ratioToOpt >= sub.theoreticalBound && sub.greedyF > sub.soloTopF);
  // В жадной корзине из 4 пар не должно быть дублей с ρ ≥ 0.60, тогда как в наивном Топ-4 их 6 рёбер!
  const bmTop = E.bookMetrics(univ.pairs, sub.soloTopIds, null, { t0: 0, t1: univ.splitIdx });
  const bmSub = E.bookMetrics(univ.pairs, sub.selectedIds, null, { t0: 0, t1: univ.splitIdx });
  assert(bmTop.dupAlerts.length >= 4 && bmSub.dupAlerts.length === 0 && bmSub.effBets > bmTop.effBets * 1.8);
}

// 47. Сравнение 4 подходов к сборке и сайзингу книги (4 сценария × 11 историй)
{
  const seeds = [1, 2, 3, 4, 5, 6, 7, 11, 13, 21, 42];
  const agg = {};
  E.BOOK_SCENARIOS.forEach((sc) => {
    let tNv = 0, tFk = 0, tVo = 0, tSb = 0, srNv = 0, srSb = 0, ddNv = 0, ddSb = 0;
    seeds.forEach((sd) => {
      const u = E.genBookUniverse(sd, sc);
      const r = E.backtestBookApproaches(u);
      tNv += r.approaches.naive_top.total;
      tFk += r.approaches.full_kelly_top.total;
      tVo += r.approaches.vol_only_top.total;
      tSb += r.approaches.submod_book.total;
      srNv += r.approaches.naive_top.srAnn / seeds.length;
      srSb += r.approaches.submod_book.srAnn / seeds.length;
      ddNv += r.approaches.naive_top.maxDD / seeds.length;
      ddSb += r.approaches.submod_book.maxDD / seeds.length;
    });
    agg[sc.id] = { tNv, tFk, tVo, tSb, srNv, srSb, ddNv, ddSb };
    console.log('книга спредов, «' + sc.name + '»: топ-4 фикс ' + tNv.toFixed(0) + ', полный Келли ' + tFk.toFixed(0) + ', топ-4+vol ' + tVo.toFixed(0) + ', субмод. книга ' + tSb.toFixed(0) + ' (SR ' + srSb.toFixed(2) + ')');
  });
  assert(agg.clone_shock.tSb > 2500 && agg.clone_shock.tNv < -5000 && agg.clone_shock.tVo < 0);
  assert(agg.vol_storm_kelly.tSb > 3000 && agg.vol_storm_kelly.tVo > 500 && agg.vol_storm_kelly.tFk < -10000);
  assert(agg.thin_capacity.tSb > agg.thin_capacity.tNv && agg.thin_capacity.tFk < -10000);
  assert(agg.balanced_year.srSb > agg.balanced_year.srNv + 1.2 && agg.balanced_year.ddSb < agg.balanced_year.ddNv * 0.65);
}

// 48. Осторожные ML-надстройки: тройной барьер, выживаемость P(T ≤ H), конформный интервал и предохранители RL (#52)
{
  const sp = [0, -2.0, -1.5, -0.8, 0.1, 0.5];
  const tbTake = E.tripleBarrierLabel(sp, 1, 1, { sigmaBar: 1.0, ptMult: 1.4, slMult: 1.5, maxHold: 4, cost: 0.2 });
  assert.strictEqual(tbTake.outcome, 'take');
  assert.strictEqual(tbTake.metaTarget, 1);

  // Правостороннее цензурирование на границе обучения maxKnownIdx (никакого подглядывания в тест!)
  const spSplit = [0, -2.2, -2.1, -2.0, 0.5, 0.8];
  const tbPurged = E.tripleBarrierLabel(spSplit, 1, 1, { sigmaBar: 1.0, ptMult: 1.4, slMult: 1.5, maxHold: 4, maxKnownIdx: 3 });
  assert.strictEqual(tbPurged.truncatedBySplit, true);
  assert.strictEqual(tbPurged.outcome, 'purged_right');

  // Кривая Каплана — Мейера P(T_conv ≤ H) монотонно не убывает по H
  const eps = [
    { holdBars: 4, converged: true }, { holdBars: 6, converged: true }, { holdBars: 9, converged: true },
    { holdBars: 14, converged: true }, { holdBars: 18, converged: false }, { holdBars: 12, converged: true }
  ];
  const km = E.kaplanMeierSurvival(eps, { maxH: 30, daysToExpiry: 5, minProbGate: 0.50 });
  assert(km.p5 <= km.p10 && km.p10 <= km.p20 && km.p20 <= km.p40);
  assert(!km.passesExpiryGate);

  // Конформное предсказание и downweighting за широкую неопределённость (§7.6)
  const cTight = E.conformalInterval([0.81, 0.84, 0.82, 0.85, 0.80, 0.83, 0.84, 0.82, 0.81], [0.82, 0.83, 0.81, 0.84, 0.82, 0.82, 0.83, 0.83, 0.82], 0.83, { alpha: 0.10 });
  const cWide  = E.conformalInterval([0.60, 0.96, 0.55, 0.92, 0.58, 0.95, 0.61, 0.94, 0.57], [0.85, 0.82, 0.84, 0.80, 0.85, 0.81, 0.84, 0.82, 0.83], 0.85, { alpha: 0.10 });
  assert(cTight.width < cWide.width && cTight.effectiveScore > cWide.effectiveScore);

  // 5 предохранителей research-only RL (§4.9)
  const rlBlocked = E.evalRlSafeguards({ beatsBenchmark: true, walkForwardClean: true, realisticCosts: false, leverageCapped: true, killSwitchArmed: true });
  const rlSandbox = E.evalRlSafeguards({ beatsBenchmark: true, walkForwardClean: true, realisticCosts: true, leverageCapped: true, killSwitchArmed: true });
  assert(!rlBlocked.allowedInSandbox && rlSandbox.allowedInSandbox && rlSandbox.neverProdEngine);
}

// 49. Сравнение 4 подходов (базовый Z, чёрный ящик, бесконтрольный RL, Meta+Survival) на 4 сценариях × 11 историях
{
  const seeds = [1, 2, 3, 4, 5, 6, 7, 11, 13, 21, 42];
  const agg = {};
  E.ML_SCENARIOS.forEach((sc) => {
    let tBz = 0, tBb = 0, tRl = 0, tMs = 0, ddBz = 0, ddMs = 0;
    seeds.forEach((sd) => {
      const md = E.genMlScenario(sd, sc);
      const r = E.backtestMlApproaches(md);
      tBz += r.approaches.base_z.total;
      tBb += r.approaches.blackbox_ml.total;
      tRl += r.approaches.naive_rl.total;
      tMs += r.approaches.meta_survival.total;
      ddBz += r.approaches.base_z.maxDD / seeds.length;
      ddMs += r.approaches.meta_survival.maxDD / seeds.length;
    });
    agg[sc.id] = { tBz, tBb, tRl, tMs, ddBz, ddMs };
    console.log('ML-оверлеи, «' + sc.name + '»: база Z ' + tBz.toFixed(0) + ', чёрный ящик ' + tBb.toFixed(0) + ', наивный RL ' + tRl.toFixed(0) + ', Meta+Survival ' + tMs.toFixed(0));
  });
  assert(agg.noisy_traps.tMs > agg.noisy_traps.tBz + 40 && agg.noisy_traps.ddMs < agg.noisy_traps.ddBz * 0.65 && agg.noisy_traps.tBb < -200);
  assert(agg.expiry_crunch.tMs > 40 && agg.expiry_crunch.tBz < 0 && agg.expiry_crunch.tRl < -150);
  assert(agg.pure_noise_overfit.tMs > agg.pure_noise_overfit.tBb + 150 && agg.pure_noise_overfit.tMs > agg.pure_noise_overfit.tRl + 150);
  assert(agg.clean_reversion.tMs > 150 && agg.clean_reversion.tBb < 0);
}

// 50. Метрики риска/доходности (§5.8), 5 жёстких гейтов, композитный скор (§7.1–7.5) и pre-trade checklist (§8.5)
{
  const steady = [], cliff = [];
  for (let i = 0; i < 252; i++) {
    steady.push(i % 2 === 0 ? 0.22 : -0.06);
    cliff.push((i === 90 || i === 195) ? -4.8 : 0.12);
  }
  const mSteady = E.riskAdjustedMetrics(steady, 16);
  const mCliff = E.riskAdjustedMetrics(cliff, 16);
  assert(mSteady.srExcess < mSteady.srRaw);
  assert(mCliff.skew < -1.5 && mCliff.exKurt > 3.0);
  assert(mSteady.sortino > mCliff.sortino && mSteady.calmar > mCliff.calmar);

  const p17 = E.SCREENER_POOL_SAMPLE[0];
  const g17 = E.evalHardGates(p17);
  const cs17 = E.calcCompositeScore(p17.comp, [0.25, 0.25, 0.15, 0.20, 0.15]);
  assert(g17.passed && Math.abs(cs17.score - 0.8265) < 1e-6); // 0.8265 -> 0.83 при округлении до сотых (§7.5)

  const pThin = E.SCREENER_POOL_SAMPLE[4];
  assert(!E.evalHardGates(pThin).passed);

  const chkOk = E.evalPreTradeChecklist({ signalAgeMin: 10, ttlMin: 45, liveSlipRatio: 1.05 });
  const chkExpired = E.evalPreTradeChecklist({ signalAgeMin: 65, ttlMin: 45, liveSlipRatio: 1.05 });
  const chkDrift = E.evalPreTradeChecklist({ signalAgeMin: 10, ttlMin: 45, liveSlipRatio: 1.65 });
  assert(chkOk.canSend && !chkExpired.canSend && !chkDrift.canSend && chkDrift.driftWarn);
}

// 51. L2-реплей книги заявок и налоговая асимметрия контуров (#77)
{
  const l2Small = E.replayL2OrderBook({ lots: 1 });
  const l2Big = E.replayL2OrderBook({ lots: 12 });
  assert(l2Big.realistic.total > l2Big.optimistic.total);
  assert(l2Big.stressed.total > l2Big.realistic.total);
  assert(l2Big.realistic.total > l2Small.realistic.total);

  const tx = E.calcCrossBrokerTax(40000, 200000, 13);
  // В одном контуре 13% от +40 000 = 5 200 ₽ (чистыми +34 800 ₽), а в разных контурах 13% от +240 000 = 31 200 ₽ (чистыми лишь +8 800 ₽!)
  assert.strictEqual(tx.singleContourTax, 5200);
  assert.strictEqual(tx.splitContourTax, 31200);
  assert(tx.splitContourNet < tx.singleContourNet);
}

// 52. Многогоризонтные изменения: сетка, каузальный масштаб, квантили и совместный скан.
{
  const sample = [100, 98, 99, 94, 96];
  const fixedScale = new Array(sample.length).fill(2);
  const obs = E.horizonObservations(sample, fixedScale, [1, 3], { fromT: 3, toT: 3 });
  const h1 = obs.find((x) => x.h === 1), h3 = obs.find((x) => x.h === 3);
  assert.strictEqual(h1.delta, -5); assert.strictEqual(h3.delta, -6);
  close(h1.y, -2.5); close(h3.y, -3);
  assert.strictEqual(E.empiricalQuantile([1, 2, 3, 4], 0.5), 2.5);
  close(E.empiricalQuantile([1, 2, 3, 4], 0.1), 1.3);
  close(E.empiricalRank([1, 2, 3], 1), 0.25);
  close(E.empiricalRank([1, 2, 3], 3), 0.75);
  close(E.empiricalRank([1, 1, 1], 1), 0.5);
  close(E.calibrateScanThreshold([0.1, 0.2, 0.3, 0.4], 0.25), 0.175);
  assert.strictEqual(E.calibrateScanThreshold([0.1], 0.10, 2), null);
  assert.strictEqual(E.horizonEnvelope(obs, [1, 3], 0.1, 0.9)[0].count, 1);
}

// 53. Оценка масштаба и скан не используют будущие значения.
{
  const d = E.genHorizonScenario(7, 'shock', { n: 320, shockAt: 220 });
  assert.deepStrictEqual(d.spread, E.genHorizonScenario(7, 'shock', { n: 320, shockAt: 220 }).spread);
  assert.strictEqual(E.HORIZON_GRID.join(','), '1,2,4,8,16,32');
  const roll = E.genHorizonScenario(7, 'roll', { n: 320, breakAt: 160 });
  assert(Math.abs(roll.spread[160] - roll.spread[159]) > 5);
  assert.strictEqual(roll.rollAt, 160);
  assert(Math.abs(roll.spread[161] - roll.spread[160]) < 5, 'series step is a splice artifact, not a persistent underlying move');
  const rollScales = E.causalMoveScale(roll.spread, 20, 'mad', { blockedSteps: [roll.rollAt] });
  for (let t = roll.rollAt; t < roll.rollAt + 20; t++) assert.strictEqual(rollScales[t], null);
  assert(Number.isFinite(rollScales[roll.rollAt + 20]), 'scale becomes available after the roll step leaves its lookback');
  const fixedRollScale = new Array(roll.spread.length).fill(1);
  const cleanRollRows = E.horizonObservations(roll.spread, fixedRollScale, [1, 2], {
    fromT: roll.rollAt, toT: roll.rollAt + 2, blockedSteps: [roll.rollAt]
  });
  assert(!cleanRollRows.some((x) => x.h === 1 && x.t === roll.rollAt), 'one-bar window crossing roll is rejected');
  assert(!cleanRollRows.some((x) => x.h === 2 && x.t === roll.rollAt + 1), 'multi-bar window crossing roll is rejected');
  assert(cleanRollRows.some((x) => x.h === 1 && x.t === roll.rollAt + 1), 'window beginning on the new series is not itself a crossing');
  const rollRef = { byH: { 1: [-2, -1, 0, 1, 2], 2: [-2, -1, 0, 1, 2] } };
  const blockedScan = E.horizonScanAt(roll.spread, fixedRollScale, [1, 2], roll.rollAt, rollRef, { blockedSteps: [roll.rollAt] });
  assert.strictEqual(blockedScan.rows.length, 0, 'scan refuses the known splice bar');
  const scales = E.causalMoveScale(d.spread, 20, 'mad');
  assert(scales.slice(0, 8).every((x) => x === null));
  assert(Number.isFinite(scales[20]) && scales[20] > 0);
  const t0 = 180, changedFuture = d.spread.slice();
  for (let i = t0 + 1; i < changedFuture.length; i++) changedFuture[i] += 25;
  const scales2 = E.causalMoveScale(changedFuture, 20, 'mad');
  for (let t = 0; t <= t0; t++) assert.strictEqual(scales[t], scales2[t]);
  const train = E.horizonObservations(d.spread, scales, E.HORIZON_GRID, { toT: 130 });
  const ref = E.fitHorizonReference(train, E.HORIZON_GRID);
  const train2 = E.horizonObservations(changedFuture, scales2, E.HORIZON_GRID, { toT: 130 });
  const ref2 = E.fitHorizonReference(train2, E.HORIZON_GRID);
  assert.deepStrictEqual(ref2.byH, ref.byH, 'future after training cutoff must not change horizon references');
  const scan = E.horizonScanAt(d.spread, scales, E.HORIZON_GRID, t0, ref);
  const scan2 = E.horizonScanAt(changedFuture, scales2, E.HORIZON_GRID, t0, ref2);
  close(scan.lowerScore, scan2.lowerScore); close(scan.upperScore, scan2.upperScore);
  assert(scan.rows.length > 0 && scan.lowerScore > 0 && scan.lowerScore < 1);

  const changedAfterCal = d.spread.slice();
  for (let i = 241; i < changedAfterCal.length; i++) changedAfterCal[i] -= 40;
  const scales3 = E.causalMoveScale(changedAfterCal, 20, 'mad');
  const joint = (x) => x.rows.length ? Math.min(x.lowerScore, x.upperScore) : null;
  const cal1 = [], cal2 = [];
  for (let t = 183; t <= 240; t++) {
    cal1.push(joint(E.horizonScanAt(d.spread, scales, E.HORIZON_GRID, t, ref)));
    cal2.push(joint(E.horizonScanAt(changedAfterCal, scales3, E.HORIZON_GRID, t, ref2)));
  }
  const cut1 = E.calibrateScanThreshold(cal1, 0.10, 20), cut2 = E.calibrateScanThreshold(cal2, 0.10, 20);
  assert(Number.isFinite(cut1)); close(cut1, cut2);
}

// 55. Недостаток истории и нулевой масштаб должны отказывать в оценке, а не выдавать крайний ранг.
{
  const flat = new Array(64).fill(7);
  const flatScale = E.causalMoveScale(flat, 20, 'mad');
  assert(flatScale.every((x) => x === null));
  const noRows = E.horizonObservations(flat, flatScale, E.HORIZON_GRID);
  assert.strictEqual(noRows.length, 0);
  const noReference = E.fitHorizonReference(noRows, E.HORIZON_GRID);
  const noScan = E.horizonScanAt(flat, flatScale, E.HORIZON_GRID, 40, noReference);
  assert.strictEqual(noScan.rows.length, 0);
  assert.strictEqual(noScan.lowerScore, null);
  assert.strictEqual(E.calibrateScanThreshold([], 0.10, 20), null);
  assert.strictEqual(E.empiricalRank([], 0), null);
}

// 54. Учебная симуляция исполняет не раньше следующего бара и учитывает издержки.
{
  const s = [0, -3, -2, 0, 1];
  const signals = new Array(s.length).fill(null);
  signals[1] = { direction: 1, h: 1, startValue: 0, scale: 1 };
  const bt = E.backtestHorizonSignals(s, signals, { delay: 1, cost: 0.5, recovery: 0.5, stopScale: 2, stopFraction: 0.5, maxHold: 4 });
  assert.strictEqual(bt.trades.length, 1);
  assert.deepStrictEqual([bt.trades[0].signalIdx, bt.trades[0].entryIdx, bt.trades[0].exitIdx, bt.trades[0].reason], [1, 2, 3, 'target']);
  close(bt.trades[0].net, 1.5);
  const late = new Array(s.length).fill(null);
  late[1] = { direction: 1, h: 1, startValue: 0, scale: 1 };
  const noFill = E.backtestHorizonSignals([0, -3, 2, 3, 4], late, { delay: 1 });
  assert.strictEqual(noFill.trades.length, 0);
  assert.strictEqual(noFill.skipped, 1);

  const drawdownSignals = new Array(5).fill(null);
  drawdownSignals[0] = { direction: 1, h: 1, startValue: 0, scale: 1 };
  const marked = E.backtestHorizonSignals([0, -2, -4, -1, 0], drawdownSignals, {
    delay: 1, cost: 0.5, recovery: 0.5, stopScale: 100, stopFraction: 100, maxHold: 4
  });
  assert.strictEqual(marked.trades[0].exitIdx, 4);
  close(marked.equity[2], -2.5);
  close(marked.metrics.maxDD, 2.5); // учитывает просадку открытой позиции, а не только выходы
}

// Сглаживание: закрытия 9, 10 и 11 уточняют одну и ту же прошлую точку.
{
  const x = [10, 11, 12, 13, 14, 15, 12, 8, 4, 5, 9, 13, 12, 13];
  const sn = (cut) => E.smoothingSnapshot(x, cut, 2);
  assert.strictEqual(sn(8).trailing[8], 10.6);
  assert.strictEqual(sn(8).provisional[8], 8);
  assert.strictEqual(sn(9).provisional[8], 7.25);
  assert.strictEqual(sn(9).centered[8], null);
  assert.strictEqual(sn(10).centered[8], 7.6);
  assert.strictEqual(sn(10).provisional[8], null);
  assert.strictEqual(sn(13).centered[8], 7.6);
  assert.strictEqual(sn(13).centered[12], null);
  assert.strictEqual(sn(13).centered[0], null);
  const all = sn(x.length - 1);
  for (let t = 0; t < x.length; t++) {
    const snap = sn(t);
    assert.strictEqual(snap.observed.length, t + 1);
    assert.deepStrictEqual(snap, E.smoothingSnapshot(x.slice(0, t + 1), t, 2));
    assert.deepStrictEqual(snap.trailing, all.trailing.slice(0, t + 1));
    if (t >= 4) assert.strictEqual(snap.centered[t - 2], snap.trailing[t]);
  }
  assert.deepStrictEqual(E.confirmedLows(x.slice(0, 10), 2), []);
  const expected = [{ at: 8, confirmedAt: 10 }];
  assert.deepStrictEqual(E.confirmedLows(x.slice(0, 11), 2), expected);
  assert.deepStrictEqual(E.confirmedLows(x, 2), expected);
  assert.deepStrictEqual(E.confirmedLows([3, 1, 1, 2], 1), []);

  const fit = E.quadraticFive([1, 0, 1, 4, 9]); // y = x², x = −1…3
  close(fit.center, 1);
  close(fit.right, 9);
  close(fit.slope, 6);
  close(fit.curvature, 2);
  const pulse = E.quadraticFive([0, 0, 1, 0, 0]);
  close(pulse.center, 17 / 35);
  close(pulse.right, -3 / 35);
}

// ---------- Движение и время (#80): эпизоды, скорость, hazard, конкурирующие риски, таймфрейм ----------
{
  // 1. Скорость и ускорение по сглаженным половинам: ручной пример на шести числах, k = 2.
  //    m₁ = (0+1)/2 = 0,5; m₂ = (2+4)/2 = 3; m₃ = (7+11)/2 = 9 → скорость (9−3)/2 = 3, ускорение ((9−3)−(3−0,5))/4 = 0,875.
  const sp = E.smoothThreeHalves([0, 1, 2, 4, 7, 11], 2);
  close(sp.speed[5], 3); close(sp.accel[5], 0.875);
  assert.strictEqual(sp.accel[4], null);
  close(E.smoothHalves([0, 1, 2, 4], 2)[3], (3 - 0.5) / 2);

  // 2. ER: прямая линия = 1, «пила» = 0; на сериях genHorizonScenario ER разделяет возврат, блуждание и снос.
  close(E.efficiencyRatio([0, 1, 2, 3, 4, 5], 5).er[5], 1);
  close(E.efficiencyRatio([0, 1, 0, 1, 0, 1, 0], 6).er[6], 0);
  const meanEr = (sc) => {
    let acc = 0;
    for (let seed = 1; seed <= 5; seed++) {
      const d = E.genHorizonScenario(seed, sc, { n: 480 });
      const er = E.efficiencyRatio(d.spread, 10).er.slice(sc === 'break' ? d.breakAt + 10 : 20).filter((x) => x !== null);
      acc += er.reduce((a, b) => a + b, 0) / er.length;
    }
    return acc / 5;
  };
  const erShock = meanEr('shock'), erWalk = meanEr('walk'), erBreak = meanEr('break');
  assert.ok(erShock < erWalk && erWalk < erBreak, `ER должен расти: толчок ${erShock} < блуждание ${erWalk} < снос ${erBreak}`);

  // 3. Каузальность: изменение будущих баров не меняет признаки и уже завершённые эпизоды до t0.
  const md = E.genMoveScenario(3, 'mixed', { n: 500 });
  const t0 = 300;
  const fut = md.spread.slice(); for (let i = t0 + 1; i < fut.length; i++) fut[i] += 25 * Math.sin(i);
  const fa = E.moveFeatures(md.spread), fb = E.moveFeatures(fut);
  ['speedN', 'accelN', 'er', 'volRatio', 'absZ', 'towardSpeed', 'fade'].forEach((k) => { for (let t = 0; t <= t0; t++) assert.strictEqual(fa[k][t], fb[k][t], k + '@' + t); });
  const ea = E.eventEpisodes(md.spread, { k: 2, exitZ: 0.5, maxHold: 40 }).filter((e) => e.knownAt !== null && e.knownAt <= t0);
  const eb = E.eventEpisodes(fut, { k: 2, exitZ: 0.5, maxHold: 40 }).filter((e) => e.knownAt !== null && e.knownAt <= t0);
  assert.deepStrictEqual(ea.map((e) => [e.start, e.end, e.cause]), eb.map((e) => [e.start, e.end, e.cause]));
  // zigzag: конец ноги известен только после отката на ε
  E.eventEpisodes(md.spread, { mode: 'zigzag', eps: 2 }).filter((e) => e.ended).forEach((e) => assert.ok(e.confirmAt > e.extremeAt));

  // 4. Каплан — Мейер воспроизводит ручной пример: длительности 2, 3, 3+, 5, 6+ (плюс — цензура).
  //    S(2) = 4/5 = 0,8; S(3) = 0,8·(1 − 1/4) = 0,6; S(5) = 0,6·(1 − 1/2) = 0,3; S(6) = 0,3.
  const km = E.kmCurve([2, 3, 3, 5, 6], [1, 1, 0, 1, 0], 6);
  close(km.surv[1], 0.8); close(km.surv[2], 0.6); close(km.surv[4], 0.3); close(km.surv[5], 0.3);
  close(km.hazard[2], 0.25); assert.strictEqual(km.median, 5);

  // 5. Person-period: признаки на баре t, исход — на t+1; граница выборки не пропускает будущий исход.
  const eps = E.eventEpisodes(md.spread, { k: 2, exitZ: 0.5, stopZ: 4, maxHold: 40 });
  const rows = E.personPeriodRows(eps, fa, { until: 250 });
  rows.forEach((r) => {
    const ep = eps[r.ep];
    assert.ok(r.t >= ep.start && r.t < ep.end && r.t + 1 <= 250);
    assert.strictEqual(r.y, ep.ended && ep.end === r.t + 1 ? 1 : 0);
  });
  assert.ok(rows.some((r) => r.y === 1));

  // 6. Hazard-кривая: вероятности в [0, 1], накопленная монотонна, Σ pmf + S(N) = 1.
  const model = E.fitHazard(rows);
  const hc = E.hazardCurve(model, E.hazardFeatureAt(fa, eps[0].start, 0), 15);
  let prev = 0;
  hc.cum.forEach((c, j) => { assert.ok(c >= prev - 1e-12 && c <= 1 + 1e-12); prev = c; assert.ok(hc.hazard[j] > 0 && hc.hazard[j] < 1); });
  close(hc.pmf.reduce((a, b) => a + b, 0) + hc.surv[14], 1, 1e-12);

  // 7. Конкурирующие риски: Aalen–Johansen + S = 1 на каждом шаге; наивное сложение двух KM превышает 100%.
  const cr = [];
  for (let j = 1; j <= 5; j++) { cr.push({ duration: j, cause: 'take' }); cr.push({ duration: j, cause: 'stop' }); }
  cr.push({ duration: 6, cause: 'time' }, { duration: 4, cause: null });
  const cif = E.competingRisksCif(cr, { maxH: 8 });
  cif.h.forEach((_, i) => close(cif.cifSum[i] + cif.surv[i], 1, 1e-12));
  assert.ok(cif.naiveSum[7] > 1.2, 'наивная сумма ' + cif.naiveSum[7]);
  assert.ok(cif.cifSum[7] <= 1 + 1e-12);

  // 8. Условная KM: чем старше возраст, тем меньше эпизодов в выборке.
  const strata = E.conditionalKmByFeatures(eps, { key: 'age', maxH: 20 });
  assert.ok(strata[0].n >= strata[1].n && strata[1].n >= strata[2].n);

  // 9. Издержки по таймфрейму: доля издержек в ходе сделки растёт ≈ в √(число шагов) раз (день → час: √10).
  const day = E.costScaleByTimeframe({ minutesPerBar: 600 }), hour = E.costScaleByTimeframe({ minutesPerBar: 60 });
  close(hour.costShare / day.costShare, Math.sqrt(10), 1e-9);
  close(hour.trades / day.trades, 10, 1e-9);

  // 10. Минутные бары: детерминизм, бары не пересекают сессию, объём сохраняется при склейке.
  const mb = E.simulateMinuteBars(5, { regime: 'flow', minutesPerBar: 15 });
  assert.deepStrictEqual(mb.bars.close, E.simulateMinuteBars(5, { regime: 'flow', minutesPerBar: 15 }).bars.close);
  mb.bars.startIdx.forEach((st, i) => assert.strictEqual(Math.floor(st / mb.sessionMinutes), Math.floor(mb.bars.endIdx[i] / mb.sessionMinutes)));
  assert.strictEqual(mb.bars.volume.reduce((a, b) => a + b, 0), mb.minute.volume.reduce((a, b) => a + b, 0));

  // 11. Эксперимент 4 подхода: детерминизм, вход строго после сигнала и после обучения, итог = сумма сделок.
  const ex = E.backtestMoveApproaches(E.genMoveScenario(2, 'fade'));
  const ex2 = E.backtestMoveApproaches(E.genMoveScenario(2, 'fade'));
  E.MOVE_APPROACHES.forEach((a) => {
    const r = ex.approaches[a.id];
    assert.ok(r, a.id);
    close(r.metrics.total, ex2.approaches[a.id].metrics.total);
    r.trades.forEach((tr) => { assert.strictEqual(tr.entryIdx, tr.signalIdx + 1); assert.ok(tr.signalIdx >= ex.trainEnd); });
    close(r.equity[r.equity.length - 1], r.metrics.total, 1e-9);
    assert.ok(r.metrics.stressTotal <= r.metrics.total + 1e-9);
  });
}

// #85: точечные доработки — общий predictMetaProb, режим hazard по признакам в kaplanMeierSurvival, скользящий ERT(t)
{
  // predictMetaProb работает с любым числом признаков; старая модель на 4 признаках не меняется
  const m4 = { bias: 1.15, weights: [-1.05, -1.15, -1.20, -1.10] };
  const r4 = E.predictMetaProb(m4, [0.2, 0.15, 0.2, 0.1]);
  assert.strictEqual(r4.contrib.length, 4);
  assert.ok(Math.abs(r4.logit - 0.4175) < 1e-9);
  const r6 = E.predictMetaProb({ bias: 1.15, weights: [-1.05, -1.15, -1.20, -1.10, -0.95, 0.35] }, [0.2, 0.15, 0.2, 0.1, 0.1, 0.3]);
  assert.strictEqual(r6.contrib.length, 6);
  assert.ok(Math.abs(r6.logit - (0.4175 - 0.095 + 0.105)) < 1e-9);

  // старый режим kaplanMeierSurvival не изменился; новый режим совпадает с hazardCurve
  const eps = [{ holdBars: 2, converged: true }, { holdBars: 3, converged: true }, { holdBars: 4, converged: false }, { holdBars: 5, converged: true }];
  const kmOld = E.kaplanMeierSurvival(eps, { maxH: 6 });
  assert.strictEqual(kmOld.mode, 'mult');
  assert.ok(Math.abs(kmOld.convProb[1] - 0.25) < 1e-12); // 1 − 3/4
  assert.ok(Math.abs(kmOld.convProb[2] - 0.5) < 1e-12);  // 1 − 3/4 · 2/3
  const r = E.genMoveScenario(3, 'flow', { n: 1600 });
  const fe = E.moveFeatures(r.spread, {});
  const hz = E.discreteHazard(E.eventEpisodes(r.spread, { k: 2, exitZ: 0.5, maxHold: 40 }), fe, { keys: ['age', 'er', 'volRatio'] });
  const x0 = { age: 2, er: 0.6, volRatio: 1.2 };
  const kmF = E.kaplanMeierSurvival([], { maxH: 20, hazardModel: hz.model, x0, daysToExpiry: 10 });
  const hc = E.hazardCurve(hz.model, x0, 20);
  assert.strictEqual(kmF.mode, 'features');
  for (let h = 0; h < 20; h++) {
    assert.ok(Math.abs(kmF.convProb[h] - hc.cum[h]) < 1e-12);
    if (h) assert.ok(kmF.convProb[h] >= kmF.convProb[h - 1] - 1e-12);
  }
  assert.ok(Math.abs(kmF.probBeforeExpiry - hc.cum[9]) < 1e-12);

  // ERT(t): ручной пример и причинность
  const ser = [0, 1, -1, 1, -1, 1, -1, 1, -1, 1, 5, 5, 5];
  const er = E.rollingERT(ser, 10);
  assert.strictEqual(er[8], null);
  assert.strictEqual(er[9], E.calcERT(ser.slice(0, 10), { sigmaMin: 0 }).ert);
  const tail = ser.slice(0, 11).concat([-50, 50]);
  const er2 = E.rollingERT(tail, 10);
  for (let t = 0; t <= 10; t++) assert.strictEqual(er2[t], er[t]); // будущее не меняет прошлые значения
}

// Исправления раздела 8.1 (#96): ERT, просадка, оборот, конформный ранг, KPSS, CSCV/CPCV
{
  const V = require('../js/engine-eval.js');
  // касание и плато не считаются сменой стороны; при одной смене время не оценено
  const e1 = E.calcERT([1, 0, 1, -1, -2], { sigmaMin: 0 });
  assert.strictEqual(e1.median, 0);
  assert.strictEqual(e1.crossings, 1);
  assert.strictEqual(e1.ert, null);

  const bench = V.benchmarkReport({ equity: [0, 8, 0], pos: [0, 1, 0], metrics: { count: 1, avgBars: 1 } }, null, { rf: 0, capPts: 80 });
  assert.ok(Math.abs(bench.maxDDpct - 10) < 1e-9);
  assert.ok(Math.abs(bench.maxDDPeakPct - (8 / 88) * 100) < 1e-9);

  // спред около нуля, а денежный оборот двух ног велик
  const turn = V.turnoverReport({ rows: [{ entryS: 0, exitS: 0, gross: 5, cost: 2, net: 3 }] });
  assert.strictEqual(turn.turnover, 4000);
  assert.strictEqual(turn.stress.find((x) => x.m === 2).net, 5 - 2 * 2);
  assert.ok(!V.PASSPORT_CRITERIA.some((c) => c.id === 'breakeven'));

  const calib = new Array(12).fill(0).map((_, i) => 0.5 + i * 0.001);
  const c95 = E.conformalInterval(calib, new Array(12).fill(0.5), 0.8, { alpha: 0.05 });
  assert.strictEqual(c95.rank, 13);
  assert.ok(c95.trivial && c95.lo === 0 && c95.hi === 1);
  assert.strictEqual(E.conformalRank(19, 0.10), 18);
  assert.strictEqual(E.conformalRank(9, 0.10), 9);

  assert.strictEqual(E.kpssTest([1, 2, 3]).pass, null);
  assert.strictEqual(E.stationarityMatrix([1, 2, 1, 2, 1]).verdict, 'not_evaluated');
  const noise = Array.from({ length: 80 }, (_, i) => Math.sin(i * 1.7));
  assert.ok(E.stationarityMatrix(noise, { fitted: true }).adfCrit < E.stationarityMatrix(noise).adfCrit);

  assert.deepStrictEqual(E.cpcvPaths(6, 3), { splits: 20, paths: 10 });
}

// Раздел 9 (#100): контрольные примеры. Каждое число стоит в ядре, в тесте и в тексте; docs/control-examples.md — сводка.
{
  const fs = require('fs');
  const V = require('../js/engine-eval.js');
  const src = (f) => fs.readFileSync(require('path').join(__dirname, '..', f), 'utf8');

  // 1. Сквозная сделка: +80 − 180 = −100 ₽; с затратами 20 ₽ — −120 ₽.
  const trade = E.legsPnl([{ qty: 1, entry: 1062, exit: 1070, mult: 10 }, { qty: -1, entry: 1000, exit: 1018, mult: 10 }], 20);
  assert.deepStrictEqual(trade.rows.map((r) => r.rub), [80, -180]);
  assert.deepStrictEqual(trade.rows.map((r) => r.points), [8, -18]);
  assert.strictEqual(trade.gross, -100);
  assert.strictEqual(trade.net, -120);
  // то же через спред S = P1 − P2: 62 → 52, лонг спреда, −10 пунктов (множитель 10 ₽ за пункт)
  close(52 - 62, trade.gross / 10);

  // 2. Две ноги: A +10, B (шорт) −7 → +3 до затрат.
  const two = E.legsPnl([{ qty: 1, entry: 100, exit: 110 }, { qty: -1, entry: 50, exit: 57 }], 0);
  assert.deepStrictEqual(two.rows.map((r) => r.rub), [10, -7]);
  assert.strictEqual(two.gross, 3);

  // 3. Ожидание: 0,9·1 − 0,1·8 = +0,1; безубыточный минус в 9 раз больше плюса.
  const ex = E.tradeExpectancy(0.9, 1, 8);
  close(ex.expectancy, 0.1, 1e-12);
  close(ex.breakEvenLossMultiple, 9, 1e-12);
  close(E.tradeExpectancy(0.9, 1, 9).expectancy, 0, 1e-12);
  assert.ok(E.tradeExpectancy(0.9, 1, 10).expectancy < 0);

  // 4. Просадка: [0, 8, 0], капитал 80 → 10 п. п. начального капитала или 8/88 ≈ 9,09 % от пика (не 12,5 %).
  const dd = E.drawdownBoth([0, 8, 0], 80);
  close(dd.pointsPct, 10, 1e-12);
  close(dd.fromPeakPct, (8 / 88) * 100, 1e-12);
  assert.ok(Math.abs(dd.fromPeakPct - 9.09) < 0.005 && Math.abs(dd.fromPeakPct - 12.5) > 3);
  const benchDD = V.benchmarkReport({ equity: [0, 8, 0], pos: [0, 1, 0], metrics: { count: 1, avgBars: 1 } }, null, { rf: 0, capPts: 80 });
  close(benchDD.maxDDpct, dd.pointsPct, 1e-9); close(benchDD.maxDDPeakPct, dd.fromPeakPct, 1e-9); // ядро и паспорт считают одинаково

  // 5. ERT: [1, 0, 1, −1, −2] → одна смена стороны относительно медианы 0; при одной смене время не оценено.
  const ert = E.calcERT([1, 0, 1, -1, -2], { sigmaMin: 0 });
  assert.strictEqual(ert.median, 0); assert.strictEqual(ert.crossings, 1); assert.strictEqual(ert.ert, null);

  // 6. Δz: от −2,90σ до −2,30σ → 0,60σ.
  close(E.deltaZ(-2.90, -2.30), 0.60, 1e-12);
  close(E.deltaZ(-2.30, -2.90), 0.60, 1e-12);

  // 7. Логарифм: ln(106/100) ≈ 0,0583, а не 6 %.
  close(E.logReturn(106, 100), 0.0583, 5e-5);
  assert.ok(Math.abs(E.logReturn(106, 100) - 0.06) > 1e-3);
  close(E.logReturn(106, 100), Math.log(106) - Math.log(100), 1e-15);

  // 8. β = 0,37: 1 : 1 означает 1/0,37 ≈ 2,7 нужного количества B.
  close(E.hedgeOverRatio(0.37), 2.7027, 1e-4);
  assert.strictEqual(E.hedgeOverRatio(0.37).toFixed(1), '2.7');
  close(E.hedgeOverRatio(0.37, 0.37), 1, 1e-12);

  // 9. Конформный интервал: 12 калибровочных точек, уровень 95 % → ранг ⌈13·0,95⌉ = 13 > 12, нетривиального интервала нет.
  assert.strictEqual(E.conformalRank(12, 0.05), 13);
  const cal12 = Array.from({ length: 12 }, (_, i) => 0.5 + i * 0.001);
  const ci = E.conformalInterval(cal12, new Array(12).fill(0.5), 0.8, { alpha: 0.05 });
  assert.ok(ci.rank === 13 && ci.rank > 12 && ci.trivial && ci.qHat === null && ci.lo === 0 && ci.hi === 1);
  assert.ok(!E.conformalInterval(Array.from({ length: 19 }, (_, i) => 0.5 + i * 0.001), new Array(19).fill(0.5), 0.8, { alpha: 0.05 }).trivial); // при 19 точках ранг 19 ≤ 19

  // 10. CSCV/CPCV: N = 6, k = 3 → 20 разбиений и 10 путей.
  assert.deepStrictEqual(E.cpcvPaths(6, 3), { splits: 20, paths: 10 });
  assert.strictEqual(E.CPCV_SPLITS_6_3.length, 20);

  // 11. Максимум z в окне: √(N − 1) = 5,39 при N = 30 (проверка и формулой, и прогоном rolling на одном выбросе).
  close(E.maxZInWindow(30), 5.3852, 1e-4);
  assert.strictEqual(E.maxZInWindow(30).toFixed(2), '5.39');
  const spike = new Array(60).fill(0); spike[45] = 7;
  const rz = E.rolling(spike, 30);
  close(rz.z[45], E.maxZInWindow(30), 1e-9);
  const spike2 = spike.slice(); spike2[45] = -1234.5; // масштаб выброса не меняет потолок
  close(E.rolling(spike2, 30).z[45], -E.maxZInWindow(30), 1e-9);

  // 12. Келли: рост ∝ f − f²/2; 1× — максимум, 0,5× → 75 %, 2× → 0; при краю на 30 % ниже оценки ≈ 80 %.
  close(E.kellyGrowth(1), 0.5, 1e-12);
  close(E.kellyRetention(0.5), 0.75, 1e-12);
  close(E.kellyGrowth(2), 0, 1e-12);
  for (const m of [0.25, 0.75, 1.1, 1.5]) assert.ok(E.kellyGrowth(m) < E.kellyGrowth(1));
  close(E.kellyRetentionOverestimate(0.30), 0.8163, 1e-4);
  assert.ok(E.kellyRetentionOverestimate(0.30) > 0.80 && E.kellyRetentionOverestimate(0.30) < 0.82);
  close(E.kellyCurve({ srEst: 1.25, volAnn: 0.25, edgeHaircut: 0.72, tailKurt: 3, kClones: 1, rho: 0 }).paperRetentionHalf, E.kellyRetention(0.5), 1e-6); // график = ядро

  // 13. Удвоение издержек: итог G − 2C, а не пересчёт по доле в обороте.
  assert.strictEqual(E.stressNet(5, 2, 2), 1);
  assert.strictEqual(E.stressNet(5, 2, 1), 3);
  const turnover = V.turnoverReport({ rows: [{ entryS: 0, exitS: 0, gross: 5, cost: 2, net: 3 }] });
  assert.strictEqual(turnover.stress.find((x) => x.m === 2).net, E.stressNet(5, 2, 2));
  const gStress = E.costStressTest(E.generate({ seed: 4 }).spread.slice(0, 360), 35, 1.85, 0.30, 0.45);
  close(gStress.stress2x.net, gStress.base.net - 0.45 * gStress.base.trades, 1e-6); // 2× cost: ровно G − 2C

  // 14. Корзина: A = 2X + uA, B = X + uB, C = 3X + uC → стационарны A − 2B и 3B − C, но не A − B.
  const load = [2, 1, 3];
  assert.ok(E.isFactorNeutral([1, -2, 0], load));
  assert.ok(E.isFactorNeutral([0, 3, -1], load));
  assert.ok(!E.isFactorNeutral([1, -1, 0], load));
  assert.strictEqual(E.commonFactorExposure([1, -1, 0], load), 1);
  {
    const rnd = E.mulberry32(42), gauss = () => { let a = 0; for (let i = 0; i < 12; i++) a += rnd(); return a - 6; };
    const n = 4000, X = [0], uA = [0], uB = [0], uC = [0];
    for (let t = 1; t < n; t++) {
      X.push(X[t - 1] + gauss());
      uA.push(0.5 * uA[t - 1] + 0.5 * gauss()); uB.push(0.5 * uB[t - 1] + 0.5 * gauss()); uC.push(0.5 * uC[t - 1] + 0.5 * gauss());
    }
    const A = X.map((x, t) => 2 * x + uA[t]), B = X.map((x, t) => x + uB[t]), C = X.map((x, t) => 3 * x + uC[t]);
    const tau = (f) => E.dfTest(A.map((_, t) => f(A[t], B[t], C[t]))).tau;
    assert.ok(tau((a, b) => a - 2 * b) < -3.34, 'A − 2B стационарна');
    assert.ok(tau((a, b, c) => 3 * b - c) < -3.34, '3B − C стационарна');
    // A − B хранит блуждание X: дисперсия разности на горизонте h растёт ∝ h, у стационарных комбинаций — упирается в потолок.
    // (Односторонний DF здесь не годится: шум u даёт отрицательную MA-часть приращений и завышает отвержение.)
    const vr = (f, h) => {
      const ser = A.map((_, t) => f(A[t], B[t], C[t]));
      const dv = (k) => { let q = 0, c = 0; for (let t = k; t < n; t++) { const d = ser[t] - ser[t - k]; q += d * d; c++; } return q / c; };
      return dv(h) / dv(1);
    };
    assert.ok(vr((a, b) => a - b, 50) > 15, 'A − B: дисперсия растёт с горизонтом');
    assert.ok(vr((a, b) => a - 2 * b, 50) < 3 && vr((a, b, c) => 3 * b - c, 50) < 3, 'стационарные комбинации не растут');
  }

  // Текст совпадает с ядром: те же числа в главах.
  const has = (f, str) => assert.ok(src(f).includes(str), f + ': нет «' + str + '»');
  has('js/screens-intro.js', '<b>−120</b>'); has('js/screens-intro.js', '<b>−100</b>');
  has('js/screens-eval-basics.js', '0,9·1 − 0,1·8 = +0,1'); has('js/screens-eval-basics.js', 'в 9 раз');
  has('js/screens-spreads.js', '<b>0,0583</b> (не 0,06)');
  has('js/screens-book-basics.js', '1 ÷ 0,37 ≈ 2,7'); has('js/screens-book-basics.js', 'f − f²/2');
  has('js/screens-book-basics.js', 'ровно 75%'); has('js/screens-book-basics.js', 'около 80%');
  has('js/screens-ml-practice.js', '⌈13 · 0,95⌉ = 13');
  has('js/screens-valid-basics.js', 'C(6, 3)'); has('js/screens-valid-basics.js', '10 непрерывных путей');
  has('js/screens-basket-basics.js', 'A − 2B'); has('js/screens-basket-basics.js', '3B − C');
  has('js/screens-tactics-basics.js', '−2,90'); has('js/screens-tactics-basics.js', '0,60σ');
  has('js/screens-robust-basics.js', 'Math.sqrt(n - 1)');
  has('js/screens-eval-basics.js', 'G − 2C'); has('js/screens-eval-basics.js', '10 п. п. начального капитала'); has('js/screens-eval-basics.js', '8 ÷ 88 ≈ 9,09%');
  has('js/screens-diag-basics.js', 'между сменами стороны относительно медианы'); has('js/screens-diag-basics.js', 'Если смен меньше двух, значение не оценено');
}

// Формулы для воспроизведения (#101): каждая выписанная в главах формула пересчитана независимо и сверена с ядром.
{
  const fs = require('fs');
  const src = (f) => fs.readFileSync(require('path').join(__dirname, '..', f), 'utf8');
  const has = (f, str) => assert.ok(src(f).includes(str), f + ': нет «' + str + '»');
  const rnd = E.mulberry32(11), gauss = () => { let a = 0; for (let i = 0; i < 12; i++) a += rnd(); return a - 6; };

  // Калман: четыре строки цикла, выписанные матрично, совпадают с kalmanHedge на всей серии (g_a, g_β, ошибка, S_t).
  {
    const n = 40, x = [], y = [];
    for (let t = 0; t < n; t++) { x.push(100 + 3 * Math.sin(t / 4) + gauss()); y.push(5 + 1.2 * x[t] + 0.8 * gauss()); }
    const o = { qAlpha: 0.0001, qBeta: 0.0000035, obsVar: 3.2 };
    const k = E.kalmanHedge(x, y, o);
    let th = [y[0] - x[0], 1], P = [[16, 0], [0, 0.02]];
    for (let t = 0; t < n; t++) {
      P = [[P[0][0] + o.qAlpha, P[0][1]], [P[1][0], P[1][1] + o.qBeta]];            // 1. P_{t|t−1} = P + Q
      const h = [1, x[t]];
      const e = y[t] - th[0] - th[1] * x[t];                                          // 2. ошибка
      const Ph = [P[0][0] * h[0] + P[0][1] * h[1], P[1][0] * h[0] + P[1][1] * h[1]];
      const S = h[0] * Ph[0] + h[1] * Ph[1] + o.obsVar;                               //    S_t = h P hᵀ + r
      const g = [Ph[0] / S, Ph[1] / S];                                               // 3. g_t = P hᵀ / S
      th = [th[0] + g[0] * e, th[1] + g[1] * e];                                      // 4. θ ← θ + g e
      P = [[P[0][0] - g[0] * Ph[0], P[0][1] - g[0] * Ph[1]], [P[1][0] - g[1] * Ph[0], P[1][1] - g[1] * Ph[1]]]; // (I − g h) P
      close(k.innov[t], e, 1e-9); close(k.stdInnov[t], Math.sqrt(S), 1e-9);
      close(k.gainA[t], g[0], 1e-9); close(k.gainB[t], g[1], 1e-9);
      close(k.beta[t], th[1], 1e-9); close(k.alpha[t], th[0], 1e-9);
    }
  }

  // ADF/DF: t_DF = b̂ / SE(b̂) из регрессии Δe на e_{t−1} с константой; φ = 1 + b.
  {
    const e = [0]; for (let t = 1; t < 120; t++) e.push(0.7 * e[t - 1] + gauss());
    const d = E.dfTest(e);
    const xs = e.slice(0, -1), ys = e.slice(1).map((v, i) => v - e[i]), m = xs.length;
    const mx = xs.reduce((a, v) => a + v, 0) / m, my = ys.reduce((a, v) => a + v, 0) / m;
    let sxx = 0, sxy = 0; xs.forEach((v, i) => { sxx += (v - mx) ** 2; sxy += (v - mx) * (ys[i] - my); });
    const b = sxy / sxx, a = my - b * mx;
    let rss = 0; xs.forEach((v, i) => { rss += (ys[i] - a - b * v) ** 2; });
    const se = Math.sqrt(rss / (m - 2) / sxx);
    close(d.b, b, 1e-9); close(d.tau, b / se, 1e-9);
    close(d.halfLife, Math.log(0.5) / Math.log(1 + b), 1e-9);
  }

  // KPSS: η = Σ S_t² / (T² σ²_LR), окно Бартлетта L = ⌊4 (T/100)^¼⌋.
  {
    const z = []; let lvl = 0; for (let t = 0; t < 150; t++) { lvl += 0.05 * gauss(); z.push(lvl + gauss()); }
    const T = z.length, mean = z.reduce((a, v) => a + v, 0) / T, eps = z.map((v) => v - mean);
    let acc = 0, ss = 0; eps.forEach((v) => { acc += v; ss += acc * acc; });
    const L = Math.max(1, Math.floor(4 * Math.pow(T / 100, 0.25)));
    const gam = (l) => eps.reduce((a, v, t) => (t >= l ? a + v * eps[t - l] : a), 0) / T;
    let lrv = gam(0); for (let l = 1; l <= L; l++) lrv += 2 * (1 - l / (L + 1)) * gam(l);
    const kp = E.kpssTest(z);
    assert.strictEqual(kp.bandwidth, L);
    close(kp.stat, ss / (T * T) / lrv, 1e-12);
    assert.strictEqual(E.kpssTest(z.slice(0, 11)).stat, null); // T < 12: «не оценено»
  }

  // Хёрст: наклон ln s(L) к ln L; у блуждания H ≈ 0,5, у шума около 0.
  {
    const w = [0]; for (let t = 1; t < 4000; t++) w.push(w[t - 1] + gauss());
    const lags = [2, 4, 8, 16, 24], lx = lags.map(Math.log);
    const ly = lags.map((L) => { let q = 0, c = 0; for (let i = L; i < w.length; i++) { q += (w[i] - w[i - L]) ** 2; c++; } return Math.log(Math.sqrt(q / c)); });
    const mlx = lx.reduce((a, v) => a + v, 0) / 5, mly = ly.reduce((a, v) => a + v, 0) / 5;
    const slope = lx.reduce((a, v, i) => a + (v - mlx) * (ly[i] - mly), 0) / lx.reduce((a, v) => a + (v - mlx) ** 2, 0);
    close(E.hurstExp(w), slope, 1e-12);
    assert.ok(Math.abs(E.hurstExp(w) - 0.5) < 0.08);
    assert.strictEqual(E.hurstExp([1, 2, 3]), 0.5); // меньше двух лагов: 0,5
  }

  // PSR, SE(SR̂), SR₀(M), DSR: числа из главы «Валидация».
  {
    const p = E.calcPSR(1.5, 252, 0, 3, 0);
    const sr = 1.5 / Math.sqrt(252), se = Math.sqrt((1 + sr * sr / 2) / 251);
    close(se, 0.0633, 5e-5); close(p.z, sr / se, 1e-12); close(p.psr, E.normCdf(sr / se), 1e-12); close(p.psr, 0.93, 5e-3);
    close(p.seAnn, se * Math.sqrt(252), 1e-12);
    const p2 = E.calcPSR(1.2, 400, -0.4, 5.5, 0.5), sr2 = 1.2 / Math.sqrt(252), b2 = 0.5 / Math.sqrt(252);
    close(p2.z, (sr2 - b2) / Math.sqrt((1 - -0.4 * sr2 + ((5.5 - 1) / 4) * sr2 * sr2) / 399), 1e-12); // со скошенностью и эксцессом
    const gE = 0.5772156649015329, sr0 = (M, sd) => sd * ((1 - gE) * E.normInv(1 - 1 / M) + gE * E.normInv(1 - 1 / (M * Math.E)));
    close(sr0(25, 0.55), E.expectedMaxSR(25, 0.55), 1e-12);
    close(E.expectedMaxSR(25, 0.55), 1.10, 0.01); close(E.expectedMaxSR(80, 0.55), 1.35, 0.01);
    assert.strictEqual(E.expectedMaxSR(1, 0.55), 0);
    const d = E.calcDSR(1.5, 252, 0, 3, 25, 0.55);
    close(d.dsr, E.calcPSR(1.5, 252, 0, 3, E.expectedMaxSR(25, 0.55)).psr, 1e-12); // DSR = PSR с планкой SR₀(M)
    close(E.normCdf(1.645), 0.95, 1e-3);
  }

  // Каплан — Мейер: S(h) = Π (1 − d_j/n_j); пример из главы: 10 эпизодов → P(≤ 2) = 0,325; медиана «не оценена».
  {
    const eps = [{ holdBars: 1, converged: true }, { holdBars: 1, converged: false }, { holdBars: 2, converged: true }, { holdBars: 2, converged: true }];
    for (let i = 0; i < 6; i++) eps.push({ holdBars: 30, converged: false });
    const km = E.kaplanMeierSurvival(eps, { maxH: 5 });
    close(km.convProb[0], 1 - 0.9, 1e-12); close(km.convProb[1], 1 - 0.9 * 0.75, 1e-12); close(km.convProb[1], 0.325, 1e-12);
    assert.strictEqual(km.medianBars, null);
    const half = E.kaplanMeierSurvival([{ holdBars: 1, converged: true }, { holdBars: 1, converged: true }, { holdBars: 3, converged: true }], { maxH: 5 });
    assert.strictEqual(half.medianBars, 1);
  }

  // Копулы: ∂C/∂v — независимая запись формул, параметры из τ_K и хвосты.
  {
    const tau = 0.5, rho = Math.sin(Math.PI * tau / 2);
    close(E.copulaParamFromTau('clayton', tau), 2, 1e-12); close(E.copulaParamFromTau('gumbel', tau), 2, 1e-12);
    close(E.copulaParamFromTau('gaussian', tau), rho, 1e-12); close(E.copulaParamFromTau('student', tau), rho, 1e-12);
    close(E.copulaParamFromTau('clayton', 0.99), E.copulaParamFromTau('clayton', 0.88), 1e-12); // τ_K ограничена [0,05; 0,88]
    const u = 0.3, v = 0.6;
    const th = 2, sumC = Math.pow(u, -th) + Math.pow(v, -th) - 1;
    close(E.copulaH(u, v, 'clayton', th), Math.pow(v, -th - 1) * Math.pow(sumC, -1 - 1 / th), 1e-12);
    close(E.copulaH(u, v, 'clayton', th), 0.100, 5e-4);
    const w = Math.pow(-Math.log(u), th) + Math.pow(-Math.log(v), th), Cg = Math.exp(-Math.pow(w, 1 / th));
    close(E.copulaH(u, v, 'gumbel', th), Cg * Math.pow(w, 1 / th - 1) * Math.pow(-Math.log(v), th - 1) / v, 1e-12);
    close(E.copulaH(u, v, 'gaussian', rho), E.normCdf((E.normInv(u) - rho * E.normInv(v)) / Math.sqrt(1 - rho * rho)), 1e-12);
    const tInv2 = (p) => 2 * (p - 0.5) / Math.sqrt(2 * p * (1 - p));                    // квантиль Стьюдента, ν = 2
    const t3 = (x) => 0.5 + (1 / Math.PI) * (x / (Math.sqrt(3) * (1 + x * x / 3)) + Math.atan(x / Math.sqrt(3))); // ν = 3
    close(E.copulaH(u, v, 'student', rho), t3((tInv2(u) - rho * tInv2(v)) / Math.sqrt((2 + tInv2(v) ** 2) * (1 - rho * rho) / 3)), 1e-12);
    close(E.copulaTailDep('clayton', 2).lower, Math.pow(2, -0.5), 1e-12);
    close(E.copulaTailDep('gumbel', 2).upper, 2 - Math.sqrt(2), 1e-12);
    close(E.copulaTailDep('student', rho).lower, 2 * t3(-Math.sqrt(3 * (1 - rho) / (1 + rho))), 1e-12);
    assert.strictEqual(E.copulaTailDep('gaussian', rho).lower, 0);
  }

  // Волю-адаптивные полосы: два EWMA — это GARCH с ω₀ = 0 и α + β = 1; множитель m = clip((σ_б/σ_д)^ω).
  {
    const sp = E.generate({ seed: 8 }).spread.slice(0, 120), vb = E.volAdaptiveBands(sp);
    let vf = 1.5, vs = 1.5;
    for (let t = 1; t < sp.length; t++) {
      const r2 = (sp[t] - sp[t - 1]) ** 2; vf = 0.24 * r2 + 0.76 * vf; vs = 0.025 * r2 + 0.975 * vs;
      const m = Math.max(0.65, Math.min(1.95, Math.pow(Math.sqrt(vf) / Math.sqrt(vs), 0.85)));
      close(vb.mult[t], m, 1e-12); close(vb.entryBand[t], Math.round(1.75 * m * 100) / 100, 1e-12);
      close(vb.exitBand[t], Math.round(0.30 * Math.min(1.25, m) * 100) / 100, 1e-12);
    }
  }

  // Текст глав содержит те же формулы и числа.
  has('js/screens-diag-basics.js', 'g_t = P_{t|t−1} · h_tᵀ ÷ S_t'); has('js/screens-diag-basics.js', 'Δe_t = a + b · e_{t−1} + Σᵢ₌₁ᵖ γᵢ · Δe_{t−i} + u_t');
  has('js/screens-diag-basics.js', 'η = (Σₜ S_t²) ÷ (T² · σ̂²_LR)'); has('js/screens-diag-basics.js', 'ln s(L) = c + H · ln L');
  has('js/screens-valid-basics.js', 'SE(SR̂)² = (1 − γ₃ · SR̂ + ((γ₄ − 1) ÷ 4) · SR̂²) ÷ (T − 1)'); has('js/screens-valid-basics.js', 'SR₀(M) = σ_SR · [(1 − γ_E)');
  has('js/screens-valid-basics.js', 'PSR = Φ((SR̂ − SR*) ÷ SE(SR̂))'); has('js/screens-valid-basics.js', '1,645 стандартной ошибки');
  has('js/screens-ml-basics.js', 'S(h) = Πⱼ₌₁ʰ (1 − d_j ÷ n_j)'); has('js/screens-ml-basics.js', 'S(2) = 0,675, P(схождение ≤ 2) = 0,325');
  has('js/screens-regime-basics.js', '∂C(u, v) ÷ ∂v'); has('js/screens-regime-basics.js', 'λ_L = 2^(−1/θ)'); has('js/screens-regime-basics.js', '≈ 0,100');
  has('js/screens-bands-basics.js', 'σ²_t = ω₀ + α · r²_{t−1} + β · σ²_{t−1}'); has('js/screens-bands-basics.js', 'В ядре GARCH не оценивается');
  has('js/screens-notation.js', "['Φ, Φ⁻¹'"); has('js/screens-notation.js', "['γ₃, γ₄'"); has('js/screens-notation.js', "['γ_E'");
}

console.log('OK: все проверки пройдены');

/* ============ Модуль «Паспорт и жизнь стратегии» (engine-eval) ============ */
{
  const V = require('../js/engine-eval.js');

  // 1. DSR: сдувается с числом попыток, PSR при N=1 равен DSR.
  const psr0 = E.calcPSR(1.5, 500, 0.2, 4.0, 0);
  close(psr0.psr, E.calcDSR(1.5, 500, 0.2, 4.0, 1, 0.55).dsr, 1e-9);
  assert.ok(E.calcDSR(1.5, 500, 0.2, 4.0, 10, 0.55).dsr < psr0.psr);

  // 2. t-распределение: симметрия и известные хвосты.
  close(V.tCdf(0, 10), 0.5, 1e-12);
  close(V.tCdf(-2, 10), 1 - V.tCdf(2, 10), 1e-12);
  assert.ok(Math.abs(V.tCdf(2.228, 10) - 0.975) < 2e-3);   // классическая таблица: t(0.975, 10) = 2,228
  assert.ok(Math.abs(V.tCdf(1.96, 1e6) - 0.975) < 2e-3);   // при больших df → нормальное

  // 3. t-тест на двух известных рядах.
  const t1 = V.tTest([1, 2, 3, 4, 5]);
  close(t1.t, 3 / (Math.sqrt(2.5) / Math.sqrt(5)), 1e-9);  // t = mean / (s/√n)
  assert.ok(t1.p < 0.05);
  assert.strictEqual(V.tTest([1, 1, 1, 1]).p, 1);

  // 4. «Сколько лет нужно»: t ≈ SR × √годы  →  годы = (t/SR)².
  close(V.requiredHorizonYears(1.0, 3), 9, 1e-9);
  close(V.requiredHorizonYears(2.0, 3), 2.25, 1e-9);
  assert.strictEqual(V.requiredHorizonYears(0, 3), null);

  // 5. Журнал в R: риск входа = (стоп − |z|)·σ, пол риска не даёт R «взрываться».
  const gen = E.generate({ seed: 5, n: 240 });
  const btR = E.backtest(gen.spread, { n: 30, entryZ: 2, exitZ: 0.5, stopZ: 3.5, maxHold: 0, cost: 0.35, delay: 0 });
  const led = V.tradeLedger(btR, gen.spread, { stopZ: 3.5 });
  assert.strictEqual(led.stats.n, btR.trades.length);
  led.rows.forEach((r) => {
    assert.ok(r.riskPts > 0);
    close(r.R, r.net / r.riskPts, 1e-12);
  });
  const lowStop = V.tradeLedger(btR, gen.spread, { stopZ: 2.2 });
  const maxAbsR = Math.max.apply(null, lowStop.rows.map((r) => Math.abs(r.R)));
  assert.ok(maxAbsR < 40, 'пол риска должен ограничивать R');

  // 6. Оборот и break-even: итог при удвоении издержек = 2×нетто − валовый... проверяем арифметику.
  const turn = V.turnoverReport(led, { capPts: 80 });
  close(turn.gross - turn.costs, turn.net, 1e-9);
  if (turn.costs > 0) close(turn.breakEvenMult, turn.gross / turn.costs, 1e-12);

  // 7. Бутстрап и перестановки: детерминированы по зерну, при нулевом ряду — нулевой итог.
  const zeros = new Array(200).fill(0);
  const b0 = V.blockBootstrap(zeros, { reps: 50, seed: 3 });
  close(b0.terminal.p50, 0, 1e-12);
  const bA = V.blockBootstrap(gen.spread.slice(31).map((v, i, a) => (i ? v - a[i - 1] : 0)).slice(1), { reps: 120, seed: 7 });
  const bB = V.blockBootstrap(gen.spread.slice(31).map((v, i, a) => (i ? v - a[i - 1] : 0)).slice(1), { reps: 120, seed: 7 });
  close(bA.terminal.p50, bB.terminal.p50, 1e-12);
  const perm = V.permutationTest(zeros, { reps: 100, seed: 1 });
  close(perm.mean, 0, 1e-12);

  // 8. CUSUM копит только ухудшение: ряд ровно по эталону не тревожит.
  const ref = { mean: 0.2, sd: 1.0 };
  const flat = new Array(120).fill(0.2);
  assert.strictEqual(V.cusumSeries(flat, ref, { k: 0.4, h: 8 }).alerts.length, 0);
  const worse = new Array(120).fill(-1.2);   // сдвиг на −1,4σ
  assert.ok(V.cusumSeries(worse, ref, { k: 0.4, h: 8 }).alerts.length > 0);

  // 9. Паспорт: правило слабого звена и монотонность оценок.
  const good = { sr: 2, sortino: 3, calmar: 3, tail: 1.5, expR: 1.2, capture: 0.85, edgeCost: 6, thinShare: 0.1, tstat: 5, bootP: 0.95, bootDD: 1.3, dsr: 0.99, pbo: 0.1, plateau: 0.9, exposure: 0.3, concentration: 0.2, process: 2 };
  const g = V.passportGrade(good);
  assert.strictEqual(g.grade, 'A');
  const weak = Object.assign({}, good, { pbo: 0.8 });
  const gw = V.passportGrade(weak);
  assert.strictEqual(gw.grade, 'D');           // минимум по группам, а не среднее
  assert.ok(gw.score > 3, 'среднее при этом остаётся высоким');
  assert.strictEqual(V.gradeOf(V.PASSPORT_CRITERIA[0], null), 'D');

  // 10. Досье: значения считаются из сценариев «Валидации» (DSR∈[0,1], плато>0).
  const d = V.buildDossier(3);
  assert.ok(d.values.dsr >= 0 && d.values.dsr <= 1);
  assert.ok(d.values.plateau > 0.5);
  assert.ok(d.detail.sampleTrades > 0);
  assert.ok(d.passport.perGroup.length === 4);
}

// 47. Единая схема исполнения (#97): бар → сигнал → заявка → исполнение на следующем баре; delay = 0 — идеализация.
{
  assert.strictEqual(E.DEFAULTS.delay, 1);
  const g = E.generate({ seed: 21 });
  const cfg = { n: 30, entryZ: 2, exitZ: 0.5, stopZ: 3.5, cost: 0.5 };
  const sims = {
    'базовый': (d) => E.backtest(g.spread, Object.assign({}, cfg, { delay: d })),
    'приёмы': (d) => E.backtestTactics(g, Object.assign({}, cfg, { delay: d })),
    'приёмы: набор частями': (d) => E.backtestTactics(g, Object.assign({}, cfg, { delay: d, scaleIn: true, entryZ1: 1.65, addZ: 0.85, partialExit: true })),
    'приёмы: разворот': (d) => E.backtestTactics(g, Object.assign({}, cfg, { delay: d, reversal: true, reboundZ: 0.45 }))
  };
  for (const name of Object.keys(sims)) {
    const now = sims[name](0), next = sims[name](1);
    assert(now.trades.length > 0 && next.trades.length > 0, name);
    now.trades.forEach((tr) => assert.strictEqual(tr.entryIdx, tr.signalIn, name + ': delay 0 — вход на баре сигнала'));
    next.trades.forEach((tr) => {
      assert.strictEqual(tr.entryIdx, tr.signalIn + 1, name + ': delay 1 — вход на следующем баре');
      if (tr.reason !== 'end') assert.strictEqual(tr.exitIdx, tr.signalOut + 1, name + ': delay 1 — выход на следующем баре');
    });
  }
  // Быстрый прогон «Валидации»: на «пиле» с возвратом на 1 бар цена входа берётся с бара t+1.
  const saw = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 5, 3, 1, 0, 0];
  const q0 = E.quickSpreadRun(saw, 10, 1.5, 0.3, 0, null, 0);
  const q1 = E.quickSpreadRun(saw, 10, 1.5, 0.3, 0, null, 1);
  assert(q0.trades >= 1);
  assert(q0.netTot > q1.netTot, 'исполнение на следующем баре хуже, когда движение уже ушло');
  assert.strictEqual(E.quickSpreadRun(saw, 10, 1.5, 0.3, 0).netTot, q1.netTot, 'по умолчанию задержка включена');
  console.log('схема исполнения: delay 0 → ' + q0.netTot.toFixed(2) + ', delay 1 → ' + q1.netTot.toFixed(2));
}

// 48. Реестр констант учебного протокола (#98): у каждой константы есть статус, а HMM, Бертрам и «наивный RL» названы честно.
{
  assert(E.PROTOCOL_PARAMS.length >= 14);
  E.PROTOCOL_PARAMS.forEach((p) => {
    assert(['protocol', 'convention', 'heuristic'].includes(p.status), p.id);
    assert(p.label && p.value && p.where, p.id);
  });
  assert.strictEqual(new Set(E.PROTOCOL_PARAMS.map((p) => p.id)).size, E.PROTOCOL_PARAMS.length);
}
// 49. Проверка на учебных данных (#107): протокол воспроизводим вне приложения, интервалы и парная разница считаются верно.
{
  const X = require('../js/experiments.js');
  // Генератор: значения набора 1 совпадают с независимой реализацией на Python (docs/experiment-protocol.md).
  const g1 = E.generate({ seed: 1 }).spread, g0 = E.generate({ seed: 1, reversion: 0 }).spread;
  assert.deepStrictEqual(g1.slice(0, 5), [60.04, 59.73, 60.31, 58.13, 58.27]);
  assert.deepStrictEqual(g0.slice(0, 5), [60.04, 59.74, 60.29, 58.14, 58.05]);
  assert.strictEqual(g1[319], 54.43);
  assert.strictEqual(g0[319], 80.9);
  // t-квантиль: табличные значения 97,5 %.
  close(X.tQuantile(0.975, 10), 2.2281, 1e-3);
  close(X.tQuantile(0.975, 1), 12.706, 2e-2);
  close(X.tQuantile(0.975, 30), 2.0423, 1e-3);
  // Ручной пример: [1,2,3,4,5] → среднее 3, SD √2,5, интервал 3 ± 2,7764·√2,5/√5.
  const d = X.describe([1, 2, 3, 4, 5]);
  close(d.mean, 3); close(d.sd, Math.sqrt(2.5));
  close(d.hi - d.mean, 2.7764 * Math.sqrt(2.5) / Math.sqrt(5), 2e-3);
  assert.strictEqual(d.positive, 5);
  // Парная разница: постоянный сдвиг +2 даёт нулевой разброс и интервал в одну точку.
  const pd = X.pairedDiff([3, 4, 5, 6], [1, 2, 3, 4]);
  close(pd.mean, 2); close(pd.sd, 0); assert.strictEqual(pd.verdict, 'above'); assert.strictEqual(pd.wins, 4);
  // Интервал, включающий 0, не даёт права говорить о различии.
  assert.strictEqual(X.pairedDiff([1, -2, 3, -1, 2], [0, 0, 0, 0, 0]).verdict, 'unclear');
  assert.strictEqual(X.pairedDiff([-5, -6, -4, -5], [0, 0, 0, 0]).verdict, 'below');
  // Сценарий «не в духе метода»: у отклонения нет возврата, SD растёт с горизонтом (блуждание), а не стоит на месте.
  const sdAt = (spr, a, b) => X.sd(spr.slice(a, b));
  let rw = 0, mr = 0;
  for (const sd of [1, 2, 3, 4, 5, 6, 7, 11, 13, 21, 42]) {
    rw += sdAt(E.generate({ seed: sd, reversion: 0 }).spread, 0, 320);
    mr += sdAt(E.generate({ seed: sd }).spread, 0, 320);
  }
  assert(rw > 2 * mr, 'без возврата спред блуждает намного шире');
  // Строки HTML содержат базовую линию, интервалы и протокол.
  const html = X.spreadTable([{ id: 'a', name: 'База', vals: [1, 2, 3] }, { id: 'b', name: 'Метод', vals: [2, 3, 4] }], 'a');
  assert(/базовая линия/.test(html) && /95 %-интервал/.test(html) && /выше базовой линии/.test(html));
  assert(/Протокол проверки на учебных данных/.test(X.protocolBlock()) && /не в духе метода/i.test(X.protocolBlock()));
  // Протокол не должен обещать исполнение на следующем баре там, где симулятор его не делает.
  const fs = require('fs'), path = require('path');
  for (const ch of ['moex', 'diag', 'bands', 'regime', 'ml', 'book']) {
    const src = fs.readFileSync(path.join(__dirname, '..', 'js', 'screens-' + ch + '-practice.js'), 'utf8');
    assert(!/исполнени[ея] по следующему бару/.test(src), ch + ': протокол обещает задержку, которой нет в симуляторе');
  }
  const mx = E.genMoexScenario(1, E.MOEX_SCENARIOS[0]), bd = E.genBandScenario(1, E.BAND_SCENARIOS[0]), dg = E.genDiagScenario(1, E.DIAG_SCENARIOS[0]);
  for (const run of [(d) => E.backtestMoex(mx, { delay: d }), (d) => E.backtestBands(bd, { delay: d }), (d) => E.backtestDiag(dg, { delay: d })]) {
    assert.deepStrictEqual(run(1).trades, run(0).trades, 'симулятор начал учитывать задержку: обновите протокол главы и docs/experiment-protocol.md');
  }
}
