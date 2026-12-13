/* CHROME=/путь CHROME_FLAGS="--headless=new --no-sandbox" node test/legend-formulas.js */
'use strict';
require('./browser-check').runBrowserCheck('legend-formulas.html', 'формулы в легендах графиков и сценариях EWMA/robust');
