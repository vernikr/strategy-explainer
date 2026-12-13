/* Разбор маркеров {{tex}} с вложенными TeX-группами. Общий для MT и тестов. */
(function (root, make) {
  'use strict';
  const api = make();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.MathMarkers = api;
})(typeof window === 'undefined' ? null : window, function () {
  'use strict';
  // Позиции относятся к входной строке, конец не включён. rawJS нужен только
  // тестовому маскировщику, который читает JS-литерал до снятия экранирования.
  function scan(text, rawJS) {
    text = String(text);
    const result = [], errors = [];
    let from = 0;
    while (from < text.length) {
      const start = text.indexOf('{{', from);
      if (start < 0) break;
      let depth = 0, i = start + 2, closed = false;
      while (i < text.length) {
        const c = text[i];
        if (c === '\\') {
          let end = i + 1;
          while (text[end] === '\\') end++;
          const count = rawJS ? Math.floor((end - i) / 2) : end - i;
          // \{ и \} — напечатанные скобки, а не границы групп TeX.
          if ((count % 2) && (text[end] === '{' || text[end] === '}')) end++;
          i = end;
          continue;
        }
        if (c === '{') { depth++; i++; continue; }
        if (c === '}') {
          if (depth > 0) { depth--; i++; continue; }
          if (text[i + 1] === '}') {
            const end = i + 2;
            if (i > start + 2) result.push({ start, end, tex: text.slice(start + 2, i) });
            else errors.push({ at: start, reason: 'пустой маркер' });
            from = end;
            closed = true;
            break;
          }
        }
        i++;
      }
      // Незакрытый маркер остаётся обычным текстом, как и в прежнем MT.
      if (!closed) { errors.push({ at: start, reason: 'незакрытый маркер' }); break; }
    }
    return { markers: result, errors };
  }
  const find = (text, rawJS) => scan(text, rawJS).markers;
  return { find, scan };
});
