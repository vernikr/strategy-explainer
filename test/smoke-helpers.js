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
module.exports = { visibleHtml, hasKatexError, hasInvalidNumber };
