// Beam the bundled scores by their own meter.
//
// The hand-written MusicXML carries no <beam> elements, so Verovio draws every eighth and sixteenth
// with a flag and the engraving shows no beam at all. This writes the beams the notation asks for:
// groups of three eighths in a compound meter, one quarter-note beat in a simple one, a second beam
// level per eighth for sixteenths, a third per sixteenth for 32nds, with runs broken by rests, gaps
// and beat boundaries. It only ever adds <beam> elements; pitches, durations and everything else are
// left byte-for-byte alone, and the audio must not move (docs/CANARIES.md carries the prediction).
//
//   node tools/beam.mjs            report what would change
//   node tools/beam.mjs --write    rewrite the score files
import fs from 'node:fs';

const LEVEL = {eighth: 1, '16th': 2, '32nd': 3, '64th': 4};
const FILES = ['scores/lacrimosa.musicxml', 'scores/ode-to-joy.musicxml', 'scores/prelude-c.musicxml', 'scores/swan-lake.musicxml'];

function beamMeasure(events, ctx) {
  const div = ctx.divisions, eighth = div / 2;
  const compound = ctx.beatType === 8 && ctx.beats % 3 === 0;
  const beat = (compound ? 3 : 1) * div * 4 / ctx.beatType;
  const grid = {1: beat, 2: eighth, 3: eighth / 2};
  const real = events.filter(e => !e.chord);
  for (const e of real) e.beams = {};
  for (const lvl of [1, 2, 3]) {
    const eligible = e => !e.rest && (LEVEL[e.type] || 0) >= lvl;
    let run = [], prevEnd = null, prevGroup = null;
    const flush = () => {
      if (run.length >= 2) run.forEach((e, k) => { e.beams[lvl] = k === 0 ? 'begin' : k === run.length - 1 ? 'end' : 'continue'; });
      run = [];
    };
    for (const e of real) {
      const group = Math.floor(e.pos / grid[lvl] + 1e-9);
      const contiguous = prevEnd !== null && Math.abs(e.pos - prevEnd) < 1e-9;
      if (!eligible(e) || !contiguous || group !== prevGroup) { flush(); prevGroup = null; }
      if (eligible(e)) { run.push(e); prevEnd = e.pos + e.dur; prevGroup = group; }
      else { prevEnd = e.pos + e.dur; prevGroup = null; }
    }
    flush();
  }
  // a chord member is beamed exactly like the note it sounds with
  for (let k = 0; k < events.length; k++) {
    const e = events[k];
    if (!e.chord) continue;
    let j = k - 1; while (j >= 0 && events[j].chord) j--;
    e.beams = j >= 0 ? { ...(events[j].beams || {}) } : {};
  }
  return events;
}

function beamText(beams) {
  return [1, 2, 3].filter(l => beams[l]).map(l => `<beam number="${l}">${beams[l]}</beam>`).join('');
}

function processScore(text) {
  let divisions = 1, beats = 4, beatType = 4, added = 0, notes = 0;
  const out = text.replace(/<measure\b[^>]*>[\s\S]*?<\/measure>/g, (measure) => {
    if (/<backup|<forward/.test(measure)) throw new Error('backup/forward is not handled by this tool');
    const tokens = [...measure.matchAll(/<attributes>[\s\S]*?<\/attributes>|<note\b[\s\S]*?<\/note>/g)];
    const events = [];
    let pos = 0, lastEvent = null;
    for (const t of tokens) {
      const tok = t[0];
      if (tok.startsWith('<attributes>')) {
        const d = tok.match(/<divisions>(\d+)<\/divisions>/); if (d) divisions = +d[1];
        const b = tok.match(/<beats>(\d+)<\/beats>/); if (b) beats = +b[1];
        const bt = tok.match(/<beat-type>(\d+)<\/beat-type>/); if (bt) beatType = +bt[1];
        continue;
      }
      const durM = tok.match(/<duration>(\d+)<\/duration>/), typeM = tok.match(/<type>([a-z0-9]+)<\/type>/);
      const tokClean = tok.replace(/<beam[^>]*>[a-z]*<\/beam>/g, '');
      const e = {tok: tokClean, raw: tok, index: t.index, dur: durM ? +durM[1] : 0, type: typeM ? typeM[1] : null,
                 rest: /<rest\b/.test(tok), chord: /<chord\b/.test(tok), pos};
      if (e.chord && lastEvent) e.pos = lastEvent.pos;
      if (!e.chord) pos += e.dur;
      lastEvent = e;
      events.push(e);
    }
    beamMeasure(events, {divisions, beats, beatType});
    let outMeasure = measure, shift = 0;
    for (const e of events) {
      notes++;
      const add = beamText(e.beams || {});
      if (!add) continue;
      added += (add.match(/<beam /g) || []).length;
      // any beams already in the note are replaced, so a second run of this tool is a no-op
      let at = e.tok.search(/<notations\b|<lyric\b|<\/note>/);
      if (at < 0) at = e.tok.length;
      const newTok = e.tok.slice(0, at) + add + e.tok.slice(at);
      const start = e.index + shift;
      outMeasure = outMeasure.slice(0, start) + newTok + outMeasure.slice(start + e.raw.length);
      shift += newTok.length - e.raw.length;
    }
    return outMeasure;
  });
  return {text: out, added, notes};
}

const write = process.argv.includes('--write');
for (const f of FILES) {
  const src = fs.readFileSync(f, 'utf8');
  const {text, added, notes} = processScore(src);
  const changed = text !== src;
  if (write && changed) fs.writeFileSync(f, text);
  console.log(`${f.padEnd(30)} notes ${String(notes).padStart(4)}  beam elements written ${String(added).padStart(4)}  ${changed ? 'changed' : 'unchanged'}${write ? '' : ' (dry run)'}`);
}
