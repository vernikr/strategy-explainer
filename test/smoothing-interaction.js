/* CHROME=/путь CHROME_FLAGS="--headless=new --no-sandbox" node test/smoothing-interaction.js */
'use strict';
require('./browser-check').runBrowserCheck('smoothing-interaction.html', 'сглаживание: доступность полного окна и перерисовка');
