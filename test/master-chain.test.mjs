// The shipped master chain must actually be the split. The lesson behind this test: a
// render with NOCOMP and SPLIT set together came back bit-identical to the NOCOMP render,
// because NOCOMP short-circuits the graph before the split is built. The flag was set and
// the branch never ran. So this test asserts the wiring - which nodes exist, what connects
// to what - rather than reading a flag.
//
//   node test/master-chain.test.mjs
import fs from 'node:fs';

const src = fs.readFileSync(new URL('../js/engine.js', import.meta.url), 'utf8');
function extract(name) {
  const start = src.indexOf(`function ${name}(`);
  if (start < 0) throw new Error(`${name} not found in js/engine.js`);
  let i = src.indexOf('{', start), depth = 0;
  for (; i < src.length; i++) { if (src[i] === '{') depth++; else if (src[i] === '}' && --depth === 0) break; }
  return src.slice(start, i + 1);
}
// window is bound per call: the chain reads its hooks off window at build time
const build = new Function('window', 'ctx', 'master', `${extract('masterOutput')}\nreturn masterOutput(ctx, master);`);

let fail = 0;
const check = (name, ok, detail) => { console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (detail ? '  (' + detail + ')' : '')); if (!ok) fail++; };

// A recording stub of the part of Web Audio this chain touches.
function stubCtx() {
  const made = [];
  const node = (kind) => {
    const n = {kind, outs: [], connect(t) { this.outs.push(t); }, frequency: {value: 0}, Q: {value: 0}, gain: {value: 0}, threshold: {value: 0}, knee: {value: 0}, ratio: {value: 0}, attack: {value: 0}, release: {value: 0}};
    made.push(n); return n;
  };
  const ctx = {
    destination: node('destination'),
    createGain: () => node('gain'),
    createDynamicsCompressor: () => node('comp'),
    createBiquadFilter: () => node('filter'),
  };
  return {ctx, made};
}
const run = (flags) => {
  const {ctx, made} = stubCtx();
  const master = ctx.createGain();
  const {comp, report} = build({...flags}, ctx, master);
  return {master, comp, report, made, dest: ctx.destination};
};

// 1. shipped default: a split, both branches wired, compressor on the low branch only
{
  const {master, comp, report, made, dest} = run({});
  const filters = made.filter(n => n.kind === 'filter');
  const lp = filters.filter(f => f.type === 'lowpass'), hp = filters.filter(f => f.type === 'highpass');
  check('shipped mode is the split', report.mode === 'split', report.mode);
  check('the split reports both branches built', report.low && report.high, `low ${report.low} high ${report.high}`);
  check('four filters, two per branch', lp.length === 2 && hp.length === 2, `${lp.length} lowpass, ${hp.length} highpass`);
  check('every stage is at the 4 kHz corner with the Butterworth Q',
    filters.every(f => f.frequency.value === 4000 && Math.abs(f.Q.value - 20 * Math.log10(Math.SQRT1_2)) < 1e-9));
  check('master feeds both branches', master.outs.includes(lp[0]) && master.outs.includes(hp[0]));
  check('the low branch runs through the compressor', lp[0].outs.includes(lp[1]) && lp[1].outs.includes(comp));
  check('the high branch bypasses the compressor', hp[0].outs.includes(hp[1]) && !hp[1].outs.includes(comp) && hp[1].outs.includes(dest));
  check('the compressor reaches the destination', comp.outs.includes(dest));
  check('both branches reach the destination', lp[1].outs.includes(comp) && comp.outs.includes(dest) && hp[1].outs.includes(dest));
  check('the report says the compressor is on the low branch', report.compOnLow === true);
}

// 2. the A/B switch: the pre-split full-band chain, reachable in one line
{
  const {master, comp, report, made, dest} = run({AURELIA_FULLBAND: 1});
  check('AURELIA_FULLBAND gives the full-band chain', report.mode === 'fullband', report.mode);
  check('the full-band chain builds no filters', made.filter(n => n.kind === 'filter').length === 0);
  check('master feeds the compressor, which reaches the destination', master.outs.includes(comp) && comp.outs.includes(dest));
  check('the report says the compressor is full band', report.compOnFull === true && report.compOnLow === false);
}

// 3. the bypass hook still bypasses everything (and therefore cannot be used with the split)
{
  const {master, report, made, dest} = run({AURELIA_NOCOMP: 1, AURELIA_SPLIT: 1});
  check('AURELIA_NOCOMP bypasses the whole chain', report.mode === 'bypass', report.mode);
  check('nothing is built in bypass', made.filter(n => n.kind === 'filter').length === 0 && made.filter(n => n.kind === 'comp').length === 1);
  check('master goes straight to the destination', master.outs.includes(dest));
}

// 4. the crossover point is still a hook, for the record
{
  const {report, made} = run({AURELIA_XO: 8000});
  check('AURELIA_XO moves the corner', report.xo === 8000 && made.filter(n => n.kind === 'filter').every(f => f.frequency.value === 8000));
}

// 5. the engine exposes what it built, so a render can be checked after the fact
check('the engine exposes chainReport', /get chainReport\(\)/.test(src) && /chainReport = report/.test(src));

console.log(fail ? `FAILED ${fail}` : 'master chain is the split, both branches wired');
process.exit(fail ? 1 : 0);
