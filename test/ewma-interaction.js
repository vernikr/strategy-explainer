/* CHROME=/путь CHROME_FLAGS="--headless=new --no-sandbox" node test/ewma-interaction.js */
'use strict';
require('./browser-check').runBrowserCheck('ewma-interaction.html', 'EWMA: ввод, сравнение и мобильная раскладка в обеих темах');
