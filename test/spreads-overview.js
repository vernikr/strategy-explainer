/* CHROME=/путь CHROME_FLAGS="--headless=new --no-sandbox" node test/spreads-overview.js */
'use strict';
require('./browser-check').runBrowserCheck('spreads-overview.html', 'карта спредов: формулы и переключение совместимости');
