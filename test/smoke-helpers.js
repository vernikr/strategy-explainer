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
module.exports = { visibleHtml, hasKatexError, hasInvalidNumber, stepTitles, hasRawLatex, hasExclamation };
