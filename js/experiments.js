/* Общая «проверка на учебных данных» (#107): разброс по зёрнам, 95 %-интервалы, парная разница
   с базовой линией, сценарий «не в духе метода» и описание протокола, достаточное для воспроизведения
   вне приложения. Модуль ничего не рисует сам: отдаёт числа и строки HTML. Проверяется в test/engine.test.js. */
(function (root) {
  'use strict';
  const EV = root.EvalEngine || (typeof require !== 'undefined' ? require('./engine-eval.js') : null);

  /* ---------- числа ---------- */
  const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
  function sd(a) {
    if (a.length < 2) return 0;
    const m = mean(a);
    return Math.sqrt(a.reduce((s, x) => s + (x - m) * (x - m), 0) / (a.length - 1));
  }
  function median(a) {
    if (!a.length) return 0;
    const s = a.slice().sort((x, y) => x - y), k = s.length >> 1;
    return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2;
  }

  /* Квантиль t-распределения: обращаем CDF бисекцией (двусторонний уровень 95 % → p = 0,975). */
  function tQuantile(p, df) {
    let lo = 0, hi = 60;
    for (let i = 0; i < 80; i++) {
      const mid = (lo + hi) / 2;
      if (EV.tCdf(mid, df) < p) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
  }

  /* Описание серии значений: среднее, SD, 95 %-интервал среднего (t, n − 1), медиана, минимум и максимум.
     Интервал отражает разброс по зёрнам одного генератора, а не неопределённость реального рынка. */
  function describe(vals) {
    const n = vals.length, m = mean(vals), s = sd(vals);
    const half = n > 1 ? tQuantile(0.975, n - 1) * s / Math.sqrt(n) : 0;
    return {
      n, mean: m, sd: s, median: median(vals), min: Math.min.apply(null, vals), max: Math.max.apply(null, vals),
      lo: m - half, hi: m + half, positive: vals.filter((x) => x > 0).length
    };
  }

  /* Парная разница «метод − база» по одним и тем же зёрнам. «Различие видно» только когда 95 %-интервал не содержит 0. */
  function pairedDiff(vals, base) {
    const d = vals.map((x, i) => x - base[i]);
    const r = describe(d);
    r.wins = d.filter((x) => x > 0).length;
    r.verdict = r.lo > 0 ? 'above' : r.hi < 0 ? 'below' : 'unclear';
    return r;
  }

  /* ---------- вывод ---------- */
  function fmt(x, d) {
    const k = d === undefined ? 0 : d;
    const s = Math.abs(x).toFixed(k).replace('.', ',');
    return (x < 0 && Number(Math.abs(x).toFixed(k)) !== 0 ? '−' : '') + s;
  }
  const sgn = (x, d) => (x > 0 ? '+' : '') + fmt(x, d);
  const VERDICT = {
    above: 'выше базовой линии',
    below: 'ниже базовой линии',
    unclear: 'различие не видно: интервал включает 0'
  };

  /* Таблица разброса. approaches: [{ id, name, vals }], где vals — итог каждой серии (зерна) в одних единицах.
     baseline — id базовой линии (обычный z-score с теми же издержками и тем же исполнением). */
  function spreadTable(approaches, baseline, unit) {
    const base = approaches.find((a) => a.id === baseline) || approaches[0];
    const u = unit || 'п.';
    const rows = approaches.map((a) => {
      const d = describe(a.vals);
      const isBase = a.id === base.id;
      const df = isBase ? null : pairedDiff(a.vals, base.vals);
      return '<tr><th scope="row" style="text-align:left">' + a.name + (isBase ? ' <span class="pill">базовая линия</span>' : '') + '</th>' +
        '<td>' + sgn(d.mean, 0) + '</td><td>' + fmt(d.sd, 0) + '</td>' +
        '<td>[' + sgn(d.lo, 0) + '; ' + sgn(d.hi, 0) + ']</td>' +
        '<td>' + fmt(d.min, 0) + ' … ' + fmt(d.max, 0) + '</td>' +
        '<td>' + d.positive + ' из ' + d.n + '</td>' +
        (isBase ? '<td colspan="2">—</td>'
          : '<td>' + sgn(df.mean, 0) + ' [' + sgn(df.lo, 0) + '; ' + sgn(df.hi, 0) + ']</td><td>' + VERDICT[df.verdict] + ' (лучше базы в ' + df.wins + ' из ' + df.n + ')</td>') +
        '</tr>';
    });
    return '<div class="tscroll"><table class="t"><thead><tr><th>Подход</th><th>Среднее за серию, ' + u + '</th><th>SD между сериями</th><th>95 %-интервал среднего</th><th>Мин … макс</th><th>Серий в плюсе</th><th>Разница с базой, среднее и 95 %-интервал</th><th>Как читать</th></tr></thead><tbody>' +
      rows.join('') + '</tbody></table></div>';
  }

  /* ---------- сценарий «не в духе метода» ---------- */
  /* Генератор chapters «возврата к среднему» без самого возврата: отклонение — случайное блуждание (reversion = 0).
     Метод, ждущий возврата, здесь ничего не может найти; полезно видеть, сколько он теряет на издержках. */
  const MISSPEC_OPTS = { reversion: 0, noise: 2.2 };
  const MISSPEC_NAME = 'Не в духе метода: возврата нет';
  const MISSPEC_NOTE = 'Отклонение спреда — случайное блуждание, возврата к среднему нет вообще. Любой метод, ожидающий возврата, здесь ловит случайные колебания; результат показывает цену ложных сигналов, а не качество метода.';

  /* ---------- протокол ---------- */
  const GENERATOR_STEPS = [
    'seed → mulberry32(seed) → равномерные числа u ∈ [0, 1); нормальные ε — преобразование Бокса — Мюллера (берутся оба значения из пары, второе откладывается)',
    'walk[t] = walk[t−1] + walkStep · ε₁ (общий «рынок»; старт base = 1000, walkStep = 4)',
    'dev[t] = dev[t−1] − reversion · dev[t−1] + noise · ε₂ (отклонение; старт 0, reversion = 0,12, noise = 2,2)',
    'B[t] = round₂(walk[t]); A[t] = round₂(walk[t] + level + dev[t] + drift[t]) при β = 1, level = 60',
    'spread[t] = round₂(A[t] − B[t]); drift[t] = breakDrift · (t − breakAt) после дня breakAt, иначе 0',
    'каждый вызов начинает с seed заново, поэтому «набор 7» — всегда одни и те же 320 чисел'
  ];

  /* Числа и порядок шагов соответствуют GENERATOR_STEPS и docs/experiment-protocol.md.
     В Node, где нет KaTeX, сохраняется текстовое представление протокола. */
  function renderedGeneratorSteps() {
    if (!root.M || !root.MD) return GENERATOR_STEPS;
    const M = root.M, MD = root.MD;
    const eq = (html) => '<div class="protocol-eq">' + html.replace('class="katex-display"', 'class="katex-display" role="region" aria-label="Формула протокола: возможна горизонтальная прокрутка" tabindex="0"') + '</div>';
    return [
      M('\\mathrm{seed}\\to\\mathrm{mulberry32}(\\mathrm{seed})') + ' → равномерные числа ' + M('u\\in[0,1)') + '; нормальные ' + M('\\varepsilon') + ' — преобразование Бокса — Мюллера (берутся оба значения из пары, второе откладывается)',
      eq(MD('\\mathrm{walk}_t=\\mathrm{walk}_{t-1}+\\mathrm{walkStep}\\cdot\\varepsilon_1')) + 'Общий «рынок»; старт ' + M('\\mathrm{base}=1000') + ', ' + M('\\mathrm{walkStep}=4') + '.',
      eq(MD('\\mathrm{dev}_t=\\mathrm{dev}_{t-1}-\\mathrm{reversion}\\cdot\\mathrm{dev}_{t-1}+\\mathrm{noise}\\cdot\\varepsilon_2')) + 'Отклонение; старт 0, ' + M('\\mathrm{reversion}=0{,}12') + ', ' + M('\\mathrm{noise}=2{,}2') + '.',
      eq(MD('B_t=\\operatorname{round}_2(\\mathrm{walk}_t)')) + eq(MD('A_t=\\operatorname{round}_2(\\mathrm{walk}_t+\\mathrm{level}+\\mathrm{dev}_t+\\mathrm{drift}_t)')) + 'При ' + M('\\beta=1') + ', ' + M('\\mathrm{level}=60') + '.',
      eq(MD('\\mathrm{spread}_t=\\operatorname{round}_2(A_t-B_t)')) + eq(MD('\\mathrm{drift}_t=\\mathrm{breakDrift}\\cdot(t-\\mathrm{breakAt})')) + 'после дня ' + M('\\mathrm{breakAt}') + ', иначе 0.',
      'Каждый вызов начинает с ' + M('\\mathrm{seed}') + ' заново, поэтому «набор 7» — всегда одни и те же 320 чисел'
    ];
  }

  /* Блок «Протокол» для экрана. opts: generator (текст про генератор главы, если он не базовый), scenarios (список строк),
     same (что одинаково у всех подходов), split (как разделены отрезки), seeds (массив), extra (список строк). */
  function protocolBlock(opts) {
    const o = opts || {};
    const seeds = (o.seeds || [1, 2, 3, 4, 5, 6, 7, 11, 13, 21, 42]).join(', ');
    const li = (arr) => (arr || []).map((s) => '<li>' + s + '</li>').join('');
    return '<details class="note" style="margin-top:14px"><summary><b>Протокол проверки на учебных данных</b> — что именно считается и как это повторить вне приложения</summary>' +
      '<ol style="margin:10px 0 0 18px">' +
      '<li><b>Данные.</b> Синтетические: ' + (o.generator || 'два инструмента с общим случайным блужданием и возвратным отклонением между ними (модель в шагах ниже)') + '. Реальных рядов здесь нет; на реальных данных результат другой.</li>' +
      (o.scenarios ? '<li><b>Сценарии.</b><ul>' + li(o.scenarios) + '</ul></li>' : '') +
      '<li><b>Зёрна.</b> ' + (o.seeds || [1, 2, 3, 4, 5, 6, 7, 11, 13, 21, 42]).length + ' зёрен: ' + seeds + '. Зёрна одного генератора — не независимые наблюдения о рынке: интервалы ниже показывают разброс между сериями этого генератора, а не неопределённость будущего.</li>' +
      '<li><b>Что одинаково у всех подходов.</b> ' + (o.same || 'те же данные, те же пороги входа и выхода, те же издержки и исполнение по цене следующего бара (delay = 1)') + '.</li>' +
      '<li><b>Базовая линия.</b> ' + (o.baseline || 'обычный z-score по скользящему окну с теми же издержками и тем же исполнением: без дополнительных фильтров и настроек') + '. Метод считается полезным, только если выигрывает у неё с интервалом, не включающим 0.</li>' +
      '<li><b>Разделение отрезков.</b> ' + (o.split || 'параметры метода заданы заранее и не подбираются по тем же сериям, на которых считается итог') + '.</li>' +
      '<li><b>Разброс и интервалы.</b> Для каждого подхода — среднее за серию, SD между сериями, 95 %-интервал среднего (t-распределение, n − 1) и мин…макс. Для сравнения с базой — парная разница по одним и тем же зёрнам и её 95 %-интервал. Серий мало (11), интервалы широкие; это нормально.</li>' +
      '<li><b>Сценарий «не в духе метода».</b> Один из сценариев построен так, чтобы метод не имел права выигрывать: возврата к среднему нет. Если метод стабильно зарабатывает и там (интервал среднего выше 0), это сигнал ошибки в проверке или в симуляторе.</li>' +
      (o.extra ? li(o.extra) : '') +
      '</ol>' +
      '<p style="margin:12px 0 4px"><b>Как воспроизвести генератор.</b> Шаги для базовой модели (код на Python — в <code>docs/experiment-protocol.md</code>, первые числа набора 1 проверяются тестом):</p>' +
      '<ol style="margin:0 0 0 18px">' + li(renderedGeneratorSteps()) + '</ol></details>';
  }

  const api = { mean, sd, median, tQuantile, describe, pairedDiff, spreadTable, protocolBlock, fmt, sgn, VERDICT, MISSPEC_OPTS, MISSPEC_NAME, MISSPEC_NOTE, GENERATOR_STEPS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Experiments = api;
})(typeof window !== 'undefined' ? window : globalThis);
