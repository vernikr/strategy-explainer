/* Проверка формул (#126, #133). Запуск: node test/math.test.js. Браузер не нужен.
   1) каждая tex-строка из M('…'), MD('…') и маркеров {{…}} словаря разбирается парсером KaTeX (ошибка = падение);
   2) каждый символ формулы (буква, индекс, сокращение) есть в таблице обозначений (js/screens-notation.js):
      добавили формулу с неописанным символом — тест падает и называет файл и строку;
   3) в формуле нет кириллицы, Unicode-индексов и знаков ÷ · × −, HTML-тегов; подсказки \htmlData{t=…} ведут в словарь;
   4) старая запись `class="formula"` не растёт: счётчик по файлам в test/formula-legacy.json только убывает (храповик);
   5) «тест на тесте»: заведомо плохие записи обязаны падать, хорошие — проходить. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { extractFormulas, formulaTitles } = require('./formula-source');

const root = path.resolve(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
let failed = 0;
const fail = (m) => { failed++; console.log('  ✗ ' + m); };

/* ---------- окружение: KaTeX, math.js, реестр, словарь ---------- */
const win = { katex: require(path.join(root, 'vendor/katex/katex.min.js')), App: { T: () => '' }, INSCREENS: [] };
const ctx = vm.createContext({ window: win });
['js/screens-notation.js', 'js/math-markers.js', 'js/math.js', 'js/glossary.js'].forEach((f) => vm.runInContext(read(f), ctx, { filename: f }));
const ROWS = win.NOTATION_ROWS;
const GLOSSARY = win.GLOSSARY || {};
// Подстановка сгруппированных чисел: запятая разрядного \\, не должна
// подменяться вместо десятичной запятой (регрессия на zscore/8).
win.UI = { fmt: (v, d = 2) => (v < 0 ? '−' : '') + Math.abs(v).toLocaleString('ru-RU', { minimumFractionDigits: d, maximumFractionDigits: d }) };
[['1809,04', 1809.04, 2, '1\\,809{,}04'], ['-1809,04', -1809.04, 2, '-1\\,809{,}04'], ['миллион', 1234567, 0, '1\\,234\\,567']].forEach(([label, n, d, expected]) => {
  const actual = win.MN(n, d);
  if (actual !== expected) fail('MN(' + label + '): ' + actual + ' вместо ' + expected);
  try { win.katex.renderToString('x=' + actual, { throwOnError: true }); } catch (e) { fail('MN(' + label + ') не разбирается KaTeX: ' + e.message); }
});
if (win.MN(-1809.04, 2, true) !== '(-1\\,809{,}04)') fail('MN: скобки отрицательного числа');
if (win.MN(1809.04, 2, 'sign') !== '+1\\,809{,}04') fail('MN: знак положительного числа');
if (win.MN(1e-10, 2, false, true) !== '1{,}00\\cdot 10^{-10}' || win.MN(-2e-10, 2, true, true) !== '(-2{,}00\\cdot 10^{-10})' || win.MN(0, 2, false, true) !== '0{,}00') fail('MN: малое ненулевое число и скобки (#141)');
[null, undefined, NaN, Infinity, -Infinity, '3', '\\unknown'].forEach((v) => {
  if (win.MN(v) !== '\\mathrm{n/a}') fail('MN: нечисловое или бесконечное значение должно давать n/a');
});
const REG = new Map();
ROWS.forEach((r) => (r[1] || []).forEach((k) => { if (REG.has(k)) fail('реестр: ключ «' + k + '» описан дважды (' + REG.get(k)[0] + ' и ' + r[0] + ')'); REG.set(k, r); }));

/* ---------- проверка одной tex-строки ---------- */
const CYR = /[\u0400-\u04FF]/;
const UNI = /[₀-₉ₐ-ₜ⁰-⁹⁺⁻½¼¾÷·×−≈≤≥≠±→←∑∏√∞]|[\u0300-\u036F]/;     // индексы, дроби, знаки и комбинируемые крышки: в tex пишутся командами
function check(tex, opts = {}) {
  const bad = [];
  if (CYR.test(tex)) bad.push('кириллица в формуле');
  if (UNI.test(tex)) bad.push('Unicode-знак вместо команды tex (индекс, ÷ · × − ≈ ≤ ≥ и т. п.)');
  if (/<\/?[a-z][^>]*>/i.test(tex)) bad.push('HTML-тег в формуле');
  // Сохраняем запреты #112–#114 после перехода с Unicode на TeX.
  // Убираем пробелы, чтобы запись с необязательными пробелами не обходила проверку.
  const compact = tex.replace(/\s+/g, '');
  // #110: две ноги как цены P_1/P_2, не A/B; корзины и строки с C — исключения, как в старом smoke.
  if (opts.priceNotation && !/\bC\b/.test(tex) && /\bA-(?:(?:\\hat\{\\beta\}|\\beta|k)(?:\\cdot|\\times)?)?B\b(?![-+])/.test(compact)) bad.push('разность цен через A и B вместо P_1 и P_2');
  if (/T_(?:\{1\/2\}|1\/2)|\\ln\(1\+\\varphi\)/.test(compact)) bad.push('старое обозначение силы возврата');
  if (/\\tau(?![A-Za-z]|_(?:K|\{K\}))|\\mathrm\{se\}/.test(compact)) bad.push('старое обозначение статистики');
  if (/\\alpha_(?:t|\{t\})|K_(?:t|\{t\})/.test(compact)) bad.push('старое обозначение фильтра');
  let keys = [];
  try { keys = win.symbolKeys(tex); } catch (e) { bad.push('KaTeX не разобрал: ' + String(e.message).split('\n')[0].slice(0, 120)); return bad; }
  keys.forEach((k) => { if (!REG.has(k)) bad.push('символ «' + k + '» не описан в таблице обозначений'); });
  [...tex.matchAll(/\\htmlData\{t=([^}]*)\}/g)].forEach((m) => { if (!GLOSSARY[m[1]]) bad.push('подсказка ведёт в несуществующий термин «' + m[1] + '»'); });
  [...tex.matchAll(/\\htmlData\{t=/g)].forEach((m) => { if (!/\\htmlClass\{term\}\{$/.test(tex.slice(0, m.index))) bad.push('\\htmlData{t=…} без \\htmlClass{term}{…}: подсказка не откроется'); });
  return bad;
}

/* ---------- чтение литералов из исходников ---------- */
const lineOf = (src, idx) => src.slice(0, idx).split('\n').length;


/* ---------- 1–3. формулы экранов и словаря ---------- */
// Проверяем все скрипты книги, кроме реализации API и динамической таблицы реестра.
// Словарь и данные реестра проверяются отдельно по маркерам {{…}}.
const jsFiles = fs.readdirSync(path.join(root, 'js')).filter((f) => /\.js$/.test(f) && !['math.js', 'glossary.js', 'screens-notation.js'].includes(f));
let total = 0;
jsFiles.forEach((f) => {
  const src = read('js/' + f);
  if (/^screens-/.test(f)) formulaTitles(src).forEach((line) => fail(f + ':' + line + ': формула в title экрана — заголовки должны оставаться текстом'));
  extractFormulas(src).forEach((l) => {
    total++;
    if (l.err) return fail(f + ':' + l.at + ': ' + l.err);
    check(l.tex, { priceNotation: !/^screens-basket/.test(f) }).forEach((p) => fail(f + ':' + l.at + ': ' + p + '  ←  ' + l.tex.slice(0, 70)));
  });
});
{
  const src = read('js/glossary.js');
  Object.entries(GLOSSARY).forEach(([key, entry]) => {
    const pos = src.search(new RegExp('^\\s*' + key + ':', 'm'));
    entry.filter((part) => typeof part === 'string').forEach((part) => {
      const parsed = win.MathMarkers.scan(part), at = 'glossary.js:' + lineOf(src, pos < 0 ? 0 : pos) + ' (' + key + '): ';
      parsed.errors.forEach((e) => fail(at + e.reason));
      parsed.markers.forEach((m) => {
        total++;
        check(m.tex).forEach((p) => fail(at + p + '  ←  ' + m.tex.slice(0, 70)));
      });
    });
  });
}
// Данные разборов глав остаются строками для VM-тестов; HTML создаётся в браузере через MT.
// Проверяем все поля, включая скрытый ответ: маркеры не должны обходить реестр и KaTeX.
{
  vm.runInContext(read('js/chapters.js'), ctx, { filename: 'js/chapters.js' });
  Object.entries(win.CHAPTER_NOTES).forEach(([id, note]) => {
    Object.entries(note).forEach(([key, value]) => {
      if (typeof value !== 'string') return fail('chapters.js: ' + id + '.' + key + ': ожидалась строка');
      const parsed = win.MathMarkers.scan(value);
      parsed.errors.forEach((e) => fail('chapters.js: ' + id + '.' + key + ': ' + e.reason));
      parsed.markers.forEach((m) => {
        total++;
        check(m.tex).forEach((p) => fail('chapters.js: ' + id + '.' + key + ': ' + p + '  ←  ' + m.tex));
      });
    });
  });
}
console.log('Формул проверено: ' + total);

/* ---------- реестр ---------- */
ROWS.forEach((r) => {
  const parsed = win.MathMarkers.scan(r[2]);
  parsed.errors.forEach((e) => fail('реестр «' + r[0] + '»: ' + e.reason));
  parsed.markers.forEach((m) => check(m.tex).forEach((p) => fail('реестр «' + r[0] + '»: ' + p + '  ←  ' + m.tex)));
});
// Явное представление в таблице — тоже формула, даже если отдельного ключа нет.
ROWS.forEach((r) => { if (r[3]) check(r[3]).forEach((p) => fail('реестр «' + r[0] + '»: отображение: ' + p)); });
ROWS.forEach((r) => (r[1] || []).forEach((k) => {
  let got = [];
  try { got = win.symbolKeys(k); } catch (e) { return fail('реестр «' + r[0] + '»: ключ «' + k + '» не разбирается: ' + String(e.message).split('\n')[0]); }
  if (got.length !== 1 || got[0] !== k) fail('реестр «' + r[0] + '»: ключ «' + k + '» не каноничен, tex-разбор даёт ' + JSON.stringify(got));
}));

/* ---------- 4. храповик старой записи ---------- */
{
  const legacyPath = path.join(__dirname, 'formula-legacy.json');
  const legacy = fs.existsSync(legacyPath) ? JSON.parse(fs.readFileSync(legacyPath, 'utf8')) : {};
  let left = 0;
  fs.readdirSync(path.join(root, 'js')).filter((f) => /^screens-.*\.js$/.test(f)).forEach((f) => {
    const n = (read('js/' + f).match(/class="formula"/g) || []).length;
    const allowed = legacy[f] || 0;
    left += n;
    if (n > allowed) fail(f + ': ' + n + ' блоков class="formula" вместо допустимых ' + allowed + ' — формулы пишутся через MD()');
    else if (n < allowed) fail(f + ': осталось ' + n + ' старых блоков, в test/formula-legacy.json записано ' + allowed + ' — уменьшите число (храповик)');
  });
  console.log('Старых блоков class="formula" осталось: ' + left);
}

/* ---------- 5. тест на тесте ---------- */
{
  const mustFail = {
    'неописанный символ': '\\zeta_9+Q',
    'кириллица': 'z_{\\text{вход}}',
    'Unicode-индекс': 'P₁-P_2',
    'знак ÷': 'a ÷ b',
    'HTML внутри': 'x<sub>1</sub>',
    'неизвестная команда': '\\undefinedmacro{x}',
    'подсказка в никуда': '\\htmlData{t=no_such_term}{\\alpha}',
    'подсказка без класса': '\\htmlData{t=alpha}{\\alpha}',
    'слово вне словаря': '\\text{mean}',
    'старый полураспад': 'T_{1/2}',
    'старый логарифм возврата': '\\ln(1+\\varphi)',
    'тау без индекса Кендалла': '\\tau',
    'строчная стандартная ошибка': '\\mathrm{se}(b)',
    'старая α с индексом': '\\alpha_{t}',
    'старый коэффициент Калмана': 'K_t'
  };
  Object.entries(mustFail).forEach(([name, tex]) => { if (!check(tex).length) fail('тест на тесте: запись «' + name + '» не поймана'); });
  const mustPass = ['\\htmlClass{term}{\\htmlData{t=alpha}{\\alpha}}=\\frac{2}{W+1}', 'z=\\frac{x-\\mu}{\\sigma}', 'w_k=(1-\\alpha)^k', '\\alpha=\\frac{2}{W+1}', '\\tau_K', '\\tau_{K}', 't_{1/2}'];
  mustPass.forEach((tex) => { const p = check(tex); if (p.length) fail('тест на тесте: хорошая запись «' + tex + '» отвергнута: ' + p.join('; ')); });
  // Недостаточно, чтобы пример не прошёл проверку реестра: должен сработать
  // именно запрет старой нотации, иначе правило незаметно перестанет работать.
  [
    ['T_{1/2}', 'старое обозначение силы возврата'],
    ['\\ln(1+\\varphi)', 'старое обозначение силы возврата'],
    ['\\tau', 'старое обозначение статистики'],
    ['\\mathrm{se}(b)', 'старое обозначение статистики'],
    ['\\mathrm{se}', 'старое обозначение статистики'],
    ['\\alpha_t', 'старое обозначение фильтра'],
    ['K_t', 'старое обозначение фильтра']
  ].forEach(([tex, rule]) => {
    if (!check(tex).includes(rule)) fail('тест на тесте: не сработало правило «' + rule + '» для ' + tex);
  });
  // #110: негативные варианты, разрешённая запись и оба исключения.
  ['A-B', 'A-\\beta\\cdot B', 'A-\\hat{\\beta}\\times B', 'A-k B'].forEach((tex) => {
    if (!check(tex, { priceNotation: true }).some((p) => p.includes('разность цен'))) fail('тест на тесте #110: не поймано ' + tex);
  });
  ['P_1-P_2', 'A-B-C'].forEach((tex) => {
    if (check(tex, { priceNotation: true }).some((p) => p.includes('разность цен'))) fail('тест на тесте #110: ложное срабатывание на ' + tex);
  });
  if (check('A-B', { priceNotation: false }).some((p) => p.includes('разность цен'))) fail('тест на тесте #110: исключение корзин');
  const ls = extractFormulas("M('x'); MD(`z=${MN(v)}`, 'n'); M(v); M('a' + b); M(`x=${unknown}`); // M('ignored')");
  if (ls.length !== 5 || ls[0].tex !== 'x' || ls[1].tex !== 'z=0' || !ls[2].err || !ls[3].err || !ls[4].err) fail('тест на тесте: разбор вызовов работает неверно: ' + JSON.stringify(ls));
  const nested = extractFormulas('const s = "M(\'bad\')"; M(`z=${MN((v ? {a: 1} : {a: 2}).a)}`)');
  if (nested.length !== 1 || nested[0].tex !== 'z=0') fail('тест на тесте: вложенные фигурные скобки в подстановке: ' + JSON.stringify(nested));
  const titleTest = formulaTitles("({title: `Формула ${M('z')}`}); ({title: flag ? window.M('z') : 'x'}); ({title: 'M(текст)'}); ({text: M('z')})");
  if (titleTest.length !== 2) fail('тест на тесте: формула в title не распознана: ' + JSON.stringify(titleTest));
  const named = extractFormulas("window.M('Q'); globalThis['MD']('x');");
  if (named.length !== 2 || named[0].tex !== 'Q' || named[1].tex !== 'x') fail('тест на тесте: вызовы API через глобальный объект: ' + JSON.stringify(named));
}

console.log(failed ? '\nПРОВАЛЕНО: ' + failed : '\nOK: формулы проверены');
process.exit(failed ? 1 : 0);
