// The burst-level hook must be able to say off. `(x || .5)` reads a gain of 0 as unset,
// which made a burst-off render identical to a burst-on one - the same class of miss as
// NOCOMP short-circuiting the split and AURELIA_FULLBAND never reaching the page.
//
//   node test/burst-hook.test.mjs
import fs from 'node:fs';

const src = fs.readFileSync(new URL('../js/engine.js', import.meta.url), 'utf8');
let fail = 0;
const check = (name, ok, detail) => { console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (detail ? '  (' + detail + ')' : '')); if (!ok) fail++; };

const m = src.match(/\(window\.AURELIA_BURST[^)]*\)\s*\*\s*kg/);
check('the burst gain expression is in the source', !!m, m && m[0]);
const expr = m[0].replace(/\s*\*\s*kg$/, '');
const evalWith = (v) => new Function('window', `return ${expr};`)(v === undefined ? {} : {AURELIA_BURST: v});

check('unset means the default 0.5', Math.abs(evalWith(undefined) - 0.5) < 1e-12, String(evalWith(undefined)));
check('0 means 0, not the default', evalWith(0) === 0, String(evalWith(0)));
check('an explicit gain passes through', Math.abs(evalWith(1.3) - 1.3) < 1e-12, String(evalWith(1.3)));

console.log(fail ? `FAILED ${fail}` : 'burst hook can say off');
process.exit(fail ? 1 : 0);
