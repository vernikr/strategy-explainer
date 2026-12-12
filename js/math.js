/* Формулы: M(tex) — в строке, MD(tex, note) — выносная, MT(text) — текст с маркерами {{tex}}.
   Возвращают готовый HTML (KaTeX рендерит синхронно), поэтому годятся в любые шаблоны,
   таблицы, KPI и подсказки. tex пишите в обычной JS-строке: '\\alpha', '\\frac{a}{b}'.
   Подсказка символа внутри формулы: \htmlClass{term}{\htmlData{t=alpha}{\alpha}} (ключ словаря). */
(function () {
  'use strict';
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const cache = new Map();
  /* trust только для двух команд подсказок; \href, \url, \includegraphics закрыты */
  const trust = (ctx) => ctx.command === '\\htmlClass' || ctx.command === '\\htmlData';
  const strict = (code) => (code === 'unicodeTextInMathMode' || code === 'htmlExtension' ? 'ignore' : 'warn');

  function render(tex, display) {
    const key = (display ? 'D|' : 'I|') + tex;
    let html = cache.get(key);
    if (html !== undefined) return html;
    if (window.katex) {
      html = window.katex.renderToString(String(tex), { displayMode: !!display, throwOnError: false, errorColor: '#ff6b6b', trust, strict, output: 'htmlAndMathml' });
    } else {
      html = '<code class="katex-missing">' + esc(tex) + '</code>';
    }
    cache.set(key, html);
    return html;
  }

  const M = (tex) => render(tex, false);
  const MD = (tex, note) => '<span class="formula">' + render(tex, true) + (note ? '<small>' + note + '</small>' : '') + '</span>';
  /* Для данных без доступа к DOM (словарь): «{{x_t}}» → формула в строке. */
  const MT = (text) => String(text).replace(/\{\{([\s\S]+?)\}\}/g, (_, tex) => M(tex));

  window.M = M;
  window.MD = MD;
  window.MT = MT;
})();
