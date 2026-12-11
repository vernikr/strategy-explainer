/* Часть I: размер позиции (первый заход) и «данные и время» — до первой симуляции (#92). */
(function () {
  'use strict';
  const A = window.App, U = window.UI, T = A.T, E = window.Engine, HV = window.HV;
  const Z = window.MXSCREENS;
  const rub = (x) => U.fmt(x, 0) + ' ₽';

  const size = {
    id: 'moex-size',
    title: 'Сколько пар брать: два потолка',
    lead: 'Сначала решаем, сколько не жалко потерять и сколько денег можно занять под залог. Только потом — сколько контрактов.',
    text: () => `
      <h3>Только целые контракты</h3>
      <p>Заявку подают в целых ${T('contract', 'контрактах')}: половину купить нельзя. Сколько базового актива в одном контракте (его называют лотом), написано в спецификации. Здесь «пара» — один купленный и один проданный контракт.</p>
      <h3>Потолок по риску</h3>
      <span class="formula">пар по риску = (капитал × доля риска) ÷ убыток одной пары<small>убыток пары = неблагоприятный ход спреда в пунктах × стоимость пункта + расходы; результат округляем вниз</small></span>
      <h3>Потолок по залогу</h3>
      <span class="formula">пар по залогу = (капитал × доля под залог) ÷ залог одной пары<small>тоже вниз; остальные деньги — запас на вариационную маржу и рост залога</small></span>
      <p>Берём <b>меньшее</b> из двух. Ноль — тоже ответ: на такой счёт эту сделку не открывают.</p>
      <div class="note warn"><b>Это не гарантия.</b> После разрыва цены (гэпа) или без встречных заявок убыток бывает больше расчётного.</div>`,
    mount(el) {
      const v = { capital: 100000, risk: 1, move: 8 };
      const PV = 10, COST = 20, GO = 6000, GO_SHARE = 0.3;
      el.innerHTML = `<div class="viz"><h4>Пример: пункт 10 ₽, расходы 20 ₽ на пару, залог 6 000 ₽ на пару, под залог не больше 30 %</h4>
        <div id="ctl"></div><table class="t" id="res"></table><div class="note" id="say"></div></div>`;
      const ctl = el.querySelector('#ctl');
      const add = (key, label, min, max, step, fmt) => HV.slider(ctl, { label, min, max, step, value: v[key], fmt, onInput: (x) => { v[key] = x; draw(); } });
      add('capital', 'Капитал', 20000, 500000, 10000, rub);
      add('risk', 'Доля риска на сделку', 0.5, 5, 0.5, (x) => U.fmt(x, 1) + ' %');
      add('move', 'Ход спреда против нас, пунктов', 2, 40, 1, (x) => String(x));
      function draw() {
        const budget = v.capital * v.risk / 100, loss = v.move * PV + COST;
        const byRisk = Math.floor(budget / loss), byGo = Math.floor(v.capital * GO_SHARE / GO);
        const n = Math.min(byRisk, byGo);
        el.querySelector('#res').innerHTML = '<tr><th>Расчёт</th><th>Деньги</th><th>Пар</th></tr>' +
          '<tr><td>По риску</td><td>' + rub(budget) + ' ÷ ' + rub(loss) + '</td><td>' + byRisk + '</td></tr>' +
          '<tr><td>По залогу</td><td>' + rub(v.capital * GO_SHARE) + ' ÷ ' + rub(GO) + '</td><td>' + byGo + '</td></tr>';
        el.querySelector('#say').innerHTML = n === 0
          ? '<b>Брать 0 пар.</b> Даже одна пара не помещается в ограничения.'
          : '<b>Брать ' + n + '.</b> Расчётный убыток ' + rub(n * loss) + ', залог ' + rub(n * GO) + '. Ограничивает ' + (byRisk < byGo ? 'риск.' : byRisk > byGo ? 'залог.' : 'и то и другое.');
      }
      draw();
    }
  };

  const data = {
    id: 'moex-data',
    title: 'Данные и время: что лежит в учебных графиках',
    lead: 'Прежде чем запускать первую проверку на истории, договоримся о словах и о том, откуда взялись числа.',
    text: () => `
      <h3>Пять слов</h3>
      <ul>
        <li>${T('bar', 'Бар')} — один отрезок времени; у нас это день.</li>
        <li><b>Закрытие</b> — цена в конце бара. Узнать её раньше конца нельзя.</li>
        <li><b>Изменение</b> — разность двух закрытий в пунктах. <b>Доходность</b> — изменение, делённое на прошлую цену.</li>
        <li>${T('pnl', 'P&L')} — прибыль или убыток в деньгах.</li>
        <li><b>Капитал</b> — деньги на счёте вместе с накопленным P&L.</li>
      </ul>
      <h3>Как сделаны учебные данные</h3>
      <p>Цены придуманы программой. B — случайное блуждание: каждый день к цене добавляется случайный шаг. A = B + постоянная надбавка + отклонение, которое каждый день теряет часть себя и получает новый случайный толчок.</p>
      <div class="note warn"><b>Возврат здесь заложен заранее.</b> Поэтому хороший результат на таких данных не говорит, что настоящая пара тоже будет возвращаться.</div>`,
    mount(el) {
      const d = A.data(), o = d.opts;
      const rows = [1, 2, 3, 4, 5].map((t) => {
        const ch = d.a[t] - d.a[t - 1];
        return '<tr><td>' + (t + 1) + '</td><td>' + U.fmt(d.a[t], 2) + '</td><td>' + U.fmt(d.b[t], 2) + '</td><td>' + U.fmt(d.spread[t], 2) + '</td><td>' + U.sgn(ch, 2) + '</td><td>' + U.sgn(ch / d.a[t - 1] * 100, 2) + ' %</td></tr>';
      }).join('');
      el.innerHTML = `<div class="viz"><h4>Первые дни ряда</h4>
        <table class="t"><tr><th>День</th><th>P₁</th><th>P₂</th><th>P₁ − P₂</th><th>Изменение A</th><th>Доходность A</th></tr>${rows}</table></div>
        <div class="viz"><h4>Настройки генератора</h4><table class="t">
          <tr><td>Дней</td><td>${o.n}</td></tr><tr><td>Начальная цена P₂</td><td>${o.base}</td></tr><tr><td>Размер шага B</td><td>${o.walkStep}</td></tr>
          <tr><td>Надбавка A над B</td><td>${o.level}</td></tr><tr><td>Доля отклонения, уходящая за день</td><td>${U.fmt(o.reversion * 100, 0)} %</td></tr>
          <tr><td>Размер толчка</td><td>${U.fmt(o.noise, 1)}</td></tr></table></div>`;
    }
  };

  /* Разбор дня с остатком и z-score требует части III — он вынесен в отдельный раздел «MOEX: разбор дня». */
  window.MXDAYSCREENS = Z.splice(Z.findIndex((s) => s.id === 'moex-day'), 3);
  Z.splice(Z.findIndex((s) => s.id === 'moex-history'), 0, size, data);
})();
