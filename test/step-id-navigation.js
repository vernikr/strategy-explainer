/* CHROME=/путь CHROME_FLAGS="--headless=new --no-sandbox" node test/step-id-navigation.js */
'use strict';
require('./browser-check').runBrowserCheck('step-id-navigation.html', 'уникальный id панели экранов и навигация по главам');
