/* Извлечение исходных TeX-строк из реальных вызовов M()/MD(), без исполнения экранов. */
'use strict';
const acorn = require('./vendor/acorn/acorn.js');
const { find } = require('../js/math-markers');

function walk(node, visit) {
  if (!node || typeof node !== 'object') return;
  if (node.type) visit(node);
  for (const key of Object.keys(node)) {
    if (key === 'loc' || key === 'start' || key === 'end') continue;
    const value = node[key];
    if (Array.isArray(value)) value.forEach((item) => walk(item, visit));
    else if (value && typeof value === 'object') walk(value, visit);
  }
}
function isMathCall(node) {
  if (node.type !== 'CallExpression') return false;
  const callee = node.callee;
  const direct = callee.type === 'Identifier' && ['M', 'MD'].includes(callee.name);
  const member = callee.type === 'MemberExpression' && callee.object.type === 'Identifier' && ['window', 'globalThis'].includes(callee.object.name)
    && ((callee.computed && callee.property.type === 'Literal' && ['M', 'MD'].includes(callee.property.value))
        || (!callee.computed && callee.property.type === 'Identifier' && ['M', 'MD'].includes(callee.property.name)));
  return direct || member;
}
// Оставляет код, пояснения MD и подстановки шаблона на месте; скрывает только
// статические части TeX и маркеры данных {{…}}. Переводы строк сохраняются.
function maskMath(source) {
  const ast = acorn.parse(source, { ecmaVersion: 'latest', locations: true });
  const ranges = [];
  function markers(start, end) {
    const fragment = source.slice(start, end);
    for (const m of find(fragment, true)) ranges.push([start + m.start, start + m.end]);
  }
  walk(ast, (node) => {
    if (node.type === 'Literal' && typeof node.value === 'string') markers(node.start + 1, node.end - 1);
    if (node.type === 'TemplateElement') markers(node.start, node.end);
    if (!isMathCall(node)) return;
    const arg = node.arguments[0];
    if (arg && arg.type === 'Literal' && typeof arg.value === 'string') ranges.push([arg.start + 1, arg.end - 1]);
    if (arg && arg.type === 'TemplateLiteral') arg.quasis.forEach((q) => ranges.push([q.start, q.end]));
  });
  const chars = source.split('');
  for (const [start, end] of ranges) for (let i = start; i < end; i++) if (chars[i] !== '\n' && chars[i] !== '\r') chars[i] = ' ';
  return chars.join('');
}
function extractFormulas(source) {
  const ast = acorn.parse(source, { ecmaVersion: 'latest', locations: true });
  const out = [];
  walk(ast, (node) => {
    if (!isMathCall(node)) return;
    const at = node.loc.start.line, arg = node.arguments[0];
    if (arg && arg.type === 'Literal' && typeof arg.value === 'string') {
      out.push({ at, tex: arg.value });
      return;
    }
    if (arg && arg.type === 'TemplateLiteral') {
      if (arg.expressions.some((e) => e.type !== 'CallExpression' || e.callee.type !== 'Identifier' || e.callee.name !== 'MN')) {
        out.push({ at, err: 'в динамической формуле допустимы только числовые подстановки MN(...)' });
        return;
      }
      if (arg.quasis.some((q) => q.value.cooked === null)) {
        out.push({ at, err: 'недопустимая escape-последовательность в TeX-шаблоне' });
        return;
      }
      out.push({ at, tex: arg.quasis.map((q) => q.value.cooked).join('0') });
      return;
    }
    out.push({ at, err: 'tex в M()/MD() должен быть строковым литералом или шаблоном с MN(...)' });
  });
  return out;
}
// Заголовки экранов остаются обычным текстом: DOM smoke сравнивает их с h1.
// Обход AST находит M()/MD() и внутри шаблонов/тернарных выражений title.
function formulaTitles(source) {
  const ast = acorn.parse(source, { ecmaVersion: 'latest', locations: true });
  const lines = [];
  walk(ast, (node) => {
    if (node.type !== 'Property' || node.computed || !node.key ||
        !((node.key.type === 'Identifier' && node.key.name === 'title') ||
          (node.key.type === 'Literal' && node.key.value === 'title'))) return;
    let found = false;
    walk(node.value, (part) => { if (isMathCall(part)) found = true; });
    if (found) lines.push(node.loc.start.line);
  });
  return lines;
}
module.exports = { extractFormulas, maskMath, formulaTitles };
