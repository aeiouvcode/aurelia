// Shared CDP harness with the guards a long render needs.
//
// A render that blocks the page blocks the whole box: a killed harness leaves headless chrome
// running with a live render in it, and a starved machine moves measurements in every lane that is
// measuring at the same time, including lanes this one cannot see. So this module:
//   - times every page call out instead of hanging on an unresponsive page
//   - kills the browsers it started on SIGTERM, SIGINT and SIGHUP, not only on a clean exit
//   - prints a stray-process check on the way out, so a leak is visible rather than inherited
//   - hands out a fresh profile directory and removes it, because chrome leaves 70-170 MB of profile behind per run
//     and a shared box is not a place to leave fifteen of them (a fleet lane found 3 GB of its own leftovers and two
//     of its gate steps exiting as CONTENDED because of them)
//
// Usage:
//   const cdp = require('./cdp');
//   const page = await cdp.connect({ port: 9224 });
//   await page.ev('1+1');
//   await page.close();           // or let the guards do it
//
// Rendering: never await a render longer than a few seconds inside a page call. Fire it, store the
// promise on window, and poll from later calls - a blocked page cannot answer CDP at all.

const { execSync, spawn } = require('child_process');
const fs = require('node:fs');
const os = require('node:os');

const DEBUG_PORT = process.env.AURELIA_CDP_PORT || 9224;
// THE STRAY CHECK MUST WATCH THE PORT THIS RUN CHOSE, NOT A HARDCODED ONE. A check that kills whatever it finds on a
// fixed port can kill a neighbour's browser, and from inside the run you cannot tell whose it was. activePort is set by
// connect() from the port the caller asked for, and the guards below do nothing until it is set: a process that never
// connected has no browser of its own to clean up.
// One healthy headless chrome is about ten processes - the browser plus its renderers, gpu and
// zygotes - so counting everything that mentions the port reports a leak on every clean run. Count
// only the BROWSER process: the children all carry --type=, the parent does not.
let activePort = null;
const strayPids = (port = activePort) => {
  if (port == null) return [];
  try {
    const out = execSync(`pgrep -af "remote-debugging-port=${port}" || true`).toString().trim();
    if (!out) return [];
    // A ZOMBIE IS NOT A LIVE BROWSER. A caller that kills its own chrome from an exit handler leaves it as an
    // unreaped child until node itself exits, and /proc still lists it: pgrep reports a leak for a browser that is
    // already dead and cannot be reaped from inside the exit path that is waiting on it. Read the state field and
    // drop the Z rows, so what is counted is a browser that could still be holding a render.
    const pids = out.split('\n').filter(l => l && !l.includes('--type=')).map(l => Number(l.split(' ')[0]));
    const alive = pid => { try { const st = fs.readFileSync(`/proc/${pid}/stat`, 'utf8'); return st.slice(st.lastIndexOf(')') + 2)[0] !== 'Z'; } catch (e) { return false; } };
    return pids.filter(alive);
  } catch (e) { return []; }
};

// A chrome profile is written for every launch and never reused here, so it is a scratch directory: fresh on the way
// in, removed on the way out, on every path including a failure. Two functions rather than one because a harness that
// crashes between them still has the removal in a finally block, and a profile left behind is disk a shared box needs.
const profiles = [];
function profileDir(tag = 'run') {
  const d = `${os.tmpdir()}/aurelia-chrome-${tag}-${process.pid}`;
  try { fs.rmSync(d, { recursive: true, force: true }); } catch (e) {}
  profiles.push(d);
  return d;
}
function removeProfiles() {
  for (const d of profiles.splice(0)) { try { fs.rmSync(d, { recursive: true, force: true }); } catch (e) {} }
}
// A stray check that can be run BEFORE measuring, not only reported after: leftovers from another lane's run move
// every number taken beside them.
function straysOnPort(port) {
  try {
    const out = execSync(`pgrep -af "remote-debugging-port=${port}" || true`).toString().trim();
    if (!out) return [];
    // A ZOMBIE IS NOT A LIVE BROWSER. A caller that kills its own chrome from an exit handler leaves it as an
    // unreaped child until node itself exits, and /proc still lists it: pgrep reports a leak for a browser that is
    // already dead and cannot be reaped from inside the exit path that is waiting on it. Read the state field and
    // drop the Z rows, so what is counted is a browser that could still be holding a render.
    const pids = out.split('\n').filter(l => l && !l.includes('--type=')).map(l => Number(l.split(' ')[0]));
    const alive = pid => { try { const st = fs.readFileSync(`/proc/${pid}/stat`, 'utf8'); return st.slice(st.lastIndexOf(')') + 2)[0] !== 'Z'; } catch (e) { return false; } };
    return pids.filter(alive);
  } catch (e) { return []; }
}

const started = [];
let installed = false;
function installGuards() {
  if (installed) return; installed = true;
  // hoisted: both the signal path and the exit path need the same grace before they call a survivor a leak
  function settle() {
    const sleepSync = ms => { const sab = new Int32Array(new SharedArrayBuffer(4)); Atomics.wait(sab, 0, 0, ms); };
    let strays = strayPids();
    for (let i = 0; i < 20 && strays.length; i++) { sleepSync(100); strays = strayPids(); }
    return strays;
  }
  const bail = sig => {
    const strays = strayPids();
    if (strays.length) {
      process.stderr.write(`[cdp] ${sig}: killing ${strays.length} stray chrome process(es) on port ${activePort}\n`);
      for (const pid of strays) { try { process.kill(pid, 'SIGKILL'); } catch (e) {} }
    }
    const left = settle();
    process.stderr.write(`[cdp] ${sig}: stray-process check after cleanup: ${left.length} remaining\n`);
    process.exit(1);
  };
  for (const sig of ['SIGTERM', 'SIGINT', 'SIGHUP']) process.on(sig, () => { removeProfiles(); bail(sig); });
  // A KILL IS NOT A DEATH. A caller that starts its own chrome usually kills it from its own exit handler, and
  // SIGKILL still takes tens to hundreds of milliseconds to reap. This handler runs after that one and, reading the
  // process table in the gap, called every clean run a leak: three runs in a row exited 2 while leaving nothing
  // behind. So give a straggler time to go before calling it a straggler. A real leak does not reap itself, and a
  // previous run's browser was already old when this run started, so the wait costs a clean run 2 s at most and
  // changes nothing about what a leak means.
  process.on('exit', () => {
    const strays = settle();
    if (strays.length) {
      // AN EXIT CODE THAT MEANS TWO THINGS IS AN INSTRUMENT REPORTING ON ITSELF. A leaked browser from an earlier run
      // is an environment failure, not a failed assertion: a reader who sees 1 has to open the log to find out which,
      // and the one thing they must never have to do is read a red suite's log to learn it was green. Exit 2, and say
      // so on the last line (gate.js does that part).
      process.exitCode = 2;
      process.stderr.write(`[cdp] exit: ${strays.length} chrome process(es) still on port ${activePort} - a previous run leaked them (environment failure, exit 2)\n`);
    }
    removeProfiles();
  });
}

async function connect({ port, callTimeoutMs = 25000 } = {}) {
  // No default port: a caller that does not say which port it is on cannot be told apart from one on 9224, and the
  // stray check exists to tell them apart. Every caller in tools/measure passes one.
  if (!port) throw new Error('cdp.connect needs a port: the stray check watches the port this run chose, and a default would make it watch a neighbour\'s');
  activePort = port;
  installGuards();
  const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const tab = list.find(x => x.type === 'page') || list[0];
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  let id = 0; const pending = new Map(); const events = [];
  ws.addEventListener('message', e => {
    const m = JSON.parse(e.data);
    if (m.method) events.push(m);
    if (m.id && pending.has(m.id)) {
      const { res, rej, timer } = pending.get(m.id); pending.delete(m.id);
      clearTimeout(timer);
      m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result);
    }
  });
  await new Promise(r => ws.addEventListener('open', r));
  const send = (method, params = {}) => new Promise((res, rej) => {
    const i = ++id;
    const timer = setTimeout(() => { pending.delete(i); rej(new Error(`cdp ${method} timed out after ${callTimeoutMs} ms - the page is not answering, which means a render is blocking it`)); }, callTimeoutMs);
    pending.set(i, { res, rej, timer });
    ws.send(JSON.stringify({ id: i, method, params }));
  });
  const ev = async (expression, { timeoutMs } = {}) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, ...(timeoutMs ? {} : {}) });
    if (r.exceptionDetails) throw new Error('page: ' + JSON.stringify(r.exceptionDetails).slice(0, 500));
    return r.result.value;
  };
  // A rect measured in a wider layout viewport is a rect for a page nobody saw. An untagged page lays out at Chrome's
  // 980 px fallback: a fleet census measured a 412 px override landing at innerWidth 981, clientWidth 980,
  // visualViewport.width 980 and visualViewport.scale 0.420 - every number agreeing with the others and every one of
  // them wrong, so "innerWidth === clientWidth" passes there. Two things actually hold: the visual viewport is at
  // scale 1 (an untagged page is scaled down to fit), and innerWidth is the width the run requested. This page carries
  // width=device-width, initial-scale=1 and measures 320/320/320 and 412/412/412, scale 1, mobile true and false.
  let requestedW = 0;
  async function assertViewport() {
    const v = JSON.parse(await ev('JSON.stringify({i: window.innerWidth, c: document.documentElement.clientWidth, vw: window.visualViewport ? window.visualViewport.width : null, sc: window.visualViewport ? window.visualViewport.scale : null, meta: !!document.querySelector(\'meta[name=viewport]\')})'));
    const bad = [];
    if (v.sc != null && Math.abs(v.sc - 1) > 0.001) bad.push(`visualViewport.scale ${v.sc}`);
    // Compare the visual viewport to clientWidth, not to innerWidth: innerWidth includes the classic scrollbar, so a
    // page with a 15 px scrollbar legitimately reads innerWidth 780 against visualViewport.width 765, and comparing
    // those two would fail every run with a scrollbar instead of the case this guard exists for.
    if (v.vw != null && Math.abs(v.vw - v.c) > 1) bad.push(`visualViewport.width ${v.vw} vs clientWidth ${v.c}`);
    if (requestedW && Math.abs(v.i - requestedW) > 1) bad.push(`innerWidth ${v.i} vs the requested ${requestedW}`);
    if (bad.length) throw new Error(`layout viewport is not the one requested (${bad.join('; ')}; viewport meta ${v.meta ? 'present' : 'ABSENT'}): every rect in this run is for a page nobody saw`);
  }
  return {
    events,
    send, ev,
    // AN OPEN IS A CONDITION, NOT A SLEEP. waitMs used to be slept in full on every open, which made a 15 s
    // open a 15 s assumption rather than a measurement: measured 2026-12-16, every gate open took exactly
    // 15013 ms because that was the number passed in. With a ready expression the call returns when the
    // page is actually up, and waitMs becomes the deadline it always was.
    async open(url, waitMs = 7000, readyExpr = null) {
      await send('Page.enable'); await send('Network.enable'); await send('Network.setCacheDisabled', { cacheDisabled: true });
      await send('Page.navigate', { url });
      if (!readyExpr) { await new Promise(r => setTimeout(r, waitMs)); await assertViewport(); return { waitedMs: waitMs, ready: null }; }
      const t0 = Date.now();
      let ok = false;
      while (Date.now() - t0 < waitMs) {
        const r = await ev('(() => { try { return !!(document.readyState === "complete" && (' + readyExpr + ')); } catch (e) { return false; } })()').catch(() => false);
        if (r) { ok = true; break; }
        await new Promise(r2 => setTimeout(r2, 100));
      }
      await assertViewport();
      return { waitedMs: Date.now() - t0, ready: ok };
    },
    // Declare the viewport instead of sending Emulation.setDeviceMetricsOverride by hand: the assertion below needs
    // the width the run asked for, and comparing the page's numbers only to each other is a check that passes on the
    // failure it exists for.
    async setViewport({ width, height = 800, deviceScaleFactor = 2, mobile = width < 700 } = {}) {
      requestedW = width;
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor, mobile });
    },
    // A PICTURE OF WHAT THE PAGE ACTUALLY DREW. Visual verification needs pixels, and a layout assertion that reads
    // getBoundingClientRect can agree with itself while the thing on screen is wrong.
    async screenshot({ format = 'png', beyondViewport = true } = {}) {
      const r = await send('Page.captureScreenshot', { format, captureBeyondViewport: beyondViewport });
      return r.data;
    },
    // A NAMED NETWORK PROFILE, so a throttled figure can never be quoted without the conditions it was measured under.
    // downloadThroughput is BYTES PER SECOND, not bits: 5 Mbps is 625,000.
    async throttle({ latency = 150, downloadThroughput = 625000, uploadThroughput = 312500 } = {}) {
      await send('Network.enable', {});
      await send('Network.emulateNetworkConditions', { offline: false, latency, downloadThroughput, uploadThroughput });
      return { latency, downloadThroughput, uploadThroughput };
    },
    close() { try { ws.close(); } catch (e) {} }
  };
}

module.exports = { connect, strayPids, straysOnPort, profileDir, removeProfiles, DEBUG_PORT };
