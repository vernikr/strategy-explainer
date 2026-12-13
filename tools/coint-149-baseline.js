/* Базовая выборка учебных рядов до исправления #149; это не CI и не тест качества стратегии.
   node tools/coint-149-baseline.js > test/fixtures/coint-149-baseline.json
   node tools/coint-149-baseline.js --check  # сравнить сигналы/сделки/метрики с сохранённой версией */
'use strict';
const E = require('../js/engine.js');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const seeds = [1,2,3,4,5,6,7,11,13,21,42], windows = [30,60,100];
const aggregate = { windows: 0, stableOscillatory: 0, explosiveOscillatory: 0, acceptedStableOscillatory: 0, acceptedExplosiveOscillatory: 0 };
const rows = [];
for (const sc of E.COINT_SCENARIOS) for (const seed of seeds) {
  const d = E.genCoint(seed, sc);
  for (const w of windows) {
    const bt = E.backtestCoint(d.a, d.b, {cointWin: w, filterMode: 'rolling'}), r = bt.coint;
    for (let t=w-1; t<d.a.length; t++) {
      const b=r.b[t]; if (b === null) continue;
      aggregate.windows++;
      if (b < -1 && b > -2) { aggregate.stableOscillatory++; if (r.ok[t]) aggregate.acceptedStableOscillatory++; }
      if (b <= -2) { aggregate.explosiveOscillatory++; if (r.ok[t]) aggregate.acceptedExplosiveOscillatory++; }
    }
    const view = {signals:bt.signal, blocked:bt.blocked, trades:bt.trades, metrics:bt.metrics};
    const sha256 = crypto.createHash('sha256').update(JSON.stringify(view)).digest('hex');
    rows.push({scenario:sc.id, seed, window:w, sha256, trades:bt.metrics.count, total:bt.metrics.total});
  }
}
const out = {description:'Без ограничения maxHalfLife, rolling; одинаковая версия Node и среды.',node:process.version,aggregate,rows};
if (!process.argv.includes('--check')) console.log(JSON.stringify(out,null,2));
else {
  const expected = JSON.parse(fs.readFileSync(path.join(__dirname,'../test/fixtures/coint-149-baseline.json'),'utf8'));
  if (expected.rows.length !== rows.length) throw Error('Изменилось число сценариев');
  const changed = rows.filter((r,i)=>JSON.stringify(r)!==JSON.stringify(expected.rows[i]));
  console.log('Базовая среда: '+expected.node+'; текущая: '+process.version);
  console.log('Сценариев: '+rows.length+'; отличаются сигналы/сделки/метрики: '+changed.length);
  console.log('Текущая сводка окон: '+JSON.stringify(aggregate));
  changed.forEach((r)=>console.log(JSON.stringify(r)));
  if (changed.length) process.exitCode=1;
}
