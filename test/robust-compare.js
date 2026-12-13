/* CHROME=/путь CHROME_FLAGS="--headless=new --no-sandbox" node test/robust-compare.js */
'use strict';
require('./browser-check').runBrowserCheck('robust-compare.html', 'робастный z: сценарий, порог и пересчёт формул сравнения');
