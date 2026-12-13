/* Граничные случаи полувозврата и торговых фильтров (#149). */
'use strict';
const assert = require('assert');
const E = require('../js/engine.js');
const near = (a,b,eps=1e-8)=>assert(Math.abs(a-b)<eps,`${a} != ${b}`);
const series = phi => Array.from({length: 16}, (_, t) => phi ** t);
// Коэффициент и период описывают амплитуду условной AR(1) без новых шоков.
for (const phi of [0.5, -0.5, -0.9, 0.9, -0.9999, 0.9999]) {
  const d=E.dfTest(series(phi));
  near(d.b,phi-1); assert.strictEqual(d.ar1Stable,true);
  near(d.halfLife,Math.log(0.5)/Math.log(Math.abs(phi)),0.01);
}
const zero=E.dfTest(series(0));assert.strictEqual(zero.ar1Stable,true);assert.strictEqual(zero.halfLife,0);
for(const phi of [-1,-1.1,1.1,-2]) {
  const d=E.dfTest(series(phi));near(d.b,phi-1);assert.strictEqual(d.ar1Stable,false);assert.strictEqual(d.halfLife,null);
}
for(const x of [[],[1,2,3],Array(12).fill(1)]) {
  const d=E.dfTest(x);assert.strictEqual(d.b,null);assert.strictEqual(d.ar1Stable,null);assert.strictEqual(d.halfLife,null);
}
const makePair=(phi,n=35)=>{
  const residual=Array.from({length:n},(_,t)=>phi**t+0.1*Math.sin(1.7*t));
  const b=residual.map((_,t)=>100+t/2),a=residual.map((v,t)=>2*b[t]+v);
  return {a,b};
};
const unstable=makePair(-1.1), a=unstable.a.slice(0,30), b=unstable.b.slice(0,30), ct=E.cointTest(a,b);
assert(ct.b < -2 && ct.tau < ct.crit5);assert.strictEqual(ct.thresholdPassed,true);
assert.strictEqual(ct.ar1Stable,false);assert.strictEqual(ct.halfLife,null);assert.strictEqual(ct.passed,false);
for(const limit of [0,2])for(const tauMax of [-1,-100]) {
  const options={maxHalfLife:limit,tauMax}, rolling=E.rollingCoint(a,b,30,options), ex=E.explainCoint(a,b,30,0,29,options);
  const pre=E.backtestCoint(unstable.a,unstable.b,{filterMode:'prescreen',cointWin:30,n:10,...options});
  assert.strictEqual(rolling.ar1Stable[29],false);assert.strictEqual(rolling.ok[29],false);
  assert.strictEqual(ex.ok,false);assert.strictEqual(pre.prescreen.filterOk,false);
}
const osc=makePair(-0.5), oscCt=E.cointTest(osc.a.slice(0,30),osc.b.slice(0,30));
assert(oscCt.b < -1 && oscCt.b > -2 && oscCt.tau < oscCt.crit5);
assert.strictEqual(oscCt.ar1Stable,true);assert(oscCt.halfLife>0);
near(oscCt.halfLife,Math.log(0.5)/Math.log(Math.abs(1+oscCt.b)));
for(const mult of [0.5,2]) {
  const limit=oscCt.halfLife*mult, options={maxHalfLife:limit};
  const r=E.rollingCoint(osc.a.slice(0,30),osc.b.slice(0,30),30,options);
  const ex=E.explainCoint(osc.a.slice(0,30),osc.b.slice(0,30),30,0,29,options);
  const pre=E.backtestCoint(osc.a,osc.b,{filterMode:'prescreen',cointWin:30,n:10,...options});
  assert.strictEqual(r.ok[29],mult>1);assert.strictEqual(ex.ok,r.ok[29]);assert.strictEqual(pre.prescreen.filterOk,r.ok[29]);
}
// Смена режима: входы блокируются, а закрытие открытой позиции остаётся доступным.
const rng=E.mulberry32(1), A=[],B=[];let x=0,y=100;
for(let t=0;t<150;t++){y+=rng()-0.5;x=t<90?0.85*x+(rng()-0.5)*5:-1.25*x+(rng()-0.5)*0.2;B.push(y);A.push(2*y+x)}
for(const delay of [0,1]) {
  const r=E.backtestCoint(A,B,{filterMode:'rolling',cointWin:15,n:8,entryZ:0.75,exitZ:0.2,stopZ:4,delay});
  assert.strictEqual(r.coint.ar1Stable[95],false);assert.strictEqual(r.coint.ok[95],false);
  assert.strictEqual(r.signal[95].type,'close');assert(r.trades.some(tr=>tr.signalOut===95 && tr.exitIdx===95+delay));
  assert.strictEqual(r.coint.ar1Stable[97],false);assert.strictEqual(r.blocked[97].type,'open');
}
// Гистограмма использует ту же оценку амплитуды, включая отрицательную φ.
const histStable=E.halfLifeDist(series(-0.5),16,16), histUnstable=E.halfLifeDist(series(-1.1),16,16);
assert.deepStrictEqual(histStable.values,[1]);assert.strictEqual(histStable.brokenShare,0);
assert.deepStrictEqual(histUnstable.values,[60]);assert.strictEqual(histUnstable.brokenShare,1);
// Корзина и её пояснение применяют тот же дополнительный признак.
const n=45, e=Array.from({length:n},(_,t)=>(-1.1)**t+0.1*Math.sin(1.7*t));
const B3=e.map((_,t)=>100+t/2),C3=e.map((_,t)=>80+Math.sin(t*0.73)*2),A3=e.map((v,t)=>1.2*B3[t]+0.7*C3[t]+v), data={a:A3,b:B3,c:C3};
const fit=E.olsMulti(A3.slice(0,30),[B3.slice(0,30),C3.slice(0,30)]), df=E.dfTest(fit.resid);
assert(df.tau<E.basketCrit(3,30));assert.strictEqual(df.ar1Stable,false);
const basket=E.backtestBasket(data,{basketMode:'ols_coint',regN:30,n:10,delay:0});
const bx=E.explainBasket(data,30,10,29,{basketMode:'ols_coint'});
assert.strictEqual(basket.pass[29],false);assert.strictEqual(bx.ar1Stable,false);assert.strictEqual(bx.pass,basket.pass[29]);
// Открытая корзина закрывается при смене режима, новые входы не проходят при обеих задержках.
const rg=E.mulberry32(1), ba=[],bb=[],bc=[];let u=0,v=100,q=80;
for(let t=0;t<160;t++){v+=rg()-.5;q+=rg()-.5;u=t<90?.85*u+(rg()-.5)*5:-1.25*u+(rg()-.5)*.2;bb.push(v);bc.push(q);ba.push(1.2*v+.7*q+u)}
for(const delay of [0,1]){
 const dat={a:ba,b:bb,c:bc},p={basketMode:'ols_coint',regN:20,n:8,entryZ:.75,exitZ:.2,stopZ:4,delay};
 const r=E.backtestBasket(dat,p),ex=E.explainBasket(dat,20,8,105,{basketMode:'ols_coint'});
 assert.strictEqual(ex.ar1Stable,false);assert(ex.tau<ex.crit);assert.strictEqual(r.pass[105],false);
 assert.strictEqual(r.signal[105].type,'close');assert(r.trades.some(tr=>tr.signalOut===105&&tr.exitIdx===105+delay));
 assert.strictEqual(r.pass[107],false);assert.strictEqual(r.pos[107],0);assert(Math.abs(r.z[107])>p.entryZ);assert(!r.signal[107]);
}
// Чистый результат порога DF остаётся виден отдельно; матрица не называет его подтверждением устойчивости.
const matrix=E.stationarityMatrix(e);
assert.strictEqual(matrix.adfPass,true);assert.strictEqual(matrix.ar1Stable,false);assert.strictEqual(matrix.verdict,'ar1_unstable');
console.log('OK: границы AR(1), срок амплитуды, фильтры, выходы и корзина');
