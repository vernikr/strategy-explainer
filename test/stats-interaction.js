/* CHROME=/путь CHROME_FLAGS="--headless=new --no-sandbox" node test/stats-interaction.js */
'use strict';
require('./browser-check').runBrowserCheck('stats-interaction.html', 'среднее и разброс: TeX, значения и изменение окна');
