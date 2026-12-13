/* Регрессия #151: датчик здоровья Калмана и поведение позиции. */
'use strict';
const assert=require('assert'),E=require('../js/engine');
function series(phi,noise,n=160){
 let rng=E.mulberry32(27),a=[],b=[],v=100,x=1;
 for(let t=0;t<n;t++){v+=rng()-.5;x=phi*x+noise*(rng()-.5);b.push(v);a.push(12+1.2*v+x)}
 return {a,b,aExec:a.slice(),bExec:b.slice(),trueBeta:Array(n).fill(1.2),isGlitch:Array(n).fill(false)};
}
const dg=series(-1.00001,.01),t=50;
const bt=E.backtestDiag(dg,{diagMode:'kalman_health',entryZ:.75}),ex=E.explainDiag(dg,40,t);
assert.strictEqual(bt.health[49],'warn');assert.strictEqual(bt.health[t],'broken');
assert.strictEqual(ex.healthCheckLen,35);assert.strictEqual(ex.health,bt.health[t]);
assert(ex.stMat.adfTau<ex.stMat.adfCrit);assert.strictEqual(ex.stMat.ar1Stable,false);
assert.strictEqual(bt.signal[t].type,'open');assert.strictEqual(bt.executed[t],null);assert.strictEqual(bt.pos[t],0);
const pos=E.backtestDiag(dg,{diagMode:'kalman_health',entryZ:.3});
assert.notStrictEqual(pos.pos[t-1],0);assert.strictEqual(pos.executed[t].type,'close');assert.strictEqual(pos.executed[t].reason,'break');assert.strictEqual(pos.pos[t],0);
assert(pos.trades.some(x=>x.exitIdx===t&&x.reason==='break'));
// Данный симулятор исполняет на том же баре; delay=1 здесь не добавляет задержку.
const delayed=E.backtestDiag(dg,{diagMode:'kalman_health',entryZ:.3,delay:1});assert.deepStrictEqual(delayed.executed[t],pos.executed[t]);
const pre=E.explainDiag(dg,40,49);assert.strictEqual(pre.health,'warn');assert.strictEqual(pre.healthCheckLen,0);assert.strictEqual(pre.stMat,null);
// Длинный W откладывает начало проверки до своего прогрева.
const wide=E.backtestDiag(dg,{diagMode:'kalman_health',n:65});assert.strictEqual(wide.health[63],'warn');const wideEx=E.explainDiag(dg,65,64);assert.strictEqual(wideEx.healthCheckLen,49);assert.strictEqual(wideEx.health,wide.health[64]);
const stable=series(-.95,.1),healthy=E.backtestDiag(stable,{diagMode:'kalman_health'}),sx=E.explainDiag(stable,40,50);
assert.strictEqual(sx.stMat.ar1Stable,true);assert(sx.stMat.adfTau<sx.stMat.adfCrit);assert.strictEqual(healthy.health[50],'ok');
const flat={a:Array(100).fill(100),b:Array(100).fill(100),aExec:Array(100).fill(100),bExec:Array(100).fill(100),trueBeta:Array(100).fill(1),isGlitch:Array(100).fill(false)};
const fx=E.explainDiag(flat,40,60);assert.strictEqual(fx.stMat.ar1Stable,null);assert.notStrictEqual(fx.health,'ok');
// Каузальность: последующие цены не меняют состояние или исполнение предыдущего дня.
const cut={};for(const [k,v] of Object.entries(dg))cut[k]=v.slice(0,90);
const full=E.backtestDiag(dg,{diagMode:'kalman_health',entryZ:.75}),part=E.backtestDiag(cut,{diagMode:'kalman_health',entryZ:.75});
for(let i=0;i<89;i++){assert.strictEqual(full.health[i],part.health[i]);assert.deepStrictEqual(full.executed[i],part.executed[i]);assert.strictEqual(full.pos[i],part.pos[i]);}
console.log('OK: тревога AR(1), вход/выход, окно, пропуск оценки и каузальность');
