/* Условные выводы сквозной нити #152 и неизменность чисел учебного примера. */
'use strict';
const assert=require('assert'),E=require('../js/engine'),baseline=require('./fixtures/thread-152-baseline.json');
global.window={};require('../js/chapters.js');
const thread=engine=>window.THREAD(engine);
const base=thread(E);
// Разрешаем только погрешность последнего разряда между реализациями Node.
function equal(a,b,where){
 if(typeof a==='number'&&typeof b==='number'){assert(Math.abs(a-b)<=1e-11*Math.max(1,Math.abs(b)),where+': '+a+' != '+b);return;}
 if(a&&b&&typeof a==='object'&&typeof b==='object'){
  assert.strictEqual(Array.isArray(a),Array.isArray(b),where);assert.deepStrictEqual(Object.keys(a),Object.keys(b),where);
  for(const k of Object.keys(a))equal(a[k],b[k],where+'.'+k);return;
 }
 assert.strictEqual(a,b,where);
}
for(const k of Object.keys(base))if(k!=='coint')equal(base[k],baseline.thread[k],k);
for(const s of ['β̂ ≈ 1,09','t_DF ≈ −4,32','пороге −3,36','порог DF пройден','учебный фильтр пройден','5,6 дн.','без новых шоков','не гарантия будущей связи','по всем дням сразу'])assert(base.coint.includes(s),s);
assert(!base.coint.includes('..')&&!base.coint.includes('чем она отрицательнее'));
function sample(phi){const r=Array.from({length:35},(_,t)=>phi**t+.1*Math.sin(1.7*t));const b=r.map((_,t)=>100+t/2),a=r.map((v,t)=>2*b[t]+v);return E.cointTest(a.slice(0,30),b.slice(0,30))}
const render=link=>thread({...E,cointTest:()=>link}).coint;
const bad=sample(-1.1);assert(bad.thresholdPassed&&!bad.passed&&!bad.ar1Stable&&bad.halfLife===null);
let text=render(bad);for(const s of ['порог DF пройден','учебный фильтр не пройден','|1 + b| ≥ 1','амплитуда не затухает','полувозврат не определён'])assert(text.includes(s),s);assert(!text.includes('0,0 дн'));
const good=sample(-.5);assert(good.thresholdPassed&&good.passed&&good.ar1Stable&&good.b< -1);text=render(good);assert(text.includes('знак отклонения чередуется')&&text.includes('амплитуда уменьшается')&&text.includes('0,8 дн.'));
const fit=E.cointTest([260,253,254,255,254,260],[104,101,103,103,102,105]);
assert(fit.ar1Stable&&!fit.thresholdPassed&&!fit.passed);text=render(fit);assert(text.includes('порог DF не пройден')&&text.includes('учебный фильтр не пройден')&&text.includes('амплитуда уменьшается'));
// Округлённые числа могут совпадать при разных исходах; решает точное сравнение.
for(const [tau,pass] of [[-3.5469,false],[-3.5472,true]]){const near={...fit,tau,crit5:-3.5471,thresholdPassed:pass,passed:pass};text=render(near);assert(text.includes('t_DF ≈ −3,55 при пороге −3,55')&&text.includes('сравнение по неокруглённым значениям')&&text.includes('порог DF '+(pass?'пройден':'не пройден')));}
const missing=E.cointTest([1,2,3,4,5,6],[3,3,3,3,3,3]);assert.strictEqual(missing.k,null);text=render(missing);
for(const s of ['β̂ не оценён','статистика t_DF не оценена','оценка недоступна','полувозврат не оценён'])assert(text.includes(s),s);assert(!/NaN|undefined|0,0 дн/.test(text));
const exact={...fit,b:-1,ar1Stable:true,halfLife:0};text=render(exact);assert(text.includes('отклонение исчезает за следующий шаг')&&text.includes('предельный полувозврат равен 0'));
const tiny={...fit,b:-1+1e-10,ar1Stable:true,halfLife:.03};text=render(tiny);assert(text.includes('менее чем за 0,1 дня')&&!text.includes('0,0 дн'));
const nonfinite={...missing,k:NaN,tau:Infinity,crit5:NaN,halfLife:Infinity};text=render(nonfinite);assert(!/NaN|undefined|Infinity/.test(text));
console.log('OK: сквозная нить, условные случаи и прежние численные результаты');
