/* Первый честный тест: выбрать на прошлом, один раз проверить на отложенном отрезке (#91). */
(function () {
  'use strict';
  const A = window.App, U = window.UI, T = A.T, E = window.Engine;
  const NS = [10, 20, 30, 45, 60], ENTRIES = [1.5, 2, 2.5];
  const col = (x) => '<span class="' + (x >= 0 ? 'pos' : 'neg') + '">' + U.sgn(x, 1) + '</span>';

  window.ZSCREENS.push({
    id: 'first-test',
    title: 'Первый честный тест: отложенный отрезок',
    lead: 'Красивый график — ещё не доказательство. Выберем настройки на прошлом и один раз проверим их на днях, которые в выборе не участвовали.',
    text: () => `
      <h3>Зачем прятать часть данных</h3>
      <p>Если перебрать много настроек и взять лучшую, она почти всегда выглядит хорошо: мы сами выбрали её за результат. Это ${T('overfit', 'подгонка под историю')}.</p>
      <h3>Порядок</h3>
      <ol>
        <li>Первые 60 % дней — <b>для выбора</b>. Остальные 40 % закрыты.</li>
        <li>На открытой части пробуем ${NS.length * ENTRIES.length} вариантов: длину окна и порог входа.</li>
        <li>Берём лучший и <b>один раз</b> прогоняем на закрытой части.</li>
        <li>Записываем в журнал, что пробовали и что вышло.</li>
      </ol>
      <div class="note warn"><b>После открытия отрезок «потрачен».</b> Если поменять настройки и проверить на нём снова, он станет частью выбора. Нужны новые данные.</div>
      <p>Это самая простая проверка, а не окончательная. Полная — в разделе «Валидация».</p>`,
    mount(el) {
      const series = A.data().spread, cut = Math.round(series.length * 0.6);
      const train = series.slice(0, cut);
      let best = null;
      NS.forEach((n) => ENTRIES.forEach((entryZ) => {
        const over = { n, entryZ, exitZ: 0.5, stopZ: 3.5, stopOn: true };
        const m = A.backtest(over, train).metrics;
        if (!best || m.total > best.m.total) best = { n, entryZ, over, m };
      }));
      const test = E.backtest(series, Object.assign(A.btParams(best.over), { startAt: cut })).metrics;
      const row = (name, days, m) => '<tr><td>' + name + '</td><td>' + days + '</td><td>' + m.count + '</td><td>' + col(m.total) + '</td><td>' + (m.avg === null ? '—' : col(m.avg)) + '</td></tr>';
      el.innerHTML = `
        <div class="viz"><h4>Журнал проверки</h4>
          <p class="cap">Перебрано вариантов: ${NS.length * ENTRIES.length}. Лучший на прошлом: окно ${best.n} дней, вход ${M(`${MN(best.entryZ)}\\sigma`)}.</p>
          <table class="t" id="ft"></table>
          <div class="btns" style="margin-top:12px"><button class="b primary" id="open">Открыть отложенный отрезок</button></div>
          <div class="note" id="verdict">Сначала угадайте: итог на новых днях будет лучше, хуже или таким же?</div></div>`;
      const head = '<tr><th>Отрезок</th><th>Дни</th><th>Сделок</th><th>Итог, п.</th><th>Средняя сделка</th></tr>' + row('Выбор', '1–' + cut, best.m);
      const table = el.querySelector('#ft');
      table.innerHTML = head;
      el.querySelector('#open').addEventListener('click', (e) => {
        e.target.disabled = true;
        table.innerHTML = head + row('Отложенный', (cut + 1) + '–' + series.length, test);
        el.querySelector('#verdict').innerHTML = !test.count
          ? '<b>Сделок нет.</b> Проверить нечего: это не успех и не провал.'
          : (test.total > 0
            ? '<b>Плюс на новых днях.</b> Это довод продолжать проверку, но не доказательство: отрезок один и короткий.'
            : '<b>Минус или ноль на новых днях.</b> Выбранные настройки не подтвердились. Подбирать их заново по этому же отрезку нельзя.');
      });
    }
  });
})();
