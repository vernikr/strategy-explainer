/* CHROME=/путь CHROME_FLAGS="--headless=new --no-sandbox" node test/chapter-symbols.js */
'use strict';
require('./browser-check').runBrowserCheck('chapter-symbols.html', 'блоки обозначений глав: формулы и расшифровки');
