/* CHROME=/путь CHROME_FLAGS="--headless=new --no-sandbox" node test/exit-wording.js */
'use strict';
require('./browser-check').runBrowserCheck('exit-wording.html', 'выход по цели и стопу: оговорка о знаке результата');
