/* «Поток и стакан», экраны 1–4 (#83): тонкий стакан и дисбаланс потока, токсичный поток,
   крупный односторонний игрок и упругость стакана. Поток здесь — «топливо движения»:
   он помогает различать шум и поток и работает как риск-оверлей, а не как отдельная стратегия. */
(function () {
  'use strict';
  const A = window.App, U = window.UI, T = A.T, E = window.Engine, HV = window.HV;
  const Z = (window.FLSCREENS = window.FLSCREENS || []);
  const C = U.COLORS;
  const f = (v, d) => U.fmt(v, d === undefined ? 2 : d);
  const pct = (v, d) => (v === null || v === undefined || !Number.isFinite(v) ? '—' : U.fmt(v * 100, d === undefined ? 0 : d) + '%');
  const hhmm = (m) => { const base = 10 * 60 + m; return String(Math.floor(base / 60) % 24).padStart(2, '0') + ':' + String(base % 60).padStart(2, '0'); };

  function buttons(root, items, value, onChange) {
    root.innerHTML = items.map((x) => '<button class="b' + (x.id === value ? ' on' : '') + '" data-id="' + x.id + '">' + x.label + '</button>').join('');
    root.addEventListener('click', (ev) => {
      const b = ev.target.closest('button[data-id]');
      if (!b) return;
      root.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
      onChange(b.dataset.id);
    });
  }

  /* ---------- 1. Почему цена идёт, когда в стакане становится тонко ---------- */
  Z.push({
    id: 'thin-book',
    title: 'Почему цена идёт, когда в стакане становится тонко',
    lead: 'Прежде чем вводить новые слова, посмотрим своими глазами: крупная заявка «съедает» лучшие уровни, цена прыгает, и пока стакан не перестроился, следующий прыжок даётся легче.',
    text: () => `
      <h3>Ручной пример на трёх уровнях</h3>
      <p>Продолжим экран <a href="#moex/4" style="color:var(--accent)">«Стакан: по какой цене можно купить»</a>. На продажу стоят заявки: 10 лотов по 101,0; 12 по 101,5; 20 по 102,0. Приходит рыночная покупка на 25 лотов:</p>
      <table class="t"><tr><th>Уровень</th><th>Было</th><th>Куплено</th><th>Сумма</th></tr>
        <tr><td>101,0</td><td>10</td><td>10</td><td>1 010</td></tr>
        <tr><td>101,5</td><td>12</td><td>12</td><td>1 218</td></tr>
        <tr><td>102,0</td><td>20</td><td>3</td><td>306</td></tr></table>
      <p>Средняя цена — 2 534 ÷ 25 = 101,36, а лучшая цена продажи стала 102,0: цена «прыгнула» на 1 пункт. Будь каждый уровень вдвое глубже, те же 25 лотов сдвинули бы цену лишь на 0,5. Чем тоньше стакан, тем дальше идёт цена от того же объёма.</p>
      <h3>Теперь термин</h3>
      <p>Разность между объёмом, пришедшим на покупку, и объёмом на продажу у лучших цен называют ${T('ofi', 'дисбалансом потока заявок (OFI)')}. Для спреда его считают по обеим ногам с весами хеджа из <a href="#hedge/2" style="color:var(--accent)">«Динамического хеджа»</a>: OFI_спреда = OFI_A − β·OFI_B. Покупки в ноге A и продажи в ноге B толкают спред в одну сторону.</p>
      <div class="note warn"><b>А если поток ложный?</b> Крупная заявка может быть снята за миг до исполнения, а «покупатель» в ноге A — хеджем чужой позиции в B. OFI говорит, кто давит сейчас, а не кто прав.</div>
      <div class="note"><b>Почему это не отдельная стратегия.</b> Поток объясняет, почему движение идёт, и помогает отличить поток от шума. Направление сделки по-прежнему задаёт базовая модель возврата.</div>`,
    mount(el) {
      el.innerHTML = `
        <div class="viz">
          <h4>Рыночная покупка против стакана</h4>
          <div id="tb-sl"></div>
          <div id="tb-kpi" style="margin:8px 0"></div>
          <div id="tb-book"></div>
          <h4 style="margin-top:14px">Спред и накопленный OFI спреда (5-минутные бары, синтетика)</h4>
          <div id="tb-sl2"></div>
          <div class="legend"><span><i style="background:${C.spread}"></i>спред</span><span><i style="background:${C.a}"></i>накопленный OFI_A − β·OFI_B (масштаб справа не показан)</span></div>
          <div id="tb-c1"></div>
          <div id="tb-read" class="note" style="margin-top:10px"></div>
        </div>`;
      let size = 25, depthMult = 1, beta = 1;
      const sl = el.querySelector('#tb-sl');
      HV.slider(sl, { label: 'Размер рыночной покупки', min: 5, max: 60, step: 1, value: size, fmt: (v) => v + ' лотов', onInput: (v) => { size = v; drawBook(); } });
      HV.slider(sl, { label: 'Глубина стакана', min: 0.5, max: 2, step: 0.25, value: depthMult, fmt: (v) => '× ' + f(v), onInput: (v) => { depthMult = v; drawBook(); } });
      HV.slider(el.querySelector('#tb-sl2'), { label: 'Вес второй ноги β в OFI спреда', min: 0, max: 1.6, step: 0.1, value: beta, fmt: (v) => f(v, 1), onInput: (v) => { beta = v; drawFlow(); } });
      const c1 = A.mkChart(el.querySelector('#tb-c1'), 190, { xfmt: (i) => 'бар ' + (i + 1) });
      function drawBook() {
        const levels = [[101.0, 10], [101.5, 12], [102.0, 20], [102.5, 25]].map((l) => [l[0], Math.round(l[1] * depthMult)]);
        let left = size, cost = 0, best = null;
        const rows = levels.map((l) => {
          const take = Math.min(left, l[1]);
          left -= take; cost += take * l[0];
          if (best === null && l[1] - take > 0) best = l[0];
          return '<tr><td>' + f(l[0], 1) + '</td><td>' + l[1] + '</td><td>' + (take ? '<b>' + take + '</b>' : '—') + '</td><td>' + (l[1] - take) + '</td></tr>';
        });
        const filled = size - left;
        el.querySelector('#tb-book').innerHTML = '<table class="t"><tr><th>Цена продажи</th><th>Стояло</th><th>Куплено</th><th>Осталось</th></tr>' + rows.join('') + '</table>';
        el.querySelector('#tb-kpi').innerHTML = '<div class="kpis">' +
          '<div class="kpi"><div class="v">' + f(filled ? cost / filled : null) + '</div><div class="l">средняя цена</div><div class="e">лучшая была 101,0</div></div>' +
          '<div class="kpi"><div class="v" style="color:' + C.down + '">' + (best === null ? 'стакан кончился' : '+' + f(best - 101, 1)) + '</div><div class="l">прыжок лучшей цены</div></div>' +
          '<div class="kpi"><div class="v">' + (left ? left + ' не исполнено' : 'всё') + '</div><div class="l">исполнено ' + filled + '</div></div></div>';
      }
      function drawFlow() {
        const mb = E.simulateMinuteBars(4, { regime: 'flow', minutesPerBar: 5, hedge: 1 });
        const M = mb.minute, B = mb.bars;
        const cum = [];
        let acc = 0;
        B.startIdx.forEach((st, i) => { for (let q = st; q <= B.endIdx[i]; q++) acc += M.ofiA[q] - beta * M.ofiB[q]; cum.push(acc); });
        // перевод накопленного OFI в шкалу спреда для общего графика
        const sMin = Math.min.apply(null, B.close), sMax = Math.max.apply(null, B.close);
        const oMin = Math.min.apply(null, cum), oMax = Math.max.apply(null, cum);
        const scaled = cum.map((v) => sMin + (v - oMin) / Math.max(1e-9, oMax - oMin) * (sMax - sMin));
        const flowBars = [];
        B.startIdx.forEach((st, i) => { if (M.flowOn[st]) flowBars.push(i); });
        const spans = flowBars.length ? [{ i0: flowBars[0], i1: flowBars[flowBars.length - 1], color: 'rgba(229, 169, 59, 0.16)' }] : [];
        c1.render({ n: B.close.length, spans, series: [{ data: B.close, color: C.spread, width: 1.8 }, { data: scaled, color: C.a, width: 1.5, dash: [4, 3] }] });
        // связь «OFI бара → изменение спреда за бар» вне окна крупного потока
        const xs = [], ys = [];
        for (let i = 1; i < B.close.length; i++) {
          if (M.flowOn[B.startIdx[i]]) continue;
          let o = 0; for (let q = B.startIdx[i]; q <= B.endIdx[i]; q++) o += M.ofiA[q] - beta * M.ofiB[q];
          xs.push(o); ys.push(B.close[i] - B.close[i - 1]);
        }
        const mx = xs.reduce((a, b) => a + b, 0) / xs.length, my = ys.reduce((a, b) => a + b, 0) / ys.length;
        let sxy = 0, sxx = 0, syy = 0;
        xs.forEach((x, i) => { sxy += (x - mx) * (ys[i] - my); sxx += (x - mx) * (x - mx); syy += (ys[i] - my) * (ys[i] - my); });
        const corr = sxy / Math.sqrt(Math.max(1e-12, sxx * syy));
        el.querySelector('#tb-read').innerHTML = 'Жёлтая зона — крупный односторонний поток в ноге A. Вне её корреляция OFI бара с изменением спреда за тот же бар: <b>' + f(corr) + '</b> при β = ' + f(beta, 1) + '. ' +
          (beta < 0.5 ? 'Без второй ноги половина давления на спред не видна.' : beta > 1.3 ? 'Слишком большой вес второй ноги снова портит картину: β должен соответствовать хеджу.' : 'При β около хеджа (здесь 1,0) OFI лучше всего описывает давление на спред.') +
          ' Это одновременная связь — она объясняет движение, но не предсказывает следующий бар.';
      }
      drawBook();
      drawFlow();
    }
  });

  /* ---------- 2. Токсичный поток: когда лучше не вставать против ---------- */
  function vpinSeries(M, bucketVol, nBuckets) {
    // bulk volume classification: доля покупок в минуте = Φ(Δцены ÷ σ), затем корзины равного объёма
    const dp = M.legA.map((v, i) => (i ? v - M.legA[i - 1] : 0));
    let s2 = 0; dp.forEach((d) => { s2 += d * d; });
    const sd = Math.sqrt(s2 / dp.length) || 1;
    const out = new Array(M.legA.length).fill(null);
    const buckets = [];
    let bv = 0, bb = 0;
    for (let i = 0; i < M.legA.length; i++) {
      const buy = M.volume[i] * E.normCdf(dp[i] / sd);
      bv += M.volume[i]; bb += buy;
      if (bv >= bucketVol) { buckets.push(Math.abs(2 * bb - bv) / bv); bv = 0; bb = 0; }
      if (buckets.length >= nBuckets) {
        let s = 0; for (let k = buckets.length - nBuckets; k < buckets.length; k++) s += buckets[k];
        out[i] = s / nBuckets;
      }
    }
    return out;
  }

  Z.push({
    id: 'toxic-flow',
    title: 'Токсичный поток: когда лучше не вставать против',
    lead: 'Когда поток крупный и идёт в одну сторону, разворот обычно не приходит быстро. Мера такого потока — VPIN — работает как таймер волатильности и как предохранитель, а не как сигнал.',
    text: () => `
      <h3>Односторонний поток простыми словами</h3>
      <p>Разобьём торги на корзины одинакового объёма, например по 400 лотов. В каждой корзине оценим, сколько было покупок и сколько продаж. Если почти все — в одну сторону, корзина «односторонняя». ${T('flow_toxicity', 'VPIN')} — средняя односторонность последних корзин (Изли — Лопес де Прадо — О’Хара).</p>
      <p>Пример: в пяти корзинах доли покупок 50%, 55%, 80%, 85%, 90%. Односторонность |покупки − продажи| ÷ объём: 0; 0,1; 0,6; 0,7; 0,8 → VPIN = 2,2 ÷ 5 = 0,44.</p>
      <h3>Связь с hazard</h3>
      <p>Встать против одностороннего потока — значит поставить на быстрый возврат, когда давление ещё не кончилось. На синтетике справа эпизоды, начавшиеся при одностороннем потоке, заканчиваются за 5 баров реже: условный ${T('hazard_fn', 'hazard')} окончания ниже.</p>
      <div class="note warn"><b>VPIN спорен.</b> Андерсен и Бондаренко показали, что заметная часть его «предсказательной силы» объясняется объёмом и волатильностью самих по себе. Поэтому здесь он — предохранитель, родственник <a href="#regime/2" style="color:var(--accent)">режимного гейта</a>: в токсичный период уменьшаем лот или откладываем вход.</div>
      <div class="note"><b>А если поток ложный?</b> Высокий VPIN бывает и на открытии сессии без всякой информации (см. «Таймфрейм», экран 3). <b>Почему это не стратегия:</b> VPIN ничего не говорит о направлении возврата — только о том, что сейчас опасно.</div>`,
    mount(el) {
      el.innerHTML = `
        <div class="viz">
          <h4>VPIN по минутам: спокойный день против дня с крупным потоком</h4>
          <div class="btns" id="tx-reg" style="margin-bottom:8px"></div>
          <div id="tx-sl"></div>
          <div class="legend"><span><i style="background:${C.spread}"></i>спред</span><span><i style="background:${C.exit}"></i>VPIN</span></div>
          <div id="tx-c1"></div>
          <div id="tx-c2"></div>
          <h4 style="margin-top:12px">Эпизоды на синтетике: односторонний старт против спокойного</h4>
          <div id="tx-tab" style="overflow:auto"></div>
          <div id="tx-read" class="note" style="margin-top:10px"></div>
        </div>`;
      let reg = 'flow', bucket = 400;
      buttons(el.querySelector('#tx-reg'), [{ id: 'noise', label: 'Обычный день' }, { id: 'flow', label: 'День с крупным потоком' }, { id: 'push', label: 'Одиночный толчок' }], reg, (id) => { reg = id; draw(); });
      HV.slider(el.querySelector('#tx-sl'), { label: 'Объём одной корзины', min: 200, max: 900, step: 100, value: bucket, fmt: (v) => v + ' лотов', onInput: (v) => { bucket = v; draw(); } });
      const c1 = A.mkChart(el.querySelector('#tx-c1'), 150, { xfmt: (i) => hhmm(i % 600) });
      const c2 = A.mkChart(el.querySelector('#tx-c2'), 120, { xfmt: (i) => hhmm(i % 600) });
      function draw() {
        const mb = E.simulateMinuteBars(8, { regime: reg, sessions: 2, eventSession: 1, eventMinute: 200 });
        const M = mb.minute, vp = vpinSeries(M, bucket, 20);
        const x0 = 600, x1 = M.spread.length - 1;
        const spans = reg === 'flow' ? [{ i0: mb.eventAt, i1: mb.flowTo, color: 'rgba(229, 169, 59, 0.16)' }] : reg === 'push' ? [{ i0: mb.eventAt, i1: mb.eventAt + 3, color: 'rgba(229, 169, 59, 0.2)' }] : [];
        c1.render({ n: M.spread.length, x0, x1, spans, series: [{ data: M.spread, color: C.spread, width: 1.5 }] });
        c2.render({ n: M.spread.length, x0, x1, spans, yMin: 0, series: [{ data: vp, color: C.exit, width: 1.8 }] });
        const day = vp.slice(x0).filter((v) => v !== null);
        const mean = day.reduce((a, b) => a + b, 0) / Math.max(1, day.length), peak = Math.max.apply(null, day);
        // эпизоды на дневной синтетике: доля шагов в одну сторону на старте как прокси одностороннего потока
        const s = E.genMoveScenario(29, 'mixed', { n: 4000 }).spread;
        const eps = E.eventEpisodes(s, { k: 2, exitZ: 0.5, maxHold: 60 });
        const ds = E.efficiencyRatio(s, 10).dirShare;
        eps.forEach((e) => { e.tox = ds[e.start]; });
        const strata = E.conditionalKmByFeatures(eps, { key: 'tox', bins: [[0, 0.6, 'спокойный старт (< 60% шагов в одну сторону)'], [0.6, 1.01, 'односторонний старт (≥ 60%)']], maxH: 20 });
        el.querySelector('#tx-tab').innerHTML = '<table class="t"><tr><th>Старт эпизода</th><th>Эпизодов</th><th>P(конец ≤ 5 бар.)</th><th>P(конец ≤ 10 бар.)</th><th>Медиана</th></tr>' +
          strata.map((b) => '<tr><td>' + b.label + '</td><td>' + b.n + '</td><td>' + pct(b.km.probWithin(5)) + '</td><td>' + pct(b.km.probWithin(10)) + '</td><td>' + (b.km.median ? b.km.median + ' бар.' : '> 20') + '</td></tr>').join('') + '</table>';
        el.querySelector('#tx-read').innerHTML = 'Во вторую сессию средний VPIN — ' + f(mean) + ', максимум — ' + f(peak) + '. ' +
          (reg === 'flow' ? 'Во время крупного потока он растёт и держится высоко, пока корзины одностороннего объёма не вытеснятся из окна из 20 корзин — это и есть «таймер».' : reg === 'push' ? 'Одиночный толчок даёт короткий всплеск: одна-две односторонние корзины мало меняют среднее по двадцати.' : 'В обычный день VPIN колеблется вокруг своего фона; заметны лишь всплески у открытия и закрытия, где объём выше.') +
          ' В таблице: эпизоды с одностороннего старта реже заканчиваются за 5 баров — встать против них означает дольше ждать.';
      }
      draw();
    }
  });

  /* ---------- 3. Крупный односторонний игрок ---------- */
  Z.push({
    id: 'metaorder',
    title: 'Крупный односторонний игрок',
    lead: 'Когда кто-то «разгружает» одну ногу частями в течение часа, спред уходит, пока идёт исполнение, а потом часть сдвига медленно возвращается. Время затухания этого следа — не то же самое, что время исполнения.',
    text: () => `
      <h3>Метаордер и его след</h3>
      <p>${T('metaorder', 'Метаордер')} — крупная заявка, исполняемая кусками. Пока он работает, цена сдвигается в его сторону, обычно примерно как корень из уже исполненного объёма: первые куски двигают сильнее, последующие — меньше.</p>
      <p>Когда исполнение закончилось, временная часть сдвига уходит. ${T('impact_decay', 'Затухание следа')} обычно степенное: сначала быстро, потом всё медленнее. Пример по правилу (1 + t ÷ 10)^(−0,6): след 2 пункта; через 10 минут осталось 2 · 0,66 ≈ 1,3, через 30 — 2 · 0,44 ≈ 0,9, через 90 — 2 · 0,25 = 0,5. Часть сдвига остаётся навсегда — рынок «поверил» информации.</p>
      <h3>Как это увидеть в спреде</h3>
      <p>Признаки — растущий объём в одной ноге, односторонний OFI и спред, который ползёт без выдыхания. Но это след, а не доказательство: объём может расти и по другим причинам.</p>
      <div class="note warn"><b>Честное предупреждение.</b> Это уже вопрос <b>исполнения</b>, а не предсказания. Чтобы надёжно видеть метаордер, нужны секундные данные и лента сделок; на минутных барах мы видим только размытую тень.</div>
      <div class="note"><b>А если поток ложный?</b> Если «игрок» — это хедж чужой позиции во второй ноге, OFI спреда почти не изменится. <b>Почему это не стратегия:</b> предугадать, когда игрок закончит, нельзя; можно лишь не вставать против него, пока он работает.</div>`,
    mount(el) {
      el.innerHTML = `
        <div class="viz">
          <h4>Спред во время и после крупного исполнения</h4>
          <div id="mo-sl"></div>
          <div id="mo-kpi" style="margin:8px 0"></div>
          <div class="legend"><span><i style="background:${C.spread}"></i>спред</span><span><i style="background:${C.exit}"></i>временный след исполнения (в модели)</span><span><i style="background:${C.a}"></i>объём, минута</span></div>
          <div id="mo-c1"></div>
          <div id="mo-c2"></div>
          <div id="mo-read" class="note" style="margin-top:10px"></div>
        </div>`;
      let dur = 90, strength = 2.2;
      const sl = el.querySelector('#mo-sl');
      HV.slider(sl, { label: 'Длительность исполнения', min: 30, max: 150, step: 10, value: dur, fmt: (v) => v + ' мин', onInput: (v) => { dur = v; draw(); } });
      HV.slider(sl, { label: 'Интенсивность потока', min: 1, max: 3.5, step: 0.25, value: strength, fmt: (v) => f(v) + ' лота/мин сверх фона', onInput: (v) => { strength = v; draw(); } });
      const c1 = A.mkChart(el.querySelector('#mo-c1'), 180, { xfmt: (i) => hhmm(i % 600) });
      const c2 = A.mkChart(el.querySelector('#mo-c2'), 100, { xfmt: (i) => hhmm(i % 600) });
      function draw() {
        const mb = E.simulateMinuteBars(12, { regime: 'flow', sessions: 2, eventSession: 1, eventMinute: 150, flowMinutes: dur, flowStrength: strength });
        const M = mb.minute;
        const pre = M.spread.slice(mb.eventAt - 60, mb.eventAt).reduce((a, b) => a + b, 0) / 60;
        const imp = M.impact.map((v) => pre + v);
        const x0 = 600, x1 = M.spread.length - 1;
        const spans = [{ i0: mb.eventAt, i1: mb.flowTo, color: 'rgba(229, 169, 59, 0.16)' }];
        c1.render({ n: M.spread.length, x0, x1, spans, series: [{ data: M.spread, color: C.spread, width: 1.5 }, { data: imp, color: C.exit, width: 2 }] });
        c2.render({ n: M.spread.length, x0, x1, spans, yMin: 0, bars: [{ values: M.volume, color: C.a }] });
        const peak = M.impact[mb.flowTo - 1];
        let half = null;
        for (let t = mb.flowTo; t < M.impact.length; t++) if (M.impact[t] <= peak / 2) { half = t - mb.flowTo; break; }
        const left = M.impact[M.impact.length - 1];
        el.querySelector('#mo-kpi').innerHTML = '<div class="kpis">' +
          '<div class="kpi"><div class="v">' + dur + ' мин</div><div class="l">исполнение</div></div>' +
          '<div class="kpi"><div class="v">' + f(peak) + ' п.</div><div class="l">временный след к концу</div><div class="e">плюс постоянная часть ' + f(mb.permanent) + ' п.</div></div>' +
          '<div class="kpi"><div class="v" style="color:' + C.exit + '">' + (half === null ? '> до закрытия' : half + ' мин') + '</div><div class="l">до половины следа</div><div class="e">к закрытию осталось ' + f(left) + ' п.</div></div></div>';
        el.querySelector('#mo-read').innerHTML = 'Исполнение длилось ' + dur + ' мин, а след уменьшился вдвое ' + (half === null ? 'только к концу дня' : 'за ' + half + ' мин') + ', и к закрытию от него осталось ' + pct(peak > 0 ? left / peak : null) + '. Длинное исполнение даёт больший след, но корень из объёма растёт медленно. Ставить на возврат сразу после окончания потока — значит ставить на быструю часть затухания и ждать медленную.';
      }
      draw();
    }
  });

  /* ---------- 4. Стакан после выноса: resilience ---------- */
  Z.push({
    id: 'resilience',
    title: 'Стакан после выноса: resilience',
    lead: 'После выноса лучших уровней глубина возвращается не мгновенно. У спреда движение часто длится ровно столько, сколько восстанавливается его тонкая нога.',
    text: () => `
      <h3>Упругость стакана</h3>
      <p>${T('resilience', 'Упругость (resilience)')} — скорость, с которой маркетмейкеры и лимитные заявки заполняют выбитые уровни. Пусть обычная глубина лучшего уровня — 10 лотов, после выноса осталось 4, и каждую минуту восстанавливается 10% недостающего: 4 → 4,6 → 5,1 → 5,6… До 8 лотов глубина дойдёт примерно за 11 минут.</p>
      <p>Пока нога тонкая, обычный шум двигает её цену сильнее, а возврату «не на что опереться». Поэтому длительность эпизода в спреде часто совпадает с временем восстановления <b>тонкой</b> ноги.</p>
      <h3>Наведённый дисбаланс</h3>
      <p>В главе MOEX уже были ${T('synth_matching', 'нативный стакан спреда')} и ${T('implied_liq', 'наведённая ликвидность')}. Сделаем из них признак. Нога A: покупка 15 / продажа 4; нога B: покупка 12 / продажа 14; β = 1. Купить спред (купить A, продать B) можно на min(4, 12) = 4 лота, продать — на min(15, 14) = 14. ${T('implied_imbalance', 'Наведённый дисбаланс')} = (14 − 4) ÷ (14 + 4) ≈ 0,56: тонкая сторона — продажа в A.</p>
      <div class="note">Связь с другими разделами: это те же признаки «топлива», что скорость и ER в <a href="#move/2" style="color:var(--accent)">«Движении»</a>, только на минутках; их экономику по таймфреймам разбирает раздел <a href="#timeframe/1" style="color:var(--accent)">«Таймфрейм»</a>.</div>
      <div class="note warn"><b>А если поток ложный?</b> Глубину могут «рисовать» заявки, которые исчезают при приближении цены. <b>Почему это не стратегия:</b> упругость подсказывает, сколько ждать, но не гарантирует, что спред вернётся, а не останется на новом уровне.</div>`,
    mount(el) {
      el.innerHTML = `
        <div class="viz">
          <h4>Толчок в ноге A: глубина тонкой ноги и спред</h4>
          <div id="rs-sl"></div>
          <div class="legend"><span><i style="background:${C.spread}"></i>спред</span><span><i style="background:${C.b}"></i>глубина лучшего уровня ноги A, лотов</span></div>
          <div id="rs-c1"></div>
          <div id="rs-c2"></div>
          <div id="rs-tab" style="overflow:auto;margin-top:10px"></div>
          <div id="rs-read" class="note" style="margin-top:10px"></div>
        </div>`;
      let res = 0.1;
      HV.slider(el.querySelector('#rs-sl'), { label: 'Упругость: доля недостающей глубины, восстанавливаемая за минуту', min: 0.03, max: 0.3, step: 0.01, value: res, fmt: (v) => pct(v), onInput: (v) => { res = v; draw(); } });
      const c1 = A.mkChart(el.querySelector('#rs-c1'), 160, { xfmt: (i) => hhmm(i % 600) });
      const c2 = A.mkChart(el.querySelector('#rs-c2'), 110, { xfmt: (i) => hhmm(i % 600) });
      function times(seed, r) {
        const mb = E.simulateMinuteBars(seed, { regime: 'push', sessions: 2, eventSession: 1, eventMinute: 150, resilience: r });
        const M = mb.minute, ev = mb.eventAt;
        const pre = M.spread.slice(ev - 60, ev).reduce((a, b) => a + b, 0) / 60;
        let back = null, dep = null;
        for (let t = ev + 1; t < M.spread.length; t++) { if (back === null && Math.abs(M.spread[t] - pre) < 0.6) back = t - ev; if (dep === null && M.depth[t] >= 8) dep = t - ev; }
        return { mb, back, dep, pre };
      }
      function draw() {
        const main = times(3, res), M = main.mb.minute, ev = main.mb.eventAt;
        const x0 = ev - 40, x1 = Math.min(M.spread.length - 1, ev + 260);
        c1.render({ n: M.spread.length, x0, x1, cursor: ev, hlines: [{ y: main.pre, color: C.neutral, dash: [3, 4] }], series: [{ data: M.spread, color: C.spread, width: 1.6 }] });
        c2.render({ n: M.spread.length, x0, x1, cursor: ev, yMin: 0, hlines: [{ y: 8, color: C.neutral, dash: [3, 4], label: '80% нормы' }], series: [{ data: M.depth, color: C.b, width: 1.8 }] });
        const rows = [0.03, 0.1, 0.3].map((r) => {
          const xs = [1, 2, 3, 4, 5].map((sd) => times(sd, r));
          const avg = (k) => { const v = xs.map((x) => x[k]).filter((x) => x !== null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
          return '<tr><td>' + pct(r) + ' в минуту</td><td>' + f(avg('dep'), 0) + ' мин</td><td>' + f(avg('back'), 0) + ' мин</td></tr>';
        });
        el.querySelector('#rs-tab').innerHTML = '<table class="t"><tr><th>Упругость (5 синтетических дней)</th><th>Глубина до 80% нормы</th><th>Спред вернулся к прежнему уровню</th></tr>' + rows.join('') + '</table>';
        el.querySelector('#rs-read').innerHTML = 'На этом дне глубина вернулась к 80% нормы ' + (main.dep === null ? 'не вернулась до конца дня' : 'за ' + main.dep + ' мин') + ', спред вернулся к прежнему уровню ' + (main.back === null ? 'не вернулся до закрытия' : 'за ' + main.back + ' мин') + '. Чем медленнее восстанавливается тонкая нога, тем дольше эпизод: в модели возврату нужна глубина. Связь неточная — шум и инерция толчка тоже влияют на длительность.';
      }
      draw();
    }
  });
})();
