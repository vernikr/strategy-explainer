/* Интерактивная регрессия EWMA в Chrome. CHROME=/путь CHROME_FLAGS="--headless=new --no-sandbox" node test/ewma-interaction.js */
'use strict';
const { spawnSync } = require('child_process');
const path = require('path');
const { pathToFileURL } = require('url');
const chrome = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const flags = process.env.CHROME_FLAGS ? process.env.CHROME_FLAGS.split(/\s+/).filter(Boolean) : ['--headless=new'];
const result = spawnSync(chrome, [...flags, '--disable-gpu', '--allow-file-access-from-files', '--virtual-time-budget=5000', '--dump-dom', pathToFileURL(path.join(__dirname, 'ewma-interaction.html')).href], { encoding: 'utf8', timeout: 30000, maxBuffer: 16 * 1024 * 1024 });
if (result.error || result.status !== 0 || !/<output id="result" data-status="pass">/.test(result.stdout || '')) {
  console.error('ПРОВАЛЕНО: интерактивная проверка EWMA');
  console.error(result.error || (result.stdout || '').match(/<output id="result"[^>]*>[^<]*/)?.[0] || (result.stderr || '').slice(-1000));
  process.exit(1);
}
console.log('OK: интерактивная проверка EWMA: нулевой разброс и отрицательные значения');
