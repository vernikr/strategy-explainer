/* Контроль 5 × 11 учебных сценариев до изменения политики AR(1), Node v20.
   node tools/diag-health-151-baseline.js > test/fixtures/diag-health-151-baseline.json
   node tools/diag-health-151-baseline.js --compare # изменения ожидаемы; --check вернёт код 1 */
'use strict';
const E=require(process.env.DIAG_151_ENGINE || '../js/engine'), crypto=require('crypto'),fs=require('fs'),path=require('path');
const seeds=[1,2,3,4,5,6,7,11,13,21,42];
const scenarios=E.DIAG_SCENARIOS.concat([{id:'norev',opts:{beta0:1.2,beta1:1.2,ouRho:1.0,ouSd:1.8,factorDrift:.05,factorSd:2.2,xNoise:.2,glitchProb:0,breakAt:null,breakDrift:0}}]);
const sha=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
const rows=[];let unstable=0,stableOsc=0,checks=0;
for(const sc of scenarios)for(const seed of seeds){
 const d=E.genDiagScenario(seed,sc),bt=E.backtestDiag(d,{diagMode:'kalman_health'}),k=bt.kalman;
 for(let t=50;t<d.a.length;t++){
  const n=Math.min(t-15,70),df=E.dfTest(k.innov.slice(t-n+1,t+1));checks++;
  if(df.ar1Stable===false)unstable++;else if(df.b!==null&&df.b < -1)stableOsc++;
 }
 rows.push({scenario:sc.id,seed,health:sha(bt.health),healthStates:bt.health,trade:sha({signals:bt.signal,executed:bt.executed,trades:bt.trades,equity:bt.equity,metrics:bt.metrics}),count:bt.metrics.count,total:bt.metrics.total});
}
const out={node:process.version,checks,unstable,stableOsc,rows};
if(!process.argv.includes('--check')&&!process.argv.includes('--compare'))console.log(JSON.stringify(out,null,2));
else {
 const ref=JSON.parse(fs.readFileSync(path.join(__dirname,'../test/fixtures/diag-health-151-baseline.json'),'utf8'));
 if(ref.node!==process.version||ref.rows.length!==rows.length)throw Error('Другая версия Node или число прогонов');
 const ch=rows.filter((r,i)=>r.health!==ref.rows[i].health),ct=rows.filter((r,i)=>r.trade!==ref.rows[i].trade);
 console.log(`Node ${process.version}; ${rows.length} прогонов; ${checks} окон; неустойчивых ${unstable}; устойчивых колебательных ${stableOsc}`);
 let postWarm=0;const causes={};
 rows.forEach((r,i)=>r.healthStates.forEach((v,t)=>{if(t>=50&&v!==ref.rows[i].healthStates[t]){postWarm++;const key=ref.rows[i].healthStates[t]+' → '+v;causes[key]=(causes[key]||0)+1;}}));
 console.log(`Изменились статусы: ${ch.length} рядов (после прогрева ${postWarm} баров ${JSON.stringify(causes)}); сигналы/сделки/метрики: ${ct.length}`);
 for(const r of ct){const before=ref.rows.find(x=>x.scenario===r.scenario&&x.seed===r.seed);console.log(JSON.stringify({scenario:r.scenario,seed:r.seed,oldCount:before.count,newCount:r.count,oldTotal:before.total,newTotal:r.total}));}
 if(ct.length&&!process.argv.includes('--compare'))process.exitCode=1;
}
