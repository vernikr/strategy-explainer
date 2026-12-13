/* CHROME=/путь CHROME_FLAGS="--headless=new --no-sandbox" node test/ewma-inline-text.js */
'use strict';
require('./browser-check').runBrowserCheck('ewma-inline-text.html', 'EWMA: обозначения в тексте, нулевой разброс и подсказка');
