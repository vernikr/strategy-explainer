/* Многогоризонтный анализ: понятия и построение квантильного конуса. */
(function () {
  'use strict';
  const A = window.App, U = window.UI, T = A.T, E = window.Engine, HV = window.HV;
  const Z = (window.HZSCREENS = window.HZSCREENS || []);
  const C = U.COLORS;
  const H = E.HORIZON_GRID;
  const MIN_CONE_WINDOWS = 30;
  const f = (v, d) => U.fmt(v, d === undefined ? 2 : d);
  const col = (x, d) => '<span class="' + (x >= 0 ? 'pos' : 'neg') + '">' + U.sgn(x, d === undefined ? 2 : d) + '</span>';

  function seriesAtHorizon(series, scales, h) {
    return series.map((x, t) => {
      const start = t - h, scale = start >= 0 ? scales[start] : null;
      return Number.isFinite(scale) && scale > 0 ? (series[t] - series[start]) / scale : null;
    });
  }

  function controlButtons(root, items, value, onChange) {
    root.innerHTML = items.map((x) => '<button class="b' + (x.id === value ? ' on' : '') + '" data-id="' + x.id + '">' + x.label + '</button>').join('');
    root.addEventListener('click', (ev) => {
      const b = ev.target.closest('button[data-id]');
      if (b) onChange(b.dataset.id);
    });
  }

  /* ---------- 1. Уровень или движение? ---------- */
  Z.push({
    id: 'level-or-move',
    title: 'Уровень или движение: два разных вопроса',
    lead: 'Z-score сравнивает текущий уровень спреда с выбранным центром. Многогоризонтное приращение измеряет, какое расстояние спред прошёл за заданное время — даже если в конце он оказался рядом со средним.',
    text: () => `
      <h3>Почему одного Z-score может быть мало</h3>
      <p>Сравните пять историй: быстрый удар с возвратом, случайный ход без «резинки», тот же процесс с более крупными шагами, устойчивый слом связи и ложную ступеньку от склейки серии. На последнем примере сами котировки изменились из-за способа сборки ряда, а не потому, что одна и та же корзина прошла такой путь.</p>
      <ul>
        <li><b>Z-score</b> спрашивает: «Как далеко текущий уровень от среднего?»</li>
        <li><b>Приращение за h баров</b> спрашивает: «Насколько велико изменение за последние h шагов?»</li>
      </ul>
      <p>Один показатель не заменяет другой: первый описывает положение, второй — путь. И ни один сам по себе не обещает возврата.</p>
      <div class="note warn"><b>Важно:</b> спред не становится возвратным «по природе». Устойчивость связи между ногами нужно проверять отдельно.</div>`,
    mount(el) {
      el.innerHTML = `
        <div class="viz">
          <h4>Одни и те же вопросы — на разных историях</h4>
          <div class="btns" id="case1" style="margin-bottom:10px"></div>
          <div class="btns" id="horizon1" style="margin-bottom:10px"></div>
          <div class="legend"><span><i style="background:${C.spread}"></i>спред</span><span><i style="background:${C.z}"></i>Z-score</span><span><i style="background:${C.exit}"></i>изменение за выбранный горизонт / масштаб</span></div>
          <h4>Уровень спреда</h4><div id="chart1a"></div>
          <h4 style="margin-top:12px">Z-score и нормированное изменение</h4><div id="chart1b"></div>
          <div id="read1" class="note" style="margin-top:10px"></div>
        </div>`;
      let scenario = 'shock', horizon = 4, data, c1, c2;
      const cases = E.HORIZON_SCENARIOS.map((s) => ({ id: s.id, label: s.name }));
      controlButtons(el.querySelector('#case1'), cases, scenario, (id) => { scenario = id; draw(); });
      controlButtons(el.querySelector('#horizon1'), H.map((h) => ({ id: String(h), label: 'h = ' + h })), String(horizon), (id) => { horizon = +id; draw(); });
      c1 = A.mkChart(el.querySelector('#chart1a'), 190, {});
      c2 = A.mkChart(el.querySelector('#chart1b'), 190, {});

      function draw() {
        el.querySelectorAll('#case1 button').forEach((b) => b.classList.toggle('on', b.dataset.id === scenario));
        el.querySelectorAll('#horizon1 button').forEach((b) => b.classList.toggle('on', +b.dataset.id === horizon));
        data = E.genHorizonScenario(21, scenario, { n: 300, shockAt: 175, breakAt: 185 });
        const s = data.spread, scales = E.causalMoveScale(s, 24, 'mad');
        const z = E.rolling(s, 30).z, y = seriesAtHorizon(s, scales, horizon);
        const spans = data.scenario.kind === 'break'
          ? [{ i0: data.breakAt, i1: s.length - 1, color: '#ff6b6b14' }]
          : data.scenario.kind === 'shock'
            ? [{ i0: data.shockAt - 1, i1: data.shockAt + 2, color: '#ffd16618' }]
            : data.scenario.kind === 'roll'
              ? [{ i0: data.breakAt - 1, i1: data.breakAt + 1, color: '#ffd16618' }]
              : [];
        c1.render({ n: s.length, spans, hlines: [{ y: 0, color: '#ffffff28', dash: [3, 4] }], series: [{ data: s, color: C.spread, width: 2 }] });
        c2.render({ n: s.length, spans, hlines: [{ y: 0, color: '#ffffff28', dash: [3, 4] }], series: [{ data: z, color: C.z, width: 1.8 }, { data: y, color: C.exit, width: 1.8 }] });
        el.querySelector('#read1').innerHTML = '<b>' + data.scenario.name + '.</b> ' + data.scenario.note + ' Смотрите на Z-score и приращение h = ' + horizon + ' одновременно: они описывают разные стороны одной истории.';
      }
      draw();
    }
  });

  /* ---------- 2. Что попадает в облако? ---------- */
  Z.push({
    id: 'cloud-objects',
    title: 'Что именно попадает в облако точек?',
    lead: 'Точка на графике «длительность × изменение» может быть просто одним окном, целой просадкой от пика до дна или временем достижения ценового барьера. Эти объекты похожи на картинке, но отвечают на разные вопросы.',
    text: () => `
      <h3>Окно — ещё не отдельное событие</h3>
      <p>Для каждого конца t и горизонта h можно взять отрезок от t−h до t. Один долгий обвал тогда создаёт множество перекрывающихся точек — это не множество независимых обвалов.</p>
      <ul>
        <li><b>Интервальное изменение:</b> что произошло между двумя выбранными барами.</li>
        <li><b>${T('spread_drawdown', 'Просадка спреда')}:</b> движение от локального пика к минимуму.</li>
        <li><b>${T('epsilon_drawdown', 'ε-просадка')}:</b> несколько небольших откатов склеиваются в одно направленное событие.</li>
        <li><b>${T('first_passage', 'Время первого достижения')}:</b> сколько баров понадобилось, чтобы впервые пересечь барьер.</li>
      </ul>
      <div class="note"><b>Парето-фронт и квантиль — не одно и то же.</b> Фронт показывает недоминируемые рекорды; квантильная кривая говорит, какие движения встречались с заданной частотой. Один рекорд не задаёт надёжную торговую границу.</div>`,
    mount(el) {
      el.innerHTML = `
        <div class="viz">
          <h4>Один импульс — много перекрывающихся окон</h4>
          <div class="btns" id="cloud-mode" style="margin-bottom:10px">
            <button class="b on" data-mode="all">Все изменения</button>
            <button class="b" data-mode="down">Только падения</button>
          </div>
          <div class="chartbox"><canvas id="cloud-canvas" style="width:100%;height:260px"></canvas></div>
          <h4 style="margin-top:12px">Разберите один отрезок и отличите его от целого события</h4>
          <div id="segment-h"></div><div id="segment-t"></div>
          <div id="segment-chart"></div>
          <div id="segment-detail" style="overflow:auto;margin-top:8px"></div>
          <div id="cloud-info" class="note" style="margin-top:10px"></div>
        </div>`;
      const d = E.genHorizonScenario(17, 'shock', { n: 72, shockAt: 39 });
      const s = d.spread, scales = E.causalMoveScale(s, 12, 'meanAbs');
      const horizons = Array.from({ length: s.length - 1 }, (_, i) => i + 1);
      const rows = E.horizonObservations(s, scales, horizons);
      const canvas = el.querySelector('#cloud-canvas');
      const scatter = new HV.Scatter(canvas, {
        height: 260,
        tip: (p) => '<b>Фиксированное окно</b><br>h: ' + p.h + ' баров<br>начало: ' + (p.start + 1) + '<br>конец: ' + (p.t + 1) + '<br>Δ спреда: ' + f(p.delta) + ' п.<br>средний шаг Δ/h: ' + f(p.speed) + ' п./бар'
      });
      let mode = 'all', selectedH = 8, selectedT = 48;
      const segmentChart = A.mkChart(el.querySelector('#segment-chart'), 180, {});
      HV.slider(el.querySelector('#segment-h'), {
        label: 'Длина фиксированного окна h', min: 1, max: 24, step: 1, value: selectedH,
        fmt: (v) => v + ' баров',
        onInput: (v) => { selectedH = v; draw(); }
      });
      HV.slider(el.querySelector('#segment-t'), {
        label: 'Конец окна t', min: 40, max: s.length - 1, step: 1, value: selectedT,
        fmt: (v) => 'бар ' + (v + 1),
        onInput: (v) => { selectedT = v; draw(); }
      });
      function epsilonEvent(end, epsilon) {
        let peakIdx = 0, peakValue = s[0], active = false, troughIdx = 0, troughValue = s[0], lastComplete = null;
        for (let i = 1; i <= end; i++) {
          if (!active) {
            if (s[i] >= peakValue) { peakIdx = i; peakValue = s[i]; }
            else { active = true; troughIdx = i; troughValue = s[i]; }
          } else {
            if (s[i] < troughValue) { troughIdx = i; troughValue = s[i]; }
            if (s[i] - troughValue >= epsilon) {
              lastComplete = { peakIdx, peakValue, troughIdx, troughValue, confirmIdx: i };
              active = false; peakIdx = i; peakValue = s[i];
            }
          }
        }
        return { lastComplete, active, peakIdx, peakValue, troughIdx, troughValue };
      }
      function draw() {
        const selected = rows.find((r) => r.h === selectedH && r.t === selectedT);
        const shown = mode === 'down' ? rows.filter((r) => r.delta < 0) : rows;
        const points = shown.map((r) => ({
          x: r.h, y: r.delta, h: r.h, t: r.t, start: r.start, delta: r.delta, speed: r.delta / r.h,
          hot: (r.h === selectedH && r.t === selectedT) || Math.abs(r.delta) > 6
        }));
        scatter.render({ points, xLabel: 'длительность h (баров)', yLabel: 'изменение спреда ΔₕS (п.)', pointColor: C.spread });
        if (selected) {
          const peak = (() => {
            let idx = 0;
            for (let i = 1; i <= selectedT; i++) if (s[i] > s[idx]) idx = i;
            return { idx, value: s[idx] };
          })();
          const eps = epsilonEvent(selectedT, 1.0);
          const barrier = 1.5;
          let passage = null;
          for (let i = selected.start + 1; i <= selectedT; i++) {
            if (selected.delta < 0 && s[i] <= s[selected.start] - barrier) { passage = i; break; }
            if (selected.delta > 0 && s[i] >= s[selected.start] + barrier) { passage = i; break; }
          }
          segmentChart.render({
            n: s.length, x0: Math.max(0, selectedT - 30), x1: selectedT,
            spans: [{ i0: selected.start, i1: selected.t, color: '#ffd16618' }],
            markers: [
              { i: selected.start, y: s[selected.start], kind: 'ring', color: C.neutral, size: 6 },
              { i: selected.t, y: s[selected.t], kind: selected.delta <= 0 ? 'down' : 'up', color: C.spread, size: 6 },
              { i: peak.idx, y: peak.value, kind: 'ring', color: C.exit, size: 5 }
            ],
            series: [{ data: s, color: C.spread, width: 2 }]
          });
          const dd = s[selectedT] - peak.value;
          let epsilonText = 'завершённого события пока нет';
          if (eps.lastComplete) epsilonText = 'последнее завершённое: пик бар ' + (eps.lastComplete.peakIdx + 1) + ', минимум бар ' + (eps.lastComplete.troughIdx + 1) + ', отскок подтвердил завершение лишь на баре ' + (eps.lastComplete.confirmIdx + 1);
          else if (eps.active) epsilonText = 'событие ещё открыто: минимум-кандидат на баре ' + (eps.troughIdx + 1) + '; подтвердить дно можно только после отскока на ε = 1 п.';
          const passageText = passage === null ? 'порог 1,5 п. в направлении окна пока не достигнут' : 'порог 1,5 п. впервые достигнут через ' + (passage - selected.start) + ' баров (на баре ' + (passage + 1) + ')';
          el.querySelector('#segment-detail').innerHTML = '<table class="t"><tr><th>Объект</th><th>Результат на выбранной истории</th></tr>' +
            '<tr><td>Фиксированное окно ' + selected.h + ' баров</td><td>' + (selected.start + 1) + ' → ' + (selected.t + 1) + ': Δ = ' + f(selected.delta) + ' п., масштаб до окна = ' + f(selected.scale) + ' п., Y = ' + f(selected.y) + '</td></tr>' +
            '<tr><td>Текущая просадка спреда от пика</td><td>пик до бара ' + (selectedT + 1) + ' был на баре ' + (peak.idx + 1) + ' (' + f(peak.value) + '); S_t − пик = ' + f(dd) + ' п. Это не просадка капитала стратегии.</td></tr>' +
            '<tr><td>ε-просадка (ε = 1 п.)</td><td>' + epsilonText + '. Дно не известно в момент самого минимума.</td></tr>' +
            '<tr><td>First-passage, барьер 1,5 п.</td><td>' + passageText + '</td></tr></table>';
        }
        const n = s.length, possible = n * (n - 1) / 2;
        const sparseRows = E.horizonObservations(s, scales, H.filter((h) => h < n)).length;
        el.querySelector('#cloud-info').innerHTML = '<b>' + shown.length + ' точек показано из ' + rows.length + ' окон с доступным масштабом.</b> На ряду из ' + n + ' значений полный перебор содержит ' + possible.toLocaleString('ru-RU') + ' отрезков; первые окна без достаточной предыстории для масштаба не нормируются. Разреженная сетка использует ' + sparseRows + ' окон. Окна одного движения перекрываются и не являются независимыми наблюдениями.';
      }
      el.querySelector('#cloud-mode').addEventListener('click', (ev) => {
        const b = ev.target.closest('button[data-mode]');
        if (!b) return;
        mode = b.dataset.mode;
        el.querySelectorAll('#cloud-mode button').forEach((x) => x.classList.toggle('on', x === b));
        draw();
      });
      draw();
    }
  });

  /* ---------- 3. В какой линейке измерять? ---------- */
  Z.push({
    id: 'scale-choice',
    title: 'В какой линейке измерять изменение?',
    lead: 'Сырые пункты нельзя напрямую сравнивать между инструментами и режимами. Нормировка помогает привести их к общей шкале, если масштаб оценён из корректных и уже известных данных.',
    text: () => `
      <h3>Масштаб должен быть известен до движения</h3>
      <p>Для синтетического спреда из двух ног нет честного свечного High/Low, если экстремумы ног не наблюдались одновременно. Поэтому базовая версия использует изменения закрытий и называет их close-to-close масштабом, а не классическим True Range.</p>
      <p>Нормируем изменение за h баров на оценку обычного шага, доступную на старте интервала:</p>
      <div class="formula">Y<sub>t,h</sub> = (S<sub>t</sub> − S<sub>t−h</sub>) ÷ v<sub>t−h</sub><small>v — оценка шага по прошлым изменениям закрытия; сам исследуемый импульс не раздувает знаменатель</small></div>
      <ul>
        <li><b>Средний модуль изменений</b> прост и нагляден.</li>
        <li><b>EWMA</b> быстрее реагирует на недавнюю смену масштаба.</li>
        <li><b>MAD</b> устойчивее к единичным выбросам.</li>
      </ul>
      <div class="note warn">Нормировка не делает порог универсальным. Экспирация, перенос, сезонность, смена хедж-коэффициента и несинхронные котировки требуют отдельных проверок.</div>`,
    mount(el) {
      el.innerHTML = `
        <div class="viz">
          <h4>Смена волатильности: пункты против фонового масштаба</h4>
          <div class="btns" id="scale-mode" style="margin-bottom:8px">
            <button class="b on" data-mode="mad">MAD</button>
            <button class="b" data-mode="ewma">EWMA</button>
            <button class="b" data-mode="meanAbs">Средний модуль</button>
          </div>
          <div id="bar3"></div>
          <div class="legend"><span><i style="background:${C.spread}"></i>изменение за h баров, пункты</span></div>
          <div id="raw3"></div>
          <div class="legend"><span><i style="background:${C.exit}"></i>то же изменение ÷ масштаб до начала интервала</span></div>
          <div id="norm3"></div>
          <div id="scale-note" class="note" style="margin-top:10px"></div>
        </div>`;
      const d = E.genHorizonScenario(4, 'vol', { n: 360, breakAt: 190 });
      const s = d.spread, h = 8;
      let mode = 'mad', t = 250, scales;
      const raw = s.map((x, i) => i >= h ? x - s[i - h] : null);
      const cRaw = A.mkChart(el.querySelector('#raw3'), 155, {});
      const cNorm = A.mkChart(el.querySelector('#norm3'), 155, {});
      HV.slider(el.querySelector('#bar3'), {
        label: 'Выберите конец интервала t', min: 80, max: s.length - 1, step: 1, value: t,
        fmt: (v) => 'бар ' + (v + 1),
        onInput: (v) => { t = v; draw(); }
      });
      el.querySelector('#scale-mode').addEventListener('click', (ev) => {
        const b = ev.target.closest('button[data-mode]');
        if (!b) return;
        mode = b.dataset.mode;
        el.querySelectorAll('#scale-mode button').forEach((x) => x.classList.toggle('on', x === b));
        draw();
      });
      function draw() {
        scales = E.causalMoveScale(s, 24, mode);
        const normalized = raw.map((x, i) => {
          const start = i - h, scale = start >= 0 ? scales[start] : null;
          return Number.isFinite(x) && Number.isFinite(scale) && scale > 0 ? x / scale : null;
        });
        const rawPoint = Number.isFinite(raw[t]) ? raw[t] : null;
        const startScale = scales[t - h];
        cRaw.render({ n: s.length, spans: [{ i0: d.breakAt, i1: s.length - 1, color: '#ff6b6b12' }], hlines: [{ y: 0, color: '#ffffff22', dash: [3, 4] }], series: [{ data: raw, color: C.spread }], markers: rawPoint === null ? [] : [{ i: t, y: rawPoint, kind: 'ring', color: C.exit, size: 6 }] });
        cNorm.render({ n: s.length, spans: [{ i0: d.breakAt, i1: s.length - 1, color: '#ff6b6b12' }], hlines: [{ y: 0, color: '#ffffff22', dash: [3, 4] }], series: [{ data: normalized, color: C.exit }], markers: Number.isFinite(normalized[t]) ? [{ i: t, y: normalized[t], kind: 'ring', color: C.spread, size: 6 }] : [] });
        el.querySelector('#scale-note').innerHTML = Number.isFinite(startScale) && Number.isFinite(raw[t])
          ? '<b>Бар ' + (t + 1) + '.</b> За h = ' + h + ' баров изменение равно ' + col(raw[t]) + ' п.; масштаб, известный на старте интервала, — ' + f(startScale) + ' п.; нормированное изменение — <b>' + f(normalized[t]) + '</b>. Красная область отмечает смену режима: масштаб может адаптироваться, но это не доказывает возврат.'
          : 'Для этой точки пока недостаточно прошлых данных, чтобы надёжно оценить масштаб.';
      }
      draw();
    }
  });

  /* ---------- 4. От облака к квантильному конусу ---------- */
  Z.push({
    id: 'quantile-cone',
    title: 'От облака к квантильному конусу',
    lead: 'Для каждого горизонта отдельно оцениваем распределение нормированных изменений и проводим кривые одинаковой эмпирической редкости. Это устойчивее, чем торговать по единичному рекорду истории.',
    text: () => `
      <h3>Квантиль задаёт частоту в выборке, не вероятность возврата</h3>
      <p>Например, нижний 10-й перцентиль на горизонте h показывает границу, ниже которой лежала примерно десятая часть исторических изменений этого горизонта. На новых данных частота может измениться, особенно при смене режима.</p>
      <p>Основной расчёт берёт нижний хвост всех приращений, а не только отрезков, уже выбранных как падения. Для движения вверх строится отдельная верхняя граница: carry и дефицит могут сделать две стороны несимметричными.</p>
      <p>Пунктир √h полезен как контроль для простого процесса с постоянной дисперсией. Стационарный OU-процесс может показывать насыщение разброса. Реальные квантильные линии не обязаны совпадать ни с одной формой.</p>
      <div class="note warn">Длинные окна перекрываются, поэтому число точек больше числа независимых эпизодов. 1-й перцентиль при такой истории опирается примерно на одно хвостовое наблюдение, а независимой информации ещё меньше. Если хвостовая оценка ненадёжна, правильный результат — «недостаточно данных», а не сглаженная уверенная линия.</div>`,
    mount(el) {
      el.innerHTML = `
        <div class="viz">
          <h4>Нижний и верхний хвосты по сетке горизонтов</h4>
          <div class="btns" id="cone-case" style="margin-bottom:8px"></div>
          <div class="btns" id="cone-alpha" style="margin-bottom:8px">
            <button class="b on" data-p="0.10">10-й перцентиль</button>
            <button class="b" data-p="0.05">5-й перцентиль</button>
            <button class="b" data-p="0.01">1-й перцентиль</button>
          </div>
          <div class="legend"><span><i style="background:${C.down}"></i>нижний хвост</span><span><i style="background:${C.mean}"></i>медиана</span><span><i style="background:${C.up}"></i>верхний хвост</span><span><i style="background:${C.neutral}"></i>контроль √h</span></div>
          <div id="cone-chart"></div>
          <div id="cone-table" style="overflow:auto;margin-top:10px"></div>
          <div id="cone-note" class="note" style="margin-top:10px"></div>
        </div>`;
      let scenario = 'shock', alpha = 0.10;
      const cases = E.HORIZON_SCENARIOS.map((s) => ({ id: s.id, label: s.name }));
      controlButtons(el.querySelector('#cone-case'), cases, scenario, (id) => { scenario = id; draw(); });
      const chart = A.mkChart(el.querySelector('#cone-chart'), 220, { xfmt: (i) => String(H[Math.max(0, Math.min(H.length - 1, i))]) });
      el.querySelector('#cone-alpha').addEventListener('click', (ev) => {
        const b = ev.target.closest('button[data-p]');
        if (!b) return;
        alpha = +b.dataset.p;
        el.querySelectorAll('#cone-alpha button').forEach((x) => x.classList.toggle('on', x === b));
        draw();
      });
      function draw() {
        el.querySelectorAll('#cone-case button').forEach((b) => b.classList.toggle('on', b.dataset.id === scenario));
        const d = E.genHorizonScenario(33, scenario, { n: 360, shockAt: 190, breakAt: 185 });
        const scales = E.causalMoveScale(d.spread, 24, 'mad');
        const fitEnd = Math.floor((d.spread.length - 1) * 0.45);
        const observations = E.horizonObservations(d.spread, scales, H, { toT: fitEnd });
        const rows = E.horizonEnvelope(observations, H, alpha, 1 - alpha).map((r) => r.count >= MIN_CONE_WINDOWS
          ? r : Object.assign({}, r, { lower: null, median: null, upper: null }));
        const ref = rows[0] && rows[0].lower;
        const sqrtRef = rows.map((r) => Number.isFinite(ref) ? -Math.abs(ref) * Math.sqrt(r.h) : null);
        const lower = rows.map((r) => r.lower), mid = rows.map((r) => r.median), upper = rows.map((r) => r.upper);
        chart.render({ n: H.length, hlines: [{ y: 0, color: '#ffffff22', dash: [3, 4] }], series: [
          { data: lower, color: C.down, width: 2 },
          { data: mid, color: C.mean, width: 1.6 },
          { data: upper, color: C.up, width: 2 },
          { data: sqrtRef, color: C.neutral, width: 1.4, dash: [5, 4] }
        ] });
        el.querySelector('#cone-table').innerHTML = '<table class="t"><tr><th>h, баров</th><th>наблюдений в расчёте</th><th>нижний хвост</th><th>медиана</th><th>верхний хвост</th></tr>' + rows.map((r) => '<tr><td>' + r.h + '</td><td>' + r.count + '</td><td>' + f(r.lower) + '</td><td>' + f(r.median) + '</td><td>' + f(r.upper) + '</td></tr>').join('') + '</table>';
        el.querySelector('#cone-note').innerHTML = '<b>' + d.scenario.name + '.</b> Кривые оценены только на обучающей части до бара ' + (fitEnd + 1) + '; дальнейшие значения не участвуют в расчёте. Показано ' + (alpha * 100).toFixed(0) + '-й и ' + ((1 - alpha) * 100).toFixed(0) + '-й перцентили. При менее чем ' + MIN_CONE_WINDOWS + ' окнах оценка скрывается как ненадёжная. Число в таблице — перекрывающиеся окна, а не число независимых эпизодов. Для длинных горизонтов хвост основан на меньшем числе окон; пунктир √h — только контрольная форма.';
      }
      draw();
    }
  });
})();
