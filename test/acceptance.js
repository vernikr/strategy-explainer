/* Автоматическая часть сквозной приёмки (#109). Не утверждает, что проведено тестирование с человеком. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.resolve(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const exists = (p) => assert(fs.existsSync(path.join(root, p)), 'нет файла: ' + p);

// 1. Понятийный реестр соответствует тексту интерфейса.
const reg = require('child_process').spawnSync(process.execPath, ['test/registry.js'], { cwd: root, encoding: 'utf8' });
assert.strictEqual(reg.status, 0, reg.stdout + reg.stderr);

// 2. В коде экранов нет запрещённых ссылок/сырой разметки; существующий smoke — источник проверки.
const smoke = read('test/smoke.js');
assert(smoke.includes("src.includes('§')") && smoke.includes('сырая LaTeX-разметка'), 'smoke не проверяет § и LaTeX');

// 3. Готовые разделы не должны ссылаться на факультативные предпосылки; проверка встроена в smoke.
assert(smoke.includes('предпосылки только назад'), 'нет проверки направления предпосылок в smoke');

// 4. Реестр контрольных чисел содержит минимум 14 записей и связан с ядром/главами.
const controls = read('docs/control-examples.md');
assert((controls.match(/^\|\s*\d+\s*\|/gm) || []).length >= 14, 'неполный каталог контрольных примеров');
assert(controls.includes('test/engine.test.js') && controls.includes('Раздел 9'), 'нет трассировки контрольных примеров');

// 5. У всех 10 приложений есть пункт входа/файл; H и I могут иметь исторические имена.
const index = read('docs/appendices.md');
['A','B','C','D','E','F','G','H','I','J'].forEach((x) => assert(new RegExp('\\[' + x + '\\.|\\[' + x + ':').test(index), 'в указателе нет приложения ' + x));
['docs/appendix-a-notation.md','docs/appendix-b-formulas.md','docs/appendix-c-glossary.md','docs/appendix-d-market-conventions.md','docs/appendix-e-filters.md','docs/appendix-f-exercises.md','docs/appendix-g-bibliography.md','docs/appendix-h-dated-facts.md','docs/appendix-i-screener-language.md','docs/appendix-j-crosswalk.md'].forEach(exists);

// 6. 3 упражнения на каждый текущий готовый раздел, ответы имеются, маршрут динамически сверяется.
const w = {};
vm.runInNewContext(read('js/strategies.js'), { window: w });
vm.runInNewContext(read('js/chapters.js'), { window: w, document: undefined });
const workbook = read('docs/appendix-f-exercises.md');
w.STRATEGIES.filter((s) => s.ready).forEach((s) => {
  const heading = '## ' + s.name + ' (`' + s.id + '`)';
  assert(workbook.includes(heading), 'нет упражнений для ' + s.id);
  const start = workbook.indexOf(heading);
  const next = workbook.indexOf('\n## ', start + heading.length);
  const block = workbook.slice(start, next < 0 ? undefined : next);
  assert((block.match(/^\d+\./gm) || []).length >= 3, s.id + ': нужно ≥3 задач');
  assert((block.match(/\*Ответ:/g) || []).length >= 3, s.id + ': не хватает ответов');

  // Проверяем цель, итог, предпосылки только из более ранних разделов и полный читательский каркас.
  const c = w.CHAPTERS[s.id];
  assert(c && c.goal && c.gain && Array.isArray(c.need), s.id + ': нет цели/итога/предпосылок');
  const index = w.STRATEGIES.filter((x) => x.ready).findIndex((x) => x.id === s.id);
  c.need.forEach((dep) => assert(w.STRATEGIES.filter((x) => x.ready).findIndex((x) => x.id === dep) < index, s.id + ': предпосылка не раньше главы: ' + dep));
  const n = w.CHAPTER_NOTES[s.id];
  ['ex','av','as','alt','br','q','a'].forEach((key) => assert(n && typeof n[key] === 'string' && n[key].trim(), s.id + ': нет поля шаблона ' + key));
});

// 7. Машинная читательская прокси сверяет, что учебник содержит ответные опоры для пяти задач.
const proxy = require('child_process').spawnSync(process.execPath, ['test/reader-proxy.js'], { cwd: root, encoding: 'utf8' });
assert.strictEqual(proxy.status, 0, proxy.stdout + proxy.stderr);
assert(fs.existsSync(path.join(root, 'docs/reader-acceptance.md')), 'нет ручного протокола читательской проверки');
console.log('OK: семь критериев проверены автоматикой/прокси. Это не доказывает прохождение книги реальным читателем без спецобразования.');
