// Derive index.html's cache-busting query strings from the files they name.
//
// A hand-typed ?v= next to a file that changes drifts exactly like an anchor does: right once, then
// silently describing something else. On 2026-12-13 index.html still asked for engine.js?v=9 after
// five changes to engine.js, because a `git checkout` restored the old value.
//
//   node tools/stamp.js          rewrite the ?v= of every js/ and css/ asset from its sha256
//   node tools/stamp.js --check  exit 1 if any ?v= disagrees with its file (for CI or a pre-commit)
const fs = require('fs');
const crypto = require('crypto');
const path = require('path');

const root = path.join(__dirname, '..');
const idx = path.join(root, 'index.html');
let html = fs.readFileSync(idx, 'utf8');
const check = process.argv.includes('--check');
let bad = 0;

html = html.replace(/(href|src)="((?:js|css)\/[^"?]+)(\?v=([^"]*))?"/g, (m, attr, file, q, have) => {
  const p = path.join(root, file);
  if (!fs.existsSync(p)) return m;
  const v = crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex').slice(0, 10);
  if (have !== v) { bad++; process.stdout.write(`${check ? 'STALE' : 'stamp'} ${file}: ${have || '(none)'} -> ${v}\n`); }
  return `${attr}="${file}?v=${v}"`;
});

if (check) {
  if (bad) { process.stderr.write(`\n${bad} asset(s) disagree with index.html; run node tools/stamp.js\n`); process.exit(1); }
  process.stdout.write('all assets stamped\n');
} else {
  fs.writeFileSync(idx, html);
  process.stdout.write(bad ? `rewrote ${bad}\n` : 'already current\n');
}
