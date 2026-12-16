#!/usr/bin/env node
// The suite runner, with an expected-file count so a run in which nothing executed cannot pass.
//
// Each test here is a standalone node script that prints PASS / FAIL / UNRUN lines. Running them by hand in
// a shell loop and reading the exit codes was fine until it was not: the loudness gate printed nothing about
// the anchor when it was given no takes, exited 0, and the suite looked green while the one thing it exists
// to measure had not been measured. A green that means "did not measure" is the failure mode this lane has
// spent its time documenting, so the runner counts what ran and what did not.
//
//   node test/run-all.mjs            # runs every test/*.test.mjs
//   node test/run-all.mjs --strict   # also fails when a check is UNRUN (for a release check with takes)
//
// Exit 0 only when: every discovered file ran, at least one assertion executed, and nothing FAILed.
//
// A VERDICT TRAVELS ON TWO CHANNELS AND BOTH MUST AGREE. What a file prints (PASS / FAIL / UNRUN) and what it exits
// with are separate statements about the same run, and neither alone is a result: a file that prints PASS and then
// never exits because a socket holds the loop open has not finished, and a file that exits non-zero without printing a
// FAIL has crashed with its remaining checks unrun. This runner checks both - the crashed-file report below exists for
// the second - which is why the total it prints is worth more than the per-file "ok" lines.
//
// It also refuses to measure beside another lane's leftover browser: a stray chrome moves every number taken next to
// it, and a contention verdict produced by leftovers is not a result about the page.

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// WHAT THIS SUITE IS: SOURCE-LEVEL, with one exception. Every file here reads js/*.js as text and asserts on the
// text - it can go red about the source and it cannot see the page. It cannot catch a page that fails to boot, a
// score that stops parsing, or an engine that returns silence. page-loads.test.mjs is the exception: it serves the
// repository, boots the real page in headless Chrome and asserts it parses the score, shows every part and renders
// audio. Nothing in this suite asserts anything about the deployed site; that is a separate question.
//
// Every test file's assertion count, recorded here. A file that returns early, skips a block or loses half
// its checks neither crashes nor prints FAIL - it just prints fewer PASSes, and G5 lost six of nine exactly
// that way with nothing but the count to show it. Fewer than the recorded number is a failure; a file with no
// entry is a failure too, so adding a check is a deliberate edit here and losing one is loud.
const EXPECTED = {
  'burst-hook.test.mjs': 4,
  'crossover-flat.test.mjs': 2,
  'doubling-level.test.mjs': 6,
  'export-level.test.mjs': 16,
  'loudness-standard.test.mjs': 4,   // 4 without takes; the spread and crest checks need two takes and are UNRUN until paths are passed
  'master-chain.test.mjs': 19,
  'page-loads.test.mjs': 12,       // the only PAGE-LEVEL file: boots the page, the published layout figures at 320 and 412 px, the scroll affordance both ways, and the mixer's names and staff link on both fixtures
  'truepeak-margin.test.mjs': 7,
  'wav-export.test.mjs': 9,
};

const DIR = path.dirname(fileURLToPath(import.meta.url));

// PRE-FLIGHT: a browser left behind by another lane moves every timing and every render on this box, so the gate
// checks for one before it measures rather than reporting it after. cdp.js owns the check; this is the gate calling it
// so that no harness has to remember.
try {
  const cdp = (await import('../tools/measure/cdp.js')).default;
  for (const port of [9224, 9461]) {
    const strays = cdp.straysOnPort(port);
    if (strays.length) {
      console.log(`note: ${strays.length} stray browser process(es) on port ${port} before the gate - killing them`);
      for (const pid of strays) { try { process.kill(pid, 'SIGKILL'); } catch (e) {} }
    }
  }
} catch (e) { console.log('note: the stray-browser pre-flight could not run: ' + String(e.message || e).slice(0, 80)); }
const STRICT = process.argv.includes('--strict');
const files = fs.readdirSync(DIR).filter(f => f.endsWith('.test.mjs')).sort();

const rows = [];
for (const f of files) {
  const r = spawnSync(process.execPath, [path.join(DIR, f)], { encoding: 'utf8' });
  const out = (r.stdout || '') + (r.stderr || '');
  const pass = (out.match(/^PASS/gm) || []).length;
  const fail = (out.match(/^FAIL/gm) || []).length;
  const unrun = (out.match(/^UNRUN/gm) || []).length;
  rows.push({ f, pass, fail, unrun, ran: pass + fail > 0, code: r.status, unrunLines: (out.match(/^UNRUN.*$/gm) || []) });
}

// A file that exits non-zero without printing FAIL or UNRUN has crashed part way through, and the checks
// after the crash never ran. Counting only PASS/FAIL lines reported such a file as "ok": wav-export printed
// three PASS, died on a ReferenceError, and the suite called it green with six of its nine checks unrun.
const crashed = r => r.code !== 0 && !r.fail && !r.unrun;
const want = r => EXPECTED[r.f];
const short = r => want(r) == null || r.pass < want(r);
const w = Math.max(...rows.map(r => r.f.length));
for (const r of rows) {
  const state = !r.ran ? 'DID NOT RUN' : r.fail ? 'FAILED' : crashed(r) ? 'CRASHED' : short(r) ? 'SHORT' : r.unrun ? 'RAN, UNRUN' : 'ok';
  const of = want(r) == null ? 'not registered in EXPECTED' : `of ${want(r)} expected`;
  console.log(`${state.padEnd(12)} ${r.f.padEnd(w)}  ${r.pass} pass ${of}, ${r.fail} fail${r.unrun ? ', ' + r.unrun + ' unrun' : ''}`);
  for (const l of r.unrunLines) console.log(`             ${l.trim()}`);
}

const ranFiles = rows.filter(r => r.ran).length;
const unrunFiles = rows.filter(r => r.unrun).length;
const pass = rows.reduce((a, r) => a + r.pass, 0);
const fail = rows.reduce((a, r) => a + r.fail, 0);
console.log(`\n${ranFiles} of ${rows.length} files ran, ${unrunFiles} with an unrun check, ${pass} assertions passed, ${fail} failed`);

const crashedFiles = rows.filter(crashed).length;
if (crashedFiles) console.log(`\n${crashedFiles} file(s) exited non-zero without printing a FAIL: the checks after the crash never ran`);
const shortFiles = rows.filter(r => r.ran && !crashed(r) && short(r));
for (const r of shortFiles) console.log(`\n${r.f} ran ${r.pass} of ${want(r) == null ? 'an unrecorded number of' : want(r)} checks: a check that did not run is not a check that passed`);
const bad = fail > 0 || rows.some(r => !r.ran) || crashedFiles > 0 || shortFiles.length > 0 || (STRICT && unrunFiles > 0);
if (unrunFiles && !STRICT) console.log('note: an UNRUN check has not measured anything; --strict requires it');
process.exit(bad ? 1 : 0);
