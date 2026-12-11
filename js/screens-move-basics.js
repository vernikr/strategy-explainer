/* «Движение и время», экраны 1–4 (#81): эпизод движения, скорость и выдыхание,
   возраст эпизода и hazard, кривая «сколько ещё осталось». Все данные синтетические. */
(function () {
  'use strict';
  const A = window.App, U = window.UI, T = A.T, E = window.Engine, HV = window.HV;
  const Z = (window.MVSCREENS = window.MVSCREENS || []);
  const C = U.COLORS;
  const f = (v, d) => U.fmt(v, d === undefined ? 2 : d);
  const pct = (v, d) => (v === null || v === undefined || !Number.isFinite(v) ? '—' : U.fmt(v * 100, d === undefined ? 0 : d) + '%');
  const SPAN_DONE = 'rgba(107, 201, 120, 0.13)', SPAN_OPEN = 'rgba(229, 169, 59, 0.20)', SPAN_TIME = 'rgba(235, 98, 99, 0.12)';

  function buttons(root, items, value, onChange) {
    root.innerHTML = items.map((x) => '<button class="b' + (x.id === value ? ' on' : '') + '" data-id="' + x.id + '">' + x.label + '</button>').join('');
    root.addEventListener('click', (ev) => {
      const b = ev.target.closest('button[data-id]');
      if (!b) return;
      root.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
      onChange(b.dataset.id);
    });
  }
  const scenButtons = (ids) => E.MOVE_SCENARIOS.filter((s) => !ids || ids.includes(s.id)).map((s) => ({ id: s.id, label: s.name }));
  const median = (a) => { if (!a.length) return null; const b = a.slice().sort((x, y) => x - y); const m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };

  /* ---------- 1. Что такое эпизод движения ---------- */
  Z.push({
    id: 'episode',
    title: 'Что такое эпизод движения',
    lead: 'В разделе «Горизонты» мы спрашивали, насколько редким было движение. Здесь вопрос другой: если спред уже отошёл от среднего, сколько ещё продлится это отклонение?',
    text: () => `
      <h3>Три «часа» из «Горизонтов» — и четвёртый вопрос</h3>
      <p>В <a href="#horizons/2" style="color:var(--accent)">«Горизонтах»</a> было три способа отмерить событие: фиксированное окно W баров, ${T('epsilon_drawdown', 'ε-просадка')} и ${T('first_passage', 'время первого достижения')}. Все три смотрят на уже прошедший путь. Теперь нас интересует будущее: как долго ещё спред будет «оттянут».</p>
      <p>${T('episode', 'Эпизод движения')} — это пружина из <a href="#bands/2" style="color:var(--accent)">модели OU</a>, которая отклонилась от среднего и пока не вернулась. Удобное правило на знакомой шкале ${T('zscore', 'Z-score')}: эпизод начинается, когда |Z| ≥ 2, и заканчивается, когда |Z| вернулся к 0,5.</p>
      <h3>Ручной пример на шести барах</h3>
      <table class="t"><tr><th>Бар</th><th>1</th><th>2</th><th>3</th><th>4</th><th>5</th><th>6</th></tr>
        <tr><td>Z</td><td>0,8</td><td><b>2,3</b></td><td>2,6</td><td>1,9</td><td>1,1</td><td><b>0,4</b></td></tr>
        <tr><td>${T('episode_age', 'Возраст')}</td><td>—</td><td>0</td><td>1</td><td>2</td><td>3</td><td>конец</td></tr></table>
      <p>Эпизод начался на баре 2 и закончился на баре 6: длительность 4 бара. Но на баре 4 мы знаем только возраст — 2 бара. Что эпизод проживёт ещё два, станет известно лишь на баре 6. Возраст есть всегда, полной длительности до конца нет.</p>
      <div class="note"><b>Что это значит для сделки.</b> Вход по Z открывает позицию внутри эпизода. Его длительность — это время, на которое заморожены деньги и ${T('margin', 'ГО')}, и время, когда может прийти стоп.</div>
      <div class="note warn"><b>Чего это не доказывает.</b> Правило эпизода — договорённость. Смените порог или «часы» справа, и число и длина эпизодов изменятся. Редкое движение не равно выгодному входу.</div>`,
    mount(el) {
      el.innerHTML = `
        <div class="viz">
          <h4>Эпизоды на учебном ряду: что уже известно к выбранному бару</h4>
          <div class="btns" id="ep-scen" style="margin-bottom:8px"></div>
          <div class="btns" id="ep-mode" style="margin-bottom:8px"></div>
          <div id="ep-sl"></div>
          <div class="legend"><span><i style="background:${C.spread}"></i>спред</span><span><i style="background:#6bc978"></i>завершённый эпизод</span><span><i style="background:#e5a93b"></i>открытый эпизод (длительность неизвестна)</span><span><i style="background:#eb6263"></i>закрыт по времени</span></div>
          <div id="ep-c1"></div>
          <h4 style="margin-top:10px">Z-score и пороги правила</h4>
          <div id="ep-c2"></div>
          <div id="ep-read" class="note" style="margin-top:10px"></div>
        </div>`;
      let scen = 'mixed', mode = 'excursion', k = 2, cursor = 300;
      buttons(el.querySelector('#ep-scen'), scenButtons(['fade', 'flow', 'chop', 'mixed']), scen, (id) => { scen = id; draw(); });
      buttons(el.querySelector('#ep-mode'), [
        { id: 'excursion', label: 'Выход в полосу |Z| ≤ 0,5' },
        { id: 'passage', label: 'Первое достижение барьера' },
        { id: 'zigzag', label: 'ε-нога (ε = 2 п.)' }
      ], mode, (id) => { mode = id; draw(); });
      const sl = el.querySelector('#ep-sl');
      HV.slider(sl, { label: 'Порог начала эпизода |Z| ≥ k', min: 1.5, max: 2.6, step: 0.1, value: k, fmt: (v) => f(v, 1), onInput: (v) => { k = v; draw(); } });
      HV.slider(sl, { label: 'Текущий бар («сейчас»)', min: 80, max: 399, step: 1, value: cursor, fmt: (v) => 'бар ' + (v + 1), onInput: (v) => { cursor = v; draw(); } });
      const c1 = A.mkChart(el.querySelector('#ep-c1'), 190, {});
      const c2 = A.mkChart(el.querySelector('#ep-c2'), 150, {});
      function draw() {
        const d = E.genMoveScenario(11, scen, { n: 400 });
        const s = d.spread, z = E.rolling(s, 30).z;
        const eps = E.eventEpisodes(s, { mode, z, k, exitZ: 0.5, maxHold: 40, barrier: 1, eps: 2, until: cursor });
        const spans = eps.map((e) => ({ i0: e.start, i1: mode === 'zigzag' && e.ended ? e.extremeAt : e.end, color: e.ended ? SPAN_DONE : e.cause === 'time' ? SPAN_TIME : SPAN_OPEN }));
        const shown = s.map((v, i) => (i <= cursor ? v : null)), zShown = z.map((v, i) => (i <= cursor ? v : null));
        const markers = [];
        eps.forEach((e) => {
          markers.push({ i: e.start, y: s[e.start], kind: 'ring', color: C.neutral, size: 4 });
          if (mode === 'zigzag' && e.ended) markers.push({ i: e.confirmAt, y: s[e.confirmAt], kind: 'cross', color: C.exit, size: 4 });
        });
        c1.render({ n: s.length, spans, markers, cursor, series: [{ data: shown, color: C.spread, width: 1.8 }] });
        c2.render({ n: s.length, spans, cursor, hlines: [{ y: k, color: C.down, dash: [4, 4] }, { y: -k, color: C.down, dash: [4, 4] }, { y: 0.5, color: C.up, dash: [2, 4] }, { y: -0.5, color: C.up, dash: [2, 4] }], series: [{ data: zShown, color: C.z, width: 1.6 }] });
        const done = eps.filter((e) => e.ended), open = eps.find((e) => !e.ended && e.cause === null);
        const durs = done.map((e) => e.duration);
        const timeCut = eps.filter((e) => e.cause === 'time').length;
        const clock = mode === 'excursion' ? 'возврат |Z| к 0,5' : mode === 'passage' ? 'первое достижение барьера в 1 типичный ход к среднему' : 'нога зигзага: конец известен только после отката на ε';
        el.querySelector('#ep-read').innerHTML = '<b>Часы: ' + clock + '.</b> К бару ' + (cursor + 1) + ' завершено эпизодов: <b>' + done.length + '</b>' +
          (durs.length ? ', медиана длительности <b>' + f(median(durs), 0) + '</b> бар., самый длинный — ' + Math.max.apply(null, durs) + '.' : '.') +
          (timeCut ? ' Закрыто по пределу 40 баров: ' + timeCut + ' (их настоящая длительность неизвестна).' : '') +
          (open ? ' Сейчас открыт эпизод, начавшийся на баре ' + (open.start + 1) + ': его <b>возраст ' + open.duration + ' бар.</b>, а полная длительность пока неизвестна.' : ' Открытого эпизода сейчас нет.') +
          (mode === 'zigzag' ? ' Крестик — бар подтверждения: только на нём становится известно, что нога уже закончилась.' : '');
      }
      draw();
    }
  });

  /* ---------- 2. Скорость, ускорение и выдыхание ---------- */
  Z.push({
    id: 'speed-accel',
    title: 'Скорость, ускорение и выдыхание',
    lead: 'В «Сглаживании» скорость уже появлялась — как наклон параболы в пунктах за бар. Сделаем ещё один шаг: посмотрим, как меняется сама скорость, когда движение заканчивается или усиливается.',
    text: () => `
      <h3>Скорость по сглаженным половинам окна</h3>
      <p>${T('move_speed', 'Скорость движения')} считаем так же осторожно, как среднее в <a href="#ewma/1" style="color:var(--accent)">EWMA</a>: не по двум соседним барам, а по средним двух половин окна. Берём k последних баров и k баров перед ними; разность средних, делённая на k, — это наклон в пунктах за бар.</p>
      <p>Если взять три соседних блока по k баров, можно сравнить две скорости подряд. Их разность — ${T('move_accel', 'ускорение')}. Ускорение против движения означает выдыхание: ход ещё идёт, но медленнее.</p>
      <h3>Ручной пример: ряд 0, 1, 2, 4, 7, 11 и k = 2</h3>
      <table class="t"><tr><th>Блок</th><th>Бары</th><th>Среднее</th></tr>
        <tr><td>m₁ (старый)</td><td>0, 1</td><td>0,5</td></tr>
        <tr><td>m₂</td><td>2, 4</td><td>3</td></tr>
        <tr><td>m₃ (свежий)</td><td>7, 11</td><td>9</td></tr></table>
      <span class="formula">скорость = (9 − 3) ÷ 2 = 3 п./бар;  ускорение = ((9 − 3) − (3 − 0,5)) ÷ 2² = 0,875<small>движение ускоряется: последняя скорость 3 п./бар против 1,25 п./бар блоком раньше</small></span>
      <p>Две линейки — пункты за бар и пункты, делённые на местный разброс шага σ, — показаны справа как равноправные. Вторая удобнее, когда сравниваете спокойный и бурный участки, но модели здесь пока нет.</p>
      <div class="note"><b>Что это значит для сделки.</b> Выдыхание — кандидат в признак «движение скоро кончится», ускорение — «рано вставать против».</div>
      <div class="note warn"><b>Чего это не доказывает.</b> Скорость и ускорение запаздывают на k баров и шумят при малом k. Что они действительно что-то говорят о длительности, нужно проверить — это сделаем на экранах 5 и 8.</div>`,
    mount(el) {
      el.innerHTML = `
        <div class="viz">
          <h4>Спред, его скорость и ускорение</h4>
          <div class="btns" id="sa-scen" style="margin-bottom:8px"></div>
          <div class="btns" id="sa-unit" style="margin-bottom:8px"></div>
          <div id="sa-sl"></div>
          <div class="legend"><span><i style="background:${C.spread}"></i>спред</span><span><i style="background:${C.a}"></i>скорость</span><span><i style="background:${C.up}"></i>выдыхание</span><span><i style="background:${C.down}"></i>ускорение по ходу</span></div>
          <div id="sa-c1"></div>
          <h4 style="margin-top:8px">Скорость (линия) и ускорение (столбики)</h4>
          <div id="sa-c2"></div>
          <div id="sa-read" class="note" style="margin-top:10px"></div>
        </div>`;
      let scen = 'fade', unit = 'pts', k = 3;
      buttons(el.querySelector('#sa-scen'), [{ id: 'fade', label: 'Толчок с откатом' }, { id: 'flow', label: 'Снос' }, { id: 'chop', label: 'Шум' }], scen, (id) => { scen = id; draw(); });
      buttons(el.querySelector('#sa-unit'), [{ id: 'pts', label: 'пункты за бар' }, { id: 'sigma', label: 'в единицах σ шага' }], unit, (id) => { unit = id; draw(); });
      HV.slider(el.querySelector('#sa-sl'), { label: 'Половина окна k', min: 2, max: 8, step: 1, value: k, fmt: (v) => v + ' бар. (запаздывание ≈ ' + v + ')', onInput: (v) => { k = v; draw(); } });
      const c1 = A.mkChart(el.querySelector('#sa-c1'), 170, {});
      const c2 = A.mkChart(el.querySelector('#sa-c2'), 160, {});
      function draw() {
        const d = E.genMoveScenario(5, scen, { n: 260 });
        const s = d.spread, sp = E.smoothThreeHalves(s, k), sg = E.stepSigma(s, 40);
        const norm = (arr) => arr.map((v, i) => (v === null || sg[i] === null ? null : unit === 'pts' ? v : v / sg[i]));
        const speed = norm(sp.speed), accel = norm(sp.accel);
        const colors = accel.map((a, i) => (a === null || speed[i] === null ? C.neutral : Math.sign(a) !== Math.sign(speed[i]) ? C.up : C.down));
        const eps = E.eventEpisodes(s, { k: 2, exitZ: 0.5, maxHold: 40 });
        const spans = eps.map((e) => ({ i0: e.start, i1: e.end, color: e.ended ? SPAN_DONE : SPAN_OPEN }));
        c1.render({ n: s.length, spans, series: [{ data: s, color: C.spread, width: 1.8 }] });
        c2.render({ n: s.length, spans, hlines: [{ y: 0, color: C.neutral, dash: [3, 4] }], bars: [{ values: accel.map((v) => (v === null ? null : v * k)), colors }], series: [{ data: speed, color: C.a, width: 1.7 }] });
        // где чаще выдыхание: в последние 2 бара перед концом эпизода или в первые 2 бара после старта
        let lateFade = 0, lateN = 0, earlyFade = 0, earlyN = 0;
        eps.filter((e) => e.ended && e.duration >= 4).forEach((e) => {
          for (let t = e.start; t <= e.start + 1; t++) if (accel[t] !== null && speed[t] !== null) { earlyN++; if (Math.sign(accel[t]) !== Math.sign(speed[t])) earlyFade++; }
          for (let t = e.end - 2; t <= e.end - 1; t++) if (accel[t] !== null && speed[t] !== null) { lateN++; if (Math.sign(accel[t]) !== Math.sign(speed[t])) lateFade++; }
        });
        el.querySelector('#sa-read').innerHTML = '<b>' + d.scenario.name + '.</b> Столбики ускорения для наглядности умножены на k. В эпизодах этого ряда выдыхание встречается в ' + pct(lateN ? lateFade / lateN : null) + ' баров перед концом (из ' + lateN + ') и в ' + pct(earlyN ? earlyFade / earlyN : null) + ' баров сразу после старта (из ' + earlyN + '). ' +
          (unit === 'sigma' ? 'В линейке σ спокойный и бурный участки сравнимы, но числа зависят от окна оценки σ.' : 'В пунктах легко читать, но спокойный и бурный участки несравнимы.') +
          ' Увеличьте k: линия станет глаже, но поворот будет виден позже.';
      }
      draw();
    }
  });

  /* ---------- 3. Возраст эпизода и условный hazard ---------- */
  function genDurations(seed, profile, count, cap) {
    const r = E.mulberry32(seed);
    const out = [];
    for (let i = 0; i < count; i++) {
      let d = 1;
      if (profile === 'rising') {
        // hazard растёт с возрастом: движение стареет и выдыхается
        while (d < 60 && r() > Math.min(0.9, 0.03 + 0.045 * d)) d++;
      } else if (profile === 'flat') {
        while (d < 60 && r() > 0.16) d++;
      } else {
        // смесь быстрых и медленных: выжившие — в основном «медленные», hazard падает
        const p = r() < 0.55 ? 0.42 : 0.06;
        while (d < 60 && r() > p) d++;
      }
      out.push({ duration: Math.min(d, cap), ended: d <= cap });
    }
    return out;
  }

  Z.push({
    id: 'age-hazard',
    title: 'Возраст эпизода и условный hazard',
    lead: 'Средняя длительность эпизода почти бесполезна для решения. Нужна вероятность, что именно этот эпизод — уже проживший столько-то баров — закончится в ближайшие h баров.',
    text: () => `
      <h3>Hazard — это таблица долей</h3>
      <p>Выстроим все прошлые эпизоды по возрасту. До 1-го бара дожили все, до 2-го — кто не закончился на 1-м, и так далее. ${T('hazard_fn', 'Hazard')} бара t — доля эпизодов, доживших до t, которые закончились именно на нём.</p>
      <table class="t"><tr><th>Возраст t</th><th>Дожили до t</th><th>Закончились на t</th><th>hazard(t)</th></tr>
        <tr><td>1</td><td>20</td><td>4</td><td>4 ÷ 20 = 20%</td></tr>
        <tr><td>2</td><td>16</td><td>4</td><td>4 ÷ 16 = 25%</td></tr>
        <tr><td>3</td><td>12</td><td>4</td><td>4 ÷ 12 ≈ 33%</td></tr>
        <tr><td>4</td><td>8</td><td>4</td><td>4 ÷ 8 = 50%</td></tr></table>
      <p>Здесь hazard растёт: чем старше эпизод, тем вероятнее его конец на следующем баре. ${T('cond_hazard', 'Условный hazard')} — та же таблица, но посчитанная отдельно для похожих эпизодов: того же возраста, с той же скоростью, в том же режиме.</p>
      <h3>Три профиля справа</h3>
      <ul><li><b>Растёт</b> — движение стареет и выдыхается.</li><li><b>Постоянен</b> — нет памяти: сколько бы ни прошло, шанс конца на следующем баре один и тот же.</li><li><b>Падает</b> — среди долгожителей больше «медленных» эпизодов, снос живёт дольше с возрастом.</li></ul>
      <div class="note warn"><b>Профиль — гипотеза.</b> Знак ${T('duration_dependence', 'старения движения')} зависит от таймфрейма и от того, как определён эпизод. Проверяйте его на своих данных с той дисциплиной, которую подробно разбирает глава <a href="#valid/2" style="color:var(--accent)">«Валидация и DSR/PBO»</a> (часть VII).</div>
      <details class="quiz"><summary>Почему модель OU сама не отвечает на вопрос о времени?</summary>
        <p>В модели OU из <a href="#bands/2" style="color:var(--accent)">«Полос»</a> среднее время первого достижения любого уровня, в том числе самого среднего, конечно; бесконечным оно было бы лишь у затухания без шума. Бертрам выбирает полосу выхода не ради скорейшего возврата: цель — наибольшая чистая прибыль за единицу времени цикла. Ожидаемое время цикла зависит только от Z входа и выхода, θ и σ — и не зависит от пути: сколько эпизод уже идёт и как быстро.</p>
        <p>Пример: θ = 0,2 за бар (полураспад ≈ 3,5 бара). Для двух эпизодов с Z = 2,2 — один дошёл туда за 1 бар толчком, другой полз 6 баров — OU выдаёт одно и то же ожидаемое время в сделке. Если на ваших данных у них разная длительность, это аргумент за эмпирический hazard и за скорость как самостоятельный признак, а не свойство OU.</p></details>
      <div class="note"><b>Что это значит для сделки.</b> Растущий hazard оправдывает терпение, падающий — короткий time-stop: если эпизод не закончился быстро, он, вероятно, из «долгих».</div>`,
    mount(el) {
      el.innerHTML = `
        <div class="viz">
          <h4>Hazard по возрасту на 300 синтетических эпизодах</h4>
          <div class="btns" id="ah-prof" style="margin-bottom:8px"></div>
          <div id="ah-sl"></div>
          <div class="legend"><span><i style="background:${C.exit}"></i>hazard(t), столбики</span><span><i style="background:${C.a}"></i>доля ещё не закончившихся D(t)</span></div>
          <div id="ah-c1"></div>
          <div id="ah-tab" style="margin-top:10px;overflow:auto"></div>
          <div id="ah-read" class="note" style="margin-top:10px"></div>
        </div>`;
      let prof = 'rising', seed = 1;
      buttons(el.querySelector('#ah-prof'), [{ id: 'rising', label: 'Hazard растёт' }, { id: 'flat', label: 'Постоянен' }, { id: 'falling', label: 'Падает' }], prof, (id) => { prof = id; draw(); });
      HV.slider(el.querySelector('#ah-sl'), { label: 'Другая выборка той же природы', min: 1, max: 9, step: 1, value: seed, fmt: (v) => 'выборка ' + v, onInput: (v) => { seed = v; draw(); } });
      const c1 = A.mkChart(el.querySelector('#ah-c1'), 190, { xfmt: (i) => String(i + 1) });
      function draw() {
        const eps = genDurations(seed * 101 + (prof === 'rising' ? 1 : prof === 'flat' ? 2 : 3), prof, 300, 25);
        const km = E.empiricalHazard(eps, 15);
        c1.render({ n: 15, yMin: 0, yMax: 1, bars: [{ values: km.hazard, color: C.exit }], series: [{ data: km.surv, color: C.a, width: 2 }] });
        el.querySelector('#ah-tab').innerHTML = '<table class="t"><tr><th>Возраст t</th>' + km.h.slice(0, 10).map((h) => '<th>' + h + '</th>').join('') + '</tr>' +
          '<tr><td>дожили</td>' + km.atRisk.slice(0, 10).map((v) => '<td>' + v + '</td>').join('') + '</tr>' +
          '<tr><td>закончились</td>' + km.events.slice(0, 10).map((v) => '<td>' + v + '</td>').join('') + '</tr>' +
          '<tr><td>hazard</td>' + km.hazard.slice(0, 10).map((v) => '<td><b>' + pct(v) + '</b></td>').join('') + '</tr></table>';
        const h1 = km.hazard[0], h8 = km.hazard[7];
        const trend = h8 > h1 * 1.25 ? 'растёт' : h8 < h1 * 0.8 ? 'падает' : 'почти не меняется';
        el.querySelector('#ah-read').innerHTML = 'На 1-м баре заканчивается ' + pct(h1) + ' доживших эпизодов, на 8-м — ' + pct(h8) + ': hazard <b>' + trend + '</b>. Медиана длительности — ' + (km.median ? km.median + ' бар.' : 'больше 15 бар.') + ' Поменяйте выборку: в хвосте, где доживших мало, доли прыгают — это шум, а не закономерность.';
      }
      draw();
    }
  });

  /* ---------- 4. Кривая ответа: сколько ещё осталось ---------- */
  Z.push({
    id: 'remaining',
    title: 'Кривая ответа: сколько ещё осталось',
    lead: 'Кривая Каплана — Мейера уже встречалась в главе ML: «успеет ли сделка сойтись за h сессий». Тот же инструмент отвечает и на наш вопрос — нужно лишь задать его для эпизода, который уже прожил несколько баров.',
    text: () => `
      <h3>Тот же Каплан — Мейер, другой вопрос</h3>
      <p>В <a href="#ml/4" style="color:var(--accent)">главе ML, экран 4</a> кривая D(h) показывала долю сделок, ещё не сошедшихся к сессии h. Здесь D(h) — доля эпизодов, ещё не закончившихся через h баров. Эпизод, не успевший закончиться до конца данных, цензурирован: он учитывается, пока наблюдается, но окончанием не считается. Вероятность окончания в ближайшие h баров:</p>
      <span class="formula">P(окончится в ближайшие h) = 1 − D(h)<small>пример: из 10 эпизодов через 3 бара не закончились 4 → D(3) = 0,4, P = 60%</small></span>
      <p>Теперь главное. ${T('conditional_km', 'Условная кривая')} строится только по эпизодам, дожившим до текущего возраста, — по их остатку. Пример: из 10 эпизодов 6 дожили до 2-го бара; из этих шести за следующие 3 бара закончились 3. Безусловно P(конец ≤ 3) = 60%, а для эпизода возраста 2 — 3 ÷ 6 = 50%.</p>
      <p>Разница между кривыми и есть ${T('duration_dependence', 'старение движения')}. В русском тексте учебника — просто «зависимость шанса окончания от возраста».</p>
      <div class="note"><b>Что это значит для сделки.</b> Решение «держать или закрыть по времени» опирается на условную кривую: сколько обычно осталось у эпизодов, уже проживших столько же.</div>
      <div class="note warn"><b>Чего это не доказывает.</b> Чем старше возраст, тем меньше эпизодов в выборке и тем шире ошибка. Если до возраста 8 дожили пять эпизодов, кривая по ним — почти анекдот.</div>`,
    mount(el) {
      el.innerHTML = `
        <div class="viz">
          <h4>Безусловная и условная вероятность окончания</h4>
          <div class="btns" id="rm-scen" style="margin-bottom:8px"></div>
          <div id="rm-sl"></div>
          <div id="rm-kpi" style="margin:8px 0"></div>
          <div class="legend"><span><i style="background:${C.neutral}"></i>безусловно: 1 − D(h)</span><span><i style="background:${C.spread}"></i>для эпизода выбранного возраста</span></div>
          <div id="rm-c1"></div>
          <div id="rm-read" class="note" style="margin-top:10px"></div>
        </div>`;
      let scen = 'mixed', age = 3, N = 5;
      buttons(el.querySelector('#rm-scen'), scenButtons(['fade', 'flow', 'mixed']), scen, (id) => { scen = id; draw(); });
      const sl = el.querySelector('#rm-sl');
      HV.slider(sl, { label: 'Возраст эпизода сейчас', min: 0, max: 10, step: 1, value: age, fmt: (v) => v + ' бар.', onInput: (v) => { age = v; draw(); } });
      HV.slider(sl, { label: 'Горизонт вопроса h', min: 1, max: 15, step: 1, value: N, fmt: (v) => 'ближайшие ' + v + ' бар.', onInput: (v) => { N = v; draw(); } });
      const c1 = A.mkChart(el.querySelector('#rm-c1'), 200, { xfmt: (i) => String(i + 1) });
      function draw() {
        const s = E.genMoveScenario(17, scen, { n: 2400 }).spread;
        const eps = E.eventEpisodes(s, { k: 2, exitZ: 0.5, maxHold: 60 });
        const all = E.empiricalHazard(eps, 20), cond = E.conditionalKm(eps, age, 20);
        c1.render({ n: 20, yMin: 0, yMax: 1, cursor: N - 1, series: [{ data: all.cum, color: C.neutral, width: 1.6, dash: [5, 4] }, { data: cond.cum, color: C.spread, width: 2.2 }] });
        const pAll = all.probWithin(N), pCond = cond.probWithin(N);
        el.querySelector('#rm-kpi').innerHTML = '<div class="kpis">' +
          '<div class="kpi"><div class="v">' + pct(pAll) + '</div><div class="l">безусловно, ≤ ' + N + ' бар.</div><div class="e">все ' + eps.length + ' эпизодов</div></div>' +
          '<div class="kpi"><div class="v" style="color:' + C.spread + '">' + pct(pCond) + '</div><div class="l">для возраста ' + age + '</div><div class="e">дожили: ' + cond.n + '</div></div>' +
          '<div class="kpi"><div class="v">' + (cond.median ? cond.median + ' бар.' : '> 20') + '</div><div class="l">медиана остатка</div><div class="e">у доживших до ' + age + '</div></div></div>';
        const diff = pCond - pAll;
        el.querySelector('#rm-read').innerHTML = (Math.abs(diff) < 0.05 ? 'Кривые почти совпадают: возраст мало что добавляет.' : diff > 0 ? 'Условная вероятность <b>выше</b>: в этом ряду эпизоды «стареют» и с возрастом чаще заканчиваются.' : 'Условная вероятность <b>ниже</b>: дожившие до возраста ' + age + ' — в основном долгие эпизоды, и они редко заканчиваются быстро.') +
          ' Кривая по возрасту ' + age + ' построена по ' + cond.n + ' эпизодам' + (cond.n < 20 ? ' — это мало, доверять ей рано.' : '.');
      }
      draw();
    }
  });
})();
