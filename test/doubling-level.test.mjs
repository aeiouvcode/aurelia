// A doubled set must be quieter, not played softer. The voicing lowpass reads velocity
// from amp, so scaling velocity to set the level silently darkened the doubling.
import fs from 'node:fs';
const src = fs.readFileSync(new URL('../js/engine.js', import.meta.url), 'utf8');
let fail = 0;
const check = (name, ok, detail) => { console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (detail ? '  (' + detail + ')' : '')); if (!ok) fail++; };

const call = src.match(/p\.sets\.forEach\(\(s, i\) => sampleNote\([^;]+;/);
check('the doubling call site exists', !!call);
check('velocity is passed unscaled to the voice', !!call && /ev\.vel, i \? \.8 : 1\)/.test(call[0]), call && call[0].slice(0, 120));
check('the doubling factor is a separate argument, not folded into velocity', !!call && !/ev\.vel \*/.test(call[0]));

const sig = src.match(/function sampleNote\(ctx, out, setName, pitch, t, dur, amp[^)]*\)/);
check('sampleNote takes a gain multiplier', !!sig && /gainMul/.test(sig[0]), sig && sig[0]);

const lvl = src.match(/const lvl = [^;]+;/);
check('level scales by amp and by the multiplier', !!lvl && /\bamp\b/.test(lvl[0]) && /gainMul/.test(lvl[0]), lvl && lvl[0].trim());

const lp = src.match(/lp\.frequency\.value = 6000 \+ 5200 \* Math\.min\(1, amp\);|lp\.frequency\.value = [^;]*amp[^;]*;/);
check('the cutoff reads velocity only', !!lp && !/gainMul/.test(lp[0]) && /\bamp\b/.test(lp[0]), lp && lp[0].trim());

console.log(fail ? 'FAILED ' + fail : 'all doubling checks pass');
process.exit(fail ? 1 : 0);
