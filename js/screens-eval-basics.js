/* Паспорт и жизнь стратегии, экраны 1–4: линейка на сделку (ожидание и R),
   оборот и плата за бой, экспозиция и честный бенчмарк, атрибуция P&L.
   Сюжет продолжает «Валидацию»: гейт ответил «можно ли верить числам»,
   здесь учимся читать сами числа — и только на пятом-шестом экранах ставим им цену. */
(function () {
  'use strict';
  const A = window.App, U = window.UI, T = A.T, E = window.Engine, V = window.EvalEngine;
  const Z = (window.EVSCREENS = []);
  const ME = '#7ee0b5', SIM = '#f5a65b', BAD = '#ff6b6b', PRE = '#5aa9ff', GOLD = '#ffd166', PURP = '#c9b6ff';
  const f = (v, d) => U.fmt(v, d === undefined ? 2 : d);
  const pct = (v, d) => U.fmt(v * 100, d === undefined ? 0 : d) + '%';
  const col = (x, d) => '<span class="' + (x >= 0 ? 'pos' : 'neg') + '">' + U.sgn(x, d === undefined ? 2 : d) + '</span>';
  const link = (url, label) => '<a href="' + url + '" style="color:var(--accent)">' + label + '</a>';

  /* ---------- общий сюжет: учебная пара из сценария «устойчивая связь» гейта ---------- */
  const SCEN = 3;
  /* Учебный прогон для экранов 1–4. В сценарии «устойчивая пара» идеальная σ спреда ~1,9 пункта,
     поэтому для урока об обороте и издержках берём нижнюю границу сетки гейта (1,3σ, окно 40):
     так у стратегии ~40 сделок за полтора года — достаточно, чтобы увидеть лестницу издержек. */
  const cfg4 = (P) => ({ n: 40, entryZ: 1.3, exitZ: 0.3, stopZ: 3.5, maxHold: 0, cost: P.vd.cost, delay: 1 });
  function prepared() {
    const vd = E.genValidScenario(7, E.VALID_SCENARIOS[SCEN]);
    const res = E.backtestValidApproaches(vd);
    const dev = vd.spread.slice(0, vd.holdoutStart);
    const cfg = { n: 40, entryZ: 1.95, exitZ: 0.3, stopZ: 3.5, maxHold: 0, cost: vd.cost, delay: 1 };
    const bt = E.backtest(dev, cfg);
    const bt4 = E.backtest(dev, cfg4({ vd }));
    const ledger = V.tradeLedger(bt4, dev, { stopZ: 3.5 });
    return { vd, res, dev, cfg, cfg4: cfg4({ vd }), bt, bt4, ledger };
  }

  /* =====================================================================
     1. Линейка на сделку: ожидание, R-кратные и цена ошибки
     ===================================================================== */
  const s1 = { stopZ: 3.0 };
  Z.push({
    id: 'trade-ruler',
    title: 'Линейка на сделку: ожидание, R-кратные и цена ошибки',
    lead: 'Итог «+143 пункта» ничего не говорит о будущем. Куда важнее три числа про одну попытку: сколько в среднем приносит каждая, сколько рискуем, когда ошибаемся, и в каких единицах это мерить, чтобы цифры разных стратегий стали сравнимы.',
    text: () => `
      <h3>От «сколько заработали» к «сколько даёт одна попытка»</h3>
      <p>На экранах z-score вы видели KPI: число сделок, доля прибыльных, итог, просадку, профит-фактор. Это честный портрет <i>прошлого</i>, но не будущего. Представьте два подрядчика: один за месяц сделал одну работу за 100&nbsp;000, другой — сорок работ по 3&nbsp;000. Итог почти одинаков, а бизнесы разные: второму нужно в сорок раз больше заказов, чтобы выжить. Вот первое отличие настоящей линейки от суммы — <b>${T('expectancy_screen', 'ожидание на сделку')}</b>: средний результат после издержек.</p>
      <h3>Ожидание и его ловушка — доля прибыльных</h3>
      <p>Ожидание = (доля побед × средний плюс) − (доля поражений × средний минус). Отсюда сразу видна <b>${T('winrate_trap', 'ловушка доли прибыльных')}</b>: при 90% побед и редком минусе в 8 раз больше плюса ожидание ещё положительно, но крошечно: <code>0,9·1 − 0,1·8 = +0,1</code>. Нулём оно становится при минусе в 9 раз больше плюса, а при большем — отрицательным. Именно так выглядят стратегии «собирать копейки перед бульдозером» из главы ${link('index.html#zscore/10', '«Риски и ловушки»')} — и это же прячется в скошенности из ${link('index.html#valid/1', 'экрана 1 валидации')}.</p>
      <h3>Знакомьтесь: ${T('r_multiple', 'R-кратное')}</h3>
      <p>Чтобы сравнивать сделки разных пар и эпох, результат делят на <i>риск, который был заложен на входе</i>. Риск в пунктах — расстояние от точки входа до стопа, умноженное на σ бара: <code>риск = (стоп в σ − |z входа|) × σ</code>. Всё, что заработали сверх, выражается в R: <code>+2R</code> значит «два раза по столько, сколько готовы были потерять». Это универсальная валюта: она не зависит от того, торгуете вы золото, Si или спред акций.</p>
      <span class="formula">Ожидание в R = Σ (результат сделки ÷ риск входа) ÷ число сделок<small>Пол риска: на сжатии σ расстояние до стопа становится крошечным, и R «взрывается» на каждой мелочи. Поэтому в учебном ядре риск не опускается ниже 35% типичной σ периода — так же поступают и в реальных системах, чтобы R не был пустой дробью.</small></span>
      <p>И честная оговорка: <b>σ на входе — это оценка прошлого</b>. Реальный стоп может проскочить дальше, особенно если бежит вся нога, а не только спред. Поэтому в журнале сделок полезно держать ещё две величины — ${T('mfe_mae', 'MFE и MAE')}: лучший и худший ход за время сделки. Ниже вы их увидите.</p>`,
    full: true,
    mount(el) {
      const P = prepared();
      el.innerHTML = `
        <div class="viz">
          <h4>Паспорт одной попытки: что говорят сделки, а не итог</h4>
          <div class="btns" id="r1tabs">
            <button class="b on" data-v="R">Результат в R</button>
            <button class="b" data-v="pts">Результат в пунктах</button>
          </div>
          <div id="r1kpi" style="margin-top:6px"></div>
        </div>
        <div class="cols halves" style="margin-top:16px">
          <div class="viz"><h4>Из чего складывается ожидание</h4><div id="r1wins"></div></div>
          <div class="viz"><h4>Гистограмма R: где живут сделки</h4><div id="r1hist"></div></div>
        </div>
        <div class="viz" style="margin-top:16px">
          <h4>Журнал сделок в двух валютах (нажмите на точку — увидите паспорт сделки)</h4>
          <div id="r1sl"></div>
          <div id="r1chart"></div>
        </div>
        <div class="viz" style="margin-top:16px">
          <h4>Как размер стопа меняет единицу R (и почему не бывает «правильного R»)</h4>
          <p class="cap">Тот же журнал пересчитывается при разных стопах: дальше стоп — «дешевле» каждый R и меньше выбросов; ближе стоп — каждый R дороже, но оценка риска шумнее. Нажмите на любую сделку в журнале выше, чтобы увидеть её паспорт.</p>
          <div id="r1stop"></div><div id="r1trade" class="note" style="margin-top:10px">Сделка не выбрана: кликните точку на графике.</div>
        </div>`;

      const st = { view: 'R', pick: null };
      HV.slider(el.querySelector('#r1sl'), {
        label: 'Стоп, в σ от среднего (единица R)', min: 2.0, max: 5.0, step: 0.5, value: s1.stopZ,
        fmt: (v) => '±' + f(v, 1) + 'σ', onInput: (v) => { s1.stopZ = v; draw(); }
      });
      const chart = A.mkChart(el.querySelector('#r1chart'), 210, {
        tip: (i) => {
          const r = ledgerNow.rows[i];
          if (!r) return '';
          return '<b>Сделка #' + r.i + '</b><br>' + (r.dir === 1 ? 'лонг спреда' : 'шорт спреда') +
            '<br>итог: <b>' + U.sgn(r.net, 1) + ' п. = ' + U.sgn(r.R, 2) + 'R</b><br>риск на входе: ' + f(r.riskPts, 1) + ' п.<br>MFE ' + f(r.mfe, 1) + ' / MAE ' + f(r.mae, 1) + ' п.';
        },
        onClick: (i) => { st.pick = i; drawTrade(); }
      });
      let ledgerNow = P.ledger;

      function drawTabs() {
        el.querySelectorAll('#r1tabs button').forEach((b) => b.classList.toggle('on', b.dataset.v === st.view));
      }
      el.querySelector('#r1tabs').addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        st.view = b.dataset.v; draw();
      });

      function draw() {
        ledgerNow = V.tradeLedger(P.bt4, P.dev, { stopZ: s1.stopZ });
        drawTabs();
        const data = st.view === 'R' ? ledgerNow.cumR : ledgerNow.cumPts;
        chart.render({
          n: Math.max(2, data.length),
          series: [{ data, color: st.view === 'R' ? ME : PRE, width: 2 }],
          hlines: [{ y: 0, color: '#ffffff33', dash: [4, 4] }]
        });
        const s = ledgerNow.stats;
        el.querySelector('#r1kpi').innerHTML =
          '<div class="kpis">' +
            '<div class="kpi"><div class="v">' + f(s.expR) + 'R</div><div class="l">ожидание на сделку</div><div class="e">' + (s.n ? U.sgn(s.expPts, 1) + ' п.' : '') + ' после издержек</div></div>' +
            '<div class="kpi"><div class="v">' + pct(s.winRate, 0) + '</div><div class="l">доля прибыльных</div><div class="e">' + s.wins + ' из ' + s.n + (s.losses <= 1 ? ' · минусов почти нет' : '') + '</div></div>' +
            '<div class="kpi"><div class="v">' + (s.payoff === null ? '—' : f(s.payoff) + '×') + '</div><div class="l">оплата риска (плюс ÷ минус)</div><div class="e">' + (s.losses < 5 ? 'при ' + s.losses + ' минусах оценка не определена' : 'средний плюс / средний минус') + '</div></div>' +
            '<div class="kpi"><div class="v">' + (s.mfeCapture === null ? '—' : pct(s.mfeCapture, 0)) + '</div><div class="l">захват движения</div><div class="e">итог ÷ сумма лучших ходов</div></div>' +
            '<div class="kpi"><div class="v">' + U.sgn(s.medR) + 'R</div><div class="l">медианная сделка</div><div class="e">половина сделок не дотянула</div></div>' +
            '<div class="kpi"><div class="v">' + f(s.avgBars, 0) + ' дн.</div><div class="l">средняя длительность</div><div class="e">от входа до выхода</div></div>' +
          '</div>';

        // «Из чего складывается ожидание» — два столбика вклада плюсов и минусов
        const contributionPlus = s.winRate * (s.avgWin || 0);
        const contributionMinus = (1 - s.winRate) * Math.abs(s.avgLoss || 0);
        const mx = Math.max(contributionPlus, contributionMinus, 1e-9);
        const noLosses = s.losses < Math.max(2, Math.round(s.n * 0.05));
        el.querySelector('#r1wins').innerHTML =
          '<table class="t left">' +
            '<tr><th>Слагаемое</th><th>Значение</th><th style="width:150px"></th></tr>' +
            '<tr><td>Вклад побед: ' + pct(s.winRate, 0) + ' × ' + f(s.avgWin, 1) + ' п.</td><td class="pos">+' + f(contributionPlus, 1) + ' п.</td>' +
              '<td><div style="height:10px;border-radius:5px;background:' + ME + ';width:' + Math.round((contributionPlus / mx) * 100) + '%"></div></td></tr>' +
            '<tr><td>Вклад поражений: ' + pct(1 - s.winRate, 0) + ' × ' + f(Math.abs(s.avgLoss || 0), 1) + ' п.</td><td class="neg">−' + f(contributionMinus, 1) + ' п.</td>' +
              '<td><div style="height:10px;border-radius:5px;background:' + BAD + ';width:' + Math.round((contributionMinus / mx) * 100) + '%"></div></td></tr>' +
            '<tr><td><b>Итог одной попытки</b></td><td colspan="2"><b>' + U.sgn(s.expPts, 2) + ' п. = ' + U.sgn(s.expR) + 'R</b></td></tr>' +
          '</table>' +
          (noLosses
            ? '<div class="note warn" style="margin-top:10px"><b>Смотрите на предупреждение, а не на 100%.</b> В этой выборке почти нет поражений: низкий порог входа и ранняя цель собирают в основном мелкие победы, а редкий стоп ещё не случился. Ожидание ' + f(s.expR) + 'R выглядит прекрасно ровно до первого дефолта — поэтому на следующих экранах мы обязательно спросим, сколько хода отдано обратно и что будет при редких минусах. Это и есть <b>' + T('winrate_trap', 'ловушка доли прибыльных') + '</b> вживую: ' + pct(s.winRate, 0) + ' побед без единого масштабного минуса — не признак надёжности, а признак короткой выборки.</div>'
            : '<div class="note" style="margin-top:10px">Так выглядит ловушка доли прибыльных в цифрах: <b>' + pct(s.winRate, 0) + '</b> побед звучат гордо, но весь плюс держится на разнице между двумя вкладами. Уменьшите средний плюс в полтора раза — и стратегия уйдёт в минус, не потеряв ни одной победы.</div>');

        // Гистограмма R
        const hist = V.rHistogram(ledgerNow.rows.map((r) => r.R));
        const hmax = Math.max.apply(null, hist.counts) || 1;
        el.querySelector('#r1hist').innerHTML =
          '<table class="t" style="margin-bottom:8px"><tr>' + hist.labels.map((l) => '<th>' + l + '</th>').join('') + '</tr>' +
          '<tr>' + hist.counts.map((c, k) => {
            const bad = k < 3;
            return '<td style="vertical-align:bottom"><div style="margin-left:auto;margin-right:auto;width:26px;height:' + Math.max(3, Math.round((c / hmax) * 70)) + 'px;border-radius:4px 4px 0 0;background:' + (bad ? BAD : ME) + '"></div><b>' + c + '</b></td>';
          }).join('') + '</tr></table>' +
          '<div class="note">У возвратных стратегий гистограмма асимметрична: много маленьких плюсов и редкие глубокие минусы. Средняя сделка при этом может быть красивой — а <b>медиана</b> заметно скромнее. Если среднее сильно выше медианы, ваш результат держится на хвосте из нескольких крупных выигрышей, и именно их исчезновение надо пережить.</div>';

        el.querySelector('#r1stop').innerHTML =
          '<div class="kpis">' +
            '<div class="kpi"><div class="v">' + f(ledgerNow.stats.expR) + 'R</div><div class="l">ожидание при ±' + f(s1.stopZ, 1) + 'σ</div><div class="e">' + (s1.stopZ <= P.cfg.stopZ ? 'жёстче, чем в стратегии' : 'мягче, чем в стратегии') + ' (±' + f(P.cfg.stopZ, 1) + 'σ)</div></div>' +
            '<div class="kpi"><div class="v">' + f(Math.min.apply(null, ledgerNow.rows.map((r) => r.R))) + 'R</div><div class="l">худшая сделка</div><div class="e">её R зависит от стопа</div></div>' +
            '<div class="kpi"><div class="v">' + f(Math.max.apply(null, ledgerNow.rows.map((r) => r.R))) + 'R</div><div class="l">лучшая сделка</div><div class="e">сколько дал один хороший разворот</div></div>' +
          '</div>' +
          '<div class="note warn" style="margin-top:10px"><b>Важно понимать.</b> R — это <i>валюта учёта</i>, а не обещание. Стратегия из этой главы открывается на ±1,3σ (нижний порог сетки гейта) и закрывается у 0,3σ — риск «по замыслу» огромен, поэтому её R скромные, а доля побед высокая. Стратегия со входом на 3σ и жёстким стопом на 3,5σ получит совсем другие R на тех же движениях. Сравнивать R между собой можно только у стратегий с <i>одинаковым определением риска</i>.</div>';

        drawTrade();
      }

      function drawTrade() {
        if (st.pick === null || !ledgerNow.rows[st.pick]) return;
        const r = ledgerNow.rows[st.pick];
        const dirName = r.dir === 1 ? 'лонг спреда (купили A, продали B)' : 'шорт спреда (продали A, купили B)';
        const reason = { target: 'цель (возврат к среднему)', stop: 'стоп-лосс', time: 'время вышло', end: 'конец данных' }[r.reason] || r.reason;
        el.querySelector('#r1trade').innerHTML =
          '<b>Сделка #' + r.i + ' · ' + dirName + '</b><br>' +
          'Вход: день ' + (r.entryIdx + 1) + ', спред ' + f(r.entryS) + ', z = ' + U.sgn(r.entryZ) + ' → выход: день ' + (r.exitIdx + 1) + ', спред ' + f(r.exitS) + ', z = ' + U.sgn(r.exitZ) + ' (' + reason + ').<br>' +
          'Риск на входе: ' + f(r.riskPts, 1) + ' п.; итог ' + U.sgn(r.net, 1) + ' п. = <b>' + U.sgn(r.R) + 'R</b>.<br>' +
          '<b>MFE ' + f(r.mfe, 1) + ' п. / MAE ' + f(r.mae, 1) + ' п.</b> — лучший и худший ход внутри сделки. Захвачено ' + (r.mfe > 0.01 ? pct(Math.max(0, Math.min(1.5, r.net / r.mfe)), 0) : '—') + ' лучшего хода: остальное спред успел отдать, пока ждали выхода.';
      }

      draw();
    }
  });

  /* =====================================================================
     2. Оборот, плата за бой и запас до break-even
     ===================================================================== */
  const s2 = { n: 40, entryZ: 1.3, cost: 0.45 };
  Z.push({
    id: 'turnover-thin',
    title: 'Оборот и плата за бой: сколько сделка отдаёт брокеру',
    lead: 'Каждая сделка — это два входа и два выхода, то есть четыре касания стакана. Сумма этих касаний и есть оборот: мера того, сколько работы стратегия проделала и сколько раз заплатила брокеру. Прибыль, делённая на оборот, честнее суммы в пунктах.',
    text: () => `
      <h3>Зачем считать оборот, а не только итог</h3>
      <p>Производству мало знать выручку — важно, сколько станков и смен она потребовала. У стратегии «станки» — это проход через стакан. Оборот — деньги, прошедшие через рынок по обеим исполненным ногам на входе и выходе. Уровень спреда оборотом не является: при спреде около нуля в ногах всё равно крупные суммы. Учебный ряд задаёт только спред, поэтому принято допущение: цена P₂ равна 1 000 пунктам, P₁ = 1 000 + спред, пункт стоит 1 ₽. Две стратегии с одинаковым итогом могут прокачать через рынок вдесятеро разный объём: одна делает 40 сделок в год, другая — 400. Во второй всё держится на тонкой марже, и ${T('turnover_metric', 'оборот')} съедает её при первом же движении комиссии.</p>
      <h3>Доля издержек в обороте: линейка для трения</h3>
      <p>Отсюда главная метрика сюжета — <b>${T('cost_share_turnover', 'доля издержек в обороте')}</b>: какая часть прокрученного через стакан объёма оседает в комиссиях и полуспредах. Относительно денег в ногах эта доля мала и измеряется в базисных пунктах (сотых долях процента); сопоставлять издержки с заработком нужно отдельно — через отношение валового результата к издержкам. Ровно эта арифметика стоит за тестом 2× cost из ${link('index.html#valid/6', 'условий допуска')}, но там он выглядит как «стресс», а здесь — как наглядная доля пирога.</p>
      <span class="formula">Доля издержек = Σ издержек ÷ Σ (|P₁| + |P₂| на входе + |P₁| + |P₂| на выходе)<small>пример: ноги по 1 062 и 1 000 пунктов на входе и 1 040 и 1 000 на выходе дают оборот 4 102 пункта; при издержках 2 пункта доля — около 0,05%, или 5 базисных пунктов. Стресс «удвоение издержек» считают отдельно: G − 2C, где G — валовый результат, C — исходные издержки.</small></span>
      <p>Дальше вводим два слова, которых не было в предыдущих главах. <b>${T('thin_trade', 'Тонкая сделка')}</b> — та, чья валовая прибыль не больше её собственных издержек: стратегию такие не кормят, они кормят биржу. И <b>${T('breakeven_cost_m', 'запас до break-even')}</b> — во сколько раз могут вырасти издержки, прежде чем итог станет нулём. Это то же число, что «валовый результат ÷ издержки». Стресс здесь держит список сделок неизменным; полный пересчёт с новыми издержками мог бы изменить и сами сделки.</p>`,
    full: true,
    mount(el) {
      const P = prepared();
      el.innerHTML = `
        <div class="viz">
          <h4>Пять настроек против одной лестницы издержек</h4>
          <div id="t2slN"></div><div id="t2slZ"></div><div id="t2slC"></div>
          <div id="t2kpi"></div>
          <div id="t2chart"></div>
          <div class="legend" id="t2leg"></div>
        </div>
        <div class="viz" style="margin-top:16px">
          <h4>Лестница: от 0× до 4× издержек — где ваша стратегия?</h4>
          <table class="t" id="t2tab"></table>
          <div id="t2note" class="note" style="margin-top:10px"></div>
        </div>`;

      HV.slider(el.querySelector('#t2slN'), {
        label: 'Окно W', min: 10, max: 60, step: 10, value: s2.n,
        fmt: (v) => v + ' дн.', onInput: (v) => { s2.n = v; draw(); }
      });
      HV.slider(el.querySelector('#t2slZ'), {
        label: 'Порог входа, σ', min: 1.0, max: 2.55, step: 0.05, value: s2.entryZ,
        fmt: (v) => f(v, 2) + 'σ', onInput: (v) => { s2.entryZ = v; draw(); }
      });
      HV.slider(el.querySelector('#t2slC'), {
        label: 'Базовые издержки на сделку (обе ноги, вход и выход)', min: 0, max: 1.5, step: 0.05, value: s2.cost,
        fmt: (v) => f(v, 2) + ' п.', onInput: (v) => { s2.cost = v; draw(); }
      });
      const chart = A.mkChart(el.querySelector('#t2chart'), 190, {
        tip: (i) => {
          const r = turnNow.rows[i];
          if (!r) return '';
          return '<b>Сделка #' + r.i + '</b><br>валовый ' + U.sgn(r.gross, 1) + ' · издержки −' + f(r.cost, 2) + '<br>чистый <b>' + U.sgn(r.net, 1) + ' п.</b>' + (Math.abs(r.gross) <= r.cost ? '<br><span style="color:' + BAD + '">тонкая: издержки съели весь ход</span>' : '');
        }
      });
      let turnNow = null;

      function draw() {
        const cfg = { n: s2.n, entryZ: s2.entryZ, exitZ: Math.min(0.3, s2.entryZ * 0.32), stopZ: 3.5, maxHold: 0, cost: s2.cost, delay: 1 };
        const bt = E.backtest(P.dev, cfg);
        const ledger = V.tradeLedger(bt, P.dev, { stopZ: 3.5 });
        turnNow = V.turnoverReport(ledger, { capPts: 80 });

        el.querySelector('#t2kpi').innerHTML =
          '<div class="kpis">' +
            '<div class="kpi"><div class="v">' + U.fmt(turnNow.turnover, 0) + ' ₽</div><div class="l">денежный оборот двух ног</div><div class="e">при цене ноги 1 000 п.</div></div>' +
            '<div class="kpi"><div class="v">' + U.fmt(turnNow.costSharePct * 100, 1) + ' б.п.</div><div class="l">доля издержек в обороте</div><div class="e">сотые доли процента от денег в ногах</div></div>' +
            '<div class="kpi"><div class="v">' + (turnNow.edgeCostRatio === null ? '—' : f(turnNow.edgeCostRatio) + '×') + '</div><div class="l">край ÷ издержки</div><div class="e">' + (turnNow.edgeCostRatio !== null && turnNow.edgeCostRatio >= 4 ? 'три порога гейта позади' : turnNow.edgeCostRatio !== null && turnNow.edgeCostRatio >= 2 ? 'гейт ×2 проходит' : 'меньше ×2 — стресс не пройден') + '</div></div>' +
            '<div class="kpi"><div class="v">' + turnNow.thinCount + ' / ' + turnNow.n + '</div><div class="l">тонких сделок</div><div class="e">ход не больше издержек</div></div>' +
            '<div class="kpi"><div class="v">' + U.sgn(turnNow.grossPerRound, 1) + ' п.</div><div class="l">валовый край на круг</div><div class="e">до издержек</div></div>' +
          '</div>';

        // По сделкам: чистый итог столбиками (зелёный — плюс, красный — минус, серый — тонкая),
        // поверх — тот же круг при удвоенных издержках: видно, какие сделки «умирают» от стресса.
        const mults = [0, 0.5, 1, 1.5, 2, 3, 4];
        const nets2x = ledger.rows.map((r) => r.gross - r.cost * 2);
        const colors = ledger.rows.map((r) => (Math.abs(r.gross) <= r.cost ? '#8a8f99' : r.net >= 0 ? ME : BAD));
        const has = (c) => colors.indexOf(c) >= 0;
        el.querySelector('#t2leg').innerHTML =
          (has(ME) ? '<span><i style="background:' + ME + '"></i>чистый итог сделки: плюс</span>' : '') +
          (has(BAD) ? '<span><i style="background:' + BAD + '"></i>минус</span>' : '') +
          (has('#8a8f99') ? '<span><i style="background:#8a8f99"></i>тонкая (ход ≤ издержек)</span>' : '') +
          '<span><i style="background:' + GOLD + '"></i>то же при ×2 издержках (кольца)</span>' +
          (has(ME) && !has(BAD) ? '<span style="opacity:.75">ни одной убыточной сделки — зелёный здесь не хвала, а повод перечитать экран 1</span>' : '');
        chart.render({
          n: ledger.rows.length,
          bars: [{ values: ledger.rows.map((r) => r.net), colors, base: 0 }],
          markers: ledger.rows.map((r, i) => ({ i, y: nets2x[i], kind: 'ring', color: GOLD, size: 4 })),
          hlines: [{ y: 0, color: '#ffffff44', dash: [] }]
        });

        el.querySelector('#t2tab').innerHTML =
          '<tr><th>Множитель издержек</th><th>Чистый итог, п.</th><th>Прибыльных сделок</th><th>Тонких сделок</th><th>Доля издержек в обороте</th></tr>' +
          mults.map((m) => {
            const r = m === 1 ? turnNow.net : turnNow.gross - turnNow.costs * m;
            const wins = ledger.rows.filter((t) => t.gross - t.cost * m > 0).length;
            const thin = ledger.rows.filter((t) => t.gross - t.cost * m <= t.cost * m).length;
            const share = turnNow.turnover > 0 ? (turnNow.costs * m / turnNow.turnover) * 10000 : 0;
            return '<tr' + (m === 1 ? ' style="background:var(--panel-2)"' : '') + '><td>' + f(m, 1) + '×</td><td>' + col(r, 0) + '</td><td>' + wins + ' / ' + ledger.rows.length + '</td><td>' + thin + '</td><td>' + f(share, 1) + ' б.п.</td></tr>';
          }).join('');

        const be = turnNow.breakEvenMult;
        el.querySelector('#t2note').innerHTML = be === null ? 'Прибыли нет — break-even не определён.' :
          '<b>Точка безубыточности:</b> издержки могут вырасти в <b>' + f(be) + '×</b> (+' + f((be - 1) * 100, 0) + '%, с ' + f(s2.cost, 2) + ' до ' + f(s2.cost * be, 2) + ' п. за сделку) прежде чем итог станет нулём. Это то же число, что «край ÷ издержки» в KPI, — одна арифметика, два языка. ' +
          'Сравните с правилом гейта: тест ×2 — не формальность, а ориентир «есть ли запас на смену брокера или площадки». Здесь запас ' + (be >= 3 ? '<b>здоровый</b>: даже тройные издержки оставляют плюс.' : be >= 2 ? '<b>минимальный</b>: двойные держим, тройные уже нет.' : '<b>тонкий</b>: любое подорожание исполнения убивает итог.');
      }
      draw();
    }
  });

  /* =====================================================================
     3. Экспозиция и честный бенчмарк
     ===================================================================== */
  const s3 = { rf: 16, cap: 80 };
  Z.push({
    id: 'exposure-bench',
    title: 'Экспозиция и честный бенчмарк: депозит умеет ждать',
    lead: 'Стратегия из 30 сделок занимает деньги в рынке лишь треть календаря. Остальные две трети счёт лежит в кэше — и этот кэш тоже зарабатывает, если деньги не заблокированы. Сравнивать результат с нулём нельзя: ноль не приносит 16%.',
    text: () => `
      <h3>${T('exposure_metric', 'Экспозиция')} — не «хорошо» и не «плохо», а диагноз</h3>
      <p>Экспозиция — доля дней, когда у вас открыта позиция. У возвратных стратегий на сжатых спредах она обычно невелика: сигнал редок. Это не недостаток: «сидеть на заборе» — честная часть стратегии. Но знать её нужно, потому что за ней прячется <b>${T('opportunity_cost', 'доход на занятый капитал')}</b>: годовой доход, поделённый на экспозицию, показывает, сколько вы зарабатываете за то время, когда деньги действительно работают. Если стратегия приносит 20% при экспозиции 25%, её «зарплата в рынке» — 80% годовых (оценка грубая и односторонняя: в простое деньги могут лежать на депозите).</p>
      <h3>Бенчмарк — это не «ноль», а депозит</h3>
      <p>На MOEX безрисковая рублёвая альтернатива — ключевая ставка: вклад, ОФЗ под ГО или фонд денежного рынка вроде <b>LQDT</b>. Ключевая ставка Банка России — 14,00 % годовых по решению от 23.10.2026 (значение датировано и меняется, см. приложение H ниже). Формально Sharpe из ${link('index.html#valid/1', 'экрана 1 валидации')} уже вычитает ставку, но одно дело — формула, другое — увидеть это глазами. На нижнем графике ${T('benchmark', 'бенчмарк')} — золотая прямая: если ваша зелёная кривая ползёт ниже неё, стратегия проигрывает пассивному кэшу, и формально это отрицательный Sharpe даже при плюсовом итоге.</p>
      <h3>Какой бенчмарк выбирать</h3>
      <ul>
        <li><b>Депозит / LQDT / ОФЗ</b> — обязательный минимум. Если стратегия не бьёт его, для капитала она не имеет смысла.</li>
        <li><b>«Просто держать одну ногу»</b> (например, B) — проверка, что арбитраж действительно приносит добавку, а не просто едет на тренде рынка. В учебных данных здесь этой линии нет: спред генерируется напрямую, и отдельной ноги с реалистичной траекторией у нас не существует. На живом рынке её обязательно добавьте — иначе весь ваш «арбитраж» может оказаться направленной ставкой, переодетой в спред.</li>
        <li><b>Индекс или другую стратегию из вашей книги</b> — проверка альтернативной стоимости капитала: полная версия этой идеи появится в ${link('index.html#book/1', 'главе о книге')} как маржинальный вклад.</li>
      </ul>
      <p>И типичная арифметическая ловушка, которую видно именно на графике: спредовая стратегия с экспозицией 25% может годами проигрывать депозиту, будучи при этом «умной». Сравнивайте не «итог против нуля», а <b>итог против капитала, выделенного под стратегию, и против альтернативы</b>. Просадку тоже подписывают: на кривой результата 0 → 8 → 0 при капитале 80 это 10 п. п. начального капитала, или 8 ÷ 88 ≈ 9,09% от пика счёта.</p>${window.DatedFacts ? window.DatedFacts.table(['key_rate']) : ''}`,
    full: true,
    mount(el) {
      const P = prepared();
      el.innerHTML = `
        <div class="viz">
          <h4>Три кривые в процентах от счёта: стратегия, депозит и «просто держать ногу»</h4>
          <div id="b3sl"></div><div id="b3sl2"></div>
          <div class="legend"><span><i style="background:${ME}"></i>стратегия (спред)</span><span><i style="background:${GOLD}"></i>депозит / LQDT (безрисковая ставка)</span></div>
          <div id="b3chart"></div>
          <div id="b3kpi"></div>
        </div>
        <div class="viz" style="margin-top:16px">
          <h4>Экспозиция день за днём: где деньги действительно работали</h4>
          <div id="b3expo"></div>
          <div id="b3note" class="note" style="margin-top:10px"></div>
        </div>`;
      HV.slider(el.querySelector('#b3sl'), {
        label: 'Безрисковая ставка (ключевая / LQDT)', min: 4, max: 22, step: 1, value: s3.rf,
        fmt: (v) => v + '% годовых', onInput: (v) => { s3.rf = v; draw(); }
      });
      HV.slider(el.querySelector('#b3sl2'), {
        label: 'Капитал под связку, пунктов', min: 40, max: 160, step: 10, value: s3.cap,
        fmt: (v) => v + ' п.', onInput: (v) => { s3.cap = v; draw(); }
      });
      const chart = A.mkChart(el.querySelector('#b3chart'), 230, {
        tip: (i) => {
          const b = benchNow;
          if (!b) return '';
          return '<b>День ' + (i + 1) + '</b><br>' +
            'стратегия: ' + U.sgn(b.strategyPct[i], 1) + '%<br>' +
            'депозит: +' + f(b.depositPct[i], 1) + '%<br>' +
            (b.bhPct ? 'нога B: ' + U.sgn(b.bhPct[i], 1) + '%' : '');
        }
      });
      const exChart = A.mkChart(el.querySelector('#b3expo'), 80, {});
      let benchNow = null;

      function draw() {
        benchNow = V.benchmarkReport(P.bt4, null, { rf: s3.rf, capPts: s3.cap });
        const ex = V.exposureReport(P.bt4);
        chart.render({
          n: benchNow.strategyPct.length,
          series: [
            { data: benchNow.depositPct, color: GOLD, width: 1.6, dash: [6, 4] },
            ...(benchNow.bhPct ? [{ data: benchNow.bhPct, color: PRE, width: 1.5 }] : []),
            { data: benchNow.strategyPct, color: ME, width: 2.2 }
          ],
          hlines: [{ y: 0, color: '#ffffff33', dash: [] }]
        });
        el.querySelector('#b3kpi').innerHTML =
          '<div class="kpis">' +
            '<div class="kpi"><div class="v">' + U.sgn(benchNow.annRetPct, 1) + '%</div><div class="l">годовых: стратегия</div><div class="e">без вычета ставки</div></div>' +
            '<div class="kpi"><div class="v">' + U.sgn(benchNow.annRetPct - benchNow.depositAnn, 1) + '%</div><div class="l">сверх депозита</div><div class="e">при ' + s3.rf + '% без риска</div></div>' +
            '<div class="kpi"><div class="v">' + (benchNow.annPerExposure === null ? '—' : U.sgn(benchNow.annPerExposure, 0) + '%') + '</div><div class="l">годовой ÷ долю дней в позиции</div><div class="e">' + pct(benchNow.exposure, 0) + ' дней; это не доходность на капитал</div></div>' +
            '<div class="kpi"><div class="v">' + U.sgn(benchNow.sharpe) + '</div><div class="l">Sharpe сверх ставки</div><div class="e">дневной ряд, переведённый в год</div></div>' +
            '<div class="kpi"><div class="v">' + f(benchNow.maxDDpct, 1) + ' п.п.</div><div class="l">просадка от начального капитала</div><div class="e">от пика счёта: ' + f(benchNow.maxDDPeakPct, 1) + '%</div></div>' +
            '<div class="kpi"><div class="v">t = ' + f(benchNow.excessT, 2) + '</div><div class="l">превышение над ставкой</div><div class="e">' + (benchNow.excessT > 2 ? 'статистически заметно' : 'на таком отрезке неотличимо от шума') + '</div></div>' +
          '</div>';

        // Экспозиция как «лампочки» по дням
        const pos = P.bt4.pos;
        const cells = [];
        const step = Math.max(1, Math.floor(pos.length / 120));
        for (let i = 0; i < pos.length; i += step) {
          cells.push('<span title="день ' + (i + 1) + '" style="display:inline-block;width:6px;height:18px;margin:1px 1px 0 0;border-radius:2px;background:' + (pos[i] !== 0 ? ME : '#2a2a2a') + '"></span>');
        }
        exChart.render({ n: 2, series: [] });
        el.querySelector('#b3expo').innerHTML = '<div style="line-height:0">' + cells.join('') + '</div>';
        el.querySelector('#b3note').innerHTML =
          'Зелёная клетка — день с открытой позицией. Экспозиция <b>' + pct(ex.exposure, 0) + '</b>: стратегия работала ' + Math.round(ex.exposure * pos.length) + ' из ' + pos.length + ' дней, средняя сделка длилась ' + f(ex.avgBars, 0) + ' дня, самая длинная пауза без позиции — ' + ex.longestFlat + ' дней. ' +
          (ex.exposure < 0.5 ? 'Третье правило главы: <b>не путайте простой с провалом</b>. Кэш в паузах — это тоже позиция, и её доходность входит в честный бенчмарк.' : 'Экспозиция под 50% и выше: хороший повод проверить, что каждый день в рынке оплачен краем, а не привычкой.');
      }
      draw();
    }
  });

  /* =====================================================================
     4. Атрибуция P&L: откуда именно пришли деньги
     ===================================================================== */
  const s4 = { topK: 3 };
  Z.push({
    id: 'attribution',
    title: 'Атрибуция P&L: откуда именно пришли деньги',
    lead: 'Одна и та же сумма в разных разрезах рассказывает разные истории. Разложим прибыль по направлениям, причинам выхода и годам — и посмотрим, не держится ли весь плюс на трёх сделках и одном удачном годе.',
    text: () => `
      <h3>Три разреза одного итога</h3>
      <p><b>${T('attribution', 'Атрибуция P&L')}</b> — это чтение одного и того же результата под разными углами, как бухгалтерскую отчётность. Нас интересуют три разреза. Первый — <b>направление</b>: лонг спреда против шорта. У возвратных стратегий они не симметричны, потому что спред к среднему возвращается легче, чем падает. Второй — <b>причина выхода</b>: цель, стоп, время. Здесь сразу видно, кто зарабатывает и кто платит: если цель приносит +1,4R, а стоп −1,5R, победа достаётся тому, кто чаще доводит дело до цели. Третий — <b>год или режим</b>: деньги должны приходить из разных сезонов, а не из одного удачного.</p>
      <h3>Ловушка трёх сделок</h3>
      <p>Самая частая причина «внезапной смерти» живой стратегии — ${T('concentration_metric', 'концентрация результата')}. Если три лучших сделки дают больше половины валовой прибыли, у вас нет стратегии: у вас было три удачи, и теперь вы ждёте их повторения. Способ увидеть это — не только «доля топ-3», но и <b>медианная сделка</b>: у здоровой возвратной стратегии медиана близка к нулю, но всё же положительна. Если средняя сделка в десять раз больше медианной, весь положительный край живёт в правом хвосте.</p>
      <h3>Что показывает та же логика на живом рынке</h3>
      <p>Тот же разрез по «режимам» — это ровно то, что ${link('index.html#regime/1', 'глава о скрытых режимах')} делает формально: деньги из спокойного режима и из шторма — разные деньги. Если у вас весь плюс собран в тихие месяцы, то, когда придёт шторм, стратегия не «испортится» — она просто останется без своего источника. Ниже можно переключать разрезы и следить, где именно живёт край.</p>`,
    full: true,
    mount(el) {
      const P = prepared();
      el.innerHTML = `
        <div class="viz">
          <h4>Разложим прибыль по разрезам</h4>
          <div class="btns" id="a4tabs">
            <button class="b on" data-d="dir">Направление</button>
            <button class="b" data-d="reason">Причина выхода</button>
            <button class="b" data-d="year">Год</button>
          </div>
          <div id="a4sl"></div>
          <div id="a4bars"></div>
          <div id="a4note" class="note" style="margin-top:10px"></div>
        </div>
        <div class="viz" style="margin-top:16px">
          <h4>Цена удачи: что будет, если три лучшие сделки не повторятся</h4>
          <div id="a4kpi"></div>
          <div id="a4luck" class="note" style="margin-top:10px"></div>
        </div>`;

      const deco = V.decomposeReport(P.ledger, { topK: 3 });
      let dim = 'dir';
      el.querySelector('#a4tabs').addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        dim = b.dataset.d;
        el.querySelectorAll('#a4tabs button').forEach((x) => x.classList.toggle('on', x === b));
        draw();
      });

      function draw() {
        const rows = dim === 'dir' ? deco.byDir : dim === 'reason' ? deco.byReason : deco.byYear;
        const mx = Math.max.apply(null, rows.map((r) => Math.max(r.gross, -r.cost)).concat([1]));
        el.querySelector('#a4bars').innerHTML = '<table class="t left"><tr><th>Разрез</th><th>Сделок</th><th>Валовый</th><th>Издержки</th><th>Чистый</th><th style="width:220px">Вклад</th></tr>' +
          rows.map((r) => {
            const w = Math.round((Math.max(0, r.gross) / mx) * 100);
            return '<tr><td>' + r.key + '</td><td>' + r.n + '</td><td>' + col(r.gross, 1) + '</td><td class="neg">−' + f(r.cost, 1) + '</td><td><b>' + col(r.net, 1) + '</b></td>' +
              '<td><div style="height:10px;border-radius:5px;background:' + (r.net >= 0 ? ME : BAD) + ';width:' + Math.max(2, Math.min(100, w)) + '%"></div></td></tr>';
          }).join('') + '</table>';

        const targetR = deco.targetAvgR, stopR = deco.stopAvgR;
        el.querySelector('#a4note').innerHTML = dim === 'reason'
          ? '<b>Читаем:</b> цель приносит в среднем <b>' + U.sgn(targetR) + 'R</b>, стоп — <b>' + U.sgn(stopR) + 'R</b>. ' +
            (stopR < 0 && targetR > 0 ? 'Отношение ' + f(Math.abs(targetR / stopR), 2) + '× — это ваш «обменный курс» между попаданием в цель и ошибкой.' : 'Стопа в этом прогоне не было — оценить обменный курс нельзя.') +
            ' Средняя длительность: победы ' + f(deco.avgHoldWin, 0) + ' дн. против ' + f(deco.avgHoldLoss, 0) + ' дн. у поражений.'
          : dim === 'dir'
            ? '<b>Читаем:</b> long и short спреда — это две разные ставки. Если один разрез даёт заметно больше, проверьте, не живёт ли край в одном направлении: при сломе связи такая асимметрия обычно исчезает первой.'
            : '<b>Читаем:</b> деньги должны приходить из большинства периодов. Один прибыльный год против трёх вялых — это не диверсификация по времени, а её отсутствие: стратегию стоит перепроверить на «плохих» годах отдельно.';

        el.querySelector('#a4kpi').innerHTML =
          '<div class="kpis">' +
            '<div class="kpi"><div class="v">' + (deco.topShare === null ? '—' : pct(deco.topShare, 0)) + '</div><div class="l">валового от топ-3 сделок</div><div class="e">сумма лучших трёх ÷ весь валовый</div></div>' +
            '<div class="kpi"><div class="v">' + U.sgn(deco.meanNet, 1) + ' п.</div><div class="l">средняя сделка</div><div class="e">медиана ' + U.sgn(deco.medianNet, 1) + ' п.</div></div>' +
            '<div class="kpi"><div class="v">' + (deco.best20Share === null ? '—' : pct(deco.best20Share, 0)) + '</div><div class="l">у лучших 20% сделок</div><div class="e">правило Парето в действии</div></div>' +
            '<div class="kpi"><div class="v">' + U.sgn(deco.netWithoutTop, 0) + ' п.</div><div class="l">итог без топ-3</div><div class="e">' + (deco.netWithoutTop > 0 ? 'стратегия самодостаточна' : 'без трёх сделок результат отрицательный') + '</div></div>' +
          '</div>';
        el.querySelector('#a4luck').innerHTML = deco.topShare === null ? 'Сделок нет.' :
          '<b>Что будет без них:</b> топ-3 сделки дали <b>' + U.sgn(deco.topSum, 1) + '</b> пунктов валового результата. Если вычесть их полностью (вместе с издержками), итог станет <b>' + U.sgn(deco.netWithoutTop, 0) + '</b> п. ' +
          (deco.netWithoutTop > 0
            ? 'Это хороший знак: стратегия зарабатывает и без своих звёздных дней, а звёзды — приятный бонус.'
            : 'Это тревожный знак: без нескольких выстрелов вы в минусе. Так часто выглядят переобученные стратегии — три идеально пойманных разворота составляют весь «край».') +
          ' Найдите сделки #' + deco.topRows.map((r) => r.i).join(', #') + ' и посмотрите на них в журнале первого экрана: что в них было особенного? Если ничего, кроме удачи, — не считайте их в будущем.';
      }
      draw();
    }
  });
})();
