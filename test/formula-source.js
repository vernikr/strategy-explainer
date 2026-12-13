/* Извлечение исходных TeX-строк из реальных вызовов M()/MD(), без исполнения экранов. */
'use strict';
const acorn = require('./vendor/acorn/acorn.js');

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
function extractFormulas(source) {
  const ast = acorn.parse(source, { ecmaVersion: 'latest', locations: true });
  const out = [];
  walk(ast, (node) => {
    if (node.type !== 'CallExpression') return;
    const callee = node.callee;
    const direct = callee.type === 'Identifier' && ['M', 'MD'].includes(callee.name);
    const member = callee.type === 'MemberExpression' && callee.object.type === 'Identifier' && ['window', 'globalThis'].includes(callee.object.name)
      && ((callee.computed && callee.property.type === 'Literal' && ['M', 'MD'].includes(callee.property.value))
          || (!callee.computed && callee.property.type === 'Identifier' && ['M', 'MD'].includes(callee.property.name)));
    if (!direct && !member) return;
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
module.exports = { extractFormulas };
