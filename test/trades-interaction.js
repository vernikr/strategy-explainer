/* CHROME=/путь CHROME_FLAGS="--headless=new --no-sandbox" node test/trades-interaction.js */
'use strict';
require('./browser-check').runBrowserCheck('trades-interaction.html', 'журнал сделок: формулы, знаки и пустой результат');
