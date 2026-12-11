/* Практика: ручная арифметика, совместная калибровка скана, каузальный вход и проверка на учебных данных по общему протоколу (#107). */
(function () {
  'use strict';
  const A = window.App, U = window.UI, T = A.T, E = window.Engine, HV = window.HV;
  const Z = (window.HZSCREENS = window.HZSCREENS || []);
  const X = window.Experiments;
  const SEEDS11 = [1, 2, 3, 4, 5, 6, 7, 11, 13, 21, 42];
  const C = U.COLORS;
  const H = E.HORIZON_GRID;
  const SCALE_LOOKBACK = 20;
  const ALPHA = 0.10;
  const MIN_REFERENCE_WINDOWS = 30;
  const MIN_CALIBRATION_BARS = 30;
  const f = (v, d) => U.fmt(v, d === undefined ? 2 : d);
  const pct = (v, d) => Number.isFinite(v) ? f(v * 100, d === undefined ? 1 : d) + '%' : '—';
  const col = (x, d) => '<span class="' + (x >= 0 ? 'pos' : 'neg') + '">' + U.sgn(x, d === undefined ? 2 : d) + '</span>';

  function makeStudy(data) {
    const series = data.spread;
    const hMax = Math.max.apply(null, H);
    const blockedSteps = Number.isInteger(data.rollAt) ? [data.rollAt] : [];
    const scaleOpts = { blockedSteps };
    const scales = E.causalMoveScale(series, SCALE_LOOKBACK, 'mad', scaleOpts);
    // Separate the windows as well as the scale lookback at each split.
    const gap = hMax + SCALE_LOOKBACK + 1;
    const trainEnd = Math.floor(series.length * 0.30);
    const calFrom = trainEnd + gap;
    const calTo = Math.floor(series.length * 0.62);
    const testFrom = calTo + gap;
    const train = E.horizonObservations(series, scales, H, Object.assign({ toT: trainEnd }, scaleOpts));
    const rawReference = E.fitHorizonReference(train, H);
    const reference = { horizons: H.slice(), byH: {} };
    H.forEach((h) => {
      const values = rawReference.byH[h] || [];
      reference.byH[h] = values.length >= MIN_REFERENCE_WINDOWS ? values : [];
    });
    const quarantineBars = Math.max(hMax + SCALE_LOOKBACK, 30);
    const quarantineEnd = blockedSteps.length ? blockedSteps[0] + quarantineBars : null;
    const isQuarantined = (t) => blockedSteps.some((step) => t >= step && t < step + quarantineBars);
    const emptyScan = (t) => ({ t, rows: [], lowerScore: null, upperScore: null, lowerH: null, upperH: null });
    const scanAt = (t, horizons) => {
      const scanHorizons = horizons || H;
      if (isQuarantined(t)) return emptyScan(t);
      const scan = E.horizonScanAt(series, scales, scanHorizons, t, reference, scaleOpts);
      return scan.rows.length === scanHorizons.length ? scan : emptyScan(t);
    };
    const cal = [];
    for (let t = calFrom; t <= calTo; t++) cal.push(scanAt(t));
    const overall = (x) => x && Number.isFinite(x.lowerScore) && Number.isFinite(x.upperScore)
      ? Math.min(x.lowerScore, x.upperScore) : null;
    const threshold = E.calibrateScanThreshold(cal.map(overall), ALPHA, MIN_CALIBRATION_BARS);
    const test = [];
    for (let t = testFrom; t < series.length; t++) test.push(scanAt(t));
    return { data, series, scales, train, reference, rawReference, cal, test, trainEnd, calFrom, calTo, testFrom, threshold, overall, blockedSteps, quarantineEnd, isQuarantined, scanAt };
  }

  function bestSide(scan) {
    if (!scan || !Number.isFinite(scan.lowerScore) || !Number.isFinite(scan.upperScore)) return null;
    return scan.lowerScore <= scan.upperScore
      ? { direction: 1, h: scan.lowerH, score: scan.lowerScore }
      : { direction: -1, h: scan.upperH, score: scan.upperScore };
  }

  function signalAt(study, t, side, extra) {
    const picked = side || bestSide(E.horizonScanAt(study.series, study.scales, H, t, study.reference));
    if (!picked || !picked.h) return null;
    const start = t - picked.h;
    return Object.assign({
      direction: picked.direction,
      h: picked.h,
      startValue: study.series[start],
      scale: study.scales[start]
    }, extra || {});
  }

  function blankSignals(n) { return new Array(n).fill(null); }

  function makeScanSignals(study, options) {
    const o = Object.assign({ confirmed: false, maxHorizon: Infinity }, options || {});
    const signals = blankSignals(study.series.length);
    if (!Number.isFinite(study.threshold)) return signals;
    for (let t = study.testFrom; t < study.series.length; t++) {
      const scan = study.scanAt(t);
      const side = bestSide(scan);
      if (!side || !(study.overall(scan) <= study.threshold) || side.h > o.maxHorizon) continue;
      if (o.confirmed) {
        const step = study.series[t] - study.series[t - 1];
        if (!(side.direction === 1 ? step > 0 : step < 0)) continue;
      }
      signals[t] = signalAt(study, t, side);
    }
    return signals;
  }

  function makeSingleHSignals(study, horizon) {
    const signals = blankSignals(study.series.length);
    const ref = study.reference.byH[horizon] || [];
    const lower = E.empiricalQuantile(ref, ALPHA), upper = E.empiricalQuantile(ref, 1 - ALPHA);
    if (lower === null || upper === null) return signals;
    for (let t = study.testFrom; t < study.series.length; t++) {
      if (study.isQuarantined(t)) continue;
      const scan = study.scanAt(t, [horizon]);
      const row = scan.rows[0];
      if (!row) continue;
      if (row.y <= lower) signals[t] = signalAt(study, t, { direction: 1, h: horizon });
      else if (row.y >= upper) signals[t] = signalAt(study, t, { direction: -1, h: horizon });
    }
    return signals;
  }

  function makeZSignals(study) {
    const signals = blankSignals(study.series.length);
    const z = E.rolling(study.series, 30);
    for (let t = study.testFrom; t < study.series.length; t++) {
      if (study.isQuarantined(t) || z.z[t] === null || !Number.isFinite(z.std[t]) || z.std[t] <= 0) continue;
      if (z.z[t] <= -2) signals[t] = { direction: 1, h: 16, startValue: z.mean[t], targetValue: z.mean[t], scale: z.std[t] };
      else if (z.z[t] >= 2) signals[t] = { direction: -1, h: 16, startValue: z.mean[t], targetValue: z.mean[t], scale: z.std[t] };
    }
    return signals;
  }

  function alarmStats(scans, cutoff, overall) {
    let valid = 0, bars = 0, episodes = 0, previousAlarm = false;
    if (!Number.isFinite(cutoff)) return { rate: null, bars: null, episodes: null, valid: 0 };
    scans.forEach((scan) => {
      const score = overall(scan);
      const usable = Number.isFinite(score);
      const alarm = usable && score <= cutoff;
      if (usable) {
        valid++;
        if (alarm) {
          bars++;
          if (!previousAlarm) episodes++;
        }
      }
      previousAlarm = alarm;
    });
    return { rate: valid ? bars / valid : null, bars, episodes, valid };
  }

  function studySummary(study) {
    const naive = alarmStats(study.cal, ALPHA, study.overall);
    const calibrated = alarmStats(study.cal, study.threshold, study.overall);
    const oos = alarmStats(study.test, study.threshold, study.overall);
    return { naive, calibrated, oos };
  }

  function signalStats(signals, from, to) {
    let bars = 0, episodes = 0, previous = false;
    for (let t = Math.max(0, from); t <= Math.min(to, signals.length - 1); t++) {
      const active = !!signals[t];
      if (active) {
        bars++;
        if (!previous) episodes++;
      }
      previous = active;
    }
    return { bars, episodes };
  }

  /* ---------- 5. Ручной расчёт на одном баре ---------- */
  Z.push({
    id: 'manual-bar',
    title: 'Ручной расчёт: один бар, два горизонта',
    lead: 'Сначала посчитаем движение в пунктах и в единицах масштаба. Затем увидим, почему сама величина Δ/масштаб ещё не говорит, насколько движение необычно.',
    text: () => `
      <h3>До перцентиля — простая арифметика</h3>
      <p>Возьмём ряд <code>100 → 98 → 99 → 94 → 96</code>. На отметке 94:</p>
      <ul>
        <li>за один бар: <code>94 − 99 = −5</code>;</li>
        <li>за три бара: <code>94 − 100 = −6</code>.</li>
      </ul>
      <p>Если фоновый масштаб в начале обоих интервалов равен 2 пунктам, получаем <code>−2,5</code> и <code>−3</code> масштаба. Но какое из них реже — это уже вопрос к историческому распределению каждого горизонта.</p>
      <div class="note warn"><b>Не подглядываем:</b> значение 96 появилось позже отметки 94. Оно не может подтвердить решение, которое принималось на 94.</div>`,
    mount(el) {
      el.innerHTML = `
        <div class="viz">
          <h4>Ряд значений и расчёт в точке 94</h4>
          <div class="legend"><span><i style="background:${C.spread}"></i>цена спреда</span><span><i style="background:${C.exit}"></i>будущее значение — ещё неизвестно при сигнале</span></div>
          <div id="manual-chart"></div>
          <table class="t" style="margin-top:10px">
            <tr><th>Горизонт h</th><th>Старт</th><th>Конец</th><th>ΔₕS</th><th>Масштаб в начале</th><th>Δ ÷ масштаб</th><th>Что ещё нужно?</th></tr>
            <tr><td>1 бар</td><td>99</td><td><b>94</b></td><td>−5</td><td>2</td><td><b>−2,5</b></td><td>исторический ранг для h=1</td></tr>
            <tr><td>3 бара</td><td>100</td><td><b>94</b></td><td>−6</td><td>2</td><td><b>−3,0</b></td><td>исторический ранг для h=3</td></tr>
          </table>
          <div class="note" style="margin-top:10px"><b>Перцентиль нельзя угадать по одной точке.</b> Для этого движения сравнение будет честным только с прошлыми наблюдениями такого же горизонта и масштаба.</div>
        </div>`;
      const values = [100, 98, 99, 94, 96];
      const chart = A.mkChart(el.querySelector('#manual-chart'), 220, { xfmt: (i) => 't' + i });
      chart.render({ n: values.length, cursor: 3, markers: [
        { i: 3, y: 94, kind: 'down', color: C.down, size: 7 },
        { i: 4, y: 96, kind: 'ring', color: C.exit, size: 7 }
      ], series: [{ data: values, color: C.spread, width: 2.3 }] });
    }
  });

  /* ---------- 6. Совместная калибровка нескольких горизонтов ---------- */
  Z.push({
    id: 'joint-scan',
    title: 'Один момент — несколько горизонтов',
    lead: 'Если проверять много порогов одновременно, правило «достаточно пробить любой» выдаёт тревоги чаще, чем отдельный перцентиль. Частоту нужно измерять для всего сканирования.',
    text: () => `
      <h3>Поточечные пороги не задают частоту общего сигнала</h3>
      <p>Для каждого горизонта можно оценить исторический ранг текущего изменения. Затем скан выбирает самый редкий ранг. Но порог 10% отдельно на каждом горизонте <i>не означает</i>, что весь скан сработает на 10% баров.</p>
      <p>Калибровка здесь эмпирическая: сначала оцениваем распределения на раннем участке, затем на отдельном последовательном участке смотрим распределение минимума рангов по всей сетке. Порог общего скана выбирается уже из этого распределения.</p>
      <div class="note warn">Соседние горизонты зависимы, а соседние моменты времени тоже перекрываются. Поэтому не применяем формулу для независимых тестов как готовую поправку и отдельно считаем тревоги по барам и новые эпизоды.</div>`,
    mount(el) {
      el.innerHTML = `
        <div class="viz">
          <h4>Скан квантильных рангов на учебной истории</h4>
          <div class="btns" id="scan-case" style="margin-bottom:8px"></div>
          <div id="scan-time"></div>
          <div id="scan-kpi" style="margin:10px 0"></div>
          <h4>Ранги по горизонтам в выбранный момент</h4><div id="radar-chart"></div>
          <h4 style="margin-top:12px">Минимальный ранг всего скана во времени</h4><div id="score-chart"></div>
          <div id="scan-note" class="note" style="margin-top:10px"></div>
        </div>`;
      let scenario = 'shock', currentT = 330, study;
      const caseEl = el.querySelector('#scan-case');
      caseEl.innerHTML = E.HORIZON_SCENARIOS.map((s) => '<button class="b' + (s.id === scenario ? ' on' : '') + '" data-id="' + s.id + '">' + s.name + '</button>').join('');
      const radar = A.mkChart(el.querySelector('#radar-chart'), 200, { xfmt: (i) => String(H[Math.max(0, Math.min(H.length - 1, i))]) });
      const score = A.mkChart(el.querySelector('#score-chart'), 170, {});
      HV.slider(el.querySelector('#scan-time'), {
        label: 'Момент для разбора', min: 313, max: 419, step: 1, value: currentT,
        fmt: (v) => 'бар ' + (v + 1),
        onInput: (v) => { currentT = v; draw(); }
      });
      caseEl.addEventListener('click', (ev) => {
        const b = ev.target.closest('button[data-id]');
        if (!b) return;
        scenario = b.dataset.id;
        caseEl.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
        draw();
      });
      function draw() {
        const data = E.genHorizonScenario(7, scenario, { n: 420, shockAt: 330, breakAt: scenario === 'roll' ? 330 : 235 });
        study = makeStudy(data);
        currentT = Math.max(study.testFrom, Math.min(study.series.length - 1, currentT));
        const scan = study.scanAt(currentT);
        const referenceRows = H.flatMap((h) => (study.reference.byH[h] || []).map((y) => ({ h, y })));
        const envelope = E.horizonEnvelope(referenceRows, H, ALPHA, 1 - ALPHA);
        const currentByH = H.map((h) => scan.rows.find((r) => r.h === h));
        const values = currentByH.map((r) => r ? r.y : null);
        const lower = envelope.map((r) => r.lower), upper = envelope.map((r) => r.upper);
        radar.render({ n: H.length, hlines: [{ y: 0, color: '#ffffff24', dash: [3, 4] }], series: [
          { data: lower, color: C.down, width: 1.5, dash: [4, 3] },
          { data: upper, color: C.up, width: 1.5, dash: [4, 3] },
          { data: values, color: C.spread, width: 2.3 }
        ] });
        const scores = new Array(study.series.length).fill(null);
        study.test.forEach((x) => { if (x.t <= currentT) scores[x.t] = study.overall(x); });
        const quarantineSpans = study.blockedSteps.map((step) => ({ i0: step, i1: Math.min(scores.length - 1, study.quarantineEnd - 1), color: '#ff6b6b18' }));
        score.render({ n: scores.length, x0: study.testFrom, x1: currentT, spans: quarantineSpans, hlines: Number.isFinite(study.threshold) ? [{ y: study.threshold, color: C.exit, dash: [5, 4], label: 'порог общего скана' }] : [], cursor: currentT, series: [{ data: scores, color: C.mean, width: 1.8 }] });
        const rates = studySummary(study);
        const h = bestSide(scan);
        const rareRank = h ? h.score : null;
        const calibrated = Number.isFinite(study.threshold);
        const hasScore = Number.isFinite(rareRank);
        const flagged = calibrated && hasScore && rareRank <= study.threshold;
        const verdict = !calibrated ? 'НЕТ ДАННЫХ' : !hasScore ? 'НЕТ ОЦЕНКИ' : (flagged ? 'АНОМАЛИЯ' : 'внутри порога');
        const verdictColor = !calibrated || !hasScore ? C.neutral : (flagged ? C.down : C.up);
        el.querySelector('#scan-kpi').innerHTML = '<div class="kpis">' +
          '<div class="kpi"><div class="v">' + pct(rareRank) + '</div><div class="l">самый редкий ранг</div><div class="e">h = ' + (h ? h.h : '—') + '</div></div>' +
          '<div class="kpi"><div class="v">' + pct(study.threshold) + '</div><div class="l">порог всего скана</div><div class="e">из калибровочной истории</div></div>' +
          '<div class="kpi"><div class="v" style="color:' + verdictColor + '">' + verdict + '</div><div class="l">вердикт выбранного бара</div><div class="e">это ещё не торговое решение</div></div>' +
          '</div>';
        if (!calibrated) {
          el.querySelector('#scan-note').innerHTML = '<b>Недостаточно данных для общей калибровки.</b> Нужны как минимум ' + MIN_CALIBRATION_BARS + ' корректных баров калибровочного фрагмента и не менее ' + MIN_REFERENCE_WINDOWS + ' обучающих окон на доступный горизонт. Сейчас порог не подставляется и сигнал не выдаётся.';
        } else {
          const unavailable = hasScore ? '' : '<br><b>Выбранный бар не оценивается.</b> ' + (study.isQuarantined(currentT)
            ? 'Это известная граница ролла и период разогрева масштаба: окно пересекает смену серии или ещё содержит её ступеньку. Карантин — не автоматический детектор ролла; в реальном потоке расписание и корректировку серии нужно знать заранее.'
            : 'На одном из горизонтов нет надёжной шкалы или обучающей опоры; неполный набор не подменяется сканом с меньшим числом горизонтов.');
          el.querySelector('#scan-note').innerHTML = 'На калибровочном фрагменте наивное правило «любой горизонт ниже 10-го перцентиля» сработало на <b>' + pct(rates.naive.rate) + '</b> баров (' + rates.naive.bars + ' баров, ' + rates.naive.episodes + ' эпизодов из ' + rates.naive.valid + ' пригодных); совместный порог — <b>' + pct(rates.calibrated.rate) + '</b> (' + rates.calibrated.bars + ' баров, ' + rates.calibrated.episodes + ' эпизодов из ' + rates.calibrated.valid + ' пригодных). На отложенном тесте — <b>' + pct(rates.oos.rate) + '</b> (' + rates.oos.bars + ' тревожных баров, ' + rates.oos.episodes + ' эпизодов из ' + rates.oos.valid + ' пригодных баров). Перекрывающиеся окна делают соседние сигналы зависимыми; эпизод — одна непрерывная серия тревог. Новая выборка может дать другую частоту.' + unavailable;
        }
      }
      draw();
    }
  });

  /* ---------- 7. От аномалии к сделке ---------- */
  Z.push({
    id: 'event-to-trade',
    title: 'От тревоги к сделке: что уже известно?',
    lead: 'Порог отмечает необычное движение. Вход — отдельное решение с отдельной временной отметкой: сначала движение стало известно, затем появилось подтверждение, и только потом возможна цена исполнения.',
    text: () => `
      <h3>Не ставим точку входа задним числом</h3>
      <ol>
        <li><b>Пробой конверта:</b> изменение необычно для истории; это тревога, не обещание отскока.</li>
        <li><b>Подтверждение замедления:</b> например, после падения появляется закрытие выше предыдущего. Только на этом закрытии условие уже наблюдаемо.</li>
        <li><b>Исполнение:</b> при закрытиях баров модель может войти не раньше следующего доступного закрытия.</li>
      </ol>
      <p>First-passage отвечает, когда достигнут барьер. ε-просадка может отметить дно только после достаточного отскока. Это разные часы события.</p>
      <p>Подробный автомат входа по Δz уже разобран в разделе <a href="#tactics/3" style="color:var(--accent)">«Приёмы → Вход на развороте»</a>; здесь сравниваем только часы сигнала, подтверждения и исполнения. Даже подтверждённый отскок не снимает защитные вето: связь должна быть здорова, котировки свежими, а времени до экспирации должно хватать для выбранного горизонта.</p>
      <div class="note warn">Потолок горизонта — лишь ограничитель сканирования. Он не выявляет слом связи: нужен отдельный фильтр здоровья пары, а издержки и качество котировок проверяются до сделки.</div>`,
    mount(el) {
      el.innerHTML = `
        <div class="viz">
          <h4>Одна история: удар, ожидание отскока и доступное исполнение</h4>
          <div class="btns" id="entry-mode" style="margin-bottom:8px">
            <button class="b on" data-mode="immediate">Войти по тревоге</button>
            <button class="b" data-mode="confirmed">Ждать закрытия вверх</button>
          </div>
          <div class="btns" id="event-gates" style="margin-bottom:8px">
            <button class="b on" data-gate="healthy">Здоровье связи: OK</button>
            <button class="b on" data-gate="fresh">Котировки: свежие</button>
            <button class="b on" data-gate="expiry">Времени до экспирации хватает</button>
          </div>
          <div id="event-chart"></div>
          <div id="event-table" style="overflow:auto;margin-top:10px"></div>
          <div id="event-note" class="note" style="margin-top:10px"></div>
        </div>`;
      let mode = 'immediate';
      const gates = { healthy: true, fresh: true, expiry: true };
      const gateLabels = {
        healthy: ['Связь: высокий риск слома', 'Здоровье связи: OK'],
        fresh: ['Котировки: несвежие', 'Котировки: свежие'],
        expiry: ['До экспирации мало времени', 'Времени до экспирации хватает']
      };
      const d = E.genHorizonScenario(7, 'shock', { n: 420, shockAt: 330 });
      const study = makeStudy(d);
      const s = d.spread, scales = study.scales;
      const trigger = d.shockAt;
      let confirm = trigger + 1;
      while (confirm < Math.min(s.length - 2, trigger + 8) && !(s[confirm] - s[confirm - 1] > 0)) confirm++;
      const confirmed = s[confirm] - s[confirm - 1] > 0;
      const scan = study.scanAt(trigger);
      const picked = bestSide(scan) || { direction: 1, h: 1, score: null };
      const anomaly = Number.isFinite(study.threshold) && Number.isFinite(study.overall(scan)) && study.overall(scan) <= study.threshold;
      const h = picked.h || 1, startIdx = Math.max(0, trigger - h), startValue = s[startIdx], triggerScale = scales[startIdx];
      const targetValue = s[trigger] + 0.5 * (startValue - s[trigger]);
      const chart = A.mkChart(el.querySelector('#event-chart'), 230, {});
      function paintGates() {
        el.querySelectorAll('#event-gates button[data-gate]').forEach((b) => {
          const ok = gates[b.dataset.gate];
          b.classList.toggle('on', ok);
          b.textContent = gateLabels[b.dataset.gate][ok ? 1 : 0];
          b.setAttribute('aria-pressed', String(ok));
        });
      }
      el.querySelector('#entry-mode').addEventListener('click', (ev) => {
        const b = ev.target.closest('button[data-mode]');
        if (!b) return;
        mode = b.dataset.mode;
        el.querySelectorAll('#entry-mode button').forEach((x) => x.classList.toggle('on', x === b));
        draw();
      });
      el.querySelector('#event-gates').addEventListener('click', (ev) => {
        const b = ev.target.closest('button[data-gate]');
        if (!b) return;
        gates[b.dataset.gate] = !gates[b.dataset.gate];
        paintGates();
        draw();
      });
      function draw() {
        const selected = mode === 'immediate' ? trigger : confirm;
        const gatesOk = Object.keys(gates).every((key) => gates[key]);
        const modeReady = mode === 'immediate' || confirmed;
        const canTrade = anomaly && gatesOk && modeReady;
        const signals = blankSignals(s.length);
        if (canTrade) signals[selected] = {
          direction: picked.direction,
          h,
          startValue,
          targetValue,
          scale: Number.isFinite(triggerScale) ? triggerScale : Math.max(Math.abs(s[trigger] - startValue), 1)
        };
        const result = E.backtestHorizonSignals(s, signals, { delay: 1, cost: 0.5, recovery: 0.5, stopScale: 2, stopFraction: 0.5, maxHold: 16 });
        const trade = result.trades[0] || null;
        const markers = [
          { i: trigger, y: s[trigger], kind: anomaly ? 'down' : 'ring', color: anomaly ? C.down : C.neutral, size: 7 }
        ];
        if (confirmed) markers.push({ i: confirm, y: s[confirm], kind: 'ring', color: C.exit, size: 7 });
        if (trade) {
          markers.push({ i: trade.entryIdx, y: trade.entry, kind: 'up', color: C.up, size: 7 });
          markers.push({ i: trade.exitIdx, y: trade.exit, kind: 'cross', color: trade.reason === 'stop' ? C.down : C.mean, size: 7 });
        }
        chart.render({ n: s.length, x0: trigger - 18, x1: Math.min(s.length - 1, trigger + 32), spans: [{ i0: trigger, i1: Math.min(s.length - 1, trigger + 8), color: '#ffd16614' }], markers, series: [{ data: s, color: C.spread, width: 2 }] });
        let decisionText = !Number.isFinite(study.threshold) ? 'Нет калибровки — вход запрещён.'
          : !anomaly ? 'Общий порог скана не пробит — входа нет.'
            : !modeReady ? 'Отскок ещё не подтверждён — ждём или отменяем наблюдение.'
              : !gatesOk ? 'Сигнал есть, но защитный гейт отменил ордер.'
                : 'Сигнал принят; исполнение возможно только на следующем закрытии.';
        const rows = [
          ['Пробой/тревога', trigger, s[trigger], anomaly ? 'Общий порог скана пробит; это ещё не сделка.' : 'Изменение измерено, но порог тревоги не подтверждён.'],
          ['Подтверждение вверх', confirm, s[confirm], confirmed ? 'Закрытие выше предыдущего уже наблюдаемо.' : 'В заданном окне подтверждения не было.'],
          ['Решение по выбранному правилу', selected, s[selected], decisionText],
          ['Самая ранняя цена исполнения', selected + 1, s[selected + 1], canTrade ? 'Следующее закрытие после решения; не предыдущий минимум.' : 'Показано для сравнения; ордер не выставлен.']
        ];
        if (trade) rows.push(['Выход симулятора', trade.exitIdx, trade.exit, trade.reason + ', чистый результат ' + f(trade.net) + ' п. после издержек']);
        else if (canTrade && result.skipped) rows.push(['Вход отменён симулятором', selected + 1, s[selected + 1], 'Цена уже прошла учебную цель до доступного исполнения.']);
        el.querySelector('#event-table').innerHTML = '<table class="t"><tr><th>Событие</th><th>Бар</th><th>Спред</th><th>Что известно</th></tr>' + rows.map((r) => '<tr><td>' + r[0] + '</td><td>' + (r[1] + 1) + '</td><td>' + f(r[2]) + '</td><td>' + r[3] + '</td></tr>').join('') + '</table>';
        const rare = Number.isFinite(picked.score) ? pct(picked.score) + ' по h=' + h : 'нет оценки';
        el.querySelector('#event-note').innerHTML = '<b>Редкость по обучающей истории:</b> ' + rare + '; порог общего скана — ' + pct(study.threshold) + '. <b>Сигнал, фильтр и сделка разделены:</b> красный маркер — подтверждённая общим сканом тревога, жёлтый — наблюдаемый отскок, зелёный — допустимое исполнение. Если общий порог не пробит, маркер серый. Гейты можно выключить, чтобы увидеть отмену. Учебная симуляция по закрытиям не моделирует внутрибараное исполнение.';
      }
      paintGates();
      draw();
    }
  });

  /* ---------- 8. Проверка на учебных данных ---------- */
  Z.push({
    id: 'horizon-verdict',
    title: 'Проверка на учебных данных: редкость не равна преимуществу',
    lead: 'Сравним несколько способов находить крайние движения на одной и той же учебной истории, а затем на 11 историях подряд, с разбросом и сравнением с базовой линией «Z-score (уровень)»; сценарий «Случайный ход» — «не в духе метода». Все параметры калибруются до тестового участка, сделки входят не раньше следующего бара, а издержки показываются отдельно.',
    full: true,
    mount(el) {
      el.innerHTML = `
        <div class="viz">
          <div class="btns" id="verdict-case" style="margin-bottom:8px"></div>
          <div class="btns" id="verdict-seed" style="margin-bottom:8px"></div>
          <div id="verdict-cost"></div>
          <p id="verdict-scenario" class="cap" style="margin:8px 0"></p>
          <div class="legend"><span><i style="background:#5aa9ff"></i>обучение</span><span><i style="background:#ffd166"></i>калибровка</span><span><i style="background:${C.spread}"></i>тестовый ряд</span><span><i style="background:${C.up}"></i>цветные маркеры — тревоги методов</span><span><i style="background:#ff6b6b"></i>карантин ролла (только в соответствующем сценарии)</span></div>
          <div id="verdict-chart"></div>
          <div id="verdict-table" style="overflow:auto;margin-top:10px"></div>
          <h4 style="margin:14px 0 6px">Разброс по 11 историям выбранного сценария и разница с базовой линией «Z-score (уровень)»</h4>
          <div id="verdict-spread"></div>
          <div id="verdict-note" class="note warn" style="margin-top:10px"></div>
        </div>
        ${X.protocolBlock({ generator: 'один спред на 420 баров: пружина с возвратом после удара; сценарии меняют форму — случайный ход без возврата, смена масштаба шагов, слом связи с дрейфом, ложная ступенька ролла; тест — последние бары после обучающего и калибровочного участков с зазором на горизонт', scenarios: E.HORIZON_SCENARIOS.map((x) => x.name + (x.id === 'walk' ? ' — «не в духе метода»: возврата нет, редкий шаг не обещает отскок' : '')), same: 'одни и те же ряды, издержки, предел удержания 24 бара и доля восстановления 0,5; пороги и опорные кривые калибруются до тестового участка; вход не раньше следующего бара', baseline: 'z-score по уровню спреда: самое простое правило поиска крайнего значения, с теми же издержками и исполнением', split: 'обучение — первые 30 % ряда, калибровка — до 62 %, тест — после зазора; на тестовом участке пороги не подстраиваются', seeds: SEEDS11, extra: ['<b>Что не покрыто.</b> Сигналы и сделки считаются на одном тестовом участке каждой истории; бары внутри истории зависимы. Разброс показывает различия между историями генератора, а не качество метода на рынке.'] })}`;
      let scenario = 'shock', seed = 7, cost = 0.5;
      const cases = el.querySelector('#verdict-case'), seeds = el.querySelector('#verdict-seed');
      cases.innerHTML = E.HORIZON_SCENARIOS.map((s) => '<button class="b' + (s.id === scenario ? ' on' : '') + '" data-id="' + s.id + '">' + s.name + '</button>').join('');
      seeds.innerHTML = [1, 7, 21].map((s) => '<button class="b' + (s === seed ? ' on' : '') + '" data-seed="' + s + '">история ' + s + '</button>').join('');
      const chart = A.mkChart(el.querySelector('#verdict-chart'), 230, {});
      HV.slider(el.querySelector('#verdict-cost'), {
        label: 'Круговые издержки одной сделки', min: 0.2, max: 2.0, step: 0.1, value: cost,
        fmt: (v) => f(v) + ' п.',
        onInput: (v) => { cost = v; draw(); }
      });
      cases.addEventListener('click', (ev) => {
        const b = ev.target.closest('button[data-id]');
        if (!b) return;
        scenario = b.dataset.id;
        cases.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
        draw();
      });
      seeds.addEventListener('click', (ev) => {
        const b = ev.target.closest('button[data-seed]');
        if (!b) return;
        seed = +b.dataset.seed;
        seeds.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
        draw();
      });
      function buildVariants(study) {
        return [
          { name: 'Z-score (уровень)', signals: makeZSignals(study), color: C.z },
          { name: 'Один горизонт h=4', signals: makeSingleHSignals(study, 4), color: C.exit },
          { name: 'Совместный скан', signals: makeScanSignals(study), color: C.spread },
          { name: 'Скан + разворот + h≤16', signals: makeScanSignals(study, { confirmed: true, maxHorizon: 16 }), color: C.up }
        ];
      }
      function drawSpread() {
        const vals = [[], [], [], []];
        let names = [];
        SEEDS11.forEach((sd) => {
          const st = makeStudy(E.genHorizonScenario(sd, scenario, { n: 420, shockAt: 330, breakAt: scenario === 'roll' ? 330 : 235 }));
          const vs = buildVariants(st);
          names = vs.map((v) => v.name);
          vs.forEach((v, k) => vals[k].push(E.backtestHorizonSignals(st.series, v.signals, { cost, recovery: 0.5, maxHold: 24 }).metrics.total));
        });
        el.querySelector('#verdict-spread').innerHTML = X.spreadTable(names.map((n, k) => ({ id: String(k), name: n, vals: vals[k] })), '0');
      }
      function draw() {
        const d = E.genHorizonScenario(seed, scenario, { n: 420, shockAt: 330, breakAt: scenario === 'roll' ? 330 : 235 });
        const study = makeStudy(d);
        const variants = buildVariants(study);
        const outputs = variants.map((v) => ({
          name: v.name, color: v.color, signals: v.signals,
          base: E.backtestHorizonSignals(study.series, v.signals, { cost, recovery: 0.5, maxHold: 24 }),
          stress: E.backtestHorizonSignals(study.series, v.signals, { cost: cost * 2, recovery: 0.5, maxHold: 24 })
        }));
        const markers = [];
        outputs.forEach((o) => o.signals.forEach((sig, t) => {
          if (sig) markers.push({ i: t, y: study.series[t], kind: sig.direction === 1 ? 'up' : 'down', color: o.color, size: 5 });
        }));
        const spans = [{ i0: study.trainEnd, i1: study.calFrom - 1, color: '#5aa9ff0a' }, { i0: study.calFrom, i1: study.testFrom - 1, color: '#ffd1660c' }];
        if (study.blockedSteps.length) spans.push({ i0: study.blockedSteps[0], i1: Math.min(study.series.length - 1, study.quarantineEnd - 1), color: '#ff6b6b24' });
        chart.render({ n: study.series.length, spans, markers, series: [{ data: study.series, color: C.spread, width: 1.8 }] });
        const rollStatus = study.blockedSteps.length
          ? ' Известная ступенька ролла и прогрев масштаба помещены в карантин; оценка всех методов приостановлена до бара ' + study.quarantineEnd + ' включительно.'
          : '';
        drawSpread();
        el.querySelector('#verdict-scenario').textContent = d.scenario.name + ' — ' + d.scenario.note + ' На графике цветные маркеры — сигналы в тестовом участке; обучающий и калибровочный участки отделены до него.' + rollStatus;
        el.querySelector('#verdict-table').innerHTML = '<table class="t"><tr><th>Правило</th><th>Сигнальные бары / эпизоды</th><th>Сделок</th><th>Чистый итог</th><th>Доля прибыльных</th><th>MaxDD</th><th>Итог при 2× издержках</th></tr>' + outputs.map((o) => {
          const m = o.base.metrics, stress = o.stress.metrics;
          const sig = signalStats(o.signals, study.testFrom, study.series.length - 1);
          return '<tr><td><b style="color:' + o.color + '">' + o.name + '</b></td><td>' + sig.bars + ' / ' + sig.episodes + '</td><td>' + m.count + (o.base.skipped ? ' <span class="muted">(пропущено ' + o.base.skipped + ')</span>' : '') + '</td><td>' + col(m.total, 1) + ' п.</td><td>' + f(m.winRate * 100, 0) + '%</td><td>−' + f(m.maxDD, 1) + ' п.</td><td>' + col(stress.total, 1) + ' п.</td></tr>';
        }).join('') + '</table>';
        const rates = studySummary(study);
        const oosText = Number.isFinite(rates.oos.rate)
          ? pct(rates.oos.rate) + ' (' + rates.oos.bars + ' тревожных баров и ' + rates.oos.episodes + ' эпизодов из ' + rates.oos.valid + ' пригодных баров)'
          : Number.isFinite(study.threshold) ? 'нет пригодных OOS-баров для оценки частоты' : 'нет надёжной калибровки';
        const rollText = study.blockedSteps.length
          ? ' Известная смена серии на границе баров ' + study.blockedSteps[0] + ' и ' + (study.blockedSteps[0] + 1) + ' не считается рыночным импульсом: окна, пересекающие границу, и шкалы с загрязнённой историей исключены. Все правила приостановлены на карантин до бара ' + study.quarantineEnd + '; первая допустимая оценка — следующий бар. В реальной системе даты ролла и поправку нужно знать заранее: это не автоматический детектор.'
          : '';
        el.querySelector('#verdict-note').innerHTML = '<b>Оговорка.</b> Это синтетические close-only данные и иллюстративное правило выхода, не доказательство доходности. Для совместного скана порог целиком калибруется на отдельном временном участке; частота на тесте — ' + oosText + '. Эпизоды объединяют соседние тревоги, но не являются статистически независимыми наблюдениями. В реальном фьючерсном спреде дополнительно нужны здоровье связи, корректная обработка carry, синхронные котировки и реальные издержки.' + rollText;
      }
      draw();
    }
  });

  /* ---------- Инструмент перед «Движением и временем»: условная вероятность и Байес (#103) ---------- */
  Z.push({
    id: 'bayes-tool',
    title: 'Инструмент: условная вероятность и правило Байеса',
    lead: 'Дальше спросим: «если спред ещё не вернулся, что ждать на следующем баре?» Это вероятность при условии. Разберём её заранее.',
    text: () => `
      <h3>Вероятность при условии</h3>
      <span class="formula">P(A | B) = P(A и B) ÷ P(B)<small>доля случаев с A среди тех, где случилось B; черта «|» читается «при условии»; нужно P(B) &gt; 0</small></span>
      <h3>Правило Байеса на тысяче дней</h3>
      <p>Бурных дней 10%. Крупный ход бывает в 60% бурных дней и в 5% спокойных. Крупный ход случился: какова вероятность бури?</p>
      <div class="tscroll"><table class="t">
        <tr><th>Дни</th><th>Всего</th><th>С крупным ходом</th></tr>
        <tr><td>бурные</td><td>100</td><td>60</td></tr>
        <tr><td>спокойные</td><td>900</td><td>45</td></tr>
      </table></div>
      <span class="formula">P(буря | ход) = 60 ÷ (60 + 45) ≈ 57%<small>то же формулой: P(A | B) = P(B | A) · P(A) ÷ P(B)</small></span>
      <p>Это не 60%: <code>P(ход | буря)</code> и <code>P(буря | ход)</code> — разные числа. Доля бурь до наблюдения называется априорной, после — апостериорной.</p>
      <h3>Мостик к эпизодам</h3>
      <p>Пусть <code>h_j</code> — вероятность вернуться на баре j, если до него возврата не было. Тогда доля ещё не вернувшихся — произведение. При <code>h₁ = 0,2</code> и <code>h₂ = 0,25</code> после двух баров осталось <code>0,8 · 0,75 = 0,6</code>.</p>
      <div class="note warn"><b>Допущения и пределы.</b> Входные доли оценены по прошлым данным и сами неточны; при смене режима они устаревают. Условие должно быть известно на баре решения. Связь по условию не доказывает причину.</div>
      <p><b>Проверьте себя.</b> Бурных дней 1%, остальное то же. Буря после крупного хода? <i>Ответ: около 11%.</i></p>`,
    mount(el) {
      const row = (p) => '<tr><td>' + pct(p, 0) + '</td><td>' + pct(0.6 * p / (0.6 * p + 0.05 * (1 - p))) + '</td></tr>';
      el.innerHTML = '<div class="viz"><h4>Один и тот же сигнал, разная редкость бури</h4>' +
        '<table class="t"><tr><th>Доля бурь до наблюдения</th><th>Вероятность бури после хода</th></tr>' + [0.01, 0.1, 0.5].map(row).join('') + '</table>' +
        '<p class="cap">Если буря очень редка, то и после тревоги она маловероятна.</p></div>';
    }
  });
})();
