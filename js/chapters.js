/* Общий каркас главы (#95): цель и предпосылки на первом экране, итог и мостик на последнем. Шаблон: docs/chapter-template.md */
(function () {
  const C = window.CHAPTERS = {
    intro: { need: [], goal: 'понять, зачем нужна книга и как её читать', gain: 'объяснить, почему верный сигнал ещё не прибыль' },
    moex: { need: ['intro'], goal: 'разобраться, как цена фьючерса превращается в деньги на счёте', gain: 'переводить пункты в рубли и учитывать залог, клиринг и издержки', sym: ['P₁, P₂', 'δ', 'm', 'n₁, n₂'] },
    zscore: { need: ['moex'], goal: 'измерить, насколько спред отклонился от обычного уровня', gain: 'посчитать z-score и описать правила входа и выхода', sym: ['W', 'σ', 'z', 'S'] },
    ewma: { need: ['zscore'], goal: 'придать свежим наблюдениям больший вес', gain: 'считать экспоненциальное среднее и выбирать скорость забывания', sym: ['W', 'α', 'σ', 'z'] },
    smoothing: { need: ['ewma'], goal: 'отличить оценку, доступную сейчас, от пересмотренной позже', gain: 'указывать, когда оценка становится известна', sym: ['W', 'ℓ', 'α'] },
    robust: { need: ['zscore'], goal: 'оценить отклонение при выбросах', gain: 'считать робастный z-score и называть пределы метода', sym: ['W', 'σ', 'z'] },
    hedge: { need: ['zscore'], goal: 'подобрать соотношение ног, когда один к одному не годится', gain: 'оценивать β̂ и переводить его в целые контракты', sym: ['P₁, P₂', 'β', 'β̂', 'a', 'n₁, n₂', 'SE'] },
    coint: { need: ['hedge'], goal: 'проверить, есть ли между ценами устойчивая связь', gain: 'отличать коинтеграцию от корреляции', sym: ['β̂', 'a', 'b', 't_DF', 'SE', 'Wсв', 'T', 't½'] },
    moexday: { need: ['moex', 'hedge'], goal: 'пройти один торговый день от сигнала до счёта', gain: 'проследить сделку по шагам с учётом клиринга', sym: ['P₁, P₂', 'n₁, n₂', 'm', 'δ', 'β̂'] },
    diag: { need: ['coint'], goal: 'следить, не изменилась ли связь пары', gain: 'читать фильтр Калмана и признаки разрыва связи', sym: ['q, r', 'g', 'a', 'β', 'U_t, d, u*', 'H', 't_DF'] },
    bands: { need: ['zscore', 'coint'], goal: 'выбрать пороги с учётом издержек и скорости возврата', gain: 'объяснить гистерезис и допущения границ Бертрама', sym: ['σ_OU', 'θ', 't½', 'η', 'C', 'ω', 'z'] },
    tactics: { need: ['zscore', 'hedge'], goal: 'сравнить способы входа и набора позиции', gain: 'выбирать приём и называть, где он ломается', sym: ['σ', 'z', 'W', 'V'] },
    timeframe: { need: ['bands'], goal: 'понять, как длина бара меняет шум и издержки', gain: 'переводить число баров во время', sym: ['W', 'h', 'σ'] },
    horizons: { need: ['timeframe'], goal: 'отличить необычный уровень от необычного движения', gain: 'сравнивать изменения на разных горизонтах', sym: ['h', 'σ', 'z'] },
    move: { need: ['horizons'], goal: 'оценить, сколько ещё может длиться движение', gain: 'читать hazard и долю доживших эпизодов', sym: ['h', 'D(h)'] },
    calendar: { need: ['moex', 'zscore'], goal: 'разобрать спред двух сроков одного актива', gain: 'отделять эффект ролла от движения спреда', sym: ['P₁, P₂', 'S'] },
    fx: { need: ['calendar', 'hedge'], goal: 'разобрать спред между биржами с валютной ногой', gain: 'учитывать курс и несинхронность котировок', sym: ['P₁, P₂', 'S', 'β̂'] },
    baskets: { need: ['coint'], goal: 'перейти от пары к корзине из нескольких ног', gain: 'подбирать веса и проверять корзину на новых данных', sym: ['w₁, w₂', 'J', 'a', 't_DF'] },
    flow: { need: ['moex'], goal: 'увидеть, как поток заявок связан с движением цены', gain: 'читать дисбаланс потока и оговорки к нему' },
    regime: { need: ['diag'], goal: 'учесть, что поведение связи сменяется режимами', gain: 'читать вероятности состояний и хвостовую зависимость', sym: ['τ_K', 'θ'] },
    valid: { need: ['zscore', 'coint'], goal: 'проверить, не подогнана ли стратегия под историю', gain: 'проводить walk-forward и учитывать число попыток', sym: ['W', 'T', 'M', 'σ', 'SE', 'ν'] },
    eval: { need: ['valid'], goal: 'оценить экономику сделок и устойчивость результата', gain: 'заполнять паспорт стратегии и следить за ней после запуска', sym: ['R', 'SE'] },
    book: { need: ['eval'], goal: 'выбрать размер позиции и собрать набор спредов', gain: 'ограничивать риск каждой сделки и всей книги', sym: ['K', 'ξ'] },
    ml: { need: ['valid', 'move'], goal: 'использовать модель как фильтр базового сигнала', gain: 'оценивать пользу и пределы такой надстройки', sym: ['h', 'ψ', 'D(h)'] },
    spreads: { need: ['zscore', 'hedge', 'coint'], goal: 'увидеть, как связаны разобранные методы', gain: 'выбирать метод по задаче', sym: ['S', 'β̂', 't_DF'] }
  };
  /* Сквозная нить (#104): одна учебная сделка и одна учебная пара. Числа считает ядро. */
  const PAIR = { seed: 21, n: 30, entryZ: 2, exitZ: 0.5, stopZ: 3.5, maxHold: 0, cost: 0.5, delay: 1 };
  window.THREAD = (E) => {
    const d = E.generate({ seed: PAIR.seed });
    const run = (over) => E.backtest(d.spread, Object.assign({}, PAIR, over)).metrics;
    const cut = Math.round(d.spread.length * 0.6);
    const ideal = run({ delay: 0, cost: 0 }), late = run({ cost: 0 }), net = run();
    const train = E.backtest(d.spread.slice(0, cut), PAIR).metrics, test = run({ startAt: cut });
    const link = E.cointTest(d.a, d.b);
    const num = (v, k) => (v < 0 ? '−' : '') + Math.abs(v).toFixed(k === undefined ? 1 : k).replace('.', ',');
    const pts = (v) => (v > 0 ? '+' : '') + num(v) + ' п.';
    return {
      data: { ideal, late, net, train, test, link, cut },
      moex: '<b>Сквозная сделка.</b> Купили дальний контракт по 1062, продали ближний по 1000; закрыли по 1070 и 1018. ' +
        'Спред изменился с 62 до 52. Пункт стоит 10 ₽: ноги дают +80 ₽ и −180 ₽, вместе −100 ₽. Затраты 20 ₽, итог <b>−120 ₽</b>.',
      zscore: '<b>Сквозная пара: правила, задержка, издержки.</b> Учебные ряды, ' + d.spread.length + ' дней; окно ' + PAIR.n + ', вход ' + PAIR.entryZ +
        'σ, выход ' + num(PAIR.exitZ) + 'σ, стоп ' + num(PAIR.stopZ) + 'σ, сделок: ' + net.count + '. Исполнение в тот же день без затрат: ' + pts(ideal.total) +
        ' На следующий день: ' + pts(late.total) + ' Ещё минус ' + num(PAIR.cost) + ' п. на сделку: <b>' + pts(net.total) + '</b>',
      coint: '<b>Сквозная пара: есть ли связь.</b> Та же пара: β̂ ≈ ' + num(link.k, 2) + ', t_DF ≈ ' + num(link.tau, 2) + ' при пороге 5% ' + num(link.crit5, 2) +
        (link.passed ? ': тест пройден' : ': тест не пройден') + ', полувозврат около ' + num(link.halfLife) + ' дн. Правила из Z-score торгуют разность с β = 1: это упрощение. ' +
        'Тест взят по всем дням сразу и в начале истории ещё не был известен.',
      valid: '<b>Сквозная пара: проверка.</b> Те же правила: дни 1–' + cut + ' дают ' + pts(train.total) + ' (сделок: ' + train.count + '), дни ' + (cut + 1) + '–' + d.spread.length +
        ' дают ' + pts(test.total) + ' (сделок: ' + test.count + '). Так мало сделок не доказывает преимущества. Настройки взяты по умолчанию: это учебный показ, а не чистая отложенная проверка.'
    };
  };
  if (typeof document === 'undefined') return;
  const root = document.getElementById('screen');
  const find = (id) => window.STRATEGIES.find((s) => s.id === id);
  const link = (id) => '<a href="#' + id + '/1">«' + find(id).name + '»</a>';
  const box = (cls, html) => { const d = document.createElement('div'); d.className = 'card chapter-frame ' + cls; d.innerHTML = html; return d; };
  function symbols(c) {
    const rows = window.NOTATION_ROWS || [];
    const items = (c.sym || []).map((k) => { const r = rows.find((x) => x[0] === k); return r ? '<li><b>' + r[0] + '</b> — ' + r[1] + '</li>' : ''; }).join('');
    return items ? '<div class="chapter-sym"><b>Обозначения этой главы:</b><ul>' + items + '</ul><p><a href="#intro/6">Полная таблица обозначений</a></p></div>' : '';
  }
  let thread = null;
  function frame() {
    const [id, n] = (location.hash.slice(1) || 'intro/1').split('/');
    const c = C[id], h = root.querySelector('h1');
    if (!c || !h) return;
    const i = (+n || 1) - 1, total = document.querySelectorAll('#steps .step').length;
    thread = thread || window.THREAD(window.Engine);
    if (i === 0 && !root.querySelector('.chapter-open')) {
      const after = h.nextElementSibling && h.nextElementSibling.matches('.lead') ? h.nextElementSibling : h;
      const all = window.STRATEGIES.filter((s) => s.ready);
      const prev = all[all.findIndex((s) => s.id === id) - 1];
      after.after(box('chapter-open', (prev && C[prev.id] ? '<p><b>Откуда пришли:</b> ' + link(prev.id) + ' — чтобы ' + C[prev.id].goal + '.</p>' : '') + '<p><b>Цель главы:</b> ' + c.goal + '.</p>' +
        (c.need.length ? '<p><b>Что нужно знать:</b> ' + c.need.map(link).join(', ') + '.</p>' : '') + symbols(c)));
    }
    if (i === 0 && thread[id] && !root.querySelector('.chapter-thread')) {
      const open = root.querySelector('.chapter-open');
      if (open) open.after(box('chapter-thread', '<p>' + thread[id] + '</p>'));
    }
    if (i === total - 1 && !root.querySelector('.chapter-close')) {
      const ready = window.STRATEGIES.filter((s) => s.ready);
      const next = ready[ready.findIndex((s) => s.id === id) + 1];
      const el = box('chapter-close', '<p><b>Теперь вы умеете</b> ' + c.gain + '.</p>' +
        (next && C[next.id] ? '<p><b>Дальше</b> — ' + link(next.id) + ': ' + C[next.id].goal + '.</p>' : ''));
      const nav = root.querySelector('.nav-bottom');
      if (nav) nav.before(el); else root.append(el);
    }
  }
  new MutationObserver(frame).observe(root, { childList: true, subtree: true });
  frame();
})();
