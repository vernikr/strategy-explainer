/* Чистые проверки DOM для smoke.js; тестируются независимо от браузера. */
'use strict';

// KaTeX дублирует визуальную формулу в MathML и annotation. Для проверок текста
// и объёма правой панели учитываем её только один раз; доступность не меняем.
function visibleHtml(html) {
  return html.replace(/<math\b[^>]*>[\s\S]*?<\/math\s*>/gi, '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, '');
}
function hasKatexError(html) {
  return [...html.matchAll(/\bclass\s*=\s*(["'])(.*?)\1/gi)]
    .some((m) => m[2].split(/\s+/).some((c) => c === 'katex-error' || c === 'katex-missing'));
}
function hasInvalidNumber(html) {
  return /NaN|undefined|Infinity/.test(visibleHtml(html));
}
// Панель и область пошагового расчёта не должны делить id (#140).
function stepIdErrors(html) {
  const ids = [...visibleHtml(html).matchAll(/<[^>]*?\sid\s*=\s*(["'])(chapter-steps|steps)\1[^>]*>/gi)].map((m) => m[2]);
  const errors = [];
  if (ids.filter((id) => id === 'chapter-steps').length !== 1) errors.push('панель экранов должна иметь уникальный id chapter-steps');
  if (ids.filter((id) => id === 'steps').length > 1) errors.push('повторяется id steps');
  return errors;
}
// Число всех кнопок шагов сверяется с числом распознанных простых заголовков:
// вложенная формула не должна молча исключить экран из браузерного smoke.
function stepTitles(html) {
  const buttons = [...html.matchAll(/<button\b(?=[^>]*\bclass="(?:[^"]*\s)?step(?:\s[^"]*)?")(?=[^>]*\bdata-i="\d+")[^>]*>/g)].length;
  const titles = [...html.matchAll(/<button class="step(?:\s[^"]*)?" data-i="\d+"><span class="num">\d+<\/span><span>([^<]*)<\/span>/g)].map((m) => m[1]);
  return { buttons, titles };
}
function hasRawLatex(source) {
  return /\$[A-Za-z][A-Za-z_\\{}0-9^]*\$/.test(source);
}
function hasExclamation(line) {
  return /[А-Яа-яё»"')\d%]\s*!(?![=\w])/.test(line);
}
function hasOldReversion(source) {
  return /T½|ln\(\s*1\s*\+\s*φ\s*\)|<(?:b|code)>\s*s\s*=\s*/.test(source);
}
function hasOldStats(source) {
  return /τ(?!_K)|σ_ш|σ<sub>ш|σ_ou|σ_eq|\bse\s*\(\s*b\s*\)|«тау»/.test(source);
}
function hasOldNotation(source) {
  return /(?<![\w.$])T_conv|α_t|K_t\b/.test(source);
}
// sym в chapters.js ссылается на первую (читаемую) колонку реестра, не на TeX-ключи.
function chapterNotationErrors(rows, chapters) {
  const errors = [];
  if (!Array.isArray(rows) || !rows.length) return ['таблица обозначений пуста или отсутствует'];
  if (!chapters || typeof chapters !== 'object' || !Object.keys(chapters).length) return ['реестр глав пуст или отсутствует'];
  const labels = new Set();
  for (const row of rows) {
    if (!Array.isArray(row) || typeof row[0] !== 'string' || !row[0]) { errors.push('некорректная строка таблицы обозначений'); continue; }
    if (labels.has(row[0])) errors.push('таблица обозначений: дубль «' + row[0] + '»');
    labels.add(row[0]);
  }
  let references = 0;
  for (const [id, chapter] of Object.entries(chapters)) {
    if (!chapter || chapter.sym === undefined) continue;
    if (!Array.isArray(chapter.sym)) { errors.push('chapters.js: sym главы ' + id + ' не массив'); continue; }
    for (const label of chapter.sym) {
      references++;
      if (typeof label !== 'string' || !labels.has(label)) errors.push('chapters.js: в главе ' + id + ' обозначения «' + label + '» нет в таблице');
    }
  }
  if (!references) errors.push('chapters.js: не найдены ссылки sym на обозначения');
  return errors;
}
module.exports = { visibleHtml, hasKatexError, hasInvalidNumber, stepIdErrors, stepTitles, hasRawLatex, hasExclamation, hasOldReversion, hasOldStats, hasOldNotation, chapterNotationErrors };
