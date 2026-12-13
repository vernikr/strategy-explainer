/* Текстовое представление протокола без браузерного рендерера. */
'use strict';
const assert = require('assert');
const X = require('../js/experiments.js');
assert.strictEqual(globalThis.M, undefined);
assert.strictEqual(globalThis.MD, undefined);
const html = X.protocolBlock({});
assert.strictEqual(X.GENERATOR_STEPS.length, 6);
for (const step of X.GENERATOR_STEPS) assert(html.includes('<li>' + step + '</li>'), step);
assert(!html.includes('katex') && !html.includes('protocol-eq'));
console.log('OK: протокол сохраняет текстовое представление в Node');
