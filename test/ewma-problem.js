/* CHROME=/путь CHROME_FLAGS="--headless=new --no-sandbox" node test/ewma-problem.js */
'use strict';
require('./browser-check').runBrowserCheck('ewma-problem.html', 'EWMA: выход выброса из окна и формулы разброса');
