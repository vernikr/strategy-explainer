/* Машинная прокси-проверка читательского сценария (#109).
   Это проверка наличия и согласованности объяснений, не эмпирический тест с человеком. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.resolve(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const intro = read('js/screens-intro.js');
const smoothing = read('js/screens-smoothing.js');
const real = read('docs/real-case-si.md');
const cases = read('js/screens-cases.js');
const zscore = read('js/screens-basics.js');
const quiz = read('docs/reader-acceptance.md');
const pass = (name, predicate) => { assert(predicate, 'reader-proxy: не найдено подтверждение «' + name + '»'); console.log('OK: ' + name); };

// 1. Сделка считается из ног, а не из направления рынка.
pass('две ноги + расходы дают −120 ₽', intro.includes('−120') && intro.includes('−180') && intro.includes('+80'));
assert.strictEqual(80 - 180 - 20, -120);
pass('в тексте объяснено, почему обе растущие цены могут дать убыток', /Обе цены выросли, а сделка убыточна/.test(intro));

// 2. Момент данных/сигнала/исполнения указан последовательно.
pass('причинный порядок данных → сигнал → заявка → следующая котировка', /бар завершился → данные доступны → оценка и сигнал рассчитаны → заявка выставлена → исполнение по первой допустимой котировке после этого/.test(smoothing));
pass('сглаженная оценка не выдаётся за доступную задним числом', /заглядывание в будущее/.test(smoothing) && /известно на 11/.test(smoothing));

// 3. Конкретный контрпример: высокий z может быть редким, но не обещает прибыль.
// Проверяем реальный текст экрана после вызова text(), а не формат литерала
// в исходнике: M('z=3') и прежний Unicode-текст должны означать одно и то же.
const chapter = { App: { T: (key, label) => label || key }, UI: { COLORS: {} }, Engine: {} };
vm.runInNewContext(zscore, { window: chapter, M: (tex) => tex, MD: () => '' }, { filename: 'screens-basics.js' });
const zscreen = chapter.ZSCREENS.find((screen) => screen.id === 'zscore');
const caveat = (text) => /z\s*=\s*3\s+на практике — не/.test(text.replace(/<[^>]*>/g, ''));
assert(caveat('Поэтому z = 3 на практике — не событие'));
assert(!caveat('Поэтому z = 3 на практике гарантирует успех'));
assert(!caveat('Поэтому z = 2 на практике — не событие'));
pass('объяснена ограниченность интерпретации z=3', Boolean(zscreen && caveat(zscreen.text())));
pass('в книге есть конкретный убыточный реальный прогон', /−309 п\./.test(cases) && /−365 и −111/.test(cases));

// 4. Фактический источник/тип реальных данных и их ограничения.
pass('кейс использует расчётные SETTLEPRICE и называет ограничение', /SETTLEPRICE/.test(real) && /не цены сделок/.test(real));

// 5. Пробелы в доказательствах проговорены рядом с кейсом.
pass('показаны предположительные расходы и малое число наблюдений', /Издержки 4 п\. на сделку — предположение/.test(real) && /Один случай ничего не доказывает/.test(cases));

// Ключевые ответы сценария совпадают с первичным материалом; сценарий не содержит заявления о человеческом тесте.
pass('пять задач сценария и честная оговорка', (quiz.match(/^\d+\./gm) || []).length >= 5 && quiz.includes('не доказывает') && quiz.includes('Фактическое тестирование с человеком не проводилось'));
console.log('ПРОКСИ-пройден: материалы покрывают рубрику; реальное понимание читателем не установлено.');
