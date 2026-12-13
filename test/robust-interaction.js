/* CHROME=/путь CHROME_FLAGS="--headless=new --no-sandbox" node test/robust-interaction.js */
'use strict';
require('./browser-check').runBrowserCheck('robust-interaction.html', 'робастный z: выброс и нулевой MAD');
