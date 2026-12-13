/* CHROME=/путь CHROME_FLAGS="--headless=new --no-sandbox" node test/notation-interaction.js */
'use strict';
require('./browser-check').runBrowserCheck('notation-interaction.html', 'таблица обозначений: TeX и расшифровки');
