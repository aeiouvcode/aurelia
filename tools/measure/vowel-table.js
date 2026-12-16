const cdp = require('/home/sandbox/aurelia/tools/measure/cdp.js');
const { spawn } = require('child_process');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = 9641;
(async () => {
  const chrome = spawn('google-chrome', ['--headless=new','--no-sandbox','--disable-gpu','--remote-debugging-port='+PORT,
    '--user-data-dir='+cdp.profileDir('vw'),'--autoplay-policy=no-user-gesture-required','--hide-scrollbars','about:blank'], {stdio:'ignore'});
  process.on('exit', () => { try { chrome.kill('SIGKILL'); } catch(e){} });
  await sleep(6000);
  const page = await cdp.connect({ port: PORT, callTimeoutMs: 600000 });
  await page.open('http://127.0.0.1:8000/?score=lacrimosa&v=' + Date.now(), 15000);
  let n=0; for (let k=0;k<120&&!n;k++){ n = await page.ev('(window.Aurelia && Aurelia.events.length)||0'); if(!n) await sleep(250); }
  const r = await page.ev(`(() => {
    const VOK = {a:1,e:1,i:1,o:1,u:1};
    const map = {y:'i','ä':'e','ö':'e','ü':'u','é':'e','è':'e','à':'a','í':'i','ó':'o','ú':'u'};
    const seqOf = (syl, prev) => {
      if (!syl) return [prev || 'a'];
      let t = syl.toLowerCase().replace(/[^a-zäöüéèàíóú]/g, '').replace(/^qu/, 'q').replace(/ae/g, 'e');
      const seq = [...t].filter(c => /[aeiouyäöüéèàíóú]/.test(c)).map(c => map[c] || c);
      return seq.length ? seq.slice(0, 2) : [prev || 'a'];
    };
    const ev = Aurelia.events;
    const out = { total: ev.length, badVowel: 0, badFrom: 0, badSeq: 0, choir: 0, noSyl: 0, hist: {}, examples: [] };
    for (const e of ev) {
      const v = e.vowel || 'a';
      out.hist[v] = (out.hist[v] || 0) + 1;
      if (!VOK[v]) { out.badVowel++; if (out.examples.length < 5) out.examples.push({ idx: ev.indexOf(e), vowel: v, syl: e.syl }); }
      if (e.fromVowel && !VOK[e.fromVowel]) out.badFrom++;
      const s = seqOf(e.syl, v);
      if (s.some(x => !VOK[x])) { out.badSeq++; if (out.examples.length < 5) out.examples.push({ idx: ev.indexOf(e), seq: s, syl: e.syl, vowel: v }); }
      if (e.part && e.part.choir) out.choir++;
      if (!e.syl) out.noSyl++;
    }
    return JSON.stringify(out);
  })()`);
  const o = JSON.parse(r);
  console.log('events ' + o.total + '  choir ' + o.choir + '  no syllable ' + o.noSyl);
  console.log('vowel values outside the table: ' + o.badVowel + '   fromVowel outside: ' + o.badFrom + '   sequences reaching a missing entry: ' + o.badSeq);
  console.log('vowel histogram: ' + JSON.stringify(o.hist));
  if (o.examples.length) console.log('examples: ' + JSON.stringify(o.examples));
  await page.close(); process.exit(0);
})();
