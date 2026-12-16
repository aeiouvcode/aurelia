// Build step: measure each score's raw peak and write js/anchors.js with the anchor that lands it at
// the target.
//
// Why this exists. The anchor is the trim that sets the level of a raw render. It was a hand-written
// table, and it drifted 9 dB from the audio it describes when the sampler's level map was corrected:
// measured, the Lacrimosa's raw render peaked at +5.31 dBFS or higher while the anchor claimed -3.789
// dB, so every path that renders audio directly clipped by about 3 dB, and one clipped file was sent
// out as a master (docs/EVIDENCE.md). A number that was right once and then drifts while everyone
// trusts it is the failure this lane keeps repeating; the fix is the same shape as the sample level
// tables - measure from the artefact, hash-guard it against the source, and let the engine refuse a
// stale one.
//
// The target is -1 dBFS, not 0: a raw render that just clears full scale is one arranger's decision
// away from clipping again, and -1 leaves the export loop room without touching the crest factor.
//
// Run:  node tools/measure/gen-anchors.js             (all scores)
//       node tools/measure/gen-anchors.js lacrimosa   (named scores)
// Needs the static server on :8000 and headless chrome on :9224.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const cdp = require('./cdp');

const REPO = path.resolve(__dirname, '../..');
const TARGET_DB = -1;
const CHUNK = 25;
const SCORES = {
  lacrimosa: 'scores/lacrimosa.musicxml',
  'swan-lake': 'scores/swan-lake.musicxml',
  ode: 'scores/ode-to-joy.musicxml',
  prelude: 'scores/prelude-c.musicxml'
};
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  let refused = false;
  const want = process.argv.slice(2).filter(a => !a.startsWith('--'));
  const ids = want.length ? want : Object.keys(SCORES);
  const unknown = ids.filter(i => !SCORES[i]);
  if (unknown.length) throw new Error('unknown score(s): ' + unknown.join(', '));

  const outFile = path.join(REPO, 'js/anchors.js');
  const existing = {};
  if (fs.existsSync(outFile)) {
    const m = fs.readFileSync(outFile, 'utf8').match(/AURELIA_ANCHORS\s*=\s*(\{[\s\S]*?\});/);
    if (m) Object.assign(existing, JSON.parse(m[1]));
  }

  const chrome = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu',
    '--remote-debugging-port=9224', '--user-data-dir=/tmp/pc-anchors',
    '--autoplay-policy=no-user-gesture-required', 'about:blank'], { stdio: 'ignore' });
  const kill = () => { try { chrome.kill('SIGKILL'); } catch (e) {} };
  process.on('exit', kill);
  process.on('SIGTERM', () => { kill(); process.exit(1); });
  await sleep(6000);

  const page = await cdp.connect({ port: 9224, callTimeoutMs: 30000 });
  try {
    for (const id of ids) {
      await page.open(`http://127.0.0.1:8000/?score=${id}&v=${Date.now()}`, 11000);
      await page.ev(`(async()=>{ for(const s of Engine.SAMPLE_SETS) await Engine.loadSet(s); return 'loaded'; })()`);
      // measure with the anchor forced to 0, so the peak is the raw render's own
      await page.ev(`(()=>{ window.AURELIA_ANCHORS=Object.assign({},window.AURELIA_ANCHORS,{${JSON.stringify(id)}:{anchorDb:0}}); Engine.setAnchor(${JSON.stringify(id)}); return 'anchor set'; })()`);
      await page.ev(`(()=>{
        window.__pk=[]; window.__done=false; window.__err=null;
        (async()=>{
          try{
            const E=Aurelia.events; const seen=new Set(), parts=[];
            for(const e of E){ if(e.part && !seen.has(e.part.n)){ seen.add(e.part.n); parts.push(e.part); } }
            const end=Math.max(...E.map(e=>e.t+e.dur));
            for(let t0=0;t0<end;t0+=${CHUNK}){
              const E2=E.filter(e=>e.t>=t0 && e.t<t0+${CHUNK}).map(e=>Object.assign({},e,{t:e.t-t0}));
              const b=await Engine.render(E2,parts,${CHUNK}+3,22050);
              const d=b.getChannelData(0); let p=0; for(let i=0;i<d.length;i++){const a=Math.abs(d[i]); if(a>p)p=a;}
              window.__pk.push(p);
            }
            window.__done=true;
          }catch(e){ window.__err=String(e); window.__done=true; }
        })();
        return 'fired';
      })()`);
      let st = null;
      for (let i = 0; i < 20; i++) {
        await sleep(6000);
        st = JSON.parse(await page.ev("JSON.stringify({done:window.__done,err:window.__err,n:window.__pk.length,max:window.__pk.length?Math.max(...window.__pk):0})"));
        if (st.done) break;
      }
      if (!st || !st.done) { process.stderr.write(`${id}: render did not finish, not written\n`); continue; }
      if (st.err) { process.stderr.write(`${id}: ${st.err}\n`); continue; }
      const peakDb = 20 * Math.log10(st.max);
      // A GENERATOR THAT CANNOT PRODUCE A CORRECT NUMBER MUST REFUSE, NOT PRODUCE ONE. It measured chunks with
      // safetyTrim live and wrote anchorDb 0 for every score - a distribution with zero variance is a measurement of
      // the instrument, not of the audio. If the measured peak lands on the target, the trim was in the path.
      if (Math.abs(peakDb - TARGET_DB) < 0.001) {
        process.stderr.write(`${id}: REFUSING - the measured peak is exactly the target (${peakDb.toFixed(3)} dBFS), which means the measurement passed through safetyTrim rather than the raw render. The anchor this would write is 0 dB and wrong.\n`);
        process.exitCode = 1;
        refused = true;
        continue;
      }
      const anchorDb = +(TARGET_DB - peakDb).toFixed(3);
      const sha = crypto.createHash('sha256').update(fs.readFileSync(path.join(REPO, SCORES[id]))).digest('hex');
      existing[id] = { anchorDb, peakDb: +peakDb.toFixed(2), targetDb: TARGET_DB, chunks: st.n, scoreSha256: sha, generator: 'tools/measure/gen-anchors.js' };
      process.stderr.write(`${id}: raw peak ${peakDb.toFixed(2)} dBFS over ${st.n} chunks -> anchor ${anchorDb} dB\n`);
    }
  } finally {
    page.close(); kill();
  }

  const body = '// GENERATED by tools/measure/gen-anchors.js - do not edit by hand.\n'
    + '// The anchor that lands each score\'s raw render at the target peak, measured from the audio and\n'
    + '// hash-guarded against the score file so a stale anchor is visible rather than trusted.\n'
    + 'window.AURELIA_ANCHORS = ' + JSON.stringify(existing, null, 1) + ';\n';
  // A REFUSAL MUST NOT WRITE. The first version refused the number and then rewrote the file anyway, which stripped the
  // hand-staged header from js/anchors.js and left the same anchor behind with no record of why it is that number.
  if (refused) { process.stderr.write('one or more scores refused: js/anchors.js NOT written\n'); return; }
  fs.writeFileSync(outFile, body);
  console.log(JSON.stringify(existing, null, 1));
  process.exit(0);
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
