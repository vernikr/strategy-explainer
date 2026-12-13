/* CHROME=/путь CHROME_FLAGS="--headless=new --no-sandbox" node test/spreads-interaction.js */
'use strict';
require('./browser-check').runBrowserCheck('spreads-interaction.html', 'матрица спредов: вкладки, формулы и подсказки');
