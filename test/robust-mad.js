/* CHROME=/путь CHROME_FLAGS="--headless=new --no-sandbox" node test/robust-mad.js */
'use strict';
require('./browser-check').runBrowserCheck('robust-mad.html', 'MAD: ручной пересчёт и опыт с выбросами');
