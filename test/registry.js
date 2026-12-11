/* Реестр вводимых понятий (#93). Запуск: node test/registry.js [--write]
   Для каждой готовой главы в порядке маршрута (js/strategies.js) собирает термины словаря, подсказанных через
   T('ключ'): «вводит» — термин встретился впервые в этой главе, «использует» — уже вводился раньше.
   Таблица хранится в docs/concepts.md; без --write скрипт проверяет, что файл совпадает с текстом глав
   (добавили термин или переставили главы — перегенерируйте и закоммитьте). Ещё проверяется, что у каждого
   термина есть место первого употребления. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.resolve(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

const win = {};
vm.runInNewContext(read('js/glossary.js'), { window: win });
vm.runInNewContext(read('js/strategies.js'), { window: win });
const gl = win.GLOSSARY;

/* переменная массива экранов → id главы (как в router.js) */
const VAR2CH = { INSCREENS: 'intro', SPSCREENS: 'spreads', CSSCREENS: 'costs', DTSCREENS: 'data', ESSCREENS: 'estimate', CASESCREENS: 'cases', ZSCREENS: 'zscore', EWSCREENS: 'ewma', SMSCREENS: 'smoothing', RBSCREENS: 'robust', HSCREENS: 'hedge', CSCREENS: 'coint', CALSCREENS: 'calendar', TSCREENS: 'tactics', FXSCREENS: 'fx', BSCREENS: 'baskets', MXSCREENS: 'moex', MXDAYSCREENS: 'moexday', DGSCREENS: 'diag', BDSCREENS: 'bands', MVSCREENS: 'move', FLSCREENS: 'flow', TFSCREENS: 'timeframe', HZSCREENS: 'horizons', RGSCREENS: 'regime', VLSCREENS: 'valid', EVSCREENS: 'eval', BKSCREENS: 'book', MLSCREENS: 'ml' };

const chapterTerms = {};
fs.readdirSync(path.join(root, 'js')).filter((f) => /^screens-.*\.js$/.test(f)).forEach((f) => {
  const src = read('js/' + f);
  const chs = new Set([...src.matchAll(/window\.([A-Z]+SCREENS)\b/g)].map((m) => VAR2CH[m[1]]).filter(Boolean));
  /* экран money.js общий: его термины относятся к главе «moex» */
  if (f === 'screens-money.js') { chs.clear(); chs.add('moex'); }
  const terms = new Set([...src.matchAll(/\bT\(\s*['"`]([a-z0-9_]+)['"`]/g)].map((m) => m[1]).concat([...src.matchAll(/data-t="([a-z0-9_]+)"/g)].map((m) => m[1])));
  chs.forEach((ch) => { (chapterTerms[ch] = chapterTerms[ch] || new Set()); terms.forEach((t) => chapterTerms[ch].add(t)); });
});

const order = win.STRATEGIES.filter((s) => s.ready).map((s) => s);
const seen = new Set();
const lines = ['# Реестр вводимых понятий', '',
  'Создаётся скриптом `node test/registry.js --write` по тексту глав и словарю; руками не правится. ' +
  'Главы идут в порядке маршрута. «Вводит» — термины словаря, которые читатель встречает впервые в этой главе; ' +
  '«использует» — те, что уже вводились раньше.', ''];
const problems = [];
order.forEach((s) => {
  const terms = [...(chapterTerms[s.id] || [])].filter((t) => gl[t]).sort();
  const intro = terms.filter((t) => !seen.has(t));
  const used = terms.filter((t) => seen.has(t));
  terms.forEach((t) => seen.add(t));
  const name = (t) => gl[t][0].split(' — ')[0];
  lines.push('## ' + s.name + ' (`' + s.id + '`)', '',
    '- **Вводит (' + intro.length + '):** ' + (intro.map(name).join(', ') || '—'),
    '- **Использует (' + used.length + '):** ' + (used.map(name).join(', ') || '—'), '');
});
Object.keys(gl).filter((t) => !seen.has(t)).forEach((t) => problems.push('термин «' + t + '» нигде не употреблён'));
const out = lines.join('\n');
const file = path.join(root, 'docs/concepts.md');

if (process.argv.includes('--write')) {
  fs.writeFileSync(file, out);
  console.log('Записано: docs/concepts.md (' + seen.size + ' терминов в ' + order.length + ' главах)');
} else if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== out) {
  problems.push('docs/concepts.md устарел: запустите node test/registry.js --write');
}
problems.forEach((p) => console.log('  ✗ ' + p));
console.log(problems.length ? '\nПРОВАЛЕНО: ' + problems.length : 'OK: реестр понятий актуален');
process.exit(problems.length ? 1 : 0);
