/* Линейка зрелости стратегии: журнал сделок в языке R, оборот и break-even,
   экспозиция и бенчмарки, атрибуция P&L, значимость/бутстрап, жизнь после запуска
   и сводный паспорт допуска. Модуль ничего не рисует и не знает про DOM. */
(function (root) {
  'use strict';
  const E = root.Engine || (typeof require !== 'undefined' ? require('./engine.js') : null);

  /* ---------- мелкая статистика ---------- */
  function mean(a) {
    if (!a || !a.length) return 0;
    let s = 0;
    for (let i = 0; i < a.length; i++) s += a[i];
    return s / a.length;
  }
  function sd(a) {
    const n = a.length;
    if (n < 2) return 0;
    const m = mean(a);
    let v = 0;
    for (let i = 0; i < n; i++) { const d = a[i] - m; v += d * d; }
    return Math.sqrt(v / (n - 1));
  }
  function quantile(values, q) {
    if (!values || !values.length) return 0;
    const s = values.slice().sort((a, b) => a - b);
    return quantileSorted(s, q);
  }
  function quantileSorted(s, q) {
    if (!s.length) return 0;
    const pos = (s.length - 1) * q;
    const lo = Math.floor(pos), hi = Math.ceil(pos);
    if (lo === hi) return s[lo];
    return s[lo] + (s[hi] - s[lo]) * (pos - lo);
  }
  function sum(a) { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]; return s; }

  /* ---------- t-распределение (для честных p-value на коротких рядах) ---------- */
  function betacf(a, b, x) {
    const MAXIT = 200, EPS = 3e-12, FPMIN = 1e-300;
    const qab = a + b, qap = a + 1, qam = a - 1;
    let c = 1, d = 1 - (qab * x) / qap;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    d = 1 / d;
    let h = d;
    for (let m = 1; m <= MAXIT; m++) {
      const m2 = 2 * m;
      let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
      d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN;
      c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN;
      d = 1 / d; h *= d * c;
      aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
      d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN;
      c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN;
      d = 1 / d;
      const del = d * c;
      h *= del;
      if (Math.abs(del - 1) < EPS) break;
    }
    return h;
  }
  function betai(a, b, x) {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    const bt = Math.exp(
      logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x)
    );
    if (x < (a + 1) / (a + b + 2)) return (bt * betacf(a, b, x)) / a;
    return 1 - (bt * betacf(b, a, 1 - x)) / b;
  }
  function logGamma(z) {
    const c = [76.18009172947146, -86.50532032941677, 24.01409824083091,
      -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
    let x = z, y = z;
    let tmp = x + 5.5;
    tmp -= (x + 0.5) * Math.log(tmp);
    let ser = 1.000000000190015;
    for (let j = 0; j < 6; j++) ser += c[j] / ++y;
    return -tmp + Math.log((2.5066282746310005 * ser) / x);
  }
  /* CDF распределения Стьюдента. */
  function tCdf(t, df) {
    const x = df / (df + t * t);
    const p = 0.5 * betai(df / 2, 0.5, x);
    return t > 0 ? 1 - p : p;
  }

  /* Двусторонний тест «среднее не равно нулю». */
  function tTest(values) {
    const n = values.length;
    if (n < 3) return { n, mean: 0, sd: 0, se: 0, t: 0, df: Math.max(1, n - 1), p: 1 };
    const m = mean(values);
    const s = sd(values);
    const se = s / Math.sqrt(n);
    if (se < 1e-12) return { n, mean: m, sd: s, se: 0, t: 0, df: n - 1, p: 1 };
    const t = m / se;
    return { n, mean: m, sd: s, se, t, df: n - 1, p: 2 * (1 - tCdf(Math.abs(t), n - 1)) };
  }

  /* Сколько лет истории нужно, чтобы средний край стал заметен при планке t.
     t ≈ SR_год × √(число лет)  →  годы = (t / SR)². */
  function requiredHorizonYears(srAnn, tTarget) {
    if (!(srAnn > 0.02)) return null;
    const tt = tTarget || 3;
    return (tt * tt) / (srAnn * srAnn);
  }

  /* ---------- 1. Журнал сделок в пунктах и в R ---------- */
  /* R = результат сделки ÷ риск, который был заложен на входе.
     Риск в пунктах = (стоп в σ − |z входа|) × σ на баре сигнала (замороженном на входе). */
  function tradeLedger(bt, series, opts) {
    const o = Object.assign({ stopZ: 3.5, minRiskPts: 1.0, floorShare: 0.35 }, opts || {});
    const stdArr = bt.std || [];
    // Пол риска: на сжатии σ расстояние до стопа становится крошечным, и R «взрывается».
    // Берём не меньше floorShare от типичной σ периода — как поступают и в реальных системах.
    const stdSamples = stdArr.filter((v) => v !== null && v !== undefined && v > 0);
    const medStd = stdSamples.length ? quantile(stdSamples, 0.5) : 0;
    const riskFloor = Math.max(o.minRiskPts, o.floorShare * medStd);
    const rows = [];
    for (let i = 0; i < bt.trades.length; i++) {
      const t = bt.trades[i];
      let mfe = 0, mae = 0;
      for (let k = t.entryIdx; k <= t.exitIdx; k++) {
        const d = t.dir * (series[k] - t.entryS);
        if (d > mfe) mfe = d;
        if (d < mae) mae = d;
      }
      const sBar = stdArr[t.signalIn] !== undefined && stdArr[t.signalIn] !== null ? stdArr[t.signalIn] : stdArr[t.entryIdx];
      const zAbs = Math.abs(t.entryZ === null || t.entryZ === undefined ? 0 : t.entryZ);
      let riskPts = null;
      if (sBar > 0 && o.stopZ > zAbs) riskPts = (o.stopZ - zAbs) * sBar;
      if (!(riskPts > 0)) riskPts = riskFloor;
      if (riskPts < riskFloor) riskPts = riskFloor;
      rows.push({
        i: i + 1, dir: t.dir, bars: t.bars,
        entryIdx: t.entryIdx, exitIdx: t.exitIdx,
        entryZ: t.entryZ, exitZ: t.exitZ, reason: t.reason,
        entryS: t.entryS, exitS: t.exitS,
        gross: t.gross, cost: t.cost, net: t.net,
        mfe, mae, riskPts, R: t.net / riskPts, mfeR: mfe / riskPts
      });
    }
    const nets = rows.map((r) => r.net);
    const Rs = rows.map((r) => r.R);
    const wins = rows.filter((r) => r.net > 0);
    const losses = rows.filter((r) => r.net < 0);
    const sumWin = sum(wins.map((r) => r.net));
    const sumLoss = sum(losses.map((r) => r.net));
    let cumR = [], cumPts = [], accR = 0, accP = 0;
    rows.forEach((r) => { accR += r.R; accP += r.net; cumR.push(accR); cumPts.push(accP); });
    const stats = {
      n: rows.length,
      wins: wins.length,
      losses: losses.length,
      winRate: rows.length ? wins.length / rows.length : 0,
      avgWin: wins.length ? sumWin / wins.length : 0,
      avgLoss: losses.length ? sumLoss / losses.length : 0,
      payoff: losses.length && sumLoss < 0 ? (sumWin / Math.max(1, wins.length)) / Math.abs(sumLoss / losses.length) : null,
      avgLossN: losses.length,
      profitFactor: sumLoss < 0 ? sumWin / -sumLoss : null,
      expPts: mean(nets),
      expR: mean(Rs),
      medR: quantile(Rs, 0.5),
      avgBars: mean(rows.map((r) => r.bars)),
      maxWin: rows.length ? Math.max.apply(null, nets) : 0,
      maxLoss: rows.length ? Math.min.apply(null, nets) : 0,
      mfeCapture: sum(rows.map((r) => r.mfe)) > 1e-9 ? sum(nets) / sum(rows.map((r) => r.mfe)) : null,
      total: accP,
      totalR: accR
    };
    return { rows, stats, cumR, cumPts };
  }

  /* Гистограмма R по корзинам (−2, −1, 0, +1, +2, +3, дальше). */
  function rHistogram(Rs) {
    const edges = [-Infinity, -2, -1, 0, 1, 2, 3, Infinity];
    const labels = ['≤ −2R', '−2…−1R', '−1…0R', '0…+1R', '+1…+2R', '+2…+3R', '> +3R'];
    const counts = new Array(edges.length - 1).fill(0);
    Rs.forEach((v) => {
      for (let k = 0; k < edges.length - 1; k++) {
        if (v > edges[k] && v <= edges[k + 1]) { counts[k]++; break; }
      }
    });
    return { labels, counts };
  }

  /* ---------- 2. Оборот, маржа на оборот и break-even ---------- */
  /* Денежный оборот сделки по двум исполненным ногам: обе на входе и обе на выходе.
     Если цен ног нет (учебный ряд задаёт только спред), принимается допущение P₂ = legBase, P₁ = legBase + S.
     Уровень спреда сам по себе оборотом не является: около нуля он мал, а деньги в ногах велики. */
  function legTurnover(r, o) {
    const leg = (p, s) => (p ? Math.abs(p[0]) + Math.abs(p[1]) : Math.abs(o.legBase + s) + Math.abs(o.legBase));
    return (leg(r.legsIn, r.entryS) + leg(r.legsOut, r.exitS)) * o.pointValue;
  }
  function turnoverReport(ledger, opts) {
    const o = Object.assign({ capPts: 80, legBase: 1000, pointValue: 1 }, opts || {});
    const rows = ledger.rows;
    const n = rows.length;
    if (!n) {
      return {
        n: 0, turnover: 0, gross: 0, costs: 0, net: 0, grossPerRound: 0, costPerRound: 0,
        edgeCostRatio: null, marginPerTurnoverPct: 0, costSharePct: 0, thinShare: null, breakEvenMult: null,
        thinCount: 0, stress: []
      };
    }
    let turn = 0;
    rows.forEach((r) => { turn += legTurnover(r, o); });
    const gross = sum(rows.map((r) => r.gross));
    const costs = sum(rows.map((r) => r.cost));
    const net = sum(rows.map((r) => r.net));
    const mults = [0.5, 1, 1.5, 2, 3];
    const stress = mults.map((m) => ({
      m,
      net: gross - costs * m,
      winners: rows.filter((r) => r.gross - r.cost * m > 0).length
    }));
    return {
      n,
      turnover: turn,
      legBase: o.legBase,
      gross, costs, net,
      grossPerRound: gross / n,
      costPerRound: costs / n,
      edgeCostRatio: costs > 1e-9 ? gross / costs : null,
      marginPerTurnoverPct: turn > 1e-9 ? (net / turn) * 100 : 0,
      costSharePct: turn > 1e-9 ? (costs / turn) * 100 : 0,
      breakEvenMult: costs > 1e-9 ? gross / costs : null,
      thinCount: rows.filter((r) => Math.abs(r.gross) <= r.cost).length,
      thinShare: rows.filter((r) => Math.abs(r.gross) <= r.cost).length / n,
      stress
    };
  }

  /* ---------- 3. Экспозиция и «простой капитала» ---------- */
  function exposureReport(bt, opts) {
    const o = Object.assign({ window: 40 }, opts || {});
    const pos = bt.pos || [];
    const n = pos.length;
    let inMkt = 0, longestFlat = 0, flatRun = 0;
    pos.forEach((p) => {
      if (p !== 0) { inMkt++; flatRun = 0; } else { flatRun++; if (flatRun > longestFlat) longestFlat = flatRun; }
    });
    const exposure = n ? inMkt / n : 0;
    const roll = [];
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - o.window + 1);
      let c = 0;
      for (let k = a; k <= i; k++) if (pos[k] !== 0) c++;
      roll.push(c / (i - a + 1));
    }
    const trades = bt.metrics ? bt.metrics.count : 0;
    return {
      exposure,
      longestFlat,
      avgBars: bt.metrics && bt.metrics.avgBars ? bt.metrics.avgBars : 0,
      trades,
      tradesPerYear: n ? trades / (n / 252) : 0,
      roll
    };
  }

  /* ---------- 4. Честный бенчмарк: депозит, LQDT и «просто держать ногу» ---------- */
  /* Все кривые приводятся к проценту от счёта: equityPct = пункты P&L ÷ капитал в пунктах.
     legs необязателен: без него бенчмарк «держать ногу B» в график не попадает. */
  function drawdownFromPeak(equity, capital) {
    let peak = capital, dd = 0;
    equity.forEach((v) => {
      const acc = capital + v;
      if (acc > peak) peak = acc;
      if (peak > 0) dd = Math.max(dd, ((peak - acc) / peak) * 100);
    });
    return dd;
  }
  function benchmarkReport(bt, legs, opts) {
    const o = Object.assign({ rf: 16, capPts: 80 }, opts || {});
    const eq = bt.equity || [];
    const n = eq.length;
    const dailyRetPct = [];
    for (let i = 1; i < n; i++) dailyRetPct.push(((eq[i] - eq[i - 1]) / o.capPts) * 100);
    const m = E.riskAdjustedMetrics(dailyRetPct, o.rf);
    const expo = exposureReport(bt);
    const strategyPct = eq.map((v) => (v / o.capPts) * 100);
    const depositPct = eq.map((v, i) => (o.rf / 252) * i);
    let bhPct = null, bhStats = null;
    if (legs && legs.b && legs.b.length === n) {
      bhPct = legs.b.map((v) => (v / legs.b[0] - 1) * 100);
      const bhRet = [];
      for (let i = 1; i < n; i++) bhRet.push(bhPct[i] - bhPct[i - 1]);
      bhStats = E.riskAdjustedMetrics(bhRet, 0);
    }
    // Насколько превышение над депозитом статистически заметно (день ко дню)
    const diffRf = dailyRetPct.map((r, i) => r - o.rf / 252);
    const tt = tTest(diffRf);
    return {
      strategyPct, depositPct, bhPct,
      annRetPct: m.annRet,
      annVolPct: m.annVol,
      sharpe: m.srExcess,
      maxDDpct: m.maxDD, // п. п. начального капитала: дневные изменения уже поделены на него
      maxDDPeakPct: drawdownFromPeak(eq, o.capPts), // % от пика счёта
      annPerExposure: expo.exposure > 0.02 ? m.annRet / expo.exposure : null, // не доходность на капитал
      exposure: expo.exposure,
      depositAnn: o.rf,
      bhAnn: bhStats ? bhStats.annRet : null,
      bhVol: bhStats ? bhStats.annVol : null,
      bhMaxDDpct: bhStats ? bhStats.maxDD : null,
      excessT: tt.t,
      excessP: tt.p,
      capPts: o.capPts
    };
  }

  /* ---------- 5. Атрибуция P&L ---------- */
  function decomposeReport(ledger, opts) {
    const o = Object.assign({ barsPerYear: 252, topK: 3 }, opts || {});
    const rows = ledger.rows;
    const bucket = (keyOf) => {
      const acc = {};
      rows.forEach((r) => {
        const k = keyOf(r);
        if (k === null || k === undefined) return;
        if (!acc[k]) acc[k] = { key: k, gross: 0, cost: 0, net: 0, n: 0 };
        acc[k].gross += r.gross; acc[k].cost += r.cost; acc[k].net += r.net; acc[k].n++;
      });
      return Object.keys(acc).map((k) => acc[k]).sort((a, b) => b.net - a.net);
    };
    const byDir = bucket((r) => (r.dir === 1 ? 'лонг спреда' : 'шорт спреда'));
    const byReason = bucket((r) => ({
      target: 'цель (возврат к среднему)', stop: 'стоп-лосс', time: 'время вышло', end: 'конец данных', expiry: 'перед экспирацией', margin: 'маржин-колл', break: 'распад связи'
    })[r.reason] || r.reason);
    const byYear = bucket((r) => 'год ' + (Math.floor(r.entryIdx / o.barsPerYear) + 1));
    const grossTotal = sum(rows.map((r) => r.gross));
    const sorted = rows.slice().sort((a, b) => b.gross - a.gross);
    const top = sorted.slice(0, o.topK);
    const topSum = sum(top.map((r) => r.gross));
    const topNetSum = sum(top.map((r) => r.net));
    const nets = rows.map((r) => r.net);
    const totalNet = sum(nets);
    const best20 = Math.max(1, Math.round(rows.length * 0.2));
    const grossOfBest20 = sum(sorted.slice(0, best20).map((r) => r.gross));
    const targetRows = rows.filter((r) => r.reason === 'target');
    const stopRows = rows.filter((r) => r.reason === 'stop');
    const targetAvgR = targetRows.length ? mean(targetRows.map((r) => r.R)) : 0;
    const stopAvgR = stopRows.length ? mean(stopRows.map((r) => r.R)) : 0;
    const holdR = []; // сколько дней держим победителей против проигравших
    const winRows = rows.filter((r) => r.net > 0), loseRows = rows.filter((r) => r.net <= 0);
    holdR.push(mean(winRows.map((r) => r.bars)), mean(loseRows.map((r) => r.bars)));
    return {
      byDir, byReason, byYear, topK: o.topK,
      topSum, topShare: grossTotal > 1e-9 ? topSum / grossTotal : null,
      grossTotal,
      topNetSum,
      netWithoutTop: totalNet - topNetSum,
      best20Share: grossTotal > 1e-9 ? grossOfBest20 / grossTotal : null,
      medianNet: quantile(nets, 0.5),
      meanNet: mean(nets),
      targetAvgR, stopAvgR,
      avgHoldWin: holdR[0], avgHoldLoss: holdR[1],
      topRows: top
    };
  }

  /* ---------- 6. Бутстрап и перестановки ---------- */
  /* Блочный бутстрап: нарезаем историю кусками blockLen и склеиваем новые траектории.
     Возвращает разброс итога, просадки и дневные перцентили — «конверт обещаний». */
  function blockBootstrap(diffs, opts) {
    const o = Object.assign({ blockLen: 12, reps: 500, seed: 42, horizon: null }, opts || {});
    const n = diffs.length;
    if (n < 20) {
      return {
        n, reps: 0, terminal: { p5: 0, p50: 0, p95: 0 }, pPos: 0,
        dd: { p50: 0, p95: 0 }, dayPct: { p5: [], p50: [], p95: [] }, paths: []
      };
    }
    const horizon = o.horizon || n;
    const block = Math.max(2, Math.min(o.blockLen, n));
    const rng = E.mulberry32(o.seed);
    const terminals = [], dds = [];
    const drawPaths = [];
    const perDay = [];
    for (let d = 0; d < horizon; d++) perDay.push([]);
    for (let b = 0; b < o.reps; b++) {
      let eq = 0, peak = 0, dd = 0;
      const path = [];
      let filled = 0;
      while (filled < horizon) {
        const start = Math.floor(rng() * n);
        for (let k = 0; k < block && filled < horizon; k++) {
          const v = diffs[(start + k) % n];
          eq += v;
          if (eq > peak) peak = eq;
          if (peak - eq > dd) dd = peak - eq;
          path.push(eq);
          perDay[filled].push(eq);
          filled++;
        }
      }
      terminals.push(eq);
      dds.push(dd);
      if (drawPaths.length < 40) drawPaths.push(path);
    }
    const dayPct = { p5: [], p50: [], p95: [] };
    for (let d = 0; d < horizon; d++) {
      const arr = perDay[d].slice().sort((a, b) => a - b);
      dayPct.p5.push(quantileSorted(arr, 0.05));
      dayPct.p50.push(quantileSorted(arr, 0.5));
      dayPct.p95.push(quantileSorted(arr, 0.95));
    }
    return {
      n, reps: o.reps, horizon,
      terminal: { p5: quantile(terminals, 0.05), p50: quantile(terminals, 0.5), p95: quantile(terminals, 0.95) },
      pPos: terminals.filter((v) => v > 0).length / terminals.length,
      dd: { p50: quantile(dds, 0.5), p95: quantile(dds, 0.95) },
      dayPct, paths: drawPaths,
      terminals
    };
  }

  /* Перестановочный тест: а если бы знаки дневных изменений были случайными? */
  function permutationTest(diffs, opts) {
    const o = Object.assign({ reps: 1000, seed: 7 }, opts || {});
    const n = diffs.length;
    if (n < 10) return { p: 1, reps: 0, mean: 0 };
    const obs = mean(diffs);
    const rng = E.mulberry32(o.seed);
    let ge = 0;
    for (let b = 0; b < o.reps; b++) {
      let s = 0;
      for (let i = 0; i < n; i++) s += (rng() < 0.5 ? -1 : 1) * diffs[i];
      if (s / n >= obs) ge++;
    }
    return { p: (ge + 1) / (o.reps + 1), reps: o.reps, mean: obs };
  }

  /* ---------- 7. Жизнь после запуска ---------- */
  function rollingSharpe(diffs, win) {
    const out = [];
    for (let i = 0; i < diffs.length; i++) {
      const a = Math.max(0, i - win + 1);
      const sl = diffs.slice(a, i + 1);
      if (sl.length < Math.min(12, win)) { out.push(null); continue; }
      const s = sd(sl);
      out.push(s > 1e-9 ? (mean(sl) / s) * Math.sqrt(252) : 0);
    }
    return out;
  }

  /* Односторонний CUSUM на ухудшение: копим накопленные ОТРИЦАТЕЛЬНЫЕ отклонения
     дневного результата от эталона бэктеста. k — допуск в σ (шум, который игнорируем),
     h — порог тревоги. Детектор ловит устойчивый сдвиг, но не одиночный шумовой день. */
  function cusumSeries(diffs, ref, opts) {
    const o = Object.assign({ k: 0.35, h: 5 }, opts || {});
    const s = ref.sd > 1e-9 ? ref.sd : 1;
    const out = [];
    let S = 0;
    const alerts = [];
    diffs.forEach((x, i) => {
      // Односторонний контроль УХУДШЕНИЯ: копим только отрицательные отклонения от эталона.
      const z = (x - ref.mean) / s;
      S = Math.max(0, S - z - o.k);
      out.push(S);
      if (S > o.h) alerts.push(i);
    });
    return { series: out, alerts, k: o.k, h: o.h };
  }

  /* Генератор учебных «жизней»: 360 дней разработки и 180 дней после запуска.
     healthy — связь и край живут; decay — край угасает; vol — волатильность х2;
     break — связь ломается дрейфом; noise — чистое блуждание без возврата. */
  function genEvalSeries(seed, mode) {
    const devDays = 360, liveDays = 180;
    const n = devDays + liveDays;
    const rng = E.mulberry32(seed);
    const gauss = (function (rand) {
      let spare = null;
      return function () {
        if (spare !== null) { const v = spare; spare = null; return v; }
        let u = 0;
        while (u === 0) u = rand();
        const v = rand();
        const r = Math.sqrt(-2 * Math.log(u));
        spare = r * Math.sin(2 * Math.PI * v);
        return r * Math.cos(2 * Math.PI * v);
      };
    })(rng);
    const spread = [], b = [];
    let walk = 1000, dev = 0;
    let decayK = 0, volK = 0, breakK = 0;
    for (let t = 0; t < n; t++) {
      const live = t >= devDays;
      const liveT = t - devDays;
      let reversion = 0.20, noise = 2.2;
      if (mode === 'noise') reversion = 0;                          // связи нет вообще: ни в разработке, ни в жизни
      if (live && mode === 'decay') {
        // Медленная смерть края: возврат гаснет, разброс чуть растёт
        decayK = Math.min(1, liveT / 110);
        reversion = 0.20 - 0.166 * decayK;
        noise = 2.2 + 0.4 * decayK;
      }
      if (live && mode === 'vol') {
        // Шторм: разброс плавно удваивается за ~30 дней, а возврат к среднему проседает
        volK = Math.min(1, liveT / 30);
        noise = 2.2 + 2.3 * volK;
        reversion = 0.20 - 0.09 * volK;
      }
      if (live && mode === 'break' && liveT > 15) {
        // Острый разрыв связи: направленный дрейф ~1,1 пункта в день
        breakK += 1.1;
      }
      walk += 3.2 * gauss();
      dev += -reversion * dev + noise * gauss() + breakK;
      b.push(E.round2(walk));
      spread.push(E.round2(60 + dev));
    }
    return { spread, b, devDays, liveDays, mode };
  }

  /* Выбор настройки строго на днях разработки (по итогу, без подглядывания вперёд). */
  function chooseConfig(spread, devDays, opts) {
    const o = Object.assign({ cost: 0.45 }, opts || {});
    const NS = [10, 20, 30, 40, 50, 60], ZS = [1.0, 1.3, 1.65, 1.95, 2.25, 2.55];
    const dev = spread.slice(0, devDays);
    let best = null;
    for (let i = 0; i < NS.length; i++) {
      for (let j = 0; j < ZS.length; j++) {
        const cfg = {
          n: NS[i], entryZ: ZS[j], exitZ: Math.min(0.30, ZS[j] * 0.32),
          stopZ: 3.5, maxHold: 0, cost: o.cost, delay: 1
        };
        const bt = E.backtest(dev, cfg);
        const score = bt.metrics.total;
        if (!best || score > best.score) best = { cfg, score };
      }
    }
    return best.cfg;
  }

  /* ---------- подготовка и оценка «жизни» ----------
     prepareLive — дорогая часть (генерация + подбор настройки + бэктест) кэшируется;
     evaluatePolicy — дешёвая (CUSUM при новых порогах) пересчитывается на каждый ползунок. */
  const liveCache = {};
  function prepareLive(seed, mode, opts) {
    const o = Object.assign({ cost: 0.45 }, opts || {});
    const key = seed + '|' + mode + '|' + o.cost;
    if (liveCache[key]) return liveCache[key];
    const s = genEvalSeries(seed, mode);
    const cfg = chooseConfig(s.spread, s.devDays, { cost: o.cost });
    const bt = E.backtest(s.spread, Object.assign({}, cfg, { cost: o.cost }));
    const diffs = [];
    for (let i = 1; i < bt.equity.length; i++) diffs.push(bt.equity[i] - bt.equity[i - 1]);
    const devDiffs = diffs.slice(cfg.n, s.devDays);
    const liveDiffs = diffs.slice(s.devDays);
    const prep = {
      seed, mode, cfg, spread: s.spread, devDays: s.devDays, liveDays: s.liveDays,
      equity: bt.equity, diffs, devDiffs, liveDiffs,
      ref: { mean: mean(devDiffs), sd: sd(devDiffs) },
      devTrades: bt.trades.filter((t) => t.exitIdx < s.devDays).length
    };
    liveCache[key] = prep;
    return prep;
  }

  /* Вердикт политики для одной истории при заданных k/h. */
  function evaluatePolicy(prep, opts) {
    const o = Object.assign({ k: 0.4, h: 8, win: 40, yellow: -0.5, red: -1.5 }, opts || {});
    // k = 0,4σ — шумовой допуск: сдвиги меньше этого считаем ерундой. Подбор на сетке
    // двенадцати историй дал при этом здоровье без ложных тревог и разрыв — за ~21 день.
    const k = o.k;
    const cus = cusumSeries(prep.liveDiffs, prep.ref, { k, h: o.h });
    const rs = rollingSharpe(prep.liveDiffs, o.win);
    let yellowDay = null, redDay = null;
    rs.forEach((v, i) => {
      if (v === null) return;
      if (yellowDay === null && v < o.yellow) yellowDay = i;
      if (redDay === null && v < o.red) redDay = i;
    });
    const tt = tTest(prep.liveDiffs);
    return {
      kUsed: k,
      alertDay: cus.alerts.length ? cus.alerts[0] : null,
      cusum: cus.series, alerts: cus.alerts, rollingSharpe: rs,
      yellowDay, redDay,
      expectancyLive: mean(prep.liveDiffs),
      expectancyDev: prep.ref.mean,
      gapZ: prep.ref.sd > 1e-9 ? (mean(prep.liveDiffs) - prep.ref.mean) / (prep.ref.sd / Math.sqrt(Math.max(1, prep.liveDiffs.length))) : 0,
      pLive: tt.p,
      liveTotal: sum(prep.liveDiffs)
    };
  }

  /* Один подробный прогон (с конвертом бутстрапа) — для экрана. */
  function liveAudit(seed, mode, opts) {
    const o = Object.assign({ cost: 0.45, k: 0.4, h: 8, win: 40, reps: 250, yellow: -0.5, red: -1.5 }, opts || {});
    const prep = prepareLive(seed, mode, { cost: o.cost });
    const pol = evaluatePolicy(prep, o);
    const env = o.reps > 0
      ? blockBootstrap(prep.devDiffs, { reps: o.reps, seed: seed * 13 + 1, horizon: prep.liveDiffs.length, blockLen: 12 })
      : null;
    return Object.assign({}, prep, pol, { env, params: o });
  }

  /* Матрица ложных и запаздывающих тревог по сетке историй. */
  const LIVE_MODES = ['healthy', 'decay', 'vol', 'break', 'noise'];
  const LIVE_MODE_NAMES = {
    healthy: 'Здоровая пара (край живёт)',
    decay: 'Тихое угасание края (вдвое)',
    vol: 'Шторм: σ выросла вдвое',
    break: 'Разрыв связи (острый дрейф)',
    noise: 'Чистый шум без связи'
  };
  function liveMatrix(opts) {
    const o = Object.assign({ seeds: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], k: 0.4, h: 8, win: 40 }, opts || {});
    const out = {};
    LIVE_MODES.forEach((mode) => {
      const rows = o.seeds.map((sd) => {
        const prep = prepareLive(sd, mode, {});
        const pol = evaluatePolicy(prep, { k: o.k, h: o.h, win: o.win });
        return { seed: sd, alertDay: pol.alertDay, expectancyLive: pol.expectancyLive, gapZ: pol.gapZ, pLive: pol.pLive };
      });
      const alertRows = rows.filter((r) => r.alertDay !== null);
      out[mode] = {
        mode, name: LIVE_MODE_NAMES[mode], rows,
        alertShare: alertRows.length / rows.length,
        medianLag: alertRows.length ? quantile(alertRows.map((r) => r.alertDay), 0.5) : null,
        medianExp: quantile(rows.map((r) => r.expectancyLive), 0.5),
        deadShare: rows.filter((r) => r.expectancyLive <= 0).length / rows.length
      };
    });
    return out;
  }

  /* ---------- 8. Паспорт зрелости ---------- */
  const PASSPORT_GROUPS = [
    { id: 'risk', name: 'Доход и удержание риска', short: 'Доход/риск' },
    { id: 'trade', name: 'Экономика сделки', short: 'Экономика' },
    { id: 'proof', name: 'Достоверность', short: 'Достоверность' },
    { id: 'life', name: 'Жизнь и процесс', short: 'Жизнь' }
  ];

  /* 17 критериев. dir: 'up' — больше лучше, 'down' — меньше лучше.
     cuts: пороги [A, B, C]; ниже C — D. src — откуда взялся ориентир. */
  const PASSPORT_CRITERIA = [
    {
      id: 'sr', g: 'risk', name: 'Sharpe сверх безрисковой ставки',
      dir: 'up', cuts: [1.5, 1.0, 0.5], unit: 'x',
      how: 'Средняя избыточная доходность ÷ σ, в годовом масштабе (глава «Валидация», экран 1).',
      src: 'Ориентир отрасли, не закон: ниже 0,5 стратегии редко переживают рост трения; 1,0 — типичный порог допуска капитала, 1,5 — запас на деградацию.'
    },
    {
      id: 'sortino', g: 'risk', name: 'Sortino',
      dir: 'up', cuts: [2.0, 1.3, 0.8], unit: 'x',
      how: 'Как Sharpe, но в знаменателе только минусовые дни — стратегии с частыми мелкими плюсами не получают премию за «дружелюбный» верхний хвост.',
      src: 'Ориентир: Sortino ≈ 1,3–2× Sharpe у здоровых возвратных стратегий; устойчиво ниже 0,8 — знак тяжёлого нижнего хвоста.'
    },
    {
      id: 'calmar', g: 'risk', name: 'Calmar (доход ÷ MaxDD)',
      dir: 'up', cuts: [1.5, 1.0, 0.5], unit: 'x',
      how: 'Годовой избыточный доход делим на максимальную просадку. Отвечает: сколько боли приносит единица дохода.',
      src: 'Ориентир: ≥ 1 означает «за год отбиваем самую глубокую яму». Ниже 0,5 яма больше годового дохода — психологически непереносимо.'
    },
    {
      id: 'tail', g: 'risk', name: 'Форма хвоста: CVaR 95% ÷ σ дня',
      dir: 'down', cuts: [2.6, 3.2, 4.0], unit: 'σ',
      how: 'Средний убыток худших 5% дней в единицах обычного дневного разброса. Показывает толщину хвоста независимо от размера края: у колокола ≈ 2,0σ.',
      src: 'Ориентир: до 2,6σ — почти гауссов хвост; выше 3,2σ — заметная толщина, которую надо либо хеджировать, либо принимать сознательно (глава «Валидация», экран 1).'
    },
    {
      id: 'expR', g: 'trade', name: 'Ожидание на сделку, R',
      dir: 'up', cuts: [1.0, 0.6, 0.3], unit: 'R',
      how: 'Средний результат сделки в единицах риска на входе («сколько R даёт один заброс»).',
      src: 'Ориентир: R сильно зависит от того, сколько хода стратегия забирает до выхода. У «взять весь возврат» ожидание 0,6–1,5R — норма; у скальпирующих выходов оно в разы меньше при той же доходности.'
    },
    {
      id: 'capture', g: 'trade', name: 'Захват движения (итог ÷ лучшие ходы)',
      dir: 'up', cuts: [0.8, 0.65, 0.5], unit: '%',
      how: 'Сумма лучших ходов в сделках (MFE) против того, что реально забрали. Сколько движения вы отдаёте обратно, пока ждёте выхода.',
      src: 'Ориентир: 0,8 — выходы отдают обратно не больше пятой части хода; 0,5 — половина движения теряется в ожидании, стоит проверить правила выхода.'
    },
    {
      id: 'edgeCost', g: 'trade', name: 'Край ÷ издержки',
      dir: 'up', cuts: [3, 2, 1.3], unit: 'x',
      how: 'Валовый результат ÷ платежи брокеру и стакану (обе ноги, вход и выход). Это же число — запас до безубыточности, поэтому он оценивается один раз.',
      src: 'Ориентир: ×2 — минимальный запас для стресса «удвоение издержек» из условий допуска; ×3 даёт воздух на тонкий стакан.'
    },
    {
      id: 'thinShare', g: 'trade', name: 'Доля тонких сделок',
      dir: 'down', cuts: [0.20, 0.33, 0.50], unit: '%',
      how: 'Доля сделок, чей ход по модулю не больше их собственных издержек.',
      src: 'Учебный порог, а не норма рынка: чем больше таких сделок, тем сильнее итог держится на немногих.'
    },
    {
      id: 'tstat', g: 'proof', name: 't-статистика среднего',
      dir: 'up', cuts: [4.5, 3.2, 2.0], unit: '',
      how: 'Средний дневной результат ÷ его стандартная ошибка; на коротких рядах — распределение Стьюдента.',
      src: 'Ориентир: 2 ≈ «две сигмы», 3,2 — запас на заглядывание и автокорреляцию дневных результатов, 4,5 — уверенная зона. Для честного теста нужен журнал попыток (DSR).'
    },
    {
      id: 'bootP', g: 'proof', name: 'Бутстрап: P(итог > 0)',
      dir: 'up', cuts: [0.9, 0.8, 0.65], unit: '',
      how: 'Доля блочных бутстрап-траекторий (с сохранением автокорреляции), завершившихся в плюсе.',
      src: 'Ориентир: 0,8 — «чаще выигрываем, чем нет»; 0,65 — монетка с перевесом, которую легко перепутать с удачей.'
    },
    {
      id: 'bootDD', g: 'proof', name: 'Бутстрап: просадка ÷ историческая',
      dir: 'down', cuts: [1.5, 2.0, 3.0], unit: 'x',
      how: '95-й перцентиль просадки в бутстрапе, делённый на MaxDD истории. Чего вы ещё не видели.',
      src: 'Ориентир: бутстрап обязан показать яму больше исторической — иначе история была слишком гладкой. Терпимо до ×2.'
    },
    {
      id: 'dsr', g: 'proof', name: 'DSR (сдутый Шарп)',
      dir: 'up', cuts: [0.95, 0.9, 0.8], unit: '',
      how: 'Вероятность, что Sharpe выше случайного рекорда M попыток из журнала экспериментов.',
      src: 'Порог гейта этого учебника — 0,95; 0,90 — зона допуска с обязательствами (см. «Валидация», экран 5).'
    },
    {
      id: 'pbo', g: 'proof', name: 'PBO (вероятность переобучения)',
      dir: 'down', cuts: [0.25, 0.5, 0.55], unit: '',
      how: 'Доля разбиений CSCV, где лучшая на обучении настройка выступила хуже медианы вне выборки.',
      src: 'Порог гейта — 0,50; ниже 0,25 — зрелая устойчивость. Выше 0,55 — лотерея, а не стратегия.'
    },
    {
      id: 'plateau', g: 'proof', name: 'Плато параметров',
      dir: 'up', cuts: [0.8, 0.7, 0.62], unit: '%',
      how: 'Доля соседей выбранной точки, сохранивших ≥ 70% её результата (критерий гейта считает сам коэффициент).',
      src: 'Порог гейта — 70%; 80%+ — широкая тарелка; 62% — допуск BORDERLINE.'
    },
    {
      id: 'exposure', g: 'life', name: 'Экспозиция (время в рынке)',
      dir: 'up', cuts: [0.3, 0.15, 0.05], unit: '%',
      how: 'Доля дней с открытой позицией.',
      src: 'Не порог качества, а диагноз: ниже 10% буквально «почти не торгует» — проверяйте, что вы платите за сигнал, а не за простой.'
    },
    {
      id: 'concentration', g: 'life', name: 'Концентрация: доля топ-3 сделок',
      dir: 'down', cuts: [0.45, 0.6, 0.75], unit: '%',
      how: 'Вклад трёх лучших сделок в валовый результат.',
      src: 'Ориентир: если больше половины делает тройка, вы торгуете не стратегию, а её три удачи; смотреть медианную сделку.'
    },
    {
      id: 'process', g: 'life', name: 'Процесс: журнал и рубильник',
      dir: 'up', cuts: [2, 1, 0], unit: 'из 2',
      how: 'Ведётся ли журнал экспериментов (M для DSR) и назначен ли ответственный kill-switch с порогом.',
      src: 'Бинарная гигиена: без журнала DSR невозможен, без рубильника инцидент решается паникой.'
    }
  ];

  function gradeOf(crit, v) {
    if (v === null || v === undefined || Number.isNaN(v)) return 'D';
    const c = crit.cuts;
    if (crit.dir === 'up') {
      if (v >= c[0]) return 'A';
      if (v >= c[1]) return 'B';
      if (v >= c[2]) return 'C';
      return 'D';
    }
    if (v <= c[0]) return 'A';
    if (v <= c[1]) return 'B';
    if (v <= c[2]) return 'C';
    return 'D';
  }

  const GRADE_POINTS = { A: 4, B: 3, C: 2, D: 1 };

  /* Паспорт: баллы по группам, слабейшее звено и итоговый вердикт.
     Принцип — не среднее, а минимум по группам: стратегия не сильнее своего слабого места. */
  function passportGrade(values) {
    const perCrit = PASSPORT_CRITERIA.map((c) => {
      const v = values[c.id];
      const grade = gradeOf(c, v);
      return { id: c.id, g: c.g, name: c.name, value: v, grade, points: GRADE_POINTS[grade] };
    });
    const perGroup = PASSPORT_GROUPS.map((g) => {
      const list = perCrit.filter((x) => x.g === g.id);
      const worst = list.reduce((acc, x) => (GRADE_POINTS[x.grade] < GRADE_POINTS[acc.grade] ? x : acc), list[0]);
      const score = list.reduce((s, x) => s + x.points, 0) / Math.max(1, list.length);
      return { id: g.id, name: g.name, short: g.short, grade: worst.grade, worst: worst.name, score, list };
    });
    const minPoints = Math.min.apply(null, perGroup.map((g) => GRADE_POINTS[g.grade]));
    const overall = Object.keys(GRADE_POINTS).find((k) => GRADE_POINTS[k] === minPoints);
    const score = perCrit.reduce((s, x) => s + x.points, 0) / perCrit.length;
    const weak = perGroup.filter((g) => g.grade === overall).map((g) => g.worst);
    const vetoes = perGroup.filter((g) => g.grade === 'D');
    return { perCrit, perGroup, grade: overall, score, weak, vetoes };
  }

  /* Средний уровень по 4-балльной шкале — для «звёзд» и прогресс-баров. */
  function gradeBadge(grade) { return { A: '✅', B: '🙂', C: '⚠️', D: '⛔' }[grade] || ''; }

  /* ---------- 9. Данные для паспорта: реальные числа трёх сценариев «Валидации» ---------- */
  /* Паспорт не выдумывает чисел: он пересчитывает те же сценарии, что и глава «Валидация»,
     по пяти историям (зерно генератора) и сводит их median'ой — чтобы вердикт не зависел
     от одной удачной раздачи. Дневные метрики — медиана по историям, сделочные — общий банк сделок.
     Процессные пункты (журнал, инкубация) — сюжетная часть паспорта, явно помеченная в тексте. */
  const DOSSIER_SEEDS = [1, 7, 13, 21, 42];
  const dossierCache = {};

  function buildDossier(scenIndex, opts) {
    const o = Object.assign({ seeds: DOSSIER_SEEDS, rf: 16, capPts: 80, bootReps: 160, policy: 'audit' }, opts || {});
    const cacheKey = scenIndex + '|' + o.policy + '|' + o.seeds.join(',') + '|' + o.capPts;
    if (dossierCache[cacheKey] && !opts) return dossierCache[cacheKey];

    const perSeed = [];
    o.seeds.forEach((seed) => {
      const vd = E.genValidScenario(seed, E.VALID_SCENARIOS[scenIndex]);
      const res = E.backtestValidApproaches(vd);
      const dev = vd.spread.slice(0, vd.holdoutStart);
      // policy='audit' — выбор полного аудита (центр плато; в сценарии утечки — пик нечистого сплита).
      // policy='peak' — «самый яркий пик» сетки: то, что берёт глаз, а не процедура.
      let cfgCell;
      if (o.policy === 'peak') cfgCell = res.surfClean.peak;
      else if (scenIndex === 2) cfgCell = res.surfLeaky.peak;
      else cfgCell = res.surfClean.plateau;
      const cfg = {
        n: cfgCell.n, entryZ: cfgCell.entryZ, exitZ: Math.min(0.30, cfgCell.entryZ * 0.32),
        stopZ: 3.5, maxHold: 0, cost: vd.cost, delay: 1
      };
      const bt = E.backtest(dev, cfg);
      const diffs = [];
      for (let i = 1; i < bt.equity.length; i++) diffs.push(bt.equity[i] - bt.equity[i - 1]);
      const usable = diffs.slice(cfg.n);
      // Достоверность для выбранной клетки: плато берём по чистой сетке, DSR — сдуваем тем же N_eff.
      const cellPlateau = res.surfClean.plateauGrid[cfgCell.r] && res.surfClean.plateauGrid[cfgCell.r][cfgCell.c] !== undefined
        ? res.surfClean.plateauGrid[cfgCell.r][cfgCell.c] : cfgCell.plateauRatio;
      const srAnn = res.surfClean.isGrid[cfgCell.r] ? res.surfClean.isGrid[cfgCell.r][cfgCell.c] : null;
      const run = E.quickSpreadRun(dev, cfg.n, cfg.entryZ, cfg.exitZ, vd.cost);
      const dsrCell = E.calcDSR(run.stats.srAnn, dev.length - cfg.n, run.stats.skew, run.stats.kurt, 10,
        Math.min(0.65, res.surfClean.stdAcrossTrials || 0.55));
      perSeed.push({ seed, vd, res, dev, cfg, bt, usable, cellPlateau, dsrCell, srAnn, cellOosSR: cfgCell.oosSR });
    });
    // Не все истории одинаково «здоровы»: выбираем ту, чей Sharpe ближе к медиане по историям, —
    // чтобы пульт показывал типичную, а не самую удачную жизнь. Индекс фиксирован для экрана.
    const srList = perSeed.map((x) => x.srAnn === null ? null : x.srAnn).filter((v) => v !== null);
    const medianSR = srList.length ? quantile(srList, 0.5) : 0;
    let repIdx = 0, bestDist = Infinity;
    perSeed.forEach((x, i) => {
      const d = x.srAnn === null ? Infinity : Math.abs(x.srAnn - medianSR);
      if (d < bestDist) { bestDist = d; repIdx = i; }
    });
    perSeed.forEach((x, i) => { x.repeated = i === repIdx; });

    const pick = (fn) => median(perSeed.map(fn).filter((v) => v !== null && v !== undefined && !Number.isNaN(v)));
    const met = pick((x) => E.riskAdjustedMetrics(x.usable, o.rf));
    const tstat = pick((x) => tTest(x.usable).t);
    const expo = pick((x) => exposureReport(x.bt).exposure);
    const cvarSigma = pick((x) => {
      const sorted = x.usable.slice().sort((a, b) => a - b);
      const k = Math.max(1, Math.ceil(x.usable.length * 0.05));
      let acc = 0;
      for (let i = 0; i < k; i++) acc += sorted[i];
      const cvar = Math.max(0, -(acc / k));
      const s = sd(x.usable);
      return s > 1e-9 ? cvar / s : null;
    });
    const bootP = pick((x) => blockBootstrap(x.usable, { reps: o.bootReps, seed: x.seed * 3 + 1, horizon: x.usable.length }).pPos);
    const bootDDRatio = pick((x) => {
      const m = E.riskAdjustedMetrics(x.usable, o.rf);
      if (!(m.maxDD > 1e-9)) return null;
      const b = blockBootstrap(x.usable, { reps: o.bootReps, seed: x.seed * 3 + 7, horizon: x.usable.length });
      return b.dd.p95 / m.maxDD;
    });

    // Сделочные метрики: общий банк сделок по всем историям
    const allRows = [];
    perSeed.forEach((x) => {
      const led = tradeLedger(x.bt, x.dev, { stopZ: 3.5 });
      led.rows.forEach((r) => allRows.push(r));
    });
    const bank = ledgerFromRows(allRows);
    const turn = turnoverReport(bank, { capPts: o.capPts });
    const deco = decomposeReport(bank, {});

    const resRef = perSeed[0].res;
    const process = o.processByScen && o.processByScen[scenIndex] !== undefined
      ? o.processByScen[scenIndex]
      : (scenIndex === 3 ? 2 : scenIndex === 0 ? 1 : 0);

    const values = {
      sr: met.srExcess,
      sortino: met.sortino,
      calmar: met.calmar,
      tail: cvarSigma,
      expR: bank.stats.expR,
      capture: bank.stats.mfeCapture,
      edgeCost: turn.edgeCostRatio,
      thinShare: turn.thinShare,
      tstat,
      bootP,
      bootDD: bootDDRatio,
      dsr: median(perSeed.map((x) => x.dsrCell.dsr)),
      pbo: median(perSeed.map((x) => x.res.cpcv.pbo)),
      plateau: median(perSeed.map((x) => x.cellPlateau)),
      exposure: expo,
      concentration: deco.topShare,
      process
    };

    const out = {
      scenIndex,
      scenName: E.VALID_SCENARIOS[scenIndex].name,
      scenNote: E.VALID_SCENARIOS[scenIndex].note,
      seeds: o.seeds,
      values,
      detail: {
        perSeed, met, bank: bank.stats, turn, deco, tstat,
        cvarSigma, bootP, bootDDRatio,
        dsr: values.dsr, pbo: values.pbo, plateau: values.plateau,
        exposure: expo, gate: resRef.gate, sampleTrades: allRows.length,
        policy: o.policy, cells: perSeed.map((x) => x.cfg),
        repIdx, medianSR, repSeed: perSeed[repIdx].seed
      },
      passport: passportGrade(values)
    };
    if (!opts) dossierCache[cacheKey] = out;
    return out;
  }

  function median(arr) {
    if (!arr.length) return null;
    return quantile(arr, 0.5);
  }

  /* Пересборка банка сделок из готовых строк (для слияния нескольких историй). */
  function ledgerFromRows(rows) {
    const nets = rows.map((r) => r.net);
    const Rs = rows.map((r) => r.R);
    const wins = rows.filter((r) => r.net > 0);
    const losses = rows.filter((r) => r.net < 0);
    const sumWin = sum(wins.map((r) => r.net));
    const sumLoss = sum(losses.map((r) => r.net));
    let cumR = [], cumPts = [], accR = 0, accP = 0;
    rows.forEach((r) => { accR += r.R; accP += r.net; cumR.push(accR); cumPts.push(accP); });
    return {
      rows, cumR, cumPts,
      stats: {
        n: rows.length,
        wins: wins.length,
        losses: losses.length,
        winRate: rows.length ? wins.length / rows.length : 0,
        avgWin: wins.length ? sumWin / wins.length : 0,
        avgLoss: losses.length ? sumLoss / losses.length : 0,
        payoff: losses.length && sumLoss < 0 ? (sumWin / Math.max(1, wins.length)) / Math.abs(sumLoss / losses.length) : null,
        avgLossN: losses.length,
        profitFactor: sumLoss < 0 ? sumWin / -sumLoss : null,
        expPts: mean(nets),
        expR: mean(Rs),
        medR: quantile(Rs, 0.5),
        avgBars: mean(rows.map((r) => r.bars)),
        maxWin: rows.length ? Math.max.apply(null, nets) : 0,
        maxLoss: rows.length ? Math.min.apply(null, nets) : 0,
        mfeCapture: sum(rows.map((r) => r.mfe)) > 1e-9 ? sum(nets) / sum(rows.map((r) => r.mfe)) : null,
        total: accP,
        totalR: accR
      }
    };
  }

  const api = {
    mean, sd, quantile, quantileSorted, sum,
    tCdf, tTest, requiredHorizonYears,
    tradeLedger, rHistogram, turnoverReport, exposureReport, benchmarkReport, decomposeReport,
    blockBootstrap, permutationTest,
    rollingSharpe, cusumSeries, genEvalSeries, chooseConfig, prepareLive, evaluatePolicy, liveAudit, liveMatrix, LIVE_MODES, LIVE_MODE_NAMES,
    PASSPORT_GROUPS, PASSPORT_CRITERIA, gradeOf, passportGrade, gradeBadge, GRADE_POINTS, buildDossier, ledgerFromRows, DOSSIER_SEEDS
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.EvalEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
