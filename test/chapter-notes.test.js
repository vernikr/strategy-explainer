/* Маркеры меняют оформление, но не условия, оговорки и ответы двенадцати разборов. */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { scan } = require('../js/math-markers');
const baseline = require('./chapter-notes-baseline.json');
const win = {};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../js/chapters.js'), 'utf8'), { window: win });
const readable = {
  'N=3': 'N = 3', '\\alpha=0{,}5': 'α = 0,5', '=\\frac{25{,}375}{1{,}9375}\\approx 13{,}10': '= 25,375 ÷ 1,9375 ≈ 13,10',
  'N=9': 'N = 9', '\\alpha': 'α', '\\mathrm{MAD}=2': 'MAD = 2', 'z': 'z',
  '\\frac{30}{1{,}4826\\cdot 2}\\approx 10{,}1': '30 ÷ (1,4826 × 2) ≈ 10,1', '\\approx 1{,}99': '≈ 1,99',
  '\\mathrm{MAD}': 'MAD', '\\sigma': 'σ', '\\mathrm{MAD}=0': 'MAD = 0',
  '\\sigma\\approx 2{,}37': 'σ ≈ 2,37', 'z=\\frac{15-11}{2{,}37}\\approx 1{,}69': 'z = (15 − 11) ÷ 2,37 ≈ 1,69',
  '\\lvert z\\rvert': '|z|', '\\sigma=4': 'σ = 4', '-2': '−2', 'A': 'A', 'B': 'B',
  '(1006-1000)\\cdot 10': '(1006 − 1000) × 10', '-60': '−60', '200-280=-80': '200 − 280 = −80',
  '(70-62)\\cdot 10-20=+60': '(70 − 62) × 10 − 20 = +60',
  '\\hat{\\beta}=1{,}8': 'β̂ = 1,8', 'a=1{,}2': 'a = 1,2',
  '10-1{,}2-1{,}8\\cdot 5=-0{,}2': '10 − 1,2 − 1,8 × 5 = −0,2',
  '\\hat{\\beta}': 'β̂', '\\beta=1': 'β = 1', 'b=-0{,}5': 'b = −0,5',
  't_{1/2}': 't½', 'b=-0{,}2': 'b = −0,2',
  '0{,}8\\cdot 0{,}8\\cdot 0{,}8\\approx 0{,}51': '0,8 × 0,8 × 0,8 ≈ 0,51',
  'P_3': 'P₃', 'P_1-0{,}5\\cdot P_2-0{,}5\\cdot P_3': 'P₁ − 0,5·P₂ − 0,5·P₃',
  'P_1': 'P₁', 'P_2': 'P₂', 'P_1-P_2': 'P₁ − P₂', 'P_1/P_2': 'P₁ ÷ P₂', 't': 't', 'P_1=330': 'P₁ = 330', 'P_2=300': 'P₂ = 300'
};
let count = 0;
for (const [id, fields] of Object.entries(baseline)) {
  for (const [key, expected] of Object.entries(fields)) {
    const value = win.CHAPTER_NOTES[id][key], parsed = scan(value);
    assert.deepStrictEqual(parsed.errors, [], `${id}.${key}: неправильный маркер`);
    let plain = '', at = 0;
    for (const m of parsed.markers) {
      assert(Object.hasOwn(readable, m.tex), `${id}.${key}: неизвестная замена ${m.tex}`);
      plain += value.slice(at, m.start) + readable[m.tex]; at = m.end; count++;
    }
    plain += value.slice(at);
    assert.strictEqual(plain, expected, `${id}.${key}: изменён текст или ответ`);
  }
}
assert.strictEqual(count, 59, 'потеряны оформленные фрагменты');
// Арифметика и направление сделки независимы от оформления в тексте.
assert.strictEqual([1004-1000,998-1004,1001-998,1006-1001].reduce((sum,x)=>sum+x,0)*10, 60);
assert.strictEqual((1006-1000)*10, 60);
assert.strictEqual(-(1006-1000)*10, -60);
assert.strictEqual(5*40-5*28*2, -80);
assert.strictEqual((70-62)*10-20, 60);
// МНК, дискретный полувозврат и корзина сверяются независимо от TeX.
const E = require('../js/engine.js');
const fit = E.ols([1,2,3,4,5], [3,5,6,9,10]);
assert(Math.abs(fit.k-1.8)<1e-12 && Math.abs(fit.alpha-1.2)<1e-12);
assert(Math.abs(10-fit.alpha-fit.k*5+0.2)<1e-12);
assert(Math.abs(Math.log(0.5)/Math.log(1-0.5)-1)<1e-12);
assert(Math.abs(0.8**3-0.51)<0.005);
const p1=[100,102,101,105,103], p2=[90,92,92,94,96], p3=[110,112,108,112,110];
assert.deepStrictEqual(p1.map((v,i)=>v-0.5*p2[i]-0.5*p3[i]), [0,0,1,2,0]);
assert.strictEqual(4*0.5, 2);
console.log('OK: условия, оговорки и ответы двенадцати разборов без изменений');
