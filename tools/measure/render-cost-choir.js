const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const list=await (await fetch('http://127.0.0.1:9224/json/list')).json();
  const t=list.find(x=>x.type==='page')||list[0];
  const ws=new WebSocket(t.webSocketDebuggerUrl); let id=0; const p=new Map();
  ws.addEventListener('message',e=>{const m=JSON.parse(e.data); if(m.id&&p.has(m.id)){const{res,rej}=p.get(m.id);p.delete(m.id);m.error?rej(new Error(JSON.stringify(m.error))):res(m.result);}});
  const send=(m,params={})=>new Promise((res,rej)=>{const i=++id;p.set(i,{res,rej});ws.send(JSON.stringify({id:i,method:m,params}));});
  await new Promise(r=>ws.addEventListener('open',r));
  const ev=async expr=>{const r=await send('Runtime.evaluate',{expression:expr,returnByValue:true,awaitPromise:true}); if(r.exceptionDetails) return 'EXC '+JSON.stringify(r.exceptionDetails).slice(0,300); return r.result.value;};
  await send('Page.enable');
  await send('Page.navigate',{url:'http://127.0.0.1:8000/?score=lacrimosa'}); await sleep(6000);
  await ev(`window.__orig=Engine.render.bind(Engine);
    Engine.render=(e,p,...a)=>{ if(!window.__ev){window.__ev=e; window.__parts=p;} return Promise.resolve({numberOfChannels:2,length:1,sampleRate:44100,getChannelData:()=>new Float32Array(1)}); }; 'stub'`);
  await ev(`document.getElementById('wav').click(); 'c'`); await sleep(1500);
  await ev(`Engine.render=window.__orig; 'ok'`);

  const prof=await ev(`(()=>{
    const ev0=window.__ev;
    const by={}; for(const e of ev0){ const k=(e.part&&e.part.n)||e.staff||'?'; by[k]=by[k]||{n:0,ns:0,choir:!!(e.part&&e.part.choir)}; by[k].n++; by[k].ns+=e.dur; }
    const DUR=6, t0=168.5;
    const win=ev0.filter(e=>e.t>=t0&&e.t<t0+DUR);
    const wby={}; for(const e of win){ const k=(e.part&&e.part.n)||e.staff||'?'; wby[k]=(wby[k]||0)+1; }
    return JSON.stringify({parts:(window.__parts||[]).map(p=>({n:p.n,choir:!!p.choir})),pieceByPart:by,windowByPart:wby,
      windowChoir:win.filter(e=>e.part&&e.part.choir).length,windowOther:win.filter(e=>!(e.part&&e.part.choir)).length});
  })()`);
  console.log('parts', prof);

  const renders=await ev(`(async()=>{
    const DUR=6, t0=168.5;
    const win=window.__ev.filter(e=>e.t>=t0&&e.t<t0+DUR).map(e=>Object.assign({},e,{t:+(e.t-t0).toFixed(6)}));
    const choir=win.filter(e=>e.part&&e.part.choir);
    const other=win.filter(e=>!(e.part&&e.part.choir));
    const res=[];
    const run=async(name,list)=>{
      delete window.AURELIA_DRY;
      const t=performance.now();
      await Engine.render(list.map(e=>Object.assign({},e)), window.__parts, DUR, 44100);
      res.push({name,events:list.length,noteSeconds:+list.reduce((a,e)=>a+e.dur,0).toFixed(1),ms:Math.round(performance.now()-t)});
    };
    await run('choirOnly',choir);
    await run('otherOnly',other);
    await run('both',win);
    return JSON.stringify(res);
  })()`);
  console.log('renders', renders);
  ws.close(); process.exit(0);
})().catch(e=>{console.log('ERR',e.message);process.exit(1);});
