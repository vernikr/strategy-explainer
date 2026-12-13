/* CHROME=/путь CHROME_FLAGS="--headless=new --no-sandbox" node test/basics-interaction.js */
'use strict';
require('./browser-check').runBrowserCheck('basics-interaction.html', 'z-score: TeX в таблице хвостов и обновление окна');
