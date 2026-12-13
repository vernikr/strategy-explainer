/* CHROME=/путь CHROME_FLAGS="--headless=new --no-sandbox" node test/protocol-interaction.js */
'use strict';
require('./browser-check').runBrowserCheck('protocol-interaction.html', 'протокол: формулы, мобильная прокрутка и воспроизводимость описания');
