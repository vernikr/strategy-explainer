/* CHROME=/путь CHROME_FLAGS="--headless=new --no-sandbox" node test/robust-flat-step.js */
'use strict';
require('./browser-check').runBrowserCheck('robust-flat-step.html', 'робастный пошаговый расчёт на постоянном ряду');
