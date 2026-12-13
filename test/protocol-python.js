/* Воспроизводимость протокола (#107): генератор на Python из docs/experiment-protocol.md даёт те же ряды, что ядро.
   Запуск: node test/protocol-python.js. Без python3 проверка пропускается. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const E = require('../js/engine.js');

const md = fs.readFileSync(path.join(__dirname, '..', 'docs', 'experiment-protocol.md'), 'utf8');
const code = md.match(/```python\n([\s\S]*?)```/)[1].split('print(generate(1)')[0];
const cases = [
  { name: 'base', py: 'generate(1)', js: () => E.generate({ seed: 1 }).spread },
  { name: 'noReversion', py: 'generate(1, reversion=0)', js: () => E.generate({ seed: 1, reversion: 0 }).spread },
  { name: 'break', py: 'generate(7, break_at=200)', js: () => E.generate({ seed: 7, breakAt: 200 }).spread },
  { name: 'seed21', py: 'generate(21)', js: () => E.generate({ seed: 21 }).spread }
];
const script = code + '\nimport json\nprint(json.dumps({' + cases.map((c) => "'" + c.name + "': " + c.py).join(', ') + '}))\n';
const r = spawnSync('python3', ['-c', script], { encoding: 'utf8' });
if (r.error && r.error.code === 'ENOENT') {
  console.log('python3 недоступен, проверка пропущена');
  process.exit(0);
}
if (r.error) throw r.error;
assert.strictEqual(r.status, 0, 'Python-протокол завершился с ошибкой: ' + r.stderr);
const py = JSON.parse(r.stdout);
cases.forEach((c) => {
  const a = c.js(), b = py[c.name];
  assert.strictEqual(a.length, b.length, c.name + ': длина');
  a.forEach((v, i) => assert(Math.abs(v - b[i]) < 1e-9, c.name + ': бар ' + i + ': ядро ' + v + ', Python ' + b[i]));
});
console.log('OK: генератор из протокола (Python) совпадает с ядром (' + cases.length + ' серии)');
