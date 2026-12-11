/* Паспорт и жизнь стратегии, экраны 5–7: значимость результата, жизнь после запуска
   (инкубация, конверт обещаний, дежурный CUSUM, рубильник) и паспорт зрелости из 17 критериев.
   Тон продолжает «Валидацию»: сначала числам учат не верить, здесь — ставить им цену. */
(function () {
  'use strict';
  const A = window.App, U = window.UI, T = A.T, E = window.Engine, V = window.EvalEngine;
  const Z = (window.EVSCREENS = window.EVSCREENS || []);
  const ME = '#7ee0b5', SIM = '#f5a65b', BAD = '#ff6b6b', PRE = '#5aa9ff', GOLD = '#ffd166', PURP = '#c9b6ff';
  const f = (v, d) => U.fmt(v, d === undefined ? 2 : d);
  const pct = (v, d) => U.fmt(v * 100, d === undefined ? 0 : d) + '%';
  const col = (x, d) => '<span class="' + (x >= 0 ? 'pos' : 'neg') + '">' + U.sgn(x, d === undefined ? 2 : d) + '</span>';
  const link = (url, label) => '<a href="' + url + '" style="color:var(--accent)">' + label + '</a>';

  const SCEN = 3;
  function madeSeries() {
    const vd = E.genValidScenario(7, E.VALID_SCENARIOS[SCEN]);
    const dev = vd.spread.slice(0, vd.holdoutStart);
    const cfg = { n: 40, entryZ: 1.3, exitZ: 0.3, stopZ: 3.5, maxHold: 0, cost: 0.45, delay: 1 };
    const bt = E.backtest(dev, cfg);
    const diffs = [];
    for (let i = 1; i < bt.equity.length; i++) diffs.push(bt.equity[i] - bt.equity[i - 1]);
    return { vd, dev, cfg, bt, diffs: diffs.slice(cfg.n) };
  }

  /* =====================================================================
     5. Значимость: сколько недель шума прячется под красивым Sharpe
     ===================================================================== */
  const s5 = { sr: 1.5, years: 1.5 };
  Z.push({
    id: 'significance',
    title: 'Значимость: сколько времени нужно, чтобы шум перестал спорить',
    lead: 'Красивый Sharpe за полтора года — это чаще всего заявка, а не факт. Насколько заявка подкреплена, отвечают три инструмента: стандартная ошибка среднего, блочный бутстрап и перестановочный тест. И главная формула главы: сколько лет нужно для планки «две сигмы».',
    text: () => `
      <h3>Стандартная ошибка: почему история спасает медленно</h3>
      <p>Любая оценка среднего сама является случайной величиной. Её разброс — <b>${T('standard_error', 'стандартная ошибка')}</b>: <code>s ÷ √T</code>. Отсюда школьная, но недооценённая арифметика: чтобы уменьшить её вдвое, нужно в <i>четыре</i> раза больше истории. За год набирается 252 дня наблюдений — и этого мало для уверенных заявлений о маленьком крае. Первый экран ${link('index.html#valid/1', 'валидации')} уже вводил Sharpe; здесь мы смотрим его насквозь: <b>${T('t_stat', 't-статистика')}</b> = среднее ÷ стандартная ошибка, и на коротких рядах её надо мерить по распределению Стьюдента, а не по гауссову колоколу.</p>
      <h3>Сколько лет нужно: t ≈ SR × √(годы)</h3>
      <span class="formula">Лет для значимости = (t_планки ÷ SR_годовой)²<small>Sharpe 1,0 против планки t = 3: нужно ≈ 9 лет. Sharpe 2,0: ≈ 2,3 года. Sharpe 0,5: ≈ 36 лет. Именно поэтому о стратегиях нельзя судить по кварталу, а о «Sharpe 4 за полгода» — по умолчанию с подозрением: планка t = 4–5 достигается только настоящим краем, а не удачей.</small></span>
      <h3>Бутстрап и перестановки: две ортогональные проверки</h3>
      <p><b>${T('block_bootstrap', 'Блочный бутстрап')}</b> режет историю на куски по 12 дней и склеивает новые траектории — сохраняя автокорреляцию и кластеры волатильности. Это честнее, чем тасовать отдельные дни: дневные результаты не независимы, и после плохого дня вероятность ещё одного плохого дня выше. <b>${T('permutation_test', 'Перестановочный тест')}</b> задаёт наивный вопрос: «а если бы знаки дневных изменений были случайными — как часто случайный мир дал бы результат не хуже?» Этот тест <i>разрушает</i> временную структуру — поэтому его ${T('p_value', 'p-value')} читают как нижнюю границу самообмана, а не как доказательство.</p>
      <p>Обе проверки смотрят на одно и то же под разными углами, и это принцип раздела: <b>метрики бывают коррелированы между собой</b>, поэтому истина — пересечение нескольких ортогональных взглядов. Одиночный «красивый» результат, прошедший один тест, легко проходит его случайно — как показывает третий сценарий ${link('index.html#valid/9', 'проверки на учебных данных в валидации')}.</p>`,
    full: true,
    mount(el) {
      const M = madeSeries();
      el.innerHTML = `
        <div class="viz">
          <h4>Анатомия оценки: среднее, стандартная ошибка, t</h4>
          <div id="s5kpi"></div>
          <div id="s5chart"></div>
        </div>
        <div class="viz" style="margin-top:16px">
          <h4>Сколько лет нужно, чтобы средний край стал заметен: планка t = 2–4</h4>
          <div id="s5sl"></div>
          <div id="s5years"></div>
        </div>
        <div class="cols halves" style="margin-top:16px">
          <div class="viz"><h4>Блочный бутстрап: разброс итогов</h4><div id="s5boot"></div><div id="s5bootnote" class="note" style="margin-top:10px"></div></div>
          <div class="viz"><h4>Перестановки: а если знаки случайны?</h4><p class="cap" style="margin:0 0 6px">Гистограмма 600 миров, где знаки дневных изменений перевёрнуты случайно. Золотая линия — где в этом облаке живёт <i>наблюдённое</i> среднее.</p><div id="s5perm"></div><div id="s5permnote" class="note" style="margin-top:10px"></div></div>
        </div>`;

      HV.slider(el.querySelector('#s5sl'), {
        label: 'Годовой Sharpe сверх ставки (ваша заявка)', min: 0.4, max: 4, step: 0.1, value: s5.sr,
        fmt: (v) => f(v, 1), onInput: (v) => { s5.sr = v; drawYears(); }
      });

      const tt = V.tTest(M.diffs);
      const met = E.riskAdjustedMetrics(M.diffs, 16);
      const se = tt.se;
      const annSe = (se * Math.sqrt(252) / 80) * 100;

      el.querySelector('#s5kpi').innerHTML =
        '<div class="kpis">' +
          '<div class="kpi"><div class="v">' + U.sgn(tt.mean, 2) + ' п.</div><div class="l">средний день</div><div class="e">после издержек, ' + tt.n + ' дней</div></div>' +
          '<div class="kpi"><div class="v">' + f(se, 3) + '</div><div class="l">стандартная ошибка</div><div class="e">s ÷ √T, эхо размера истории</div></div>' +
          '<div class="kpi"><div class="v">t = ' + f(tt.t, 2) + '</div><div class="l">t-статистика</div><div class="e">p ≈ ' + f(tt.p, 3) + ' по Стьюденту</div></div>' +
          '<div class="kpi"><div class="v">' + pct(1 - tt.p, 1) + '</div><div class="l">«доверие» к среднему ≠ 0</div><div class="e">двусторонний тест</div></div>' +
          '<div class="kpi"><div class="v">' + U.sgn(met.srExcess) + '</div><div class="l">Sharpe сверх ставки</div><div class="e">годовых = t × √(252/T)</div></div>' +
          '<div class="kpi"><div class="v">' + (V.requiredHorizonYears(met.srExcess, 3) === null ? '—' : f(V.requiredHorizonYears(met.srExcess, 3), 1) + ' лет') + '</div><div class="l">до планки t = 3</div><div class="e">при текущем Sharpe</div></div>' +
        '</div>';

      // Наглядная модель: 60 случайных «историй» с нулевым краем, шум с той же σ, и наш путь
      const c = A.mkChart(el.querySelector('#s5chart'), 235, {
        tip: (i) => '<b>День ' + (i + 1) + '</b><br>накопленный результат: ' + U.sgn(drawPathsSeries[i], 0) + ' п.<br><span style="color:var(--muted)">серые — шумовые миры с нулевым краем</span>'
      });
      const rng = E.mulberry32(21);
      const n = M.diffs.length;
      const stepSd = V.sd(M.diffs);
      const paths = [];
      for (let p = 0; p < 60; p++) {
        let acc = 0;
        const path = [];
        for (let i = 0; i < n; i++) { acc += (rng() * 2 - 1) * stepSd * 1.7; path.push(acc); }
        paths.push(path);
      }
      let drawPathsSeries = [];
      let acc = 0;
      const real = M.diffs.map((d) => (acc += d));
      drawPathsSeries = real;

      const series = [];
      for (let k = 0; k < 8; k++) series.push({ data: paths[k], color: 'rgba(140,150,170,0.35)', width: 1 });
      series.push({ data: real, color: ME, width: 2.4 });
      const band = { p5: [], p95: [] };
      for (let i = 0; i < n; i++) {
        const col = paths.map((p) => p[i]).sort((a, b) => a - b);
        band.p5.push(col[Math.floor(col.length * 0.05)]);
        band.p95.push(col[Math.floor(col.length * 0.95)]);
      }
      series.push({ data: band.p5, color: 'rgba(201,182,255,0.5)', width: 1, dash: [3, 3] });
      series.push({ data: band.p95, color: 'rgba(201,182,255,0.5)', width: 1, dash: [3, 3] });
      c.render({ n, series, hlines: [{ y: 0, color: '#ffffff33', dash: [] }] });

      // Сколько лет нужно — навесная диаграмма по сетке Sharpe
      function drawYears() {
        const SRS = [0.5, 0.75, 1.0, 1.25, 1.5, 2.0, 2.5, 3.0, 4.0];
        const tt3 = 3, tt2 = 2;
        el.querySelector('#s5years').innerHTML =
          '<table class="t"><tr><th>Sharpe</th>' + SRS.map((x) => '<th' + (Math.abs(x - s5.sr) < 0.05 ? ' style="color:var(--accent)"' : '') + '>' + f(x, 2) + '</th>').join('') + '</tr>' +
          '<tr><td>лет до t = 2</td>' + SRS.map((x) => { const y = V.requiredHorizonYears(x, tt2); return '<td>' + f(y, 1) + '</td>'; }).join('') + '</tr>' +
          '<tr><td>лет до t = 3</td>' + SRS.map((x) => { const y = V.requiredHorizonYears(x, tt3); return '<td>' + (y > 20 ? '>20' : f(y, 1)) + '</td>'; }).join('') + '</tr></table>' +
          '<div class="note" style="margin-top:10px">Ваша заявка <b>Sharpe ' + f(s5.sr, 1) + '</b> требует <b>' + (V.requiredHorizonYears(s5.sr, 2) > 60 ? 'очень долго' : f(V.requiredHorizonYears(s5.sr, 2), 1) + ' лет') + '</b> до планки t = 2 и <b>' + (V.requiredHorizonYears(s5.sr, 3) > 60 ? 'очень долго' : f(V.requiredHorizonYears(s5.sr, 3), 1) + ' лет') + '</b> до t = 3. ' +
          (s5.sr >= 3 ? 'Здесь можно пересчитать: Sharpe выше трёх почти всегда означает либо настоящий край, либо недостаточно длинную историю — поздравлять себя рано.' : 'Это не повод не торговать: планка t отражает статистическую уверенность, а не экономическую ценность. Маленький стабильный край можно торговать малым размером, зная, что пока вы «в зоне доказательства».') + '</div>';
      }
      drawYears();

      // Бутстрап гистограмма
      const boot = V.blockBootstrap(M.diffs, { reps: 400, seed: 5, horizon: M.diffs.length, blockLen: 12 });
      const hist = [];
      const lo = Math.min.apply(null, boot.terminals), hi = Math.max.apply(null, boot.terminals);
      const BINS = 24, w = (hi - lo) / BINS || 1;
      for (let i = 0; i < BINS; i++) hist.push(0);
      boot.terminals.forEach((v) => { hist[Math.min(BINS - 1, Math.max(0, Math.floor((v - lo) / w)))]++; });
      const hm = Math.max.apply(null, hist);
      el.querySelector('#s5boot').innerHTML =
        '<div style="display:flex;align-items:flex-end;gap:2px;height:120px">' +
          hist.map((h, i) => {
            const center = lo + (i + 0.5) * w;
            return '<div title="' + f(center, 0) + ' п." style="flex:1;height:' + Math.max(2, Math.round((h / hm) * 118)) + 'px;border-radius:3px 3px 0 0;background:' + (center >= 0 ? ME : BAD) + '"></div>';
          }).join('') +
        '</div>' +
        '<table class="t" style="margin-top:8px"><tr><th>Итог</th><th>Просадка 95%</th><th>P(итог &gt; 0)</th><th>90% интервал</th></tr>' +
        '<tr><td>' + f(boot.terminal.p50, 0) + ' п.</td><td>' + f(boot.dd.p95, 1) + ' п.</td><td><b>' + pct(boot.pPos, 0) + '</b></td><td>' + f(boot.terminal.p5, 0) + ' … ' + f(boot.terminal.p95, 0) + '</td></tr></table>';
      el.querySelector('#s5bootnote').innerHTML = '<b>Что обещает бэктест:</b> 90% пересобранных историй укладываются в ' + f(boot.terminal.p5, 0) + '…' + f(boot.terminal.p95, 0) + ' пунктов. Это и есть <b>' + T('promise_envelope', 'конверт обещаний') + '</b>: живая стратегия, вышедшая за его край, — не «норма», а повод для разбора. Заметьте: бутстрап просадки (' + f(boot.dd.p95, 1) + ' п., 95-й перцентиль) почти всегда глубже исторического MaxDD (' + f(met.maxDD, 1) + ' п.) — вы ещё не видели худшего.' + (met.maxDD > 1e-9 ? ' Отношение ×' + f(boot.dd.p95 / met.maxDD, 2) + ' — нормальная зона 1,5–2.' : '');

      // Перестановки
      const perm = V.permutationTest(M.diffs, { reps: 1200, seed: 9 });
      const rng2 = E.mulberry32(11);
      const permHist = [];
      const NPERM = 600;
      // окно ресэмплинга = вся история (иначе распределение перестановок несравнимо с наблюдаемым средним)
      for (let b = 0; b < NPERM; b++) {
        let s = 0;
        for (let i = 0; i < M.diffs.length; i++) s += (rng2() < 0.5 ? -1 : 1) * M.diffs[i];
        permHist.push(s / M.diffs.length);
      }
      // кадрируем крайние хвосты, чтобы дырки на краях не читались как «данные сломались»
      const sortH = permHist.slice().sort((a, b) => a - b);
      const plo = Math.min(sortH[Math.floor(sortH.length * 0.02)], perm.mean);
      const phi = Math.max(sortH[Math.floor(sortH.length * 0.98)], perm.mean);
      const PB = 26, pw = (phi - plo) / PB || 1e-9;
      const pcounts = new Array(PB).fill(0);
      permHist.forEach((v) => { if (v >= plo && v <= phi) pcounts[Math.min(PB - 1, Math.floor((v - plo) / pw))]++; });
      const pmm = Math.max.apply(null, pcounts);
      el.querySelector('#s5perm').innerHTML =
        '<div style="display:flex;align-items:flex-end;gap:2px;height:120px;position:relative">' +
          pcounts.map((h, i) => {
            const center = plo + (i + 0.5) * pw;
            return '<div title="' + f(center, 2) + '" style="flex:1;height:' + Math.max(2, Math.round((h / pmm) * 118)) + 'px;border-radius:3px 3px 0 0;background:' + (center >= perm.mean ? PRE : '#4a5568') + '"></div>';
          }).join('') +
          '<div style="position:absolute;top:0;bottom:0;left:' + Math.max(0, Math.min(100, ((perm.mean - plo) / (phi - plo)) * 100)) + '%;border-left:2px solid ' + GOLD + '"></div>' +
        '</div>' +
        '<div style="display:flex;justify-content:space-between;font-size:11px;color:var(--muted);margin-top:4px"><span>' + f(plo, 2) + '</span><span style="color:' + GOLD + '">▮ наблюдённое среднее ' + U.sgn(perm.mean, 2) + '</span><span>' + f(phi, 2) + '</span></div>' +
        '<table class="t" style="margin-top:8px"><tr><th>Наблюдённое среднее</th><th>' + T('p_value', 'p-value') + '</th><th>Чтение</th></tr>' +
        '<tr><td>' + U.sgn(perm.mean, 2) + ' п./день</td><td><b>' + f(perm.p, 3) + '</b></td><td>' + (perm.p < 0.05 ? 'знаки не случайны' : 'на таком отрезке неотличимо от случайных знаков') + '</td></tr></table>' +
        '';
      el.querySelector('#s5permnote').innerHTML = '<b>Осторожно с выводом:</b> перестановка знаков разрушает дрожание волатильности и серийность — она проверяет более слабую гипотезу, чем бутстрап. Если перестановки «не значимы», а t-тест и бутстрап «значимы», верьте более строгому и длинному. Если наоборот — пока не торгуйте полным размером: робкая значимость на длинной истории так же подозрительна, как блестящая на короткой.';
    }
  });

  /* =====================================================================
     6. Жизнь после запуска: инкубация, дежурный пульт, рубильник
     ===================================================================== */
  const s6 = { mode: 'healthy', seed: 1, k: 0.4, h: 8, step: 60, reps: 200, matrix: null };
  Z.push({
    id: 'life-after-launch',
    title: 'Жизнь после запуска: инкубация, дежурный пульт и рубильник',
    lead: 'Все предыдущие шесть глав отвечают «стоит ли брать». Эта — что делать, когда взяли: провести инкубацию малым лотом, сверять жизнь с конвертом обещаний, вести дежурный CUSUM и иметь заранее назначенный рубильник. Главный враг здесь — тихое угасание края: оно не выглядит как крупный убыток и потому не видно без процедуры.',
    text: () => `
      <h3>Три режима жизни — и что делать в каждом</h3>
      <ul>
        <li><span class="pill go">инкубация</span> <b>${T('incubation', 'малый лот')}</b>: первые 60–120 дней — четверть-половинный размер. Цель не заработать, а собрать собственную статистику исполнения: проскальзывание, частоту сигналов, расхождение с моделью.</li>
        <li><span class="pill time">наблюдение</span> <b>${T('live_tracking', 'сверка с бэктестом')}</b>: ежедневно копим дневной результат и сравниваем с эталоном бэктеста — средним и разбросом. Расхождение в среднем — «gap», расхождение в разбросе — «мир стал другим».</li>
        <li><span class="pill stop">тревога</span> <b>${T('cusum_live', 'дежурный CUSUM')}</b>: отдельный быстрый детектор. Он копит только <i>отрицательные</i> отклонения от эталона и потому замечает устойчивый сдвиг за недели, а не за год. И у него есть ${T('kill_switch', 'рубильник')}: порог, при пробитии которого торговля останавливается решением, а не паникой.</li>
      </ul>
      <h3>Асимметрия, которую надо увидеть один раз</h3>
      <p>Острый разрыв связи ловится быстро — по одному-двум десяткам дней. А <b>медленное угасание края</b> почти невидимо: день за днём результаты чуть хуже, но каждый отдельный день внутри шума. Так умирают не от удара, а от старости — и дежурный CUSUM здесь систематически опаздывает. Поэтому в пульте ниже два индикатора: быстрый (CUSUM) и медленный (gap-тест и скользящий Sharpe).</p>
      <h3>Ключевая формула дежурного CUSUM</h3>
      <span class="formula">Sₜ = max(0, Sₜ₋₁ − zₜ − k), тревога при Sₜ &gt; h<small>zₜ — дневной результат в единицах σ эталона; k — шумовой допуск (сколько σ считаем ерундой), h — порог тревоги. Мы копим именно «минус z»: нас интересует, насколько результаты стабильно ХУЖЕ эталона. На сетке двенадцати учебных историй k = 0,4σ и h = 8 дали хороший баланс: здоровые пары не тревожатся вовсе, а острый разрыв ловится в среднем за 21 день.</small></span>
      <p>Внизу — полный пульт: пять режимов жизни учебной пары, конверт обещаний, накопленный CUSUM и рубильник с шумовым допуском, которые вы настраиваете сами (h = ваш порог реакции, k = ваша терпимость к шуму). Наведите на график, чтобы увидеть значения в конкретный день, и «сыграйте в дежурного»: где бы вы остановили стратегию и почему.</p>`,
    full: true,
    mount(el) {
      el.innerHTML = `
        <div class="viz">
          <h4>Дежурный пульт: пять режимов жизни одной и той же стратегии</h4>
          <div class="btns" id="l6modes"></div>
          <div class="btns" id="l6seeds" style="margin-top:6px"></div>
          <div id="l6kpi"></div>
          <div id="l6chart"></div>
          <div class="legend">
            <span><i style="background:${ME}"></i>фактическая кривая после запуска</span>
            <span><i style="background:rgba(201,182,255,0.9)"></i>конверт обещаний (бутстрап бэктеста)</span>
            <span><i style="background:${GOLD}"></i>медиана конверта</span>
            <span><i style="background:${BAD}"></i>порог рубильника</span>
          </div>
        </div>
        <div class="viz" style="margin-top:16px">
          <h4>Дежурный CUSUM: накопленное отставание от эталона — и ваш рубильник</h4>
          <div id="l6sl"></div>
          <div id="l6cusum"></div>
          <div id="l6pol"></div>
        </div>
        <div class="viz" style="margin-top:16px">
          <h4>Пульт на пять режимов × двенадцать историй: ложные тревоги против запаздывания</h4>
          <div id="l6matrix"></div>
        </div>`;

      const modes = V.LIVE_MODES;
      el.querySelector('#l6modes').innerHTML = modes.map((m) => '<button class="b' + (m === s6.mode ? ' on' : '') + '" data-m="' + m + '">' + V.LIVE_MODE_NAMES[m] + '</button>').join('');
      const seeds = [1, 2, 3, 4, 5, 6];
      el.querySelector('#l6seeds').innerHTML = seeds.map((sd) => '<button class="b' + (sd === s6.seed ? ' on' : '') + '" data-s="' + sd + '">история #' + sd + '</button>').join('');
      el.querySelector('#l6modes').addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b) return;
        s6.mode = b.dataset.m;
        el.querySelectorAll('#l6modes button').forEach((x) => x.classList.toggle('on', x === b));
        draw();
      });
      el.querySelector('#l6seeds').addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b) return;
        s6.seed = +b.dataset.s;
        el.querySelectorAll('#l6seeds button').forEach((x) => x.classList.toggle('on', x === b));
        draw();
      });

      const chart = A.mkChart(el.querySelector('#l6chart'), 250, {
        tip: (i) => {
          const a = auditNow;
          if (!a) return '';
          return '<b>Жизнь, день ' + (i + 1) + '</b><br>факт: ' + U.sgn(a.cumLive[i], 0) + ' п.<br>' +
            'конверт: ' + f(a.env.dayPct.p5[i], 0) + ' … ' + f(a.env.dayPct.p95[i], 0) + ' п.<br>' +
            'CUSUM: ' + f(a.cusum[i], 2) + (a.alertIdx === i ? '<br><span style="color:' + BAD + '">тревога</span>' : '');
        }
      });
      HV.slider(el.querySelector('#l6sl'), {
        label: 'Порог рубильника h (в σ-днях накопленного отставания)', min: 4, max: 14, step: 1, value: s6.h,
        fmt: (v) => 'h = ' + f(v, 0), onInput: (v) => { s6.h = v; draw(); }
      });
      HV.slider(el.querySelector('#l6sl'), {
        label: 'Шумовой допуск k (сколько σ считаем ерундой)', min: 0.2, max: 0.9, step: 0.1, value: s6.k,
        fmt: (v) => 'k = ' + f(v, 1) + 'σ', onInput: (v) => { s6.k = v; draw(); }
      });
      const cuChart = A.mkChart(el.querySelector('#l6cusum'), 170, {
        tip: (i) => '<b>День ' + (i + 1) + '</b><br>CUSUM: ' + f(auditNow.cusum[i], 2) + ' / порог ' + f(s6.h, 1) + (i === auditNow.alertIdx ? '<br><span style="color:' + BAD + '">здесь пробит порог</span>' : '')
      });
      let auditNow = null;

      function draw() {
        const prep = V.prepareLive(s6.seed, s6.mode, {});
        const pol = V.evaluatePolicy(prep, { k: s6.k, h: s6.h, win: 40 });
        const env = V.blockBootstrap(prep.devDiffs, { reps: s6.reps, seed: s6.seed * 13 + 1, horizon: prep.liveDiffs.length, blockLen: 12 });
        const cumLive = (function () {
          let acc = 0;
          const arr = [];
          prep.liveDiffs.forEach((d) => { acc += d; arr.push(acc); });
          return arr;
        })();
        auditNow = Object.assign({}, prep, pol, { env, cumLive, alertIdx: pol.alertDay });

        const n = prep.liveDiffs.length;
        const series = [
          { data: env.dayPct.p5, color: 'rgba(201,182,255,0.45)', width: 1 },
          { data: env.dayPct.p95, color: 'rgba(201,182,255,0.45)', width: 1 },
          { data: env.dayPct.p50, color: GOLD, width: 1.2, dash: [5, 4] },
          { data: cumLive, color: ME, width: 2.3 }
        ];
        const markers = [];
        if (pol.alertDay !== null) markers.push({ i: pol.alertDay, y: cumLive[pol.alertDay], kind: 'down', color: BAD, size: 7 });
        if (pol.yellowDay !== null) markers.push({ i: pol.yellowDay, y: cumLive[pol.yellowDay], kind: 'ring', color: GOLD, size: 6 });
        chart.render({ n, series, markers, hlines: [{ y: 0, color: '#ffffff33', dash: [] }] });

        const live = pol.expectancyLive, dev = pol.expectancyDev;
        const verdictPill = pol.alertDay === null && pol.yellowDay === null
          ? '<span class="pill go">спокойно</span>'
          : pol.alertDay !== null ? '<span class="pill stop">тревога</span>' : '<span class="pill time">внимание</span>';
        el.querySelector('#l6kpi').innerHTML =
          '<div class="kpis">' +
            '<div class="kpi"><div class="v">' + verdictPill + '</div><div class="l">' + V.LIVE_MODE_NAMES[s6.mode] + '</div><div class="e">история #' + s6.seed + '</div></div>' +
            '<div class="kpi"><div class="v">' + U.sgn(dev, 2) + ' → ' + U.sgn(live, 2) + '</div><div class="l">средний день: бэктест → жизнь</div><div class="e">' + (live >= dev ? 'не хуже эталона' : 'хуже эталона') + '</div></div>' +
            '<div class="kpi"><div class="v">z = ' + f(pol.gapZ, 1) + '</div><div class="l">gap-тест среднего</div><div class="e">p ≈ ' + f(pol.pLive, 3) + '</div></div>' +
            '<div class="kpi"><div class="v">' + (pol.alertDay === null ? '—' : 'день ' + (pol.alertDay + 1)) + '</div><div class="l">первая тревога CUSUM</div><div class="e">k = ' + f(s6.k, 1) + 'σ, h = ' + f(s6.h, 1) + '</div></div>' +
            '<div class="kpi"><div class="v">' + U.sgn(pol.liveTotal, 0) + ' п.</div><div class="l">итог жизни (120 дн.)</div><div class="e">конверт: ' + f(env.terminal.p5, 0) + ' … ' + f(env.terminal.p95, 0) + '</div></div>' +
          '</div>';

        // CUSUM chart + политика
        const cuS = pol.cusum;
        cuChart.render({
          n: cuS.length,
          series: [{ data: cuS, color: cuS[cuS.length - 1] > s6.h ? BAD : PRE, width: 2 }],
          hlines: [
            { y: s6.h, color: BAD, dash: [6, 4], label: 'порог h' },
            { y: s6.h * 0.5, color: GOLD, dash: [2, 4], label: 'внимание' }
          ]
        });
        const everAbove = cuS.some((v) => v > s6.h);
        el.querySelector('#l6pol').innerHTML =
          '<div class="note ' + (everAbove ? 'bad' : '') + '">' +
            '<b>Политика дежурства:</b> k = ' + f(s6.k, 1) + 'σ — сдвиги меньше этого считаем шумом; h = ' + f(s6.h, 1) + ' — порог рубильника. ' +
            (everAbove
              ? 'CUSUM пробил порог: по процедуре — <b>остановка и разбор</b>, а не «ещё неделька, может, отскочит».' 
              : 'Порог не пробит: продолжаем, но помним, что медленные сдвиги CUSUM видит хуже всех — дублируем gap-тестом и скользящим Sharpe.') +
            ' Признаки, которые видны и без CUSUM: проскальзывание выросло больше чем в 1,3× модели, частота сигналов съехала от бэктеста, здоровье связи (глава ' + link('index.html#diag/4', '«Калман и связь»') + ') давно не проверялось.' +
          '</div>';
      }
      draw();

      // Матрица режимов (считается один раз при монтировании)
      const mx = V.liveMatrix({});
      const dot = (m) => ({ healthy: ME, decay: GOLD, vol: PRE, break: BAD, noise: PURP })[m];
      const code = { healthy: 'спокойно', decay: 'медленно', vol: 'шторм', break: 'обрыв', noise: 'шум' };
      el.querySelector('#l6matrix').innerHTML =
        '<table class="t left"><tr><th>Режим</th><th>Тревога за 120 дней</th><th>Медианный день тревоги</th><th>Средний день жизни</th><th>Мёртвых историй</th><th>Рецепт реакции</th></tr>' +
        V.LIVE_MODES.map((m) => {
          const r = mx[m];
          const recipe = {
            healthy: 'жить по плану, инкубацию завершить в штатном темпе',
            decay: 'снизить размер вдвое и пересчитать край; главный сигнал — gap-тест',
            vol: 'сжать размер под волатильность (vol-targeting; он разбирается в главе «Книга и размер позиции»), а не останавливаться',
            break: 'немедленная остановка; пересмотреть связь (ADF/KPSS, CUSUM по остаткам)',
            noise: 'стратегия не должна была родиться: вернуться к валидации, а не к рынку'
          }[m];
          return '<tr><td><b><span style="color:' + dot(m) + '">●</span> ' + r.name + '</b></td><td>' + pct(r.alertShare, 0) + '</td><td>' + (r.medianLag === null ? '—' : 'день ' + Math.round(r.medianLag)) + '</td><td>' + U.sgn(r.medianExp, 2) + ' п./день</td><td>' + pct(r.deadShare, 0) + '</td><td style="font-size:13px;color:var(--text-2)">' + recipe + '</td></tr>';
        }).join('') + '</table>' +
        '<div class="note" style="margin-top:10px"><b>Как читать матрицу (пороги k = 0,4σ, h = 8 — те, с которыми вы только что играли):</b> дежурный CUSUM — прежде всего <b>пожарная сигнализация для острого разрыва</b>: «обрыв» ловится в 100% историй, медианно за 21 день, задолго до крупного убытка по итогу. «Медленно» — его слабое место: угасание замечается лишь в четверти историй и с запаздыванием около 138 дней, поэтому медленный сдвиг ловит сверка с бэктестом (gap-тест), а не лампочка. «Шторм» замечается всегда, но в среднем через два месяца, и правильная реакция — сжать размер под волатильность, а не останавливаться. «Шум» тревожит в трети случаев, и это честно: детектор не обязан спасать стратегию, которая не должна была родиться. «Спокойно» не тревожится ни разу — цена чувствительности платится только там, где вы сами опустите h.</div>';
    }
  });

  /* =====================================================================
     7. Паспорт зрелости: 17 критериев, четыре группы, правило слабого звена
     ===================================================================== */
  const s7 = { scen: 3, policy: 'audit', group: 'all' };
  const dossierCache = {};
  function dossier(i, policy) {
    const key = i + '|' + policy;
    if (!dossierCache[key]) dossierCache[key] = V.buildDossier(i, { policy });
    return dossierCache[key];
  }
  const gradeColor = (g) => ({ A: ME, B: PRE, C: GOLD, D: BAD })[g];

  Z.push({
    id: 'passport',
    title: 'Паспорт зрелости: 17 критериев, оценки A–D и правило слабого звена',
    lead: 'Финальная сборка раздела: сводим всё, что умеем мерить, в одну линейку из четырёх групп. Паспорт не выдумывает чисел — он берёт реальные значения сценариев «Валидации» и показывает, как один и тот же вердикт «PASS» или «красивая история» выглядит, если смотреть не на среднее, а на слабое звено.',
    text: () => `
      <h3>Почему среднее врет, а минимум — нет</h3>
      <p>Средний балл умеет маскировать крупный убыток: стратегия с блестящей статистикой и нулевым процессом (нет журнала экспериментов, нет рубильника) — это не «стратегия с маленьким недостатком», это <b>бомба с длинным фитилём</b>. Поэтому паспорт устроен как <b>${T('grade_weakest', 'правило слабого звена')}</b>: каждая из четырёх групп получает оценку по своему <i>худшему</i> критерию, а итоговая — минимум по группам. Философия — как у ${link('index.html#valid/6', 'проверки допуска')}: шесть замков не заменяются одним хорошим.</p>
      <h3>Откуда взялись пороги</h3>
      <p>Все цифры — <b>ориентиры, а не законы</b>. Они собраны из трёх источников: порогов этого учебника (DSR ≥ 0,95, PBO ≤ 0,50, плато ≥ 70%, стресс ×2), рыночной конвенции (Sharpe 1–2, Calmar ≥ 1, доля издержек &lt; 20%) и асимптотики нормального закона (&laquo;две сигмы&raquo; для t, толщина хвоста ≈ 2σ y колокола). У каждого критерия в таблице — строка «откуда ориентир»: вы можете не согласиться с порогом, но не можете спросить «а почему столько». ${T('strategy_charter', 'Устав стратегии')} важнее паспорта: пороги фиксируют <b>до</b> просмотра результатов, иначе их подберут под красивый график.</p>
      <h3>Два способа смотреть на один и тот же прогон</h3>
      <p>Паспорт умеет показывать «как есть» и «а если срезать углы». Переключатель политик ниже демонстрирует главный парадокс раздела: <b>следование процедуре аудита даёт средний паспорт на слабой статистике, а «яркий пик» — красивую статистику и развалившийся паспорт</b>. Это не баг линейки, это её назначение: показывать, что процедура и результат — разные вещи, и зрелость живёт в процедуре.</p>
      <ul>
        <li><b>Доход и удержание риска</b> — Sharpe, Sortino, Calmar, форма хвоста.</li>
        <li><b>Экономика сделки</b> — ожидание в R, оплата риска, край ÷ издержки (он же запас до безубыточности), доля тонких сделок, захват движения.</li>
        <li><b>Достоверность</b> — t-статистика, бутстрап, просадка-стресс, DSR, PBO, плато.</li>
        <li><b>Жизнь и процесс</b> — экспозиция, концентрация результата, журнал попыток и рубильник.</li>
      </ul>`,
    full: true,
    mount(el) {
      el.innerHTML = `
        <div class="viz">
          <h4>Сводка: пять сценариев «Валидации» × две политики отбора</h4>
          <div class="btns" id="p7scen"></div>
          <div class="btns" id="p7pol" style="margin-top:6px"></div>
          <div id="p7head" style="margin-top:12px"></div>
          <div id="p7groups"></div>
        </div>
        <div class="viz" style="margin-top:16px">
          <h4>Сертификат: 17 критериев с оценками, значениями и обоснованием порогов</h4>
          <p class="cap" style="margin:0 0 8px">Шкала: <b style="color:${ME}">A</b> — зрелый уровень · <b style="color:${PRE}">B</b> — рабочий уровень · <b style="color:${GOLD}">C</b> — допустимо с оговорками · <b style="color:${BAD}">D</b> — стоп-фактор. Итог паспорта — минимум по группам, а не среднее.</p>
          <div class="btns" id="p7filter" style="margin-bottom:10px"></div>
          <table class="t left" id="p7table"></table>
        </div>
        <div class="viz" style="margin-top:16px">
          <h4>Один и тот же прогон — три позиции: «метрики», «процесс», «зрелость»</h4>
          <div id="p7contrast"></div>
        </div>`;

      const SC = [
        { i: 0, name: 'Одинокий пик → аудит идёт на плато' },
        { i: 3, name: 'Устойчивая пара (эталон гейта)' },
        { i: 2, name: 'Утечка на стыке окон' },
        { i: 1, name: 'Чистый шум после 36 попыток' }
      ];
      el.querySelector('#p7scen').innerHTML = SC.map((x) => '<button class="b' + (x.i === s7.scen ? ' on' : '') + '" data-i="' + x.i + '">' + x.name + '</button>').join('');
      el.querySelector('#p7pol').innerHTML =
        '<button class="b on" data-p="audit">Политика аудита (плато / процедура)</button>' +
        '<button class="b" data-p="peak">Политика «яркого пика» (что берёт глаз)</button>';
      el.querySelector('#p7scen').addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b) return;
        s7.scen = +b.dataset.i;
        el.querySelectorAll('#p7scen button').forEach((x) => x.classList.toggle('on', x === b));
        el.querySelector('#p7pol').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x.dataset.p === s7.policy));
        draw();
      });
      el.querySelector('#p7pol').addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b) return;
        s7.policy = b.dataset.p;
        el.querySelectorAll('#p7pol button').forEach((x) => x.classList.toggle('on', x === b));
        // политика «пик» применяется к сценарию 0; для остальных — аудит
        draw();
      });

      const GROUPS = V.PASSPORT_GROUPS;
      el.querySelector('#p7filter').innerHTML =
        '<button class="b on" data-g="all">Все 18</button>' +
        GROUPS.map((g) => '<button class="b" data-g="' + g.id + '">' + g.short + '</button>').join('');
      el.querySelector('#p7filter').addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b) return;
        s7.group = b.dataset.g;
        el.querySelectorAll('#p7filter button').forEach((x) => x.classList.toggle('on', x === b));
        draw();
      });

      function fmtVal(crit, v) {
        if (v === null || v === undefined) return '—';
        if (crit.id === 'process') return (v >= 2 ? 'журнал + рубильник' : v >= 1 ? 'только журнал' : 'ничего');
        if (crit.id === 'exposure') return pct(v, 0);
        if (crit.id === 'plateau' || crit.id === 'pbo' || crit.id === 'dsr' || crit.id === 'bootP' || crit.id === 'concentration' || crit.id === 'thinShare' || crit.id === 'capture') return f(v * 100, 0) + '%';
        if (crit.id === 'tail') return f(v, 2) + ' ' + crit.unit;
        return f(v, crit.id === 'tstat' ? 2 : 2) + (crit.unit ? ' ' + crit.unit : '');
      }

      function draw() {
        const D = dossier(s7.scen, s7.policy);
        const p = D.passport;
        const v = D.values;
        const vd = D.detail;

        const headColor = gradeColor(p.grade);
        el.querySelector('#p7head').innerHTML =
          '<div class="kpis">' +
            '<div class="kpi"><div class="v" style="color:' + headColor + '">' + p.grade + '</div><div class="l">итог: слабое звено</div><div class="e">' + (p.weak.length ? 'слабые: ' + p.weak.slice(0, 2).join('; ') : 'все группы на уровне') + '</div></div>' +
            '<div class="kpi"><div class="v">' + f(p.score, 2) + ' / 4</div><div class="l">средний балл (справочно)</div><div class="e">по нему итог НЕ ставится</div></div>' +
            '<div class="kpi"><div class="v">' + (s7.policy === 'peak' ? 'пик' : 'аудит') + '</div><div class="l">политика отбора</div><div class="e">' + (s7.policy === 'peak' ? '«яркий пик» сетки' : 'центр плато / процедура гейта') + '</div></div>' +
            '<div class="kpi"><div class="v">' + vd.sampleTrades + '</div><div class="l">сделок в банке</div><div class="e">' + D.seeds.length + ' историй, медиана метрик</div></div>' +
          '</div>' +
          '<div class="note" style="margin-top:10px">' + D.scenNote + '</div>';

        // Блоки-группы
        el.querySelector('#p7groups').innerHTML = '<div class="kpis" style="grid-template-columns:repeat(4,1fr)">' +
          p.perGroup.map((g) => {
            const c = gradeColor(g.grade);
            return '<div class="kpi" style="border-left:3px solid ' + c + '"><div class="v" style="color:' + c + '">' + g.grade + '</div><div class="l">' + g.name + '</div><div class="e">слабое: ' + g.worst + ' · балл ' + f(g.score, 1) + '/4</div></div>';
          }).join('') + '</div>';

        // Таблица
        const rows = V.PASSPORT_CRITERIA.filter((c) => s7.group === 'all' || c.g === s7.group);
        el.querySelector('#p7table').innerHTML =
          '<tr><th>Критерий</th><th>Значение</th><th>Оценка</th><th>Как считается</th><th>Откуда ориентир и пороги</th></tr>' +
          rows.map((c) => {
            const val = v[c.id];
            const gr = p.perCrit.find((x) => x.id === c.id);
            const cutsTxt = c.id === 'process' ? 'A: журнал+рубильник · B/C: по половине'
              : c.dir === 'up'
                ? 'A ≥ ' + c.cuts[0] + (c.unit ? ' ' + c.unit : '') + ' · B ≥ ' + c.cuts[1] + ' · C ≥ ' + c.cuts[2]
                : 'A ≤ ' + c.cuts[0] + (c.unit ? ' ' + c.unit : '') + ' · B ≤ ' + c.cuts[1] + ' · C ≤ ' + c.cuts[2];
            return '<tr style="vertical-align:top;border-bottom:1px solid var(--line-soft)">' +
              '<td><b>' + c.name + '</b><br><span style="color:var(--muted);font-size:12px">' + (GROUPS.find((g) => g.id === c.g) || {}).short + '</span></td>' +
              '<td style="font-size:15px">' + fmtVal(c, val) + '</td>' +
              '<td><span style="color:' + gradeColor(gr.grade) + ';font-weight:700;font-size:16px">' + gr.grade + '</span></td>' +
              '<td style="font-size:13px;color:var(--text-2);max-width:260px">' + c.how + '</td>' +
              '<td style="font-size:12.5px;color:var(--muted);max-width:300px">' + c.src + '<br><b style="color:var(--text-2)">' + cutsTxt + '</b></td>' +
              '</tr>';
          }).join('');

        // Контраст «метрики vs процесс vs зрелость» на этой же сводке
        el.querySelector('#p7contrast').innerHTML =
          '<table class="t left"><tr><th>Позиция</th><th>Что видно</th><th>Вердикт</th></tr>' +
          '<tr><td><b>Оптимист-метрики</b></td><td>Sharpe ' + (v.sr === null ? '—' : f(v.sr)) + ', ожидание ' + (v.expR === null ? '—' : f(v.expR) + 'R') + ', DSR ' + (v.dsr === null ? '—' : f(v.dsr)) + '</td><td>' + (v.sr > 1 ? '<span class="pill go">выглядит сильно</span>' : '<span class="pill stop">не тянет</span>') + '</td></tr>' +
          '<tr><td><b>Скептик-процесс</b></td><td>' + (v.process >= 2 ? 'журнал попыток ведётся, рубильник назначен, инкубация пройдена' : v.process >= 1 ? 'журнал есть, рубильника и инкубации нет' : 'ни журнала, ни рубильника, ни плана жизни') + '</td><td>' + (v.process >= 2 ? '<span class="pill go">готов к работе</span>' : v.process >= 1 ? '<span class="pill time">жизнь не спланирована</span>' : '<span class="pill stop">процесса нет</span>') + '</td></tr>' +
          '<tr><td><b>Зрелость-паспорт</b></td><td>слабое звено: ' + (p.weak[0] || 'нет') + '</td><td><span style="color:' + headColor + ';font-weight:700;font-size:16px">' + p.grade + '</span></td></tr>' +
          '</table>' +
          '<div class="note" style="margin-top:10px">Проведите пальцем по переключателю политик: у <b>«пика»</b> Sharpe может быть выше, но группа «достоверность» падает с A до D (плато 32%, DSR → 0). Паспорт показывает то, что метрики скрывают: <b>яркость и зрелость — ортогональные свойства</b>. ' +
          'И финальная честность из README: данные здесь синтетические и возврат к среднему заложен генератором — поэтому «B» в этом учебнике не значит «торгуй», а значит «прошёл все проверки, которые смог придумать автор».' + '</div>';
      }
      draw();
    }
  });
})();
