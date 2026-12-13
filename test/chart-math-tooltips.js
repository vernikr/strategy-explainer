/* CHROME=/путь CHROME_FLAGS="--headless=new --no-sandbox" node test/chart-math-tooltips.js */
'use strict';
require('./browser-check').runBrowserCheck('chart-math-tooltips.html', 'формулы и значения в подсказках графиков');
