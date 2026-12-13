/* Запуск HTML-регрессии в Chrome без npm-зависимостей и веб-сервера. */
'use strict';
const { spawnSync } = require('child_process');
const path = require('path');
const { pathToFileURL } = require('url');
function runBrowserCheck(file, label) {
  const chrome = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  const flags = process.env.CHROME_FLAGS ? process.env.CHROME_FLAGS.split(/\s+/).filter(Boolean) : ['--headless=new'];
  const result = spawnSync(chrome, [...flags, '--disable-gpu', '--allow-file-access-from-files', '--virtual-time-budget=5000', '--dump-dom', pathToFileURL(path.join(__dirname, file)).href], { encoding: 'utf8', timeout: 30000, maxBuffer: 16 * 1024 * 1024 });
  if (result.error || result.status !== 0 || !/<output id="result" data-status="pass">/.test(result.stdout || '')) {
    console.error('ПРОВАЛЕНО: ' + label);
    console.error(result.error || (result.stdout || '').match(/<output id="result"[^>]*>[^<]*/)?.[0] || (result.stderr || '').slice(-1000));
    process.exitCode = 1;
    return;
  }
  console.log('OK: ' + label);
}
module.exports = { runBrowserCheck };
