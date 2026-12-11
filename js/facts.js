/* Датированные факты (приложение H, #99). Всё, что устаревает: ставки, налоги, расписания и правила биржи, рыночные примеры.
   Каждая запись: значение, дата «по состоянию на», источник, статус проверки и где используется.
   status: 'verified' — сверено с первоисточником; 'secondary' — есть только вторичный источник, перед выпуском сверить с официальным;
           'unverified' — приведено из прежнего текста, первоисточник не сверялся; 'illustrative' — условная иллюстрация, не рыночный факт. */
(function (root) {
  'use strict';
  const FACTS = [
    { id: 'key_rate', title: 'Ключевая ставка Банка России', value: '14,00 % годовых', asOf: '2026-10-23',
      note: 'Совет директоров 23.10.2026 сохранил ставку. Дата предыдущего снижения до 14 % не подтверждена первоисточником; утверждение «снижена до 14 % с 23.10.2026» неверно. Следующее заседание — 18.12.2026: после него значение пересверить.',
      source: 'https://cbr.ru/press/keypr/', status: 'verified', usedIn: ['eval/4', 'valid/1'] },
    { id: 'ndfl_2026_securities', title: 'НДФЛ с операций с ценными бумагами и производными (резиденты), 2026', value: '13 % до 2,4 млн ₽ налоговой базы, 15 % свыше', asOf: '2026-12-10',
      note: 'Базы суммируются нарастающим итогом с другими доходами той же шкалы; дивиденды считаются отдельно. Налоговый агент не зачитывает убыток с отдельного счёта у другого брокера автоматически.',
      source: 'https://www.nalog.gov.ru/new2025/', status: 'verified', usedIn: ['fx/3', 'fx/5'] },
    { id: 'ndfl_2027', title: 'НДФЛ с 2027 года: пассивные доходы в общей базе', value: 'закон подписан 30.11.2026, действует с 01.01.2027; шкала 13–22 %', asOf: '2026-11-30',
      note: 'Сведения о подписании и составе доходов (включая операции с ценными бумагами) — по новостному источнику, пороги шкалы для пассивных доходов в нём не названы. Перед выпуском сверить с официальным опубликованием закона и разъяснениями ФНС. В review.md стоит иная формулировка («одобрен Советом Федерации 27.11.2026»): её дата не подтверждена.',
      source: 'https://profile.ru/news/economy/putin-utverdil-progressiju-ndfl-na-passivnye-dohody-i-nalog-na-sverhdohody-dobyvajushhih-kompanij-a999-1929576/', status: 'secondary', usedIn: ['fx/3', 'fx/5'] },
    { id: 'ets', title: 'Единая торговая сессия срочного рынка MOEX', value: 'с 23 марта 2026 года, без дневной клиринговой паузы', asOf: '2026-03-23',
      note: 'Перенесено из прежнего текста; расписание и основной клиринг (23:50–00:30) сверить с документами Московской биржи.',
      source: 'https://www.moex.com/', status: 'unverified', usedIn: ['moex/1', 'moex/9'] },
    { id: 'nkc_margin', title: 'Гарантийное обеспечение и планки НКЦ', value: 'в примерах — условные значения (например, 12 % от номинала)', asOf: '2026-12-11',
      note: 'Реальные ставки ГО и ценовые лимиты меняет НКЦ; значения в примерах не рыночные.',
      source: 'https://www.nkcbank.ru/', status: 'illustrative', usedIn: ['fx/practice', 'moex/2'] },
    { id: 'short_ban', title: 'Запреты шортов и ограничения доступа к зарубежным площадкам', value: 'регуляторное и санкционное ограничение, меняется решением регулятора', asOf: '2026-12-11',
      note: 'Структурное ограничение, а не рыночный риск; перед использованием проверять действующие решения Банка России и брокера.',
      source: 'https://cbr.ru/', status: 'unverified', usedIn: ['cal/3', 'risk'] },
    { id: 'brent_urals', title: 'Пара Brent — Urals', value: 'связь существенно менялась после 2022 года', asOf: '2026-12-11',
      note: 'Пример объясняет идею «резинки», а не текущую торговую связь двух сортов.',
      source: '', status: 'illustrative', usedIn: ['coint/1'] },
    { id: 'gold_fx', title: 'Золото 2 650 $/унц. и курс 90 ₽/$', value: 'условные значения для арифметики паритета', asOf: '2026-12-11',
      note: 'Не котировки на дату выпуска; пересчитывать формулу, а не запоминать числа.',
      source: '', status: 'illustrative', usedIn: ['fx/1', 'fx/2'] }
  ];
  const STATUS = { verified: 'сверено с первоисточником', secondary: 'вторичный источник, сверить перед выпуском', unverified: 'не сверялось', illustrative: 'условная иллюстрация' };
  const fmtDate = (d) => d.split('-').reverse().join('.');
  function table(ids) {
    const rows = FACTS.filter((f) => !ids || ids.includes(f.id)).map((f) =>
      '<tr><th scope="row">' + f.title + '</th><td>' + f.value + '</td><td>' + fmtDate(f.asOf) + '</td><td>' + STATUS[f.status] + '</td><td>' + f.note +
      (f.source ? ' <a href="' + f.source + '" style="color:var(--accent)" rel="noopener">источник</a>' : '') + '</td></tr>').join('');
    return '<details class="note"><summary><b>Датированные факты (приложение H)</b></summary><table class="t left"><thead><tr><th>Факт</th><th>Значение</th><th>На дату</th><th>Статус</th><th>Оговорка</th></tr></thead><tbody>' + rows + '</tbody></table></details>';
  }
  function get(id) { return FACTS.find((f) => f.id === id) || null; }
  const api = { FACTS, STATUS, table, get };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DatedFacts = api;
})(typeof window !== 'undefined' ? window : globalThis);
