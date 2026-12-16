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
    const ev0=window.__ev.slice().sort((a,b)=>a.t-b.t);
    let maxT=0,maxDur=0,sumDur=0; for(const e of ev0){ if(e.t+e.dur>maxT) maxT=e.t+e.dur; if(e.dur>maxDur) maxDur=e.dur; sumDur+=e.dur; }
    const step=0.25, grid=[];
    for(let x=0;x<maxT;x+=step){ let c=0; for(const e of ev0) if(e.t<=x&&x<e.t+e.dur) c++; grid.push(c); }
    const piecePeak=Math.max(...grid);
    const DUR=6; let best=null;
    for(let t0=0;t0+DUR<=maxT;t0+=0.5){
      const w=ev0.filter(e=>e.t>=t0&&e.t<t0+DUR);
      const g0=Math.round(t0/step), g1=Math.round((t0+DUR)/step);
      let pk=0; for(let i=g0;i<g1;i++) pk=Math.max(pk,grid[i]||0);
      if(!best||pk>best.pk||(pk===best.pk&&w.length>best.n)) best={t0,pk,n:w.length};
    }
    window.__best=best;
    return JSON.stringify({events:ev0.length,pieceSeconds:+maxT.toFixed(2),pieceMaxDur:maxDur,pieceNoteSeconds:+sumDur.toFixed(1),
      meanPolyphony:+(sumDur/maxT).toFixed(2),piecePeakPolyphony:piecePeak,best});
  })()`);
  console.log('profile', prof);

  const renders=await ev(`(async()=>{
    const DUR=6, b=window.__best;
    const win=window.__ev.filter(e=>e.t>=b.t0&&e.t<b.t0+DUR).map(e=>Object.assign({},e,{t:+(e.t-b.t0).toFixed(6)}));
    let argmax=0; win.forEach((e,i)=>{ if(e.dur>win[argmax].dur) argmax=i; });
    const quarter=win.filter((e,i)=>i%4===0||i===argmax).map(e=>Object.assign({},e));
    const long7=quarter.map(e=>Object.assign({},e,{dur:e.dur*4}));
    const pin=l=>l.map(e=>Object.assign({},e));
    const res=[];
    const run=async(name,list,dry)=>{
      if(dry) window.AURELIA_DRY=1; else delete window.AURELIA_DRY;
      const md=Math.max(0,...list.map(e=>e.dur));
      const sd=list.reduce((a,e)=>a+e.dur,0);
      const t0=performance.now();
      const buf=await Engine.render(list, window.__parts, DUR, 44100);
      res.push({name,dry:!!dry,events:list.length,maxDur:md,noteSeconds:+sd.toFixed(1),ms:Math.round(performance.now()-t0)});
    };
    await run('none',[]);
    await run('quarter',pin(quarter));
    await run('tutti',pin(win));
    await run('long7',pin(long7));
    await run('none-dry',[],true);
    await run('tutti-dry',pin(win),true);
    delete window.AURELIA_DRY;
    return JSON.stringify({windowStart:b.t0,peakPolyphony:b.pk,renders:res});
  })()`);
  console.log('renders', renders);
  ws.close(); process.exit(0);
})().catch(e=>{console.log('ERR',e.message);process.exit(1);});
