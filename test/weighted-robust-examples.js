/* CHROME=/путь CHROME_FLAGS="--headless=new --no-sandbox" node test/weighted-robust-examples.js */
'use strict';
require('./browser-check').runBrowserCheck('weighted-robust-examples.html', 'формулы EWMA и робастного z: расчёт, нулевой MAD и подсказки');
