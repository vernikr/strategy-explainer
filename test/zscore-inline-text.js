/* CHROME=/путь CHROME_FLAGS="--headless=new --no-sandbox" node test/zscore-inline-text.js */
'use strict';
require('./browser-check').runBrowserCheck('zscore-inline-text.html', 'z-score: пояснения, карта чувствительности и пошаговый расчёт');
