/* «Таймфрейм», экраны 1–4 (#84): один спред на разных линейках времени, издержки в пересчёте на время,
   внутридневная сезонность и фаза ролла как отдельные «часы». Все примеры синтетические:
   реальных минутных данных в учебнике нет. */
(function () {
  'use strict';
  const A = window.App, U = window.UI, T = A.T, E = window.Engine, HV = window.HV;
  const Z = (window.TFSCREENS = window.TFSCREENS || []);
  const C = U.COLORS;
  const f = (v, d) => U.fmt(v, d === undefined ? 2 : d);
  const pct = (v, d) => (v === null || v === undefined || !Number.isFinite(v) ? '—' : U.fmt(v * 100, d === undefined ? 0 : d) + '%');
  const TFS = [{ m: 1, label: '1 мин' }, { m: 5, label: '5 мин' }, { m: 15, label: '15 мин' }, { m: 60, label: '1 час' }, { m: 600, label: 'день (сессия)' }];
  const SESSION = 600;

  function buttons(root, items, value, onChange) {
    root.innerHTML = items.map((x) => '<button class="b' + (String(x.id) === String(value) ? ' on' : '') + '" data-id="' + x.id + '">' + x.label + '</button>').join('');
    root.addEventListener('click', (ev) => {
      const b = ev.target.closest('button[data-id]');
      if (!b) return;
      root.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
      onChange(b.dataset.id);
    });
  }
  const sdOf = (a) => { const m = a.reduce((x, y) => x + y, 0) / a.length; return Math.sqrt(a.reduce((x, y) => x + (y - m) * (y - m), 0) / a.length); };

  /* ---------- 1. Тот же спред на трёх линейках ---------- */
  Z.push({
    id: 'three-rulers',
    title: 'Тот же спред на трёх линейках',
    lead: 'Возьмём один и тот же синтетический спред и посмотрим на него минутами, четвертями часа и сессиями. Меняется не рынок, а линейка: размер бара, число шагов и всё, что из них считается.',
    text: () => `
      <h3>Бар — это договорённость о времени</h3>
      <p>Во всех прежних разделах ${T('bar', 'бар')} был сессией. Здесь, а затем в главах «Движение» и «Поток и стакан» бар может быть минутой. Тот же ${T('horizon', 'горизонт')} h = 4 на минутных барах — это 4 минуты, а не 4 дня.</p>
      <p>${T('timeframe_scale', 'Масштаб таймфрейма')} меняет почти всё: типичный ход бара, число сигналов, скорость в «пунктах за бар», hazard по возрасту. Поэтому параметры hazard, найденные на днях, не переносят на минуты — их пересчитывают заново.</p>
      <h3>Ручной пример: правило корня</h3>
      <p>Если шаги независимы, ход за 4 бара в √4 = 2 раза больше хода за 1 бар. Минутный ход 0,08 п. превращается в 0,08 · √15 ≈ 0,31 п. за 15 минут. Для возвратного спреда это верно только на коротких масштабах: дальше «пружина» не даёт ходу расти, и измеренный ход на длинных барах меньше корня — это видно в таблице.</p>
      <div class="note"><b>Что это значит для сделки.</b> Число сделок растёт пропорционально числу баров, а ход каждой — не быстрее корня. Это сразу бьёт по издержкам (следующий экран).</div>
      <div class="note warn"><b>Чего это не доказывает.</b> Синтетика не знает реальных особенностей минутного рынка: пауз, клиринга, вечерней сессии. Числа — иллюстрация механики.</div>`,
    mount(el) {
      el.innerHTML = `
        <div class="viz">
          <h4>Один ряд — разные бары (20 синтетических сессий)</h4>
          <div class="btns" id="tr-tf" style="margin-bottom:8px"></div>
          <div id="tr-c1"></div>
          <div id="tr-tab" style="overflow:auto;margin-top:10px"></div>
          <div id="tr-read" class="note" style="margin-top:10px"></div>
        </div>`;
      let tf = 15;
      buttons(el.querySelector('#tr-tf'), TFS.map((x) => ({ id: x.m, label: x.label })), tf, (id) => { tf = +id; draw(); });
      const c1 = A.mkChart(el.querySelector('#tr-c1'), 200, {});
      const base = E.simulateMinuteBars(6, { regime: 'noise', sessions: 20 });
      const stats = TFS.map((x) => {
        const B = E.aggregateMinuteBars(base.minute, x.m, SESSION);
        const d = B.close.map((v, i) => (i ? v - B.close[i - 1] : null)).filter((v) => v !== null);
        const path = d.reduce((a, v) => a + Math.abs(v), 0);
        const z = E.rolling(B.close, 20).z;
        let sig = 0;
        for (let i = 1; i < z.length; i++) if (z[i] !== null && z[i - 1] !== null && Math.abs(z[i]) >= 2 && Math.abs(z[i - 1]) < 2) sig++;
        return { m: x.m, label: x.label, B, n: B.close.length, sd: d.length > 1 ? sdOf(d) : null, path, sig: B.close.length > 21 ? sig : null };
      });
      const sd1 = stats[0].sd;
      function draw() {
        const st = stats.find((x) => x.m === tf);
        c1.render({ n: st.n, series: [{ data: st.B.close, color: C.spread, width: st.n > 2000 ? 1 : 1.7 }] });
        el.querySelector('#tr-tab').innerHTML = '<table class="t"><tr><th>Бар</th><th>Баров</th><th>Ход бара σ, п.</th><th>По правилу корня, п.</th><th>Путь Σ|Δ|, п.</th><th>Сигналов |Z| ≥ 2</th></tr>' +
          stats.map((x) => '<tr' + (x.m === tf ? ' class="sel"' : '') + '><td>' + x.label + '</td><td>' + x.n + '</td><td>' + f(x.sd, 3) + '</td><td>' + f(sd1 * Math.sqrt(x.m), 3) + '</td><td>' + f(x.path, 0) + '</td><td>' + (x.sig === null ? '— (мало баров)' : x.sig) + '</td></tr>').join('') + '</table>';
        el.querySelector('#tr-read').innerHTML = 'На ' + st.label + ' в ряду ' + st.n + ' баров и путь ' + f(st.path, 0) + ' п.; на минутах путь в ' + f(stats[0].path / Math.max(1e-9, st.path), 1) + ' раза длиннее — шум мелких баров копится. Ход бара сначала растёт почти по корню, а с часа и дольше — заметно медленнее: возвратная пружина успевает сработать внутри бара. Значит, hazard и скорость, оценённые на одном таймфрейме, на другом нужно оценивать заново.';
      }
      draw();
    }
  });

  /* ---------- 2. Издержки в пересчёте на время ---------- */
  Z.push({
    id: 'cost-per-time',
    title: 'Издержки в пересчёте на время',
    lead: 'Комиссия и полуспред стакана берутся за каждую сделку. Переход с дневных баров на минутные умножает число сделок в том же календарном окне, а ход каждой сделки уменьшает — и доля издержек растёт.',
    text: () => `
      <h3>Ключевой экономический урок</h3>
      <p>Пусть дневной ход спреда σ = 10 п., сделка длится 4 бара и забирает половину типичного хода, а круг стоит 0,5 п.</p>
      <table class="t"><tr><th>Бар</th><th>Ход бара</th><th>Ход сделки</th><th>Издержки ÷ ход</th></tr>
        <tr><td>день</td><td>10</td><td>0,5 · 10 · √4 = 10</td><td>5%</td></tr>
        <tr><td>час (10 в сессии)</td><td>10 ÷ √10 ≈ 3,16</td><td>3,16</td><td>≈ 16%</td></tr>
        <tr><td>минута (600 в сессии)</td><td>10 ÷ √600 ≈ 0,41</td><td>0,41</td><td>≈ 122%</td></tr></table>
      <p>Шагов в окне стало в сотни раз больше, а ${T('cost_per_time', 'издержки в пересчёте на время')} выросли примерно в √(число шагов) раз: ход растёт как корень из времени, а плата за сделку — нет.</p>
      <p>Эти величины подробно разбираются позже: ${T('cost_share_turnover', 'доля издержек в обороте')} (отличается от используемой здесь доли издержек в ходе сделки) — в главе <a href="#eval/2" style="color:var(--accent)">«Паспорт и жизнь стратегии»</a>, ${T('breakeven_cost', 'точка безубыточности издержек')} — в главе <a href="#valid/6" style="color:var(--accent)">«Валидация и DSR/PBO»</a>. Здесь они просто посчитаны для каждого таймфрейма.</p>
      <div class="note"><b>Вывод.</b> Минутный таймфрейм требует либо очень дешёвого исполнения, либо очень большой аномалии. Раздел «Движение» на минутках имеет смысл только после этой проверки.</div>
      <div class="note warn"><b>Чего это не доказывает.</b> Расчёт предполагает одинаковое правило удержания в барах. Если на минутах держать сделку дольше в барах, доля издержек падает — но и hazard, и риск меняются.</div>`,
    mount(el) {
      el.innerHTML = `
        <div class="viz">
          <h4>Экономика одной и той же схемы на разных барах</h4>
          <div id="cp-sl"></div>
          <div class="legend"><span><i style="background:${C.down}"></i>издержки ÷ ход сделки (столбики, %)</span></div>
          <div id="cp-c1"></div>
          <div id="cp-tab" style="overflow:auto;margin-top:10px"></div>
          <div id="cp-read" class="note" style="margin-top:10px"></div>
        </div>`;
      const p = { sigmaDay: 10, cost: 0.5, hold: 4 };
      const sl = el.querySelector('#cp-sl');
      HV.slider(sl, { label: 'Дневной ход спреда σ', min: 4, max: 24, step: 1, value: p.sigmaDay, fmt: (v) => v + ' п.', onInput: (v) => { p.sigmaDay = v; draw(); } });
      HV.slider(sl, { label: 'Круговые издержки сделки', min: 0.1, max: 2, step: 0.1, value: p.cost, fmt: (v) => f(v, 1) + ' п.', onInput: (v) => { p.cost = v; draw(); } });
      HV.slider(sl, { label: 'Удержание сделки', min: 2, max: 12, step: 1, value: p.hold, fmt: (v) => v + ' бар.', onInput: (v) => { p.hold = v; draw(); } });
      const c1 = A.mkChart(el.querySelector('#cp-c1'), 170, { xfmt: (i) => (TFS[i] ? TFS[i].label : '') });
      function draw() {
        const rows = TFS.map((x) => Object.assign({ label: x.label }, E.costScaleByTimeframe({ sigmaDay: p.sigmaDay, minutesPerBar: x.m, sessionMinutes: SESSION, costPerTrade: p.cost, barsPerTrade: p.hold })));
        c1.render({ n: rows.length, yMin: 0, hlines: [{ y: 100, color: C.neutral, dash: [3, 4], label: '100%: всё съедено' }], bars: [{ values: rows.map((r) => Math.min(400, r.costShare * 100)), colors: rows.map((r) => (r.costShare >= 1 ? C.down : r.costShare >= 0.3 ? C.exit : C.up)) }] });
        el.querySelector('#cp-tab').innerHTML = '<table class="t"><tr><th>Бар</th><th>Ход бара</th><th>Средний ход сделки</th><th>Сделок за 20 сессий</th><th>Издержки</th><th>Запас: ход ÷ издержки</th><th>Итог за 20 сессий</th></tr>' +
          rows.map((r) => '<tr><td>' + r.label + '</td><td>' + f(r.sigmaBar) + '</td><td>' + f(r.grossPerTrade) + '</td><td>' + f(r.trades, 0) + '</td><td>' + pct(r.costShare) + ' хода</td><td>' + f(r.grossPerTrade / p.cost, 1) + '×</td><td><span class="' + (r.netTotal >= 0 ? 'pos' : 'neg') + '">' + U.sgn(r.netTotal, 0) + '</span></td></tr>').join('') + '</table>';
        const hour = rows[3], day = rows[4], minute = rows[0];
        el.querySelector('#cp-read').innerHTML = 'С дня на час доля издержек растёт в ' + f(hour.costShare / day.costShare, 2) + ' раза (√10 ≈ 3,16), с дня на минуту — в ' + f(minute.costShare / day.costShare, 1) + ' раза (√600 ≈ 24,5). ' + (minute.costShare >= 1 ? 'На минутах при этих издержках ход сделки меньше её цены: схема неисполнима.' : 'На минутах схема формально жива, но запас по издержкам тонкий.') + ' Итог за 20 сессий — идеализированный: он считает, что каждая сделка забирает половину типичного хода.';
      }
      draw();
    }
  });

  /* ---------- 3. Сезонность дня: U-образный объём и ложные режимы ---------- */
  Z.push({
    id: 'intraseason',
    title: 'Сезонность дня: U-образный объём и ложные режимы',
    lead: 'Каждое утро объём и волатильность выше, днём — ниже, к закрытию снова растут. Признак, который этого не знает, каждый день объявляет «смену режима» на открытии.',
    text: () => `
      <h3>Профиль дня</h3>
      <p>${T('intraseason', 'Внутридневная сезонность')} — типичная форма дня: «U» по объёму и волатильности с пиками на открытии, в начале вечерней сессии и перед закрытием. В <a href="#moex/6" style="color:var(--accent)">справочнике по расписанию MOEX</a> были часы торгов; здесь — то, как эти часы влияют на признаки.</p>
      <h3>Ручной пример</h3>
      <p>Обычный минутный ход на открытии — 0,12 п., в середине дня — 0,05 п. Средний по дню — 0,075. Фильтр режима σ_кор ÷ σ_длин из <a href="#tactics/7" style="color:var(--accent)">«Приёмов»</a> на открытии покажет 0,12 ÷ 0,075 = 1,6 — «шторм», хотя это обычное утро. Поделим каждый ход на средний профиль этой минуты по прошлым дням: 0,12 ÷ 1,6 = 0,075 — и ложный шторм исчезает.</p>
      <p>Правило: признаки hazard (скорость, разброс, VPIN) считают по времени дня — или десезонализуют профилем, оценённым только по прошлым сессиям.</p>
      <div class="note"><b>Что это значит для сделки.</b> Без поправки режимный гейт каждое утро блокирует входы, а hazard-модель путает утренний шум с «быстрыми» эпизодами.</div>
      <div class="note warn"><b>Чего это не доказывает.</b> Профиль дня тоже меняется: в дни экспирации, новостей и коротких сессий он другой. Поправка — средняя, а не точная.</div>`,
    mount(el) {
      el.innerHTML = `
        <div class="viz">
          <h4>Фильтр режима σ₁₅ ÷ σ₁₂₀ по минутам: без поправки и с поправкой на профиль дня</h4>
          <div id="is-sl"></div>
          <div class="legend"><span><i style="background:${C.down}"></i>без поправки</span><span><i style="background:${C.up}"></i>с поправкой на профиль</span><span><i style="background:${C.a}"></i>объём (нижний график)</span></div>
          <div id="is-c1"></div>
          <div id="is-c2"></div>
          <div id="is-read" class="note" style="margin-top:10px"></div>
        </div>`;
      let thr = 1.5;
      HV.slider(el.querySelector('#is-sl'), { label: 'Порог «шторма» σ_кор ÷ σ_длин', min: 1.2, max: 2.2, step: 0.1, value: thr, fmt: (v) => f(v, 1), onInput: (v) => { thr = v; draw(); } });
      const c1 = A.mkChart(el.querySelector('#is-c1'), 180, { xfmt: (i) => 'с' + (Math.floor(i / SESSION) + 1) });
      const c2 = A.mkChart(el.querySelector('#is-c2'), 90, { xfmt: (i) => 'с' + (Math.floor(i / SESSION) + 1) });
      const mb = E.simulateMinuteBars(9, { regime: 'noise', sessions: 6 });
      const M = mb.minute, len = M.spread.length;
      const d = M.spread.map((v, i) => (i && M.tod[i] !== 0 ? v - M.spread[i - 1] : null));
      // профиль |Δ| по минуте дня — только по уже прошедшим сессиям (сглажен окном ±10 минут)
      const adj = new Array(len).fill(null);
      const sumBy = new Array(SESSION).fill(0), cntBy = new Array(SESSION).fill(0);
      for (let sess = 0; sess < 6; sess++) {
        const from = sess * SESSION;
        if (sess >= 2) {
          let tot = 0, cnt = 0;
          for (let m = 0; m < SESSION; m++) if (cntBy[m]) { tot += sumBy[m] / cntBy[m]; cnt++; }
          const avg = tot / Math.max(1, cnt);
          for (let m = 0; m < SESSION; m++) {
            let s = 0, c = 0;
            for (let q = Math.max(0, m - 10); q <= Math.min(SESSION - 1, m + 10); q++) if (cntBy[q]) { s += sumBy[q] / cntBy[q]; c++; }
            const prof = c ? (s / c) / avg : 1;
            const i = from + m;
            if (d[i] !== null) adj[i] = d[i] / Math.max(0.2, prof);
          }
        }
        for (let m = 0; m < SESSION; m++) { const i = from + m; if (d[i] !== null) { sumBy[m] += Math.abs(d[i]); cntBy[m]++; } }
      }
      const ratio = (arr) => arr.map((_, i) => {
        if (i < 2 * SESSION + 120) return null;
        const w = (n) => { let s = 0, c = 0; for (let q = i - n + 1; q <= i; q++) if (arr[q] !== null) { s += arr[q] * arr[q]; c++; } return c > 5 ? Math.sqrt(s / c) : null; };
        const a = w(15), b = w(120);
        return a !== null && b ? a / b : null;
      });
      const rRaw = ratio(d), rAdj = ratio(adj);
      function draw() {
        const x0 = 2 * SESSION + 120;
        c1.render({ n: len, x0, x1: len - 1, hlines: [{ y: thr, color: C.exit, dash: [4, 4], label: 'порог' }], series: [{ data: rRaw, color: C.down, width: 1.2 }, { data: rAdj, color: C.up, width: 1.2 }] });
        c2.render({ n: len, x0, x1: len - 1, yMin: 0, bars: [{ values: M.volume, color: C.a }] });
        const count = (r) => { let k = 0, on = false; for (let i = x0; i < len; i++) { const v = r[i]; if (v !== null && v >= thr && !on) { k++; on = true; } else if (v !== null && v < thr * 0.9) on = false; } return k; };
        const openShare = (r) => { let open = 0, all = 0; for (let i = x0; i < len; i++) if (r[i] !== null && r[i] >= thr) { all++; const m = M.tod[i]; if (m < 60 || m > SESSION - 60) open++; } return all ? open / all : null; };
        const kRaw = count(rRaw), kAdj = count(rAdj);
        el.querySelector('#is-read').innerHTML = 'За четыре проверочные сессии «шторм» объявлялся <b>' + kRaw + '</b> раз без поправки и <b>' + kAdj + '</b> раз с поправкой; ' + pct(openShare(rRaw)) + ' «штормовых» минут без поправки приходятся на первый и последний час. Режима в этих данных нет вовсе — синтетика спокойная, меняется только профиль дня. Профиль оценивается лишь по прошлым сессиям, поэтому первые две сессии — разгон.';
      }
      draw();
    }
  });

  /* ---------- 4. Ролл-эйдж и экспирация как часы ---------- */
  function genRollSpread(seed, cycles, cycleLen) {
    const g = (() => {
      const r = E.mulberry32(seed);
      let spare = null;
      return () => { if (spare !== null) { const s = spare; spare = null; return s; } let u = 0; while (u === 0) u = r(); const v = r(); const m = Math.sqrt(-2 * Math.log(u)); spare = m * Math.sin(2 * Math.PI * v); return m * Math.cos(2 * Math.PI * v); };
    })();
    const spread = [], daysLeft = [], rollAt = [];
    let x = 0;
    for (let c = 0; c < cycles; c++) {
      for (let k = 0; k < cycleLen; k++) {
        const left = cycleLen - k;
        // чем ближе экспирация, тем сильнее «поводок» сходимости ближней ноги: полураспад ≈ 23 → 7 → 1,4 сессии
        const phi = left > 40 ? 0.97 : left > 15 ? 0.9 : 0.6;
        // новый ближний контракт: гэп при ролле
        if (k === 0 && c > 0) { rollAt.push(spread.length); x = 0.5 * x + g(); }
        // шум нормирован так, чтобы равновесный разброс был одинаков во всех фазах — меняется только скорость возврата
        x = phi * x + Math.sqrt(1 - phi * phi) * g();
        spread.push(Math.round(x * 100) / 100);
        daysLeft.push(left);
      }
    }
    return { spread, daysLeft, rollAt };
  }

  Z.push({
    id: 'expiry-age',
    title: 'Ролл-эйдж и экспирация как часы',
    lead: 'У календарного спреда есть собственные часы — сколько сессий осталось до экспирации. По мере их хода меняются скорость возврата, полураспад и hazard, поэтому один hazard «на всё» смешивает разные рынки.',
    text: () => `
      <h3>Фаза ролла как признак</h3>
      <p>${T('expiry_age', 'Возраст до экспирации')} — число сессий до ближайшего ролла. В <a href="#calendar/3" style="color:var(--accent)">«Календарном спреде»</a> было видно, что ближняя нога к экспирации «привязывается» к базовому активу: θ растёт, полураспад сокращается, эпизоды становятся короче.</p>
      <h3>Ручной пример</h3>
      <p>Пусть за 40–80 сессий до экспирации полураспад около 23 сессий, за 15–40 — около 7, в последние 15 — меньше 2. Разброс спреда во всех фазах одинаков, меняется только скорость возврата. Эпизод возраста 3 далеко от экспирации почти наверняка продолжится; тот же эпизод за неделю до экспирации, скорее всего, закончится. Средний hazard по всем фазам не описывает ни одну из них.</p>
      <p>Ещё две поломки «часов»: ночной и вечерний клиринг и разрыв между сессиями. Скорость, посчитанная через разрыв, смешивает ход внутри сессии и гэп — бары через границу сессии и через ролл исключают или помечают.</p>
      <div class="note"><b>Правило.</b> Сегментируйте выборку эпизодов по фазе ролла (например, «далеко / середина / рядом») и обучайте hazard внутри фазы — или добавьте фазу признаком. Не учите один hazard на всё.</div>
      <div class="note warn"><b>Чего это не доказывает.</b> Сегментация дробит выборку: в фазе «рядом» эпизодов меньше всего, и её кривая шумная. Проверяйте, сколько эпизодов в каждой фазе.</div>`,
    mount(el) {
      el.innerHTML = `
        <div class="viz">
          <h4>Календарный спред: 30 циклов по 80 сессий</h4>
          <div class="legend"><span><i style="background:${C.spread}"></i>спред</span><span><i style="background:#eb6263"></i>ролл (эпизоды через него исключены)</span><span><i style="background:#6bc978"></i>последние 15 сессий перед экспирацией</span></div>
          <div id="ea-c1"></div>
          <div id="ea-sl"></div>
          <div class="legend"><span><i style="background:${C.neutral}"></i>один hazard на всё</span><span><i style="background:${C.a}"></i>далеко (&gt; 40)</span><span><i style="background:${C.exit}"></i>середина (15–40)</span><span><i style="background:${C.up}"></i>рядом (≤ 15)</span></div>
          <div id="ea-c2"></div>
          <div id="ea-tab" style="overflow:auto;margin-top:10px"></div>
          <div id="ea-read" class="note" style="margin-top:10px"></div>
        </div>`;
      let N = 5;
      const d = genRollSpread(11, 30, 80);
      const s = d.spread;
      const all = E.eventEpisodes(s, { k: 2, exitZ: 0.5, maxHold: 40, window: 20 });
      // эпизод, пересёкший ролл, — склейка двух разных контрактов: исключаем
      const eps = all.filter((e) => !d.rollAt.some((r) => e.start < r && e.end >= r));
      const phase = (e) => (d.daysLeft[e.start] > 40 ? 'far' : d.daysLeft[e.start] > 15 ? 'mid' : 'near');
      const groups = { far: eps.filter((e) => phase(e) === 'far'), mid: eps.filter((e) => phase(e) === 'mid'), near: eps.filter((e) => phase(e) === 'near') };
      const kmAll = E.empiricalHazard(eps, 20), km = { far: E.empiricalHazard(groups.far, 20), mid: E.empiricalHazard(groups.mid, 20), near: E.empiricalHazard(groups.near, 20) };
      const c1 = A.mkChart(el.querySelector('#ea-c1'), 170, {});
      const spans = [];
      d.rollAt.forEach((r) => spans.push({ i0: r - 1, i1: r, color: 'rgba(235, 98, 99, 0.35)' }));
      d.daysLeft.forEach((left, i) => { if (left === 15) spans.push({ i0: i, i1: i + 14, color: 'rgba(107, 201, 120, 0.10)' }); });
      c1.render({ n: s.length, spans, series: [{ data: s, color: C.spread, width: 1.4 }] });
      HV.slider(el.querySelector('#ea-sl'), { label: 'Горизонт вопроса h', min: 1, max: 15, step: 1, value: N, fmt: (v) => 'P(конец ≤ ' + v + ' сес.)', onInput: (v) => { N = v; draw(); } });
      const c2 = A.mkChart(el.querySelector('#ea-c2'), 170, { xfmt: (i) => String(i + 1) });
      function draw() {
        c2.render({ n: 20, yMin: 0, yMax: 1, cursor: N - 1, series: [{ data: kmAll.cum, color: C.neutral, width: 1.6, dash: [5, 4] }, { data: km.far.cum, color: C.a, width: 2 }, { data: km.mid.cum, color: C.exit, width: 2 }, { data: km.near.cum, color: C.up, width: 2 }] });
        const rows = [['Один hazard на всё', eps.length, kmAll], ['Далеко (> 40 сес.)', groups.far.length, km.far], ['Середина (15–40)', groups.mid.length, km.mid], ['Рядом (≤ 15)', groups.near.length, km.near]];
        el.querySelector('#ea-tab').innerHTML = '<table class="t"><tr><th>Фаза на старте эпизода</th><th>Эпизодов</th><th>P(конец ≤ ' + N + ')</th><th>Медиана</th></tr>' +
          rows.map((r) => '<tr><td>' + r[0] + '</td><td>' + r[1] + '</td><td><b>' + pct(r[2].probWithin(N)) + '</b></td><td>' + (r[2].median ? r[2].median + ' сес.' : '> 20') + '</td></tr>').join('') + '</table>';
        el.querySelector('#ea-read').innerHTML = 'Исключено эпизодов, пересёкших ролл: ' + (all.length - eps.length) + '. Общая кривая даёт ' + pct(kmAll.probWithin(N)) + ' — между фазами «далеко» (' + pct(km.far.probWithin(N)) + ') и «рядом» (' + pct(km.near.probWithin(N)) + '), но не совпадает ни с одной. Решение по времени, принятое по общей кривой, будет слишком нетерпеливым у экспирации (рано закроет сделку, которая вот-вот вернётся) и слишком терпеливым вдали от неё (будет ждать быстрого возврата, которого нет).';
      }
      draw();
    }
  });
})();
