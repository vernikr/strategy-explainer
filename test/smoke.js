/* Смоук-тест интерфейса. Запуск: node test/smoke.js
   1) статически: все термины T('ключ') из экранов есть в словаре;
   2) в headless Chrome открывает каждый экран каждой готовой стратегии и проверяет:
      нет ошибок JS в консоли, заголовок на месте, правая часть (график/таблицы) непустая.
   Chrome ищется в стандартном месте macOS; другой путь: CHROME=/путь node test/smoke.js
   Свои флаги запуска (например, в Linux под root): CHROME_FLAGS="--no-sandbox"; тогда флаг --headless=new
   не добавляется (для chrome-headless-shell он не нужен). Часть экранов: ONLY=zscore,ewma */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { spawnSync } = require('child_process');
const { maskMath } = require('./formula-source');
const { visibleHtml, hasKatexError, hasInvalidNumber, stepTitles, hasRawLatex, hasExclamation } = require('./smoke-helpers');

const root = path.resolve(__dirname, '..');
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
let failed = 0;
const fail = (m) => { failed++; console.log('  ✗ ' + m); };

/* ---------- 1. термины словаря ---------- */
const win = {};
vm.runInNewContext(fs.readFileSync(path.join(root, 'js/glossary.js'), 'utf8'), { window: win });
const gl = win.GLOSSARY || {};
console.log('Словарь: ' + Object.keys(gl).length + ' терминов');
fs.readdirSync(path.join(root, 'js')).filter((f) => /^screens-.*\.js$/.test(f)).forEach((f) => {
  const src = fs.readFileSync(path.join(root, 'js', f), 'utf8');
  const re = /\bT\('([a-z0-9_]+)'/g;
  let m;
  const missing = new Set();
  while ((m = re.exec(src))) if (!gl[m[1]]) missing.add(m[1]);
  if (missing.size) fail(f + ': нет в словаре: ' + [...missing].join(', '));
});

/* без дублей ключей и без «сирот»: каждый термин объявлен один раз и где-то подсказан через T() */
const keys = [...fs.readFileSync(path.join(root, 'js/glossary.js'), 'utf8').matchAll(/^\s*([a-z0-9_]+):\s*\[/gm)].map((x) => x[1]);
const dups = keys.filter((k, i) => keys.indexOf(k) !== i);
if (dups.length) fail('словарь: дубли ключей: ' + dups.join(', '));
const allSrc = fs.readdirSync(path.join(root, 'js')).filter((f) => f !== 'glossary.js').map((f) => fs.readFileSync(path.join(root, 'js', f), 'utf8')).join('\n');
const orphans = Object.keys(gl).filter((k) => !new RegExp("\\bT\\(\\s*['\"`]" + k + "['\"`]").test(allSrc) && !allSrc.includes('data-t="' + k + '"') && !allSrc.includes('\\htmlData{t=' + k + '}'));
if (orphans.length) fail('словарь: термины без ссылок: ' + orphans.join(', '));

/* редакционные дефекты (#94): ссылки «§X.Y» на несуществующие параграфы, сырая LaTeX-разметка и Markdown в тексте экранов */
fs.readdirSync(path.join(root, 'js')).filter((f) => /\.js$/.test(f)).forEach((f) => {
  const src = fs.readFileSync(path.join(root, 'js', f), 'utf8');
  if (src.includes('§')) fail(f + ': остались ссылки «§» на несуществующие параграфы');
  if (hasRawLatex(maskMath(src))) fail(f + ': сырая LaTeX-разметка $…$ в тексте');
  if (/\*\*[^*\n]+\*\*/.test(src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\*\*\//g, ''))) fail(f + ': Markdown-разметка **…** в тексте экрана');
});

/* каркас главы (#95): есть у каждой готовой главы, предпосылки только назад */
{
  const w = {};
  ['strategies', 'chapters'].forEach((n) => vm.runInNewContext(fs.readFileSync(path.join(root, 'js/' + n + '.js'), 'utf8'), { window: w }));
  const ids = w.STRATEGIES.filter((s) => s.ready).map((s) => s.id);
  ids.forEach((id, i) => {
    const c = w.CHAPTERS[id];
    if (!c || !c.goal || !c.gain) fail('каркас: нет цели или итога у главы ' + id);
    else c.need.forEach((n) => { if (ids.indexOf(n) < 0 || ids.indexOf(n) >= i) fail('каркас: ' + id + ' опирается на не предыдущую главу ' + n); });
  });
}

/* обозначения (#110): разность цен двух ног пишется через P₁ и P₂ (корзины не проверяются) */
fs.readdirSync(path.join(root, 'js')).filter((f) => /^screens-(?!basket).*\.js$/.test(f)).forEach((f) => {
  fs.readFileSync(path.join(root, 'js', f), 'utf8').split('\n').forEach((l, i) => {
    if (!/\bC\b/.test(l) && /\bA\s*−\s*(?:(?:β̂|β|k)\s*[·×]\s*)?B\b(?!\s*[−+])/.test(l)) fail(f + ':' + (i + 1) + ': разность цен через A и B вместо P₁ и P₂');
  });
});

/* обозначения (#112): сила возврата — только φ, b, θ, t½ */
fs.readdirSync(path.join(root, 'js')).filter((f) => /^screens-.*\.js$/.test(f)).forEach((f) => {
  const src = fs.readFileSync(path.join(root, 'js', f), 'utf8');
  if (/T½|ln\(1 \+ φ\)|<(?:b|code)>s = /.test(src)) fail(f + ': старое обозначение силы возврата');
});

/* обозначения (#113): t_DF вместо τ у теста Дики — Фуллера (τ только с индексом K у Кендалла), η вместо σ_ш, SE вместо se */
fs.readdirSync(path.join(root, 'js')).filter((f) => /\.js$/.test(f)).forEach((f) => {
  const src = fs.readFileSync(path.join(root, 'js', f), 'utf8');
  if (/τ(?!_K)/.test(src) || /σ_ш|σ<sub>ш|σ_ou|σ_eq|\bse\(b\)|«тау»/.test(src)) fail(f + ': старое обозначение статистик (τ, σ_ш, se)');
});

/* обозначения (#114): блок «Обозначения этой главы» ссылается только на буквы из таблицы; в таблице нет дублей; старых оговорок «не путайте» нет */
{
  const nsrc = fs.readFileSync(path.join(root, 'js', 'screens-notation.js'), 'utf8');
  const keys = [...nsrc.matchAll(/^\s*\['([^']+)',/gm)].map((m) => m[1]);
  keys.forEach((k, i) => { if (keys.indexOf(k) !== i) fail('таблица обозначений: дубль «' + k + '»'); });
  const csrc = fs.readFileSync(path.join(root, 'js', 'chapters.js'), 'utf8');
  [...csrc.matchAll(/sym: \[([^\]]*)\]/g)].forEach((m) => [...m[1].matchAll(/'([^']+)'/g)].forEach((x) => { if (!keys.includes(x[1])) fail('chapters.js: буквы «' + x[1] + '» нет в таблице обозначений'); }));
  fs.readdirSync(path.join(root, 'js')).filter((f) => /^(screens-|glossary)/.test(f)).forEach((f) => {
    const src = fs.readFileSync(path.join(root, 'js', f), 'utf8');
    if (/не путайте (?:её|его|этот символ|с буквой)|не путать с (?:t_DF|показателем Хёрста|α)|чтобы не путать с α/.test(src)) fail(f + ': оговорка «не путайте» вместо разных букв');
    if (/(?<![\w.$])T_conv|α_t|K_t\b/.test(src)) fail(f + ': старое обозначение (T_conv, α_t, K_t)');
  });
}

/* регистр (#95): без восклицаний, преувеличений и старого написания «спрэд»; эксперимент на синтетике — «проверка на учебных данных» */
fs.readdirSync(path.join(root, 'js')).filter((f) => /^(screens-.*|glossary|strategies)\.js$/.test(f)).forEach((f) => {
  const src = fs.readFileSync(path.join(root, 'js', f), 'utf8');
  const masked = maskMath(src).split('\n');
  src.split('\n').forEach((l, i) => {
    if (/^\s*(\/\/|\/\*|\*)/.test(l)) return;
    if (hasExclamation(masked[i])) fail(f + ':' + (i + 1) + ': восклицательный знак в тексте');
    if (/[Сс]прэд|[Чч]удо\b|волшебн|чёрной магии|гигантск(?!им отклонением)|[Чч]естн[а-я]* эксперимент/.test(l)) fail(f + ':' + (i + 1) + ': слово вне регистра учебника');
    if (/катастроф/.test(l) && !/Amaranth/.test(l)) fail(f + ':' + (i + 1) + ': «катастрофа» вне названия события');
  });
});

/* ---------- 2. экраны в браузере ---------- */
if (!fs.existsSync(CHROME)) {
  if (process.env.CHROME) fail('Chrome не найден (' + CHROME + '): заданный браузер обязателен');
  else console.log('Chrome не найден (' + CHROME + '), браузерная часть пропущена');
} else {
  const dump = (hash) => {
    const baseFlags = process.env.CHROME_FLAGS ? process.env.CHROME_FLAGS.split(/\s+/).filter(Boolean) : ['--headless=new'];
    const r = spawnSync(CHROME, [...baseFlags, '--disable-gpu', '--enable-logging=stderr', '--v=0',
      '--virtual-time-budget=4000', '--dump-dom', 'file://' + root + '/index.html#' + hash], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    const errs = (r.stderr || '').split('\n').filter((l) => /CONSOLE/.test(l) && /(Uncaught|Error|error)/.test(l));
    const processError = r.error ? r.error.message : (r.status !== 0 ? 'код ' + r.status + (r.signal ? ', сигнал ' + r.signal : '') : '');
    if (processError) errs.push('Chrome: ' + processError + '; ' + (r.stderr || '').slice(-500));
    return { dom: r.stdout || '', errs };
  };
  const onlyList = process.env.ONLY ? process.env.ONLY.split(',') : null;
  const stratIds = onlyList || ['intro', 'costs', 'data', 'zscore', 'ewma', 'smoothing', 'robust', 'hedge', 'estimate', 'coint', 'calendar', 'tactics', 'fx', 'baskets', 'moex', 'moexday', 'diag', 'bands', 'move', 'flow', 'timeframe', 'horizons', 'regime', 'valid', 'eval', 'cases', 'book', 'ml', 'spreads'];
  stratIds.forEach((id) => {
    const first = dump(id + '/1');
    const { buttons, titles } = stepTitles(first.dom);
    if (buttons !== titles.length) fail(id + ': распознаны заголовки ' + titles.length + ' из ' + buttons + ' экранов: заголовок должен быть текстом без KaTeX и HTML');
    console.log(id + ': экранов ' + titles.length);
    if (!titles.length) { fail(id + ': в меню нет экранов' + (first.errs.length ? ' — ' + first.errs[0] : '')); return; }
    titles.forEach((title, i) => {
      const r = i === 0 ? first : dump(id + '/' + (i + 1));
      const h1 = (r.dom.match(/<h1>([^<]*)<\/h1>/) || [])[1];
      const vizStart = r.dom.indexOf('<div id="viz">') >= 0 ? r.dom.indexOf('<div id="viz">') : r.dom.indexOf('<div id="full">');
      let viz = vizStart >= 0 ? r.dom.slice(vizStart) : '';
      const navAt = viz.indexOf('nav-bottom');
      if (navAt > 0) viz = viz.slice(0, navAt);
      const vizText = visibleHtml(viz).replace(/<[^>]*>/g, '').trim();
      const label = id + '/' + (i + 1) + ' «' + title + '»';
      const bad = [];
      if (r.errs.length) bad.push('ошибки консоли: ' + r.errs[0].slice(0, 200));
      if (h1 !== title) bad.push('заголовок «' + h1 + '»');
      if (!/<canvas|<table|<svg/.test(viz) && vizText.length < 80) bad.push('правая часть пуста (mount не отработал)');
      if (hasInvalidNumber(r.dom)) bad.push('в тексте NaN/undefined/Infinity');
      if (hasKatexError(r.dom)) bad.push('ошибка KaTeX или отсутствует KaTeX');
      if (bad.length) fail(label + ' — ' + bad.join('; '));
      else console.log('  ✓ ' + label);
    });
  });

}

console.log(failed ? '\nПРОВАЛЕНО: ' + failed : '\nOK: смоук-тест пройден');
process.exit(failed ? 1 : 0);
