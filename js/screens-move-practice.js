/* «Движение и время», экраны 5–8 (#82): hazard по признакам без подглядывания, конкурирующие риски,
   пошаговый разбор одного эпизода и проверка на учебных данных 4 подхода × 6 сценариев × 11 серий.
   Главное сообщение раздела: hazard — оценка времени поверх базовой стратегии, а не новый сигнал входа. */
(function () {
  'use strict';
  const A = window.App, U = window.UI, T = A.T, E = window.Engine, HV = window.HV;
  const Z = (window.MVSCREENS = window.MVSCREENS || []);
  const X = window.Experiments;
  const C = U.COLORS;
  const f = (v, d) => U.fmt(v, d === undefined ? 2 : d);
  const pct = (v, d) => (v === null || v === undefined || !Number.isFinite(v) ? '—' : U.fmt(v * 100, d === undefined ? 0 : d) + '%');
  const col = (x, d) => (x === null || !Number.isFinite(x) ? '—' : '<span class="' + (x >= 0 ? 'pos' : 'neg') + '">' + U.sgn(x, d === undefined ? 1 : d) + '</span>');
  const NAMES = { age: 'возраст', speedN: 'скорость к среднему (σ)', fade: 'выдыхание (σ)', er: 'эффективность ER', volRatio: 'σ_кор ÷ σ_длин', absZ: '|Z| на старте' };

  function buttons(root, items, value, onChange) {
    root.innerHTML = items.map((x) => '<button class="b' + (x.id === value ? ' on' : '') + '" data-id="' + x.id + '">' + x.label + '</button>').join('');
    root.addEventListener('click', (ev) => {
      const b = ev.target.closest('button[data-id]');
      if (!b) return;
      root.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
      onChange(b.dataset.id);
    });
  }

  /* Общая учебная история: обучение — первая половина, проверка — вторая. */
  const studyCache = {};
  function study(scen, seed, n) {
    const key = scen + '|' + seed + '|' + n;
    if (studyCache[key]) return studyCache[key];
    const d = E.genMoveScenario(seed, scen, { n });
    const s = d.spread, half = d.half;
    const feats = E.moveFeatures(s);
    const all = E.eventEpisodes(s, { z: feats.z, k: 2, exitZ: 0.5, stopZ: 4, maxHold: 40 });
    const train = E.eventEpisodes(s, { z: feats.z, k: 2, exitZ: 0.5, stopZ: 4, maxHold: 40, until: half - 1 });
    const test = all.filter((e) => e.start >= half);
    const model = E.fitHazard(E.personPeriodRows(train, feats, { until: half - 1 }));
    const instant = E.fitHazard(E.personPeriodRows(train, feats, { until: half - 1, anchor: 'current' }));
    const kmTrain = E.empiricalHazard(train, 40);
    return (studyCache[key] = { d, s, half, feats, all, train, test, model, instant, kmTrain });
  }

  // Прогноз «закончится за N баров» на старте эпизода и фактический исход (null — исход ещё неизвестен).
  function calib(st, model, N, eps) {
    const preds = [], outs = [];
    (eps || st.test).forEach((e) => {
      const known = e.ended || e.duration >= N;
      if (!known) return;
      preds.push(E.hazardCurve(model, E.hazardFeatureAt(st.feats, e.start, 0), N).pEndWithin);
      outs.push(e.ended && e.duration <= N ? 1 : 0);
    });
    return { preds, outs, brier: E.brierScore(preds, outs), bins: E.reliabilityBins(preds, outs, 5) };
  }

  function binsTable(bins) {
    return '<table class="t"><tr><th>Обещали</th><th>Эпизодов</th><th>Средний прогноз</th><th>Сбылось</th></tr>' + bins.map((b) =>
      '<tr><td>' + pct(b.lo) + '–' + pct(b.hi) + '</td><td>' + b.n + '</td><td>' + pct(b.meanP) + '</td><td>' + (b.n ? '<b>' + pct(b.freq) + '</b>' : '—') + '</td></tr>').join('') + '</table>';
  }

  /* ---------- 5. Hazard по признакам без подглядывания ---------- */
  // «Сложная» модель для демонстрации переобучения: 5 признаков + квадраты и попарные произведения.
  const BASE5 = ['age', 'speedN', 'fade', 'er', 'volRatio'];
  function expand(x) {
    const v = BASE5.map((k) => x[k]);
    const out = v.slice();
    for (let i = 0; i < v.length; i++) for (let j = i; j < v.length; j++) out.push(v[i] * v[j]);
    return out;
  }
  function fitComplex(eps, feats, until) {
    const rows = E.personPeriodRows(eps, feats, { keys: BASE5, until }).map((r) => {
      const x = {}; BASE5.forEach((k, j) => { x[k] = r.x[j]; });
      return { x: expand(x), y: r.y };
    });
    const keys = rows.length ? rows[0].x.map((_, i) => 'f' + i) : BASE5;
    return E.fitHazard(rows, { keys, l2: 0, iters: 1500, lr: 0.8 });
  }
  function complexCurve(model, x0, N) {
    let s = 1;
    for (let j = 1; j <= N; j++) s *= 1 - E.predictHazard(model, expand(Object.assign({}, x0, { age: j - 1 })));
    return 1 - s;
  }
  function calibComplex(st, model, eps, N) {
    const preds = [], outs = [];
    eps.forEach((e) => {
      if (!(e.ended || e.duration >= N)) return;
      preds.push(complexCurve(model, E.hazardFeatureAt(st.feats, e.start, 0), N));
      outs.push(e.ended && e.duration <= N ? 1 : 0);
    });
    return { brier: E.brierScore(preds, outs), n: preds.length };
  }

  Z.push({
    id: 'hazard-features',
    title: 'Hazard по признакам без подглядывания',
    lead: 'Соберём из прошлых эпизодов таблицу, в которой признаки физически не видят исход, обучим простую логистическую модель hazard и проверим главное — сбываются ли её обещания на новых данных.',
    text: () => `
      <h3>Таблица «эпизод × бар»</h3>
      <p>В ${T('person_period', 'формате «эпизод × бар»')} у каждого эпизода столько строк, сколько баров он прожил. В строке бара t — признаки, известные на закрытии t, и исход «закончился ли эпизод на баре t + 1». Это та же дисциплина, что на экране <a href="#horizons/7" style="color:var(--accent)">«От тревоги к сделке»</a>: решение на t, результат — после.</p>
      <p>Для прогноза на h баров вперёд признаки скорости, ER и режима фиксируются на баре старта, а меняется только возраст: будущих значений скорости мы не знаем, и подставлять их было бы подглядыванием.</p>
      <h3>Проверка калибровки</h3>
      <p>Модель обещает, например, 70% окончания за 10 баров. Среди эпизодов с таким обещанием примерно 7 из 10 должны действительно закончиться — это ${T('prob_calibration', 'калибровка')} из главы ML, только для длительности. Общая мера — ${T('brier_score', 'оценка Брайера')}: средний квадрат «обещание − факт». Сравнивайте её с простым правилом «всем одно и то же среднее».</p>
      <div class="note warn"><b>Переобучение.</b> Пять признаков и все их произведения на горстке эпизодов обучения «объясняют» прошлое почти идеально и проваливаются на новых данных. Переключите режим справа.</div>
      <div class="note"><b>Что это значит для сделки.</b> Калиброванная вероятность окончания пригодна для решения «войти полным лотом, половиной или не входить» и для time-stop. Некалиброванная — нет, сколь бы красивой ни была.</div>`,
    mount(el) {
      el.innerHTML = `
        <div class="viz">
          <h4>Таблица одного эпизода обучения (первые строки)</h4>
          <div class="btns" id="hf-scen" style="margin-bottom:8px"></div>
          <div id="hf-rows" style="overflow:auto"></div>
          <h4 style="margin-top:12px">Веса модели hazard (признаки стандартизованы)</h4>
          <div id="hf-w" style="overflow:auto"></div>
          <h4 style="margin-top:12px">Калибровка на второй половине (h = 10 баров)</h4>
          <div class="btns" id="hf-mode" style="margin-bottom:8px"></div>
          <div id="hf-kpi"></div>
          <div id="hf-bins" style="overflow:auto;margin-top:8px"></div>
          <div id="hf-read" class="note" style="margin-top:10px"></div>
        </div>`;
      let scen = 'mixed', mode = 'simple';
      buttons(el.querySelector('#hf-scen'), E.MOVE_SCENARIOS.map((s) => ({ id: s.id, label: s.name })), scen, (id) => { scen = id; draw(); });
      buttons(el.querySelector('#hf-mode'), [{ id: 'simple', label: '6 признаков + штраф L2, все эпизоды обучения' }, { id: 'complex', label: '20 чисел без штрафа на 10 эпизодах' }], mode, (id) => { mode = id; draw(); });
      function draw() {
        const st = study(scen, 7, 1600);
        const ep = st.train.find((e) => e.duration >= 5) || st.train[0];
        let rowsHtml = '<p class="cap">Эпизодов в обучении нет.</p>';
        if (ep) {
          const lines = [];
          for (let t = ep.start; t < Math.min(ep.end, ep.start + 6); t++) {
            const x = E.hazardFeatureAt(st.feats, t, t - ep.start);
            lines.push('<tr><td>' + (t + 1) + '</td><td>' + x.age + '</td><td>' + f(x.speedN) + '</td><td>' + f(x.fade) + '</td><td>' + f(x.er) + '</td><td>' + f(x.volRatio) + '</td><td>' + f(x.absZ) + '</td><td><b>' + (ep.ended && ep.end === t + 1 ? 1 : 0) + '</b></td></tr>');
          }
          rowsHtml = '<table class="t"><tr><th>Бар t</th><th>Возраст</th><th>Скорость к ср.</th><th>Выдыхание</th><th>ER</th><th>σ_кор/σ_длин</th><th>|Z|</th><th>y: конец на t+1</th></tr>' + lines.join('') + '</table>' +
            '<p class="cap">Эпизод бар ' + (ep.start + 1) + ' → ' + (ep.end + 1) + ', длительность ' + ep.duration + ' бар. Признаки текущего бара показаны для понимания; для прогноза на h баров модель берёт их на старте.</p>';
        }
        el.querySelector('#hf-rows').innerHTML = rowsHtml;
        el.querySelector('#hf-w').innerHTML = '<table class="t"><tr><th>Признак</th><th>Вес</th><th>Как читать</th></tr>' + st.model.keys.map((k, j) => {
          const w = st.model.w[j];
          return '<tr><td>' + NAMES[k] + '</td><td>' + col(w, 2) + '</td><td>' + (Math.abs(w) < 0.1 ? 'почти не влияет' : w > 0 ? 'больше → конец скорее' : 'больше → эпизод живёт дольше') + '</td></tr>';
        }).join('') + '</table><p class="cap">Обучение: ' + st.train.length + ' эпизодов, ' + st.model.n + ' строк, ' + st.model.events + ' окончаний.</p>';
        const base = st.kmTrain.probWithin(10);
        const testKnown = st.test.filter((e) => e.ended || e.duration >= 10);
        const baseBrier = E.brierScore(testKnown.map(() => base), testKnown.map((e) => (e.ended && e.duration <= 10 ? 1 : 0)));
        if (mode === 'simple') {
          const cTrain = calib(st, st.model, 10, st.train), cTest = calib(st, st.model, 10, st.test);
          el.querySelector('#hf-kpi').innerHTML = '<div class="kpis">' +
            '<div class="kpi"><div class="v">' + f(cTrain.brier, 3) + '</div><div class="l">Брайер на обучении</div></div>' +
            '<div class="kpi"><div class="v" style="color:' + C.spread + '">' + f(cTest.brier, 3) + '</div><div class="l">Брайер на новых данных</div><div class="e">эпизодов: ' + cTest.preds.length + '</div></div>' +
            '<div class="kpi"><div class="v">' + f(baseBrier, 3) + '</div><div class="l">правило «всем ' + pct(base) + '»</div><div class="e">меньше — лучше</div></div></div>';
          el.querySelector('#hf-bins').innerHTML = binsTable(cTest.bins);
          const better = cTest.brier !== null && baseBrier !== null && cTest.brier < baseBrier - 0.005;
          el.querySelector('#hf-read').innerHTML = better
            ? 'Модель на новых данных точнее простого среднего: признаки что-то добавляют. Проверьте таблицу — совпадает ли «обещали» и «сбылось» по корзинам.'
            : 'Модель на новых данных <b>не лучше</b> простого среднего. Признаки в этом сценарии почти не несут информации о длительности — честный и частый результат.';
        } else {
          const few = st.train.slice(0, 10);
          const m = fitComplex(few, st.feats, st.half - 1);
          const inS = calibComplex(st, m, few, 10), out = calibComplex(st, m, st.test, 10);
          el.querySelector('#hf-kpi').innerHTML = '<div class="kpis">' +
            '<div class="kpi"><div class="v" style="color:' + C.up + '">' + f(inS.brier, 3) + '</div><div class="l">Брайер на тех же 10 эпизодах</div><div class="e">«предсказывает всё»</div></div>' +
            '<div class="kpi"><div class="v" style="color:' + C.down + '">' + f(out.brier, 3) + '</div><div class="l">Брайер на новых данных</div><div class="e">эпизодов: ' + out.n + '</div></div>' +
            '<div class="kpi"><div class="v">' + f(baseBrier, 3) + '</div><div class="l">правило «всем ' + pct(base) + '»</div></div></div>';
          el.querySelector('#hf-bins').innerHTML = '';
          el.querySelector('#hf-read').innerHTML = '20 подгоняемых чисел на 10 эпизодах: на обучении ошибка мала, на новых данных — ' + (out.brier !== null && baseBrier !== null && out.brier > baseBrier ? 'хуже, чем у правила «всем одно среднее»' : 'заметно больше, чем на обучении') + '. Это и есть переобучение: модель запомнила эпизоды, а не закономерность.';
        }
      }
      draw();
    }
  });

  /* ---------- 6. Три исхода: тейк, стоп, время ---------- */
  Z.push({
    id: 'competing',
    title: 'Три исхода: тейк, стоп, время',
    lead: 'Эпизод может закончиться возвратом (тейк), уходом дальше за стоп или по пределу времени. Посчитать вероятность каждого исхода по отдельности и сложить — частая ошибка на практике.',
    text: () => `
      <h3>Почему нельзя сложить две кривые Каплана — Мейера</h3>
      <p>Наивный путь: построить KM «до тейка», считая стопы цензурой, и KM «до стопа», считая тейки цензурой. Каждая кривая отвечает на вопрос из несуществующего мира, где другого исхода нет. Поэтому их сумма легко превышает 100%.</p>
      <p>${T('cif_competing', 'Конкурирующие риски')} считают иначе: на каждом баре берут долю эпизодов, закончившихся тейком, но только среди тех, кто ещё не выбыл ни по какой причине, и умножают на долю доживших.</p>
      <span class="formula">CIF_тейк(h) = Σ S(j − 1) · d_тейк(j) ÷ n(j)<small>пример: 10 эпизодов; на 1-м баре 2 тейка и 2 стопа. CIF_тейк(1) = 1 · 2/10 = 20%, CIF_стоп(1) = 20%, D(1) = 60%. Сумма всегда 100%.</small></span>
      <p>Связь с ${T('triple_barrier', 'тройным барьером')} из главы ML: барьер размечает исход каждого эпизода, а CIF оценивает вероятности этих исходов во времени. Это продолжение, а не замена.</p>
      <div class="note"><b>Что это значит для сделки.</b> Ожидание сделки = P(тейк)·ход до цели − P(стоп)·ход до стопа ± результат «по времени» − издержки. Если вероятности завышены наивным сложением, завышено и ожидание.</div>
      <div class="note warn"><b>Чего это не доказывает.</b> CIF описывает прошлые эпизоды при выбранных барьерах. Сдвиньте стоп или предел времени — и все три кривые изменятся.</div>`,
    mount(el) {
      el.innerHTML = `
        <div class="viz">
          <h4>Накопленные вероятности трёх исходов</h4>
          <div class="btns" id="cr-scen" style="margin-bottom:8px"></div>
          <div id="cr-sl"></div>
          <div class="legend"><span><i style="background:${C.up}"></i>тейк (CIF)</span><span><i style="background:${C.down}"></i>стоп (CIF)</span><span><i style="background:${C.exit}"></i>время (CIF)</span><span><i style="background:${C.neutral}"></i>сумма наивных KM</span></div>
          <div id="cr-c1"></div>
          <div id="cr-tab" style="overflow:auto;margin-top:10px"></div>
          <div id="cr-read" class="note warn" style="margin-top:10px"></div>
        </div>`;
      let scen = 'mixed', stopZ = 3.4, maxHold = 15;
      buttons(el.querySelector('#cr-scen'), E.MOVE_SCENARIOS.filter((s) => s.id !== 'switch').map((s) => ({ id: s.id, label: s.name })), scen, (id) => { scen = id; draw(); });
      const sl = el.querySelector('#cr-sl');
      HV.slider(sl, { label: 'Стоп: |Z| ушёл дальше до', min: 2.6, max: 4.6, step: 0.2, value: stopZ, fmt: (v) => f(v, 1), onInput: (v) => { stopZ = v; draw(); } });
      HV.slider(sl, { label: 'Предел времени', min: 4, max: 30, step: 1, value: maxHold, fmt: (v) => v + ' бар.', onInput: (v) => { maxHold = v; draw(); } });
      const c1 = A.mkChart(el.querySelector('#cr-c1'), 210, { xfmt: (i) => String(i + 1) });
      function draw() {
        const s = E.genMoveScenario(23, scen, { n: 2400 }).spread;
        const eps = E.eventEpisodes(s, { k: 2, exitZ: 0.5, stopZ, maxHold });
        const H = maxHold + 2;
        const cr = E.competingRisksCif(eps, { maxH: H });
        c1.render({ n: H, yMin: 0, yMax: Math.max(1.05, Math.min(3, cr.naiveSum[H - 1] + 0.05)), hlines: [{ y: 1, color: C.neutral, dash: [3, 4], label: '100%' }], series: [
          { data: cr.cif.take, color: C.up, width: 2.2 }, { data: cr.cif.stop, color: C.down, width: 2.2 }, { data: cr.cif.time, color: C.exit, width: 2.2 },
          { data: cr.naiveSum, color: C.neutral, width: 1.6, dash: [5, 4] }] });
        const at = (arr, h) => arr[Math.min(H, h) - 1];
        const h0 = Math.max(1, maxHold - 1), h1 = maxHold;
        el.querySelector('#cr-tab').innerHTML = '<table class="t"><tr><th>К бару</th><th>Тейк</th><th>Стоп</th><th>Время</th><th>Сумма</th></tr>' +
          [h0, h1].map((h) => '<tr><td>наивно, ' + h + '</td><td>' + pct(at(cr.naive.take, h)) + '</td><td>' + pct(at(cr.naive.stop, h)) + '</td><td>' + pct(at(cr.naive.time, h)) + '</td><td><b class="neg">' + pct(at(cr.naiveSum, h)) + '</b></td></tr>' +
            '<tr><td>CIF, ' + h + '</td><td>' + pct(at(cr.cif.take, h)) + '</td><td>' + pct(at(cr.cif.stop, h)) + '</td><td>' + pct(at(cr.cif.time, h)) + '</td><td><b>' + pct(at(cr.cifSum, h)) + '</b></td></tr>').join('') + '</table>';
        const counts = { take: 0, stop: 0, time: 0 };
        eps.forEach((e) => { if (counts[e.cause] !== undefined) counts[e.cause]++; });
        el.querySelector('#cr-read').innerHTML = 'Эпизодов: ' + eps.length + ' (тейк ' + counts.take + ', стоп ' + counts.stop + ', время ' + counts.time + '). Уже за бар до предела наивная сумма — ' + pct(at(cr.naiveSum, h0)) + ' против ' + pct(at(cr.cifSum, h0)) + ' по Аалену — Йохансену: наивная KM для стопа «верит», что эпизоды, закончившиеся тейком, могли бы ещё дойти до стопа. На последнем баре наивная KM «по времени» вообще равна 100%, потому что все дожившие закрываются по пределу.';
      }
      draw();
    }
  });

  /* ---------- 7. Пошаговый разбор одного эпизода ---------- */
  Z.push({
    id: 'episode-walk',
    title: 'Пошаговый разбор одного эпизода',
    lead: 'Пройдём один эпизод из проверочной половины бар за баром, как разбор дня в «Динамическом хедже»: что известно на закрытии, как пересчитывается hazard и какое решение по позиции из этого следует.',
    text: () => `
      <h3>Правила управления временем</h3>
      <p>Направление сделки задаёт базовая стратегия: |Z| ≥ 2 — ставим на возврат. Hazard лишь управляет временем и размером:</p>
      <ul>
        <li><b>Вход</b> на следующем баре, если P(окончание ≤ 10 бар.) ≥ 50%. Иначе — пропуск: деньги, скорее всего, застрянут.</li>
        <li><b>Добор</b> половины лота, если |Z| ушёл ещё на 0,5 дальше, а P(окончание в ближайшие 5 бар. | возраст) ≥ 60%.</li>
        <li><b>Time-stop</b>, если с возраста 2 P(окончание в ближайшие 5 бар. | возраст) < 20%.</li>
        <li><b>Выход по цели</b>, когда |Z| ≤ 0,5.</li>
      </ul>
      <p>Справа две линии. Условная вероятность на 5 баров использует признаки старта и текущий ${T('episode_age', 'возраст')}. Мгновенный ${T('hazard_fn', 'hazard')} «на следующий бар» — отдельная модель на признаках текущего бара; она реагирует на выдыхание, но годится только на один шаг вперёд.</p>
      <div class="note"><b>Что уже известно и чего ещё нет.</b> На каждом баре таблица делит факты на две колонки. Длительность эпизода, бар окончания и итог сделки появляются только на баре окончания.</div>
      <div class="note warn"><b>Чего это не доказывает.</b> Один разобранный эпизод — иллюстрация механики, а не свидетельство пользы. Польза проверяется только на экране 8.</div>`,
    mount(el) {
      el.innerHTML = `
        <div class="viz">
          <h4>Эпизод из проверочной половины</h4>
          <div class="btns" id="ew-pick" style="margin-bottom:8px"></div>
          <div id="ew-sl"></div>
          <div id="ew-c1"></div>
          <div class="legend"><span><i style="background:${C.spread}"></i>P(конец в ближайшие 5 | возраст)</span><span><i style="background:${C.a}"></i>мгновенный hazard на следующий бар</span><span><i style="background:${C.down}"></i>порог time-stop 20%</span></div>
          <div id="ew-c2"></div>
          <div id="ew-tab" style="overflow:auto;margin-top:10px"></div>
        </div>`;
      const st = study('mixed', 7, 1600);
      const cands = st.test.filter((e) => e.duration >= 5 && e.duration <= 24).slice(0, 4);
      if (!cands.length) cands.push(st.test[0]);
      let pick = 0, step = 0;
      buttons(el.querySelector('#ew-pick'), cands.map((e, i) => ({ id: String(i), label: 'эпизод с бара ' + (e.start + 1) })), '0', (id) => { pick = +id; step = 0; slider.set(0); draw(); });
      const slider = HV.slider(el.querySelector('#ew-sl'), { label: 'Шаг разбора', min: 0, max: 26, step: 1, value: step, fmt: (v) => '+' + v + ' бар. от сигнала', onInput: (v) => { step = v; draw(); } });
      const c1 = A.mkChart(el.querySelector('#ew-c1'), 170, {});
      const c2 = A.mkChart(el.querySelector('#ew-c2'), 140, {});
      function simulate(ep) {
        const s = st.s, z = st.feats.z, side = Math.sign(z[ep.start]), x0 = E.hazardFeatureAt(st.feats, ep.start, 0);
        const pEntry = E.hazardCurve(st.model, x0, 10).pEndWithin;
        const log = [], cond = [], inst = [];
        let lots = 0, entryIdx = null, entryZ = null, added = false, exitIdx = null, exitWhy = '', pnl = 0;
        const last = Math.min(s.length - 1, ep.start + 26);
        for (let t = ep.start; t <= last; t++) {
          const age = t - ep.start;
          const pc = E.hazardCurve(st.model, Object.assign({}, x0, { age }), 5).pEndWithin;
          const hi = E.predictHazard(st.instant, E.hazardFeatureAt(st.feats, t, age));
          cond[t] = pc; inst[t] = hi;
          let act = '';
          if (t === ep.start) act = pEntry >= 0.5 ? 'сигнал |Z| = ' + f(Math.abs(z[t])) + '; P(конец ≤ 10) = ' + pct(pEntry) + ' → вход на следующем баре' : 'сигнал есть, но P(конец ≤ 10) = ' + pct(pEntry) + ' < 50% → пропуск';
          else if (entryIdx === null && exitIdx === null && t === ep.start + 1 && pEntry >= 0.5) { entryIdx = t; entryZ = z[t]; lots = 1; act = 'вход 1 лот по ' + f(s[t]); }
          else if (lots > 0 && exitIdx === null) {
            if (side * z[t] <= 0.5) { exitIdx = t; exitWhy = 'цель: |Z| ≤ 0,5'; }
            else if (age >= 2 && pc < 0.2) { exitIdx = t; exitWhy = 'time-stop: P(конец ≤ 5) = ' + pct(pc); }
            else if (!added && side * (z[t] - entryZ) >= 0.5 && pc >= 0.6) { added = true; lots = 1.5; act = 'добор 0,5 лота: |Z| = ' + f(Math.abs(z[t])) + ', P(конец ≤ 5) = ' + pct(pc); }
            if (exitIdx === t) act = 'выход: ' + exitWhy;
          }
          log.push({ t, age, act, pc, hi, z: z[t] });
        }
        if (entryIdx !== null) {
          const end = exitIdx === null ? last : exitIdx;
          pnl = -side * (s[end] - s[entryIdx]) * (added ? 1 : 1) - 0.5;
        }
        return { log, cond, inst, entryIdx, exitIdx, exitWhy, pEntry, pnl, side, last };
      }
      function draw() {
        const ep = cands[pick];
        const sim = simulate(ep), s = st.s, cur = Math.min(sim.last, ep.start + step);
        const x0 = Math.max(0, ep.start - 12), x1 = Math.min(s.length - 1, ep.start + 30);
        const shown = s.map((v, i) => (i <= cur ? v : null));
        const markers = [{ i: ep.start, y: s[ep.start], kind: 'ring', color: C.exit, size: 6 }];
        if (sim.entryIdx !== null && sim.entryIdx <= cur) markers.push({ i: sim.entryIdx, y: s[sim.entryIdx], kind: sim.side > 0 ? 'down' : 'up', color: sim.side > 0 ? C.down : C.up, size: 7 });
        if (sim.exitIdx !== null && sim.exitIdx <= cur) markers.push({ i: sim.exitIdx, y: s[sim.exitIdx], kind: 'cross', color: C.mean, size: 7 });
        c1.render({ n: s.length, x0, x1, cursor: cur, spans: [{ i0: ep.start, i1: cur, color: 'rgba(229, 169, 59, 0.14)' }], markers, series: [{ data: shown, color: C.spread, width: 2 }] });
        const condShown = s.map((_, i) => (i >= ep.start && i <= cur ? sim.cond[i] : null)), instShown = s.map((_, i) => (i >= ep.start && i <= cur ? sim.inst[i] : null));
        c2.render({ n: s.length, x0, x1, yMin: 0, yMax: 1, cursor: cur, hlines: [{ y: 0.2, color: C.down, dash: [4, 4] }], series: [{ data: condShown, color: C.spread, width: 2.2 }, { data: instShown, color: C.a, width: 1.6, dash: [4, 3] }] });
        const rows = sim.log.filter((r) => r.t <= cur).slice(-6);
        const known = 'возраст ' + (cur - ep.start) + ' бар.; Z = ' + f(st.feats.z[cur]) + '; скорость к среднему ' + f(st.feats.towardSpeed[cur]) + ' σ; выдыхание ' + f(st.feats.fade[cur]) + ' σ; ER ' + f(st.feats.er[cur]);
        const endKnown = ep.ended && cur >= ep.end;
        const unknown = endKnown ? 'ничего нового: эпизод закончился на баре ' + (ep.end + 1) + ', длительность ' + ep.duration + ' бар.' : 'когда закончится эпизод; будущие скорость и ER; итог сделки';
        el.querySelector('#ew-tab').innerHTML = '<table class="t left"><tr><th style="width:50%">Что уже известно на закрытии бара ' + (cur + 1) + '</th><th>Чего ещё нет</th></tr><tr><td>' + known + '</td><td>' + unknown + '</td></tr></table>' +
          '<table class="t" style="margin-top:8px"><tr><th>Бар</th><th>Возраст</th><th>|Z|</th><th>P(конец ≤ 5 | возраст)</th><th>hazard на след. бар</th><th style="text-align:left">Решение</th></tr>' +
          rows.map((r) => '<tr><td>' + (r.t + 1) + '</td><td>' + r.age + '</td><td>' + f(Math.abs(r.z)) + '</td><td>' + pct(r.pc) + '</td><td>' + pct(r.hi) + '</td><td style="text-align:left">' + (r.act || 'держим / ждём') + '</td></tr>').join('') + '</table>' +
          (sim.exitIdx !== null && cur >= sim.exitIdx ? '<p class="cap">Сделка закрыта (' + sim.exitWhy + '), результат после издержек 0,5 п.: ' + col(sim.pnl) + ' п. на 1 лот без учёта добора.</p>' : '');
      }
      draw();
    }
  });

  /* ---------- 8. Проверка на учебных данных ---------- */
  const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  const expCache = {};
  const X0 = window.Experiments;
  // Шестой сценарий только для итоговой проверки: у «пилы» возврат есть, а здесь его нет совсем.
  const NOREV = Object.freeze({ id: 'norev', name: X0.MISSPEC_NAME, note: X0.MISSPEC_NOTE });
  const VSC = E.MOVE_SCENARIOS.concat([NOREV]);
  function runExperiment(scen, cost) {
    const key = scen + '|' + cost;
    if (expCache[key]) return expCache[key];
    const runs = SEEDS.map((seed) => E.backtestMoveApproaches(E.genMoveScenario(seed, scen === NOREV.id ? NOREV : scen, { n: 1200 }), { cost }));
    const agg = {};
    E.MOVE_APPROACHES.forEach((a) => {
      const preds = [], outs = [];
      const m = { total: 0, count: 0, noTop3: 0, stress: 0, wins: 0, hold: 0, dd: 0 };
      runs.forEach((r) => {
        const x = r.approaches[a.id];
        m.total += x.metrics.total; m.count += x.metrics.count; m.noTop3 += x.metrics.noTop3; m.stress += x.metrics.stressTotal;
        m.wins += x.trades.filter((t) => t.net > 0).length; m.hold += x.trades.reduce((s, t) => s + t.hold, 0); m.dd = Math.max(m.dd, x.metrics.maxDD);
        preds.push.apply(preds, x.preds); outs.push.apply(outs, x.outs);
      });
      m.brier = E.brierScore(preds, outs);
      m.bins = E.reliabilityBins(preds, outs, 5);
      m.calN = preds.length;
      m.meanPred = preds.length ? preds.reduce((s, v) => s + v, 0) / preds.length : null;
      m.meanOut = outs.length ? outs.reduce((s, v) => s + v, 0) / outs.length : null;
      m.positive = runs.filter((r) => r.approaches[a.id].metrics.total > 0).length;
      agg[a.id] = m;
    });
    return (expCache[key] = { runs, agg });
  }

  Z.push({
    id: 'move-verdict',
    title: 'Проверка на учебных данных: скорость предсказывает длительность?',
    lead: 'Одна и та же базовая стратегия (|Z| ≥ 2, вход на следующем баре, цель |Z| ≤ 0,5, стоп |Z| ≥ 4) и четыре способа управлять временем. Каждый подход обучается на первой половине ряда и проверяется на второй; 11 серий на сценарий, включая сценарий без возврата.',
    full: true,
    mount(el) {
      el.innerHTML = `
        <div class="note"><b>Как читать.</b> Раздел — не про новый вход. Направление у всех подходов одно; меняется только то, когда закрыть, когда не входить и насколько честно оценена вероятность окончания. Поэтому кроме итога смотрите на калибровку (Брайер и таблицу «обещали — сбылось»), на итог без трёх лучших сделок («${T('attribution', 'цена удачи')}») и на итог при 2× издержках.</div>
        <div class="viz" style="margin-top:14px">
          <div class="btns" id="mv-scen" style="margin-bottom:8px"></div>
          <div id="mv-cost"></div>
          <p id="mv-note" class="cap" style="margin:6px 0"></p>
          <div class="legend" id="mv-legend"></div>
          <div id="mv-chart"></div>
          <div id="mv-table" style="overflow:auto;margin-top:10px"></div>
          <h4 style="margin:14px 0 6px">Разброс между сериями и разница с базовой линией «жёсткий maxHold»</h4>
          <div id="mv-spr"></div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:18px;margin-top:12px">
            <div><h4>Калибровка: hazard-гейт (все 11 серий)</h4><div id="mv-bins-h"></div></div>
            <div><h4>Калибровка: OU-оценка Бертрама</h4><div id="mv-bins-b"></div></div>
          </div>
          <div id="mv-verdict" class="note warn" style="margin-top:12px"></div>
        </div>
        ${X.protocolBlock({ seeds: SEEDS, generator: 'один спред: AR(1) (φ = 0,86) с шумом и редкими толчками; «быстрое выдыхание» — толчок 4,6–5,8 п., после которого спред возвращается; «затяжной снос» — меньший толчок и 7–16 баров дополнительного давления (φ = 0,97); пила — только шум (φ = 0,80); «не в духе метода» — случайное блуждание (φ = 1); ряды по 1200 баров', scenarios: E.MOVE_SCENARIOS.map((x) => x.name + (x.id === 'chop' ? ': возврат есть, поэтому зарабатывать может и базовая линия, но длительность по признакам почти не предсказуема' : '')).concat(['Не в духе метода: случайное блуждание, возврата нет']), same: 'один и тот же базовый сигнал (|Z| ≥ 2, вход на следующем баре, цель |Z| ≤ 0,5, стоп |Z| ≥ 4), те же издержки; подходы отличаются только управлением временем', baseline: 'жёсткий предел удержания maxHold: самое простое правило управления временем сделки', split: 'модель обучается на первой половине ряда, итог считается на второй; параметры не подбираются по итогу', extra: ['<b>Что не покрыто.</b> В «быстром выдыхании» и «затяжном сносе» толчки генерируются по построению, поэтому признаки возраста и скорости там работают; в реальном спреде они размыты. Серий 11, интервалы широкие.'] })}`;
      let scen = 'mixed', cost = 0.5;
      const colors = { maxhold: C.neutral, bertram: C.a, hazard: C.spread, hazard_conf: C.up };
      buttons(el.querySelector('#mv-scen'), VSC.map((s) => ({ id: s.id, label: s.name })), scen, (id) => { scen = id; draw(); });
      HV.slider(el.querySelector('#mv-cost'), { label: 'Круговые издержки одной сделки', min: 0.2, max: 1.5, step: 0.1, value: cost, fmt: (v) => f(v, 1) + ' п.', onInput: (v) => { cost = Math.round(v * 10) / 10; draw(); } });
      el.querySelector('#mv-legend').innerHTML = E.MOVE_APPROACHES.map((a) => '<span><i style="background:' + colors[a.id] + '"></i>' + a.name + '</span>').join('') + '<span>— кривые капитала серии №1 на проверочной половине</span>';
      const chart = A.mkChart(el.querySelector('#mv-chart'), 220, {});
      function draw() {
        const ex = runExperiment(scen, cost);
        const r0 = ex.runs[0], n = r0.approaches.maxhold.equity.length;
        chart.render({ n, x0: r0.trainEnd, x1: n - 1, hlines: [{ y: 0, color: C.neutral, dash: [3, 4] }], series: E.MOVE_APPROACHES.map((a) => ({ data: r0.approaches[a.id].equity, color: colors[a.id], width: 1.8 })) });
        const sc = VSC.find((s) => s.id === scen);
        el.querySelector('#mv-note').textContent = sc.name + ' — ' + sc.note + ' OU-оценка ожидаемого времени в сделке на серии №1: ' + f(r0.ouHold, 1) + ' бар., её time-stop — ' + r0.bertramStop + ' бар.';
        el.querySelector('#mv-table').innerHTML = '<table class="t"><tr><th>Подход</th><th>Сделок</th><th>Итог, 11 серий</th><th>Серий в плюсе</th><th>Доля прибыльных</th><th>Ср. удержание</th><th>Без топ-3 сделок</th><th>При 2× издержках</th><th>Брайер</th><th>Обещали → сбылось</th></tr>' +
          E.MOVE_APPROACHES.map((a) => {
            const m = ex.agg[a.id];
            return '<tr><td><b style="color:' + colors[a.id] + '">' + a.name + '</b></td><td>' + m.count + '</td><td>' + col(m.total) + ' п.</td><td>' + m.positive + ' из 11</td><td>' + pct(m.count ? m.wins / m.count : null) + '</td><td>' + (m.count ? f(m.hold / m.count, 1) + ' бар.' : '—') + '</td><td>' + col(m.noTop3) + '</td><td>' + col(m.stress) + '</td><td>' + f(m.brier, 3) + '</td><td>' + pct(m.meanPred) + ' → ' + pct(m.meanOut) + '</td></tr>';
          }).join('') + '</table><p class="cap">«Без топ-3» — итог по 11 сериям за вычетом трёх лучших сделок каждой серии. Брайер считается по всем входам подхода: прогноз P(возврат ≤ 10 бар.) на входе против факта.</p>';
        el.querySelector('#mv-spr').innerHTML = X.spreadTable(E.MOVE_APPROACHES.map((a) => ({ id: a.id, name: a.name, vals: ex.runs.map((r) => r.approaches[a.id].metrics.total) })), 'maxhold');
        el.querySelector('#mv-bins-h').innerHTML = binsTable(ex.agg.hazard.bins);
        el.querySelector('#mv-bins-b').innerHTML = binsTable(ex.agg.bertram.bins);
        const h = ex.agg.hazard, b = ex.agg.bertram, mh = ex.agg.maxhold;
        const calibBetter = h.brier !== null && b.brier !== null && h.brier < Math.min(b.brier, mh.brier) - 0.01;
        const pnlBetter = h.total > Math.max(b.total, mh.total) && h.stress > Math.max(b.stress, mh.stress);
        const verdict = calibBetter && pnlBetter
          ? 'Возраст и признаки движения <b>дают более калиброванный hazard</b> и лучший итог в этом сценарии — в том числе при 2× издержках.'
          : calibBetter
            ? 'Hazard-модель <b>калибрована лучше</b>, но в деньгах это почти не видно: решение о времени — лишь часть результата.'
            : pnlBetter
              ? 'Итог hazard-гейта выше, но калибровка <b>не лучше</b> простых правил: выигрыш может быть удачей конкретных серий.'
              : 'Скорость и возраст здесь <b>не дают</b> калиброванного преимущества перед простыми правилами.';
        el.querySelector('#mv-verdict').innerHTML = scen === NOREV.id
          ? '<b>Вердикт:</b> возврата здесь нет, поэтому управлять временем нечем: ни один подход не должен значимо зарабатывать. Сравните интервалы в таблице разброса. «Выше базовой линии» в этом сценарии может означать лишь меньший убыток, например из-за меньшего числа сделок.'
          : '<b>Вердикт:</b> ' + verdict + ' Почему: веса модели показывают, что основную работу делает возраст эпизода, а скорость и выдыхание вносят мало — в литературе это обычный результат. Если режим меняется (сценарий «Смена режима»), модель, обученная на прошлом, систематически ошибается в обещаниях — смотрите строку «обещали → сбылось». Всё это — синтетика и одна учебная схема выхода; на своих данных проверяйте через <a href="#valid/2" style="color:var(--accent)">walk-forward</a> и <a href="#eval/1" style="color:var(--accent)">паспорт</a>.';
      }
      draw();
    }
  });
})();
