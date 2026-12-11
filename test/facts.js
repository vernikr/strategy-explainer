/* Проверка реестра датированных фактов (приложение H, #99): у каждого факта есть дата, статус и источник там, где он нужен. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const F = require('../js/facts.js');
const ids = new Set();
F.FACTS.forEach((f) => {
  assert(!ids.has(f.id), 'дубль ' + f.id); ids.add(f.id);
  assert(/^\d{4}-\d{2}-\d{2}$/.test(f.asOf), f.id + ': дата');
  assert(F.STATUS[f.status], f.id + ': статус');
  assert(f.title && f.value && f.note, f.id);
  if (f.status === 'verified' || f.status === 'secondary') assert(/^https:\/\//.test(f.source), f.id + ': нужен источник');
});
// Ключевая ставка: в текстах нет устаревших «16–19 %» и «16 % — теперь база»
const src = fs.readdirSync(path.join(__dirname, '..', 'js')).map((n) => fs.readFileSync(path.join(__dirname, '..', 'js', n), 'utf8')).join('\n');
assert(!/16[–-]19\s?%|<code>16–19%<\/code>|16% годовых были экзотикой/.test(src), 'устаревшая ставка осталась в текстах');
assert.strictEqual(F.get('key_rate').value, '14,00 % годовых');
assert(F.table(['key_rate']).includes('23.10.2026'));
// Приложение H в docs совпадает с реестром
const md = fs.readFileSync(path.join(__dirname, '..', 'docs', 'appendix-h-dated-facts.md'), 'utf8');
F.FACTS.forEach((f) => assert(md.includes('`' + f.id + '`'), 'в docs/appendix-h нет ' + f.id));
console.log('OK: датированные факты (' + F.FACTS.length + ') сверены с реестром и docs');
