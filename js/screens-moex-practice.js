/* Практика MOEX: запас средств, один день, серия сделок и границы учебной модели. */
(function () {
  'use strict';
  const A = window.App, U = window.UI, T = A.T, E = window.Engine, HV = window.HV;
  const Z = (window.MXSCREENS = window.MXSCREENS || []);
  const ME = '#7ee0b5', SIM = '#f5a65b', BAD = '#ff6b6b', PRE = '#5aa9ff', GOLD = '#ffd166';
  const f = (v, d) => U.fmt(v, d === undefined ? 2 : d);
  const col = (x, d) => '<span class="' + (x >= 0 ? 'pos' : 'neg') + '">' + U.sgn(x, d === undefined ? 2 : d) + '</span>';

  const MODES = [
    { id: 'naive_last', name: 'По последним сделкам', color: BAD },
    { id: 'raw_sp', name: 'По расчётным ценам', color: SIM },
    { id: 'clean_leg', name: 'По остатку, две заявки', color: PRE },
    { id: 'moex_pro', name: 'По остатку, с резервом', color: ME }
  ];
  const SCENARIOS = [
    { name: 'Рост ставки', note: 'Рост ставки меняет ожидаемую разницу цен. В модели в отдельные дни поправка за удержание включает неторговые дни.' },
    { name: 'Дивиденды', note: 'Ожидаемая выплата меняет обычную разницу цен; в день события этот компонент меняется скачком.' },
    { name: 'Редкие вечерние сделки', note: 'Последние сделки иногда дают заметно другую разницу цен, чем расчётные цены.' },
    { name: 'Рост требований к залогу', note: 'В неблагоприятный период одновременно дорожает исполнение и растёт размер залога под ту же пару.' }
  ];
  const scenarioButtons = () => SCENARIOS.map((s, i) => `<button class="b" data-i="${i}">${s.name}</button>`).join('');

  const s5 = { grossPts: 3.4, calmDisc: 0.72, stressDisc: 0.15, cashRatio: 1.5 };

  Z.push({
    id: 'rom-stress',
    title: 'Залог: хватит ли денег удержать позицию',
    lead: 'Залог — не расход на сделку, но он занимает часть средств. Посмотрим, что будет, если залог вырастет у уже открытой пары.',
    text: () => `
      <h3>Залог по двум позициям</h3>
      <p>${T('moex_ncc', 'Национальный клиринговый центр (НКЦ)')} рассчитывает требования к обеспечению. Для некоторых встречных позиций залог за пару может быть меньше суммы залогов по отдельности. Брокер может применять свои требования. Проценты ниже — только допущения упражнения.</p>
      <p>Если на каждую позицию нужно 14 пунктов залога, отдельно это 28. Со скидкой 72% останется 28 × 0,28 = <b>7,84 пункта</b>. В неблагоприятном примере залог на каждую позицию растёт в 1,7 раза, а скидка уменьшается до 15%. Теперь нужно 28 × 1,7 × 0,85 = <b>40,46 пункта</b>.</p>
      <p>Если свободных средств не хватает, возможны требование пополнить счёт (${T('moex_margin_call', 'маржин-колл')}) или сокращение позиции по правилам брокера. Проверка ${T('stress_margin', 'стрессового ГО')} отвечает только за залог: отдельно нужен запас на убыток и расходы при выходе.</p>
      <details class="quiz"><summary>Дополнительно: что значит RoM?</summary><p>${T('rom_metric', 'Доходность на ГО (Return on Margin, RoM)')} — чистый итог, делённый на залог. При результате 1 пункт и залоге 8 пунктов это 12,5%. Если на сделку выделено 20 пунктов, на все выделенные средства это только 5%.</p></details>`,
    mount(el) {
      el.innerHTML = `
        <div class="viz">
          <h4>Сколько средств нужно под одну пару?</h4>
          <p class="cap">Залог, расходы и итог в условных пунктах. Неблагоприятный вариант: базовый залог ×1,7, скидка 15%.</p>
          <div id="sl5a"></div>
          <div id="sl5b"></div>
          <div id="sl5c"></div>
          <div id="k5" style="margin-top:10px"></div>
          <table class="t" id="tab5" style="margin-top:10px"></table>
          <div id="ver5" class="note" style="margin-top:10px"></div>
        </div>`;

      HV.slider(el.querySelector('#sl5a'), {
        label: 'Результат одной сделки до издержек', min: 1.0, max: 6.0, step: 0.2, value: s5.grossPts,
        fmt: (v) => '+' + f(v, 1) + ' п.',
        onInput: (v) => { s5.grossPts = v; draw5(); }
      });
      HV.slider(el.querySelector('#sl5b'), {
        label: 'Скидка на залог пары в спокойном примере', min: 0.20, max: 0.80, step: 0.04, value: s5.calmDisc,
        fmt: (v) => Math.round(v * 100) + '% скидки',
        onInput: (v) => { s5.calmDisc = v; draw5(); }
      });
      HV.slider(el.querySelector('#sl5c'), {
        label: 'Сколько средств выделено на пару', min: 1.1, max: 6.5, step: 0.2, value: s5.cashRatio,
        fmt: (v) => f(v, 1) + ' × спокойного ГО',
        onInput: (v) => { s5.cashRatio = v; draw5(); }
      });

      function draw5() {
        const feeCalm = E.decomposeCosts({ nativeBook: true, stressed: false }).total;
        const feeStress = E.decomposeCosts({ nativeBook: true, stressed: true }).total;
        const netCalm = s5.grossPts - feeCalm;
        const netStress = s5.grossPts - feeStress;
        const romC = E.calcRoM(netCalm, 14, s5.calmDisc, 1.7, s5.stressDisc);
        const romS = E.calcRoM(netStress, 14, s5.calmDisc, 1.7, s5.stressDisc);
        const cashPts = romC.calmGo * s5.cashRatio;
        const survive = cashPts >= romC.stressGo;

        el.querySelector('#k5').innerHTML =
          '<div class="kpis">' +
            '<div class="kpi"><div class="v" style="color:' + ME + '">' + f(romC.calmGo, 1) + ' п.</div><div class="l">Залог в спокойном примере</div><div class="e">после скидки ' + Math.round(s5.calmDisc * 100) + '%</div></div>' +
            '<div class="kpi"><div class="v" style="color:' + BAD + '">' + f(romC.stressGo, 1) + ' п.</div><div class="l">Залог при ухудшении условий</div><div class="e">рост в ' + f(romC.stressGo / romC.calmGo, 1) + ' раза.</div></div>' +
            '<div class="kpi"><div class="v">' + col(romC.romCalmPct, 1) + '%</div><div class="l">Итог к обычному залогу</div><div class="e">итог ÷ залог</div></div>' +
            '<div class="kpi"><div class="v">' + col(romS.romStressPct, 1) + '%</div><div class="l">Итог к повышенному залогу</div><div class="e">итог ÷ залог в этом сценарии</div></div>' +
          '</div>';

        el.querySelector('#tab5').innerHTML =
          '<tr><th>Режим рынка</th><th>Издержки круга</th><th>Чистый итог сделки</th><th>Требуемое ГО</th><th>Выделено на пару</th></tr>' +
          '<tr><td>Спокойный рынок</td><td>−' + f(feeCalm) + ' п.</td><td>' + col(netCalm) + ' п.</td><td>' + f(romC.calmGo) + ' п.</td><td>' + f(cashPts) + ' п.</td></tr>' +
          '<tr><td>Ухудшение условий</td><td class="neg">−' + f(feeStress) + ' п.</td><td>' + col(netStress) + ' п.</td><td class="neg"><b>' + f(romC.stressGo) + ' п.</b></td><td>' + (survive ? '<span class="pos">' + f(cashPts) + ' п. (хватает)</span>' : '<span class="neg"><b>' + f(cashPts) + ' п. (не хватает)</b></span>') + '</td></tr>';

        const vEl = el.querySelector('#ver5');
        if (!survive) {
          vEl.className = 'note bad';
          vEl.innerHTML = '<b>На залог не хватает ' + f(romC.stressGo - cashPts, 1) + ' п.</b> И это ещё без возможного убытка по открытым позициям.';
        } else {
          vEl.className = 'note';
          vEl.innerHTML = '<b>В этом сценарии средств хватает на залог.</b> Это не проверка запаса на убыток. Отдача на все выделенные средства в спокойном примере: <b>' + U.sgn((netCalm / cashPts) * 100, 1) + '%</b> за сделку.';
        }
      }
      draw5();
    }
  });

  const s7 = { scen: 0, day: 29, n: 30 };

  Z.push({
    id: 'moex-day',
    title: 'Один торговый день: от расчётных цен к сигналу',
    lead: 'Соберём знакомые величины в одном примере. Сначала найдём остаток спреда, затем оценим, насколько он необычен.',
    full: true,
    mount(el) {
      el.innerHTML = `
        <div class="viz">
          <h4>Прежде чем двигать ползунок</h4>
          <ol><li>Вычтите цену вечного контракта из цены квартального. Если цены 912 и 900, разница равна 12.</li>
          <li>Вычтите ожидаемую разницу, объясняемую ставкой и дивидендами. Если оценка равна 10, остаётся 2 пункта.</li>
          <li>Сравните остаток со средним и обычным разбросом за несколько дней. Если среднее 0, а стандартное отклонение 1 пункт, то ${T('zscore', 'z-score (z)')} равен (2 − 0) ÷ 1 = 2. Это расстояние от среднего, а не обещание возврата.</li></ol>
          <p class="cap">Числа выше — для ручного счёта. Теперь повторите шаги на любом дне вымышленной истории. Начните с первых пяти строк таблицы.</p>
        </div>
        <div class="viz">
          <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;margin-bottom:10px">
            <div class="btns" id="sc7"></div>
            <div class="btns" id="jmp7">
              <button class="b" data-j="prev">◀ Пред. день</button>
              <button class="b" data-j="next">След. день ▶</button>
              <button class="b" data-j="mon">День после выходных</button>
              <button class="b" data-j="event">День с заметным событием</button>
            </div>
          </div>
          <div id="sl7"></div>
        </div>
        <div class="cols" style="margin-top:14px">
          <div id="left7" class="viz"></div>
          <div id="right7" class="viz"></div>
        </div>`;

      const scEl = el.querySelector('#sc7');
      scEl.innerHTML = scenarioButtons();
      scEl.addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (b) { s7.scen = +b.dataset.i; draw7(); } });

      let mx = E.genMoexScenario(7, E.MOEX_SCENARIOS[s7.scen]);
      const slCtl = HV.slider(el.querySelector('#sl7'), {
        label: 'День для разбора', min: 29, max: 315, step: 1, value: s7.day,
        fmt: (v) => 'День ' + (v + 1),
        onInput: (v) => { s7.day = v; renderDay(); }
      });

      el.querySelector('#jmp7').addEventListener('click', (ev) => {
        const b = ev.target.closest('button');
        if (!b) return;
        const j = b.dataset.j;
        if (j === 'prev') s7.day = Math.max(29, s7.day - 1);
        else if (j === 'next') s7.day = Math.min(315, s7.day + 1);
        else if (j === 'mon') {
          for (let k = s7.day + 1; k <= 315; k++) if (mx.isWeekend[k]) { s7.day = k; break; }
        } else if (j === 'event') {
          let found = -1;
          for (let k = 29; k <= 315; k++) if (mx.isDivDay[k] || mx.inStress[k] || Math.abs(mx.lastRaw[k] - mx.spRaw[k]) > 1.2) { found = k; if (k > s7.day) break; }
          if (found >= 29) s7.day = found;
        }
        slCtl.set(s7.day);
        renderDay();
      });

      function draw7() {
        scEl.querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', i === s7.scen));
        mx = E.genMoexScenario(7, E.MOEX_SCENARIOS[s7.scen]);
        renderDay();
      }

      function renderDay() {
        const ex = E.explainMoex(mx, s7.n, s7.day);
        const costInfo = E.decomposeCosts({ nativeBook: true, stressed: ex.inStress, volumeLots: 1 });
        const flags = [];
        if (ex.isWeekend) flags.push('<span class="pill time">После выходных: ' + ex.carryDays + ' календарных дня сразу</span>');
        if (ex.isDivDay) flags.push('<span class="pill ok">Первый день без права на ближайший дивиденд</span>');
        if (ex.inStress) flags.push('<span class="pill stop">Повышенный залог: ' + f(ex.reqGo) + ' п.</span>');
        if (!flags.length) flags.push('<span class="pill">Обычный день: поправка за 1 сутки</span>');

        el.querySelector('#left7').innerHTML =
          '<h4>Шаги 1–2. Из чего получился остаток: день ' + (s7.day + 1) + '</h4>' +
          '<div style="margin:6px 0 12px;display:flex;gap:8px;flex-wrap:wrap">' + flags.join('') + '</div>' +
          '<table class="t">' +
            '<tr><th>Величина</th><th>Значение</th><th>Пояснение</th></tr>' +
            '<tr><td>Расчётные цены: квартальный / вечный</td><td><b>' + f(ex.spQuart) + '</b> / <b>' + f(ex.spPerp) + '</b></td><td>цены для расчёта</td></tr>' +
            '<tr><td>Разница расчётных цен</td><td><b>' + U.sgn(ex.spRaw) + ' п.</b></td><td>квартальный минус вечный</td></tr>' +
            '<tr><td>Разница последних цен сделок</td><td style="color:' + (Math.abs(ex.lastRaw - ex.spRaw) > 0.8 ? BAD : 'var(--text-2)') + '">' + U.sgn(ex.lastRaw) + ' п.</td><td>отклонение от SP: ' + U.sgn(ex.lastRaw - ex.spRaw) + ' п.</td></tr>' +
            '<tr><td>Ожидаемая разница</td><td style="color:' + GOLD + '">' + U.sgn(ex.fairBasis) + ' п.</td><td>ставка и ожидаемые дивиденды</td></tr>' +
            '<tr><td><b>Остаток спреда</b></td><td><b style="color:' + ME + '">' + U.sgn(ex.cleanSpread) + ' п.</b></td><td>наблюдаемая разница минус ожидаемая</td></tr>' +
            '<tr><td>SwapRate вечного за этот клиринг</td><td>' + col(-ex.swapPaid) + ' п.</td><td>на один купленный вечный (' + ex.carryDays + ' календ. дн.)</td></tr>' +
            '<tr><td>Издержки входа и выхода; залог</td><td>−' + f(costInfo.total) + ' п. · ГО ' + f(ex.reqGo) + ' п.</td><td>' + (costInfo.usedNative ? 'биржевая заявка на спред' : 'в модели нужны две заявки') + '</td></tr>' +
          '</table>';

        const rows = ex.rows.slice(-8);
        el.querySelector('#right7').innerHTML =
          '<h4>Шаг 3. Насколько необычен остаток?</h4>' +
          '<p class="cap">Берём ' + T('window', 'окно') + ' из ' + s7.n + ' дней, включая выбранный. Считаем среднее (μ) и ' + T('std', 'стандартное отклонение (σ)') + ' — масштаб обычного разброса. Будущие дни в окно не входят.</p>' +
          '<details class="quiz"><summary>Показать исходные числа и квадраты отклонений (последние 8 строк)</summary><table class="t">' +
          '<tr><th>День</th><th>Остаток x</th><th>Отклонение x − μ</th><th>Квадрат отклонения</th></tr>' +
            rows.map((rw) => '<tr' + (rw.idx === s7.day ? ' class="sel"' : '') + '><td>#' + (rw.idx + 1) + '</td><td>' + U.sgn(rw.value) + '</td><td>' + U.sgn(rw.dev) + '</td><td>' + f(rw.sq, 3) + '</td></tr>').join('') +
          '</table></details>' +
          '<div class="note" style="margin-top:10px">' +
            'Среднее окна <b>μ = ' + U.sgn(ex.mean) + ' п.</b> · Разброс <b>σ = ' + f(ex.std) + ' п.</b><br>' +
            '<b>z = (' + U.sgn(ex.value) + ' − ' + U.sgn(ex.mean) + ') ÷ ' + f(ex.std) + ' = <span style="color:' + (Math.abs(ex.z) >= 2 ? GOLD : ME) + '">' + U.sgn(ex.z) + '</span></b>' +
          '</div>';
      }
      draw7();
    }
  });

  const s6 = { scen: 0, seed: 7, mode: 'raw_sp', n: 30, entryZ: 2.0, exitZ: 0.4, capitalPts: 80 };

  Z.push({
    id: 'moex-trades',
    title: 'От сигнала к сделке: читаем журнал',
    lead: 'Теперь применим правило к целой вымышленной истории. Начните с одной сделки: что предложил сигнал и из чего сложился итог?',
    full: true,
    mount(el) {
      const seeds = [1, 7, 13, 21, 42];
      el.innerHTML = `
        <div class="viz">
          <h4>Как здесь открывается и закрывается позиция</h4>
          <p>По умолчанию ${T('zscore', 'z')} измеряет отклонение от среднего 30 дней. При z ≤ −2 модель <b>покупает квартальный и продаёт вечный</b> (${T('long_spread', 'покупает спред')}); при z ≥ +2 делает обратное (${T('short_spread', 'продаёт спред')}). Модель ждёт движения к среднему: порог выхода 0,4 означает ≥ −0,4 для покупки спреда и ≤ +0,4 для продажи.</p>
          <p>Если отклонение растёт против позиции до 3,6, срабатывает ${T('stop', 'стоп')} — досрочный выход по правилу. Максимальное удержание в любом случае ограничено 30 торговыми днями. Обычный выход по порогу тоже не гарантирует прибыли.</p>
          <p class="cap"><b>Попробуйте:</b> не меняя остальные настройки, переключитесь с последних сделок на расчётные цены. Найдите в журнале первую сделку и посмотрите, изменились ли дни входа и выхода.</p>
        </div>
        <div class="viz">
          <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;margin-bottom:10px">
            <div class="btns" id="sc6"></div>
            <div class="btns" id="sd6"></div>
          </div>
          <p id="desc6" style="margin:0 0 10px;color:var(--muted)"></p>
          <div class="btns" id="md6" style="margin:0 0 12px"></div>
          <details class="quiz"><summary>Настроить правило и запас средств</summary>
          <div class="cards" id="sl6">
            <div id="sl6n"></div><div id="sl6in"></div><div id="sl6out"></div><div id="sl6cap"></div>
          </div></details>
        </div>
        <div class="viz" style="margin-top:12px">
          <h4>Журнал: из чего сложился итог сделки</h4>
          <p class="cap">Сложите изменение цены, поправку на дивиденд и поправку за удержание, затем вычтите издержки. Это учёт в модели: она включает в журнал только дополнительную часть финансирования сверх базовой ставки, а дивидендная поправка не означает отдельную выплату держателю фьючерса.</p>
          <p id="first-trade" class="note"></p>
          <div style="max-height:290px;overflow:auto"><table class="t" id="tab6"></table></div>
        </div>
        <div id="kpi6" style="margin-top:12px"></div>
        <div class="viz" style="margin-top:12px">
          <h4>Разница цен, ожидаемая разница и отметки сделок</h4>
          <div class="legend">
            <span><i style="background:${SIM}"></i>разница расчётных цен</span>
            <span><i style="background:${GOLD}"></i>ожидаемая разница</span>
            <span><i style="background:${ME}"></i>остаток спреда</span>
            <span><i style="background:${BAD}"></i>разница последних цен сделок</span>
          </div>
          <div id="c6top"></div>
          <p class="cap">Точки входа (синие) и выхода (жёлтые, при нехватке залога — красные) стоят на линии, по которой считается сигнал.</p>
        </div>
        <div class="viz" style="margin-top:12px">
          <h4>Накопленный результат четырёх вариантов на одной истории</h4>
          <div class="legend">
            ${MODES.map((m) => '<span><i style="background:' + m.color + '"></i>' + m.name + '</span>').join('')}
          </div>
          <div id="c6eq"></div>
        </div>`;

      const scEl = el.querySelector('#sc6'), sdEl = el.querySelector('#sd6'), mdEl = el.querySelector('#md6');
      scEl.innerHTML = scenarioButtons();
      sdEl.innerHTML = seeds.map((sd) => '<button class="b" data-s="' + sd + '">история #' + sd + '</button>').join('');
      mdEl.innerHTML = MODES.map((m) => '<button class="b" data-m="' + m.id + '">' + m.name + '</button>').join('');

      scEl.addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (b) { s6.scen = +b.dataset.i; draw6(); } });
      sdEl.addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (b) { s6.seed = +b.dataset.s; draw6(); } });
      mdEl.addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (b) { s6.mode = b.dataset.m; draw6(); } });

      HV.slider(el.querySelector('#sl6n'), { label: 'Дней в расчёте среднего', min: 15, max: 60, step: 5, value: s6.n, fmt: (v) => v + ' дн.', onInput: (v) => { s6.n = v; draw6(); } });
      HV.slider(el.querySelector('#sl6in'), { label: 'Расстояние для входа', min: 1.5, max: 3.0, step: 0.25, value: s6.entryZ, fmt: (v) => f(v, 2) + 'σ', onInput: (v) => { s6.entryZ = v; draw6(); } });
      HV.slider(el.querySelector('#sl6out'), { label: 'Допуск при возврате к среднему', min: 0.0, max: 1.0, step: 0.2, value: s6.exitZ, fmt: (v) => f(v, 2) + 'σ', onInput: (v) => { s6.exitZ = v; draw6(); } });
      HV.slider(el.querySelector('#sl6cap'), { label: 'Средства на пару (первые три варианта)', min: 50, max: 280, step: 5, value: s6.capitalPts, fmt: (v) => v + ' п.', onInput: (v) => { s6.capitalPts = v; draw6(); } });

      let curMx = null, curBts = null;
      const cTop = A.mkChart(el.querySelector('#c6top'), 200, {
        tip: (i) => curMx ? '<b>День ' + (i + 1) + '</b><br>разница расчётных цен: <b>' + f(curMx.spRaw[i]) + '</b> · ожидаемая разница: <b>' + f(curMx.fairBasis[i]) + '</b><br>остаток: <b style="color:' + ME + '">' + f(curMx.cleanSpread[i]) + '</b>' + '<br>разница последних сделок: ' + f(curMx.lastRaw[i]) + ' п.' + (curMx.inStress[i] ? '<br><b style="color:' + BAD + '">залог при ухудшении условий: ' + f(curMx.reqGo[i]) + ' п.</b>' : '') : ''
      });
      const cEq = A.mkChart(el.querySelector('#c6eq'), 190, {
        tip: (i) => curBts ? '<b>День ' + (i + 1) + '</b><br>' + MODES.map((m) => '<span style="color:' + m.color + '">' + m.name + ': <b>' + U.sgn(curBts[m.id].equity[i]) + '</b></span>').join('<br>') : ''
      });

      function draw6() {
        scEl.querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', i === s6.scen));
        sdEl.querySelectorAll('button').forEach((b) => b.classList.toggle('on', +b.dataset.s === s6.seed));
        mdEl.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.m === s6.mode));

        const spec = E.MOEX_SCENARIOS[s6.scen];
        el.querySelector('#desc6').textContent = SCENARIOS[s6.scen].note;
        curMx = E.genMoexScenario(s6.seed, spec);
        const baseP = { n: s6.n, entryZ: s6.entryZ, exitZ: s6.exitZ, stopZ: 3.6, maxHold: 30, cost: 0.5, capitalPts: s6.capitalPts };
        curBts = {};
        MODES.forEach((m) => { curBts[m.id] = E.backtestMoex(curMx, Object.assign({}, baseP, { moexMode: m.id })); });

        const bt = curBts[s6.mode];
        const m = bt.metrics;
        el.querySelector('#kpi6').innerHTML =
          '<div class="kpis">' +
            '<div class="kpi"><div class="v">' + m.count + '</div><div class="l">сделок</div><div class="e">режим: ' + MODES.find((x) => x.id === s6.mode).name + '</div></div>' +
            '<div class="kpi"><div class="v">' + col(m.total, 1) + ' п.</div><div class="l">чистый итог</div><div class="e">после модельных поправок и издержек</div></div>' +
            '<div class="kpi"><div class="v">' + f(-m.maxDD, 1) + ' п.</div><div class="l">макс. снижение от пика</div><div class="e">по вечернему клирингу</div></div>' +
            '<div class="kpi"><div class="v" style="color:' + (bt.marginCalls > 0 ? BAD : ME) + '">' + bt.marginCalls + '</div><div class="l">закрытий из-за залога</div><div class="e">по проверке средств в модели</div></div>' +
            '<div class="kpi"><div class="v">' + col(bt.rom.romStressPct, 1) + '%</div><div class="l">Итог к повышенному залогу</div><div class="e">итог истории ÷ залог в неблагоприятных условиях</div></div>' +
          '</div>';

        const spans = [];
        curMx.inStress.forEach((st, i) => { if (st) spans.push({ i0: i - 0.5, i1: i + 0.5, color: '#ff6b6b14' }); });
        bt.trades.forEach((tr) => spans.push({ i0: tr.entryIdx, i1: tr.exitIdx, color: tr.net >= 0 ? '#7ee0b522' : '#ff6b6b28' }));
        const markers = [];
        bt.trades.forEach((tr) => {
          markers.push({ i: tr.entryIdx, y: bt.sigSeries[tr.entryIdx], color: PRE, r: 3.5 });
          markers.push({ i: tr.exitIdx, y: bt.sigSeries[tr.exitIdx], color: tr.reason === 'margin' ? BAD : GOLD, r: 3.8 });
        });

        cTop.render({
          n: curMx.spRaw.length, spans, markers,
          hlines: [{ y: 0, color: '#ffffff24', dash: [3, 3] }],
          series: [
            { data: curMx.lastRaw, color: BAD, width: 1, dash: [2, 3] },
            { data: curMx.spRaw, color: SIM, width: 1.35 },
            { data: curMx.fairBasis, color: GOLD, width: 1.4, dash: [5, 4] },
            { data: curMx.cleanSpread, color: ME, width: 1.85 }
          ]
        });

        cEq.render({
          n: curMx.spRaw.length,
          hlines: [{ y: 0, color: '#ffffff24', dash: [3, 3] }],
          series: MODES.map((mo) => ({ data: curBts[mo.id].equity, color: mo.color, width: mo.id === s6.mode ? 2.4 : 1.35 }))
        });

        const first = bt.trades[0];
        const firstTrade = el.querySelector('#first-trade');
        firstTrade.hidden = !first;
        if (first) {
          firstTrade.textContent = 'Первая сделка, в пунктах: ' + f(first.priceVm) + ' + (' + f(first.divComp) + ') + (' + f(first.swapFlow) + ') − ' + f(first.cost) + ' ≈ ' + f(first.net) + '. Слагаемые округлены.';
        }
        el.querySelector('#tab6').innerHTML =
          '<tr><th>#</th><th>Дни</th><th>Направление</th><th>Изменение цены</th><th>Поправка на дивиденд</th><th>Поправка за удержание</th><th>Издержки</th><th>Чистый итог</th><th>Причина выхода</th></tr>' +
          (bt.trades.length ? bt.trades.map((tr, idx) =>
            '<tr><td>' + (idx + 1) + '</td><td>' + (tr.entryIdx + 1) + ' → ' + (tr.exitIdx + 1) + ' (' + tr.bars + ' дн.)</td>' +
            '<td>' + (tr.dir > 0 ? 'лонг спреда' : 'шорт спреда') + '</td>' +
            '<td>' + col(tr.priceVm) + '</td><td>' + col(tr.divComp) + '</td><td>' + col(tr.swapFlow) + '</td>' +
            '<td class="neg">−' + f(tr.cost) + '</td><td><b>' + col(tr.net) + '</b></td>' +
            '<td><span class="pill ' + (tr.reason === 'margin' || tr.reason === 'stop' ? 'stop' : tr.reason === 'target' ? 'ok' : 'time') + '">' + A.REASON[tr.reason] + '</span></td></tr>'
          ).join('') : '<tr><td colspan="9" style="color:var(--muted)">При таких порогах сделок не открылось.</td></tr>');
      }
      draw6();
    }
  });

  const SEEDS8 = [1, 2, 3, 4, 5, 6, 7, 11, 13, 21, 42];
  const X = window.Experiments;
  // Пятый сценарий «не в духе метода»: ставка и залог спокойны, но остаток спреда не возвращается (reversion = 0).
  const NOREV = { id: 'norev', name: X.MISSPEC_NAME, opts: { rate0: 0.10, rateEnd: 0.10, swapExtra: 0.02, reversion: 0 }, note: X.MISSPEC_NOTE };
  const s8 = { scen: 0 };

  Z.push({
    id: 'moex-verdict',
    title: 'Сравниваем результаты и проверяем допущения',
    lead: 'Одна история может случайно оказаться удачной. Сравним варианты на 11 вымышленных историях каждого из пяти сценариев и посмотрим, насколько различаются итоги.',
    full: true,
    mount(el) {
      const summary = E.MOEX_SCENARIOS.concat([NOREV]).map((sc, i) => {
        const byMode = {};
        MODES.forEach((m) => { byMode[m.id] = { tot: 0, trades: 0, mc: 0, ddSum: 0, seeds: [] }; });
        SEEDS8.forEach((sd) => {
          const mx = E.genMoexScenario(sd, sc);
          MODES.forEach((m) => {
            const bt = E.backtestMoex(mx, { n: 30, entryZ: 2.0, exitZ: 0.4, stopZ: 3.6, maxHold: 30, cost: 0.5, capitalPts: 80, moexMode: m.id });
            byMode[m.id].tot += bt.metrics.total;
            byMode[m.id].trades += bt.metrics.count;
            byMode[m.id].mc += bt.marginCalls;
            byMode[m.id].ddSum += bt.metrics.maxDD;
            byMode[m.id].seeds.push(bt.metrics.total);
          });
        });
        return { scenario: SCENARIOS[i] || NOREV, byMode };
      });

      el.innerHTML = `
        <div class="viz">
          <h4>Что именно сравнивается?</h4>
          <p>${T('moex_backtest', 'Проверка на истории (бэктест)')} — повторение одного правила на готовой последовательности цен. Здесь истории сгенерированы, а не взяты с биржи. Правило одинаково: 30 дней для оценки, вход на расстоянии 2, выход при возврате к порогу 0,4.</p>
          <ol><li><b>По последним сделкам</b> — сигнал по разнице последних цен.</li><li><b>По расчётным ценам</b> — меняется только источник цены для сигнала.</li><li><b>По остатку, две заявки</b> — вычитается оценка ожидаемой разницы.</li><li><b>По остатку, с резервом</b> — также меняется модель исполнения, и проверка нехватки залога отключена как допущение о достаточном резерве. На реальном счёте залог проверяется всегда.</li></ol>
          <p>Первые три варианта используют одинаковый лимит средств. Сравнение с четвёртым не отделяет влияние издержек от влияния резерва. В модели сигнал и цена исполнения относятся к одному дню расчёта: в реальной проверке отдельно убедитесь, что цену уже знали в момент решения и что сделка по такой цене была доступна.</p>
          <p class="cap">Выберите сценарий во второй таблице. Сравните знак итога по отдельным историям, затем число закрытий из-за залога и ${T('drawdown', 'просадку')} — падение накопленного результата от его предыдущего максимума. Сумма пунктов не равна доходности счёта и не доказывает прибыльность.</p>
        </div>
        <div class="viz">
          <h4>Итог за 11 историй: пункты после издержек и модельных поправок</h4>
          <table class="t" id="tab8sum"></table>
        </div>
        <div class="viz" style="margin-top:14px">
          <h4>Итог каждой истории в выбранном сценарии</h4>
          <div class="btns" id="b8" style="margin:0 0 10px"></div>
          <table class="t" id="tab8det"></table>
          <h4 style="margin:16px 0 6px">Разброс между историями и разница с базовой линией «По расчётным ценам»</h4>
          <div id="spr8"></div>
        </div>
        ${X.protocolBlock({ generator: 'вечный и квартальный контракт: общий уровень цены с блужданием, поправка на ставку и дивиденды и возвратный остаток (reversion = 0,28, noise = 1,55); в части историй добавляются отклонения последних сделок и период повышенного залога (genMoex в js/engine.js)', scenarios: SCENARIOS.map((x) => x.name).concat(['Не в духе метода: остаток спреда не возвращается (reversion = 0)']), same: 'одни и те же истории, окно 30 дней, вход на расстоянии 2, выход 0,4, стоп 3,6, срок до 30 дней, лимит средств 80 п. Модель исполнения и расходов у вариантов с двумя заявками и с биржевым спредом разная, это часть сравнения', baseline: '«По расчётным ценам»: обычный z-score по разнице расчётных цен, без вычитания переноса и дивидендов', split: 'пороги заданы заранее и не подбираются по этим историям; z-score на каждом дне использует только уже известные значения', extra: ['<b>Что не покрыто.</b> Сигнал и цена исполнения в этой модели относятся к одному дню расчёта (без задержки в один бар), поэтому итоги оптимистичнее, чем при общей схеме исполнения учебника.'] })}
        <h3 style="margin:24px 0 12px">Что проверить перед переходом к реальным данным</h3>
        <div class="cards">
          <div class="card"><h4>1. Что за контракты?</h4><p>Сверьте стоимость шага, количество, дату и тип исполнения по обеим позициям.</p></div>
          <div class="card"><h4>2. По каким ценам считаем?</h4><p>Для начислений берите расчётные цены. Для сделки проверяйте доступные в тот момент цены и объёмы.</p></div>
          <div class="card"><h4>3. Что зависит от календаря?</h4><p>Отдельно проверьте поправку за удержание, число дней, дивиденды и часы торгов.</p></div>
          <div class="card"><h4>4. Сколько стоит вход и выход?</h4><p>Сложите сборы и расходы на исполнение, в том числе при нехватке встречных заявок.</p></div>
          <div class="card"><h4>5. Хватит ли средств?</h4><p>Сравните запас с залогом при ухудшении условий. Оставьте средства на убытки и выход.</p></div>
          <div class="card"><h4>6. На чём держится вывод?</h4><p>Повторите проверку на разных историях и условиях. Не путайте результат модели с доходностью реальной сделки.</p></div>
        </div>`;

      el.querySelector('#tab8sum').innerHTML =
        '<tr><th>Учебный сценарий</th>' + MODES.map((m) => '<th>' + m.name + '</th>').join('') + '</tr>' +
        summary.map((row) =>
          '<tr><td><b>' + row.scenario.name + '</b><br><span style="color:var(--muted);font-size:13px">' + row.scenario.note + '</span></td>' +
          MODES.map((m) => {
            const st = row.byMode[m.id];
            const mcNote = st.mc > 0 ? ' <span class="pill stop" style="font-size:12px">Закрытий из-за залога: ' + st.mc + '</span>' : '';
            return '<td><b>' + col(st.tot, 0) + ' п.</b>' + mcNote + '<br><span style="color:var(--muted);font-size:13px">' + st.trades + ' сделок · средняя просадка −' + f(st.ddSum / SEEDS8.length, 1) + '</span></td>';
          }).join('') + '</tr>'
        ).join('');

      const bEl = el.querySelector('#b8');
      bEl.innerHTML = scenarioButtons() + '<button class="b" data-i="' + SCENARIOS.length + '">' + NOREV.name + '</button>';
      bEl.addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (b) { s8.scen = +b.dataset.i; drawDet8(); } });

      function drawDet8() {
        bEl.querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', i === s8.scen));
        const row = summary[s8.scen];
        el.querySelector('#spr8').innerHTML = X.spreadTable(MODES.map((m) => ({ id: m.id, name: m.name, vals: row.byMode[m.id].seeds })), 'raw_sp');
        el.querySelector('#tab8det').innerHTML =
          '<tr><th>Вариант</th>' + SEEDS8.map((sd) => '<th>#' + sd + '</th>').join('') + '<th>Сумма за 11 историй</th></tr>' +
          MODES.map((m) => {
            const st = row.byMode[m.id];
            return '<tr><td><b style="color:' + m.color + '">' + m.name + '</b></td>' +
              st.seeds.map((v) => '<td>' + col(v, 0) + '</td>').join('') +
              '<td><b>' + col(st.tot, 0) + ' п.</b></td></tr>';
          }).join('');
      }
      drawDet8();
    }
  });
  Z.push({
    id: 'moex-history',
    title: 'Справка: часы торгов и история изменений',
    lead: 'Для реальной сделки важны дата и конкретный инструмент. Этот экран можно использовать отдельно от учебных задач.',
    text: () => `
      <h3>Три разных момента</h3>
      <ol><li><b>Торги:</b> время, когда заявки могут исполниться.</li><li><b>Определение расчётной цены:</b> биржа выбирает цену по правилам инструмента. Для многих инструментов ориентир — 19:00, но это не универсальное время.</li><li><b>${T('moex_clearing', 'Клиринг')} и расчёты:</b> биржевые расчёты по позициям и исполнение обязательств могут происходить в разное время. При переходе на ${T('spectra_session', 'ЕТС')} основной клиринг указан с 23:50 до 00:30, расчётная сессия следующего торгового дня (${T('moex_t_plus_one', 'T+1')}) — с ориентиром 20:00. Отражение средств у клиента зависит и от брокера.</li></ol>
      <p>Праздники, выходные, дни исполнения и отдельные контракты могут иметь особые режимы. Для анализа старых данных используйте правила того дня, а не сегодняшнее расписание.</p>
      <p><a href="#moex/4" style="color:var(--accent)">Вернуться к примеру расчётной цены</a>.</p>`,
    mount(el) {
      el.innerHTML = `<div class="viz"><h4>Как менялся торговый день (московское время)</h4>
        <div class="table-wrap"><table class="t"><tr><th>Дата</th><th>Что изменилось</th></tr>
          <tr><td><a href="https://www.moex.com/n77059" target="_blank" rel="noopener">27.01.2025</a></td><td>Вернулись утренние торги. Ещё действовала дневная клиринговая пауза 14:00–14:05, а вечерние торги относились к следующему торговому дню.</td></tr>
          <tr><td><a href="https://www.moex.com/n98363" target="_blank" rel="noopener">23.03.2026</a></td><td>Переход на единую торговую сессию: дневную паузу отменили, вечер включили в текущий торговый день.</td></tr>
          <tr><td><a href="https://www.moex.com/n101980" target="_blank" rel="noopener">14.07.2026</a></td><td>Утро расширили: аукцион открытия 06:50–07:00, утренние торги 07:00–10:00, основные 10:00–19:00, вечерние 19:00–23:50. На аукционе биржа собирает заявки для определения цены открытия.</td></tr>
          <tr><td>18.07.2026</td><td>Некоторые валютные фьючерсы стали доступны в дополнительных сессиях выходного дня. Не все инструменты торгуются в выходные; действуют отдельные ограничения.</td></tr>
        </table></div>
        <p class="cap">Перед сделкой проверьте <a href="https://www.moex.com/torgovye-sessii-na-srochnom-rynke" target="_blank" rel="noopener">официальное расписание и календарь MOEX</a> и спецификацию контракта.</p></div>`;
    }
  });
})();
