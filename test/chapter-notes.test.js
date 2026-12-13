/* Маркеры меняют оформление, но не условия, оговорки и ответы шести разборов. */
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
assert.strictEqual(count, 36, 'потеряны оформленные фрагменты');
console.log('OK: условия, оговорки и ответы шести разборов без изменений');
