// Soundtrack with sound effects for the online clips: one of the game's own themes under the whole clip, plus
// missile launches, an air-raid siren while nukes come in, the dome's interceptions, blasts (the music dips under them),
// buildings going up, emoji pops, a whoosh for every caption and a chime on the outro.
//   node fx.js <marks.json from compose> <theme.mp3> <out.wav>
const {chromium}=require('playwright'),fs=require('fs');
const M=JSON.parse(fs.readFileSync(process.argv[2],'utf8')),THEME=process.argv[3],OUT=process.argv[4];
const theme=fs.readFileSync(THEME).toString('base64'),theme2=process.argv[5]?fs.readFileSync(process.argv[5]).toString('base64'):null,SW=process.argv[6]&&M[process.argv[6]]!=null?M[process.argv[6]]:null,F=1/30,m=k=>M[k]!=null&&isFinite(M[k])?M[k]:null;
// events: [time, kind, size]
const E=[];const at=(t,k,v)=>{if(t!=null&&isFinite(t))E.push([t,k,v==null?1:v]);};
const S=M.story;
if(S==='oquad'){
  for(let j=0;j<4;j++)at(.02+j*.07,'launch',.7);at(.12,'pop');at(.35,'sirenOn');at(m('stop4')||m('stop1'),'sirenOff');
  for(const k of['stop1','stop2','stop3','stop4'])at(m(k),'zap');at(m('stop4')!=null?m('stop4')+20*F:null,'pop');
  at(m('back')+50*F,'launch',1);at(m('nk')-1.1,'riser',1.1);at(m('nk'),'boom',1);at(m('end'),'pop');
}else if(S==='onuke'){
  at(m('look')+12*F,'pop');at(m('look')+66*F,'pop');at(m('attack'),'march');at(m('attack')+.05,'pop');
  for(const n of[8,24,40])at(m('silos')+n*F,'build');
  at(m('rockets'),'launch',.6);at(m('r2'),'launch',.6);at(m('b1'),'boom',.5);at(m('b2'),'boom',.5);
  at(m('nuke')+30*F,'launch',1);at(m('nk')-1.1,'riser',1.1);at(m('nk'),'boom',1);
  for(const n of[8,20,32,44])at(m('fall')+n*F,'pop');at(m('kill'),'boom',.35);
}else if(S==='ofall'){
  at(m('ally')+12*F,'pop');at(m('ally')+50*F,'pop');at(m('break'),'stab');at(m('break')+.05,'pop');
  for(let j=0;j<3;j++)at(m('nukes')+j*.08,'launch',.8);at(m('nukes')+.3,'sirenOn');at(m('b1'),'sirenOff');
  for(const k of['b1','b2','b3'])at(m(k),'boom',1);
}else if(S==='oback'){
  at(m('rival')+10*F,'pop');at(m('rival')+55*F,'pop');
  for(let j=0;j<4;j++)at(m('launch0')+j*.07,'launch',.8);at(m('launch0')+.3,'sirenOn');at(m('b1'),'sirenOff');at(m('b1'),'boom',1);at(m('b1')+.12,'boom',.6);
  at(m('collapse')+.1,'march');at(m('last'),'heart');at(m('silos'),'build');at(m('silos')+18*F,'build');
  at(m('launch'),'launch',1);at(m('hit'),'boom',1);
  at(m('retake'),'march');for(const n of[10,24,38,52])at(m('retake')+n*F,'pop');at(m('kill'),'boom',.4);at(m('end')+.1,'pop');
}else if(S==='oduo'){
  at(m('look')+14*F,'pop');at(m('look')+68*F,'pop');
  at(m('incoming')+40*F,'launch',.8);at(m('incoming')+56*F,'launch',.8);at(m('incoming')+42*F,'sirenOn');at(m('stop2')||m('stop1'),'sirenOff');
  at(m('stop1'),'zap');at(m('stop2'),'zap');
  at(m('counter')+40*F,'launch',1);at(m('counter')+46*F,'launch',1);at(m('nk1')-1.1,'riser',1.1);at(m('nk1'),'boom',1);at(m('nk2'),'boom',.8);
  at(m('push'),'march');for(const n of[20,34,48])at(m('push')+n*F,'pop');
}else if(S==='rush'){
  at(m('rival')+14*F,'pop');at(m('hit'),'stab');at(m('hit')+.1,'march');at(m('hit')+10*F,'pop');
  at(m('nuke')+6*F,'build');at(m('launch'),'launch',1);at(m('launch')+.3,'sirenOn');at(m('nk')-.2,'sirenOff');at(m('nk'),'boom',1);
  at(m('push'),'march');at(m('push')+1.2,'march');at(m('pass'),'pop');at(m('pass')+.08,'pop');at(m('done'),'chime');
}
for(const t of M.caps||[])at(t,'cap');at(M.outro+.25,'chime');
(async()=>{const b=await chromium.launch(),pg=await b.newPage();
const b64=await pg.evaluate(async([theme,E,LEN,outro,theme2,SW])=>{
  const SR=44100,ac=new OfflineAudioContext(2,Math.ceil(SR*LEN),SR);
  const comp=ac.createDynamicsCompressor();comp.threshold.value=-12;comp.ratio.value=3.5;comp.attack.value=.003;comp.release.value=.25;const master=ac.createGain();master.gain.value=.6;comp.connect(master);master.connect(ac.destination);
  const fx=ac.createGain();fx.gain.value=1;fx.connect(comp);
  const verb=ac.createConvolver();{const n=SR*1.8,ir=ac.createBuffer(2,n,SR);for(let c=0;c<2;c++){const d=ir.getChannelData(c);for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/n,3);}verb.buffer=ir;}
  const wet=ac.createGain();wet.gain.value=.18;verb.connect(wet);wet.connect(comp);fx.connect(verb);
  // the music bed
  const raw=Uint8Array.from(atob(theme),c=>c.charCodeAt(0)).buffer,buf=await ac.decodeAudioData(raw);
  const bed=ac.createBufferSource(),bg=ac.createGain();bed.buffer=buf;bed.loop=true;
  const BV=.42;bg.gain.setValueAtTime(0,0);bg.gain.linearRampToValueAtTime(BV,.3);bed.connect(bg);bg.connect(comp);bed.start(0);
  if(theme2&&SW!=null){const r2=Uint8Array.from(atob(theme2),c=>c.charCodeAt(0)).buffer,b2=await ac.decodeAudioData(r2);
    bg.gain.setValueAtTime(BV,SW-.05);bg.gain.linearRampToValueAtTime(0,SW+.25);
    const s2=ac.createBufferSource(),g2=ac.createGain();s2.buffer=b2;s2.loop=true;g2.gain.setValueAtTime(0,SW);g2.gain.linearRampToValueAtTime(BV,SW+.2);s2.connect(g2);g2.connect(comp);s2.start(SW);
    g2.gain.setValueAtTime(BV,Math.max(SW+.3,LEN-1.6));g2.gain.linearRampToValueAtTime(0,LEN);}
  const duck=(t,d,depth)=>{bg.gain.setValueAtTime(BV,t);bg.gain.linearRampToValueAtTime(BV*depth,t+.04);bg.gain.linearRampToValueAtTime(BV,t+d);};
  const ok=t=>t>=0&&t<LEN;
  const nb=(()=>{const n=SR*4,bf=ac.createBuffer(1,n,SR),d=bf.getChannelData(0);for(let i=0;i<n;i++)d[i]=Math.random()*2-1;return bf;})();
  const osc=(t,f,d,type,v,o={})=>{if(!ok(t))return;const s=ac.createOscillator(),g=ac.createGain();s.type=type;s.frequency.setValueAtTime(f,t);if(o.to)s.frequency.exponentialRampToValueAtTime(o.to,t+(o.tt||d));
    let n=s;if(o.lp){const l=ac.createBiquadFilter();l.type='lowpass';l.frequency.value=o.lp;s.connect(l);n=l;}
    g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(v,t+(o.a||.008));g.gain.exponentialRampToValueAtTime(.0001,t+d);n.connect(g);g.connect(o.dst||fx);s.start(t);s.stop(t+d+.05);};
  const nz=(t,d,v,type,f,o={})=>{if(!ok(t))return;const s=ac.createBufferSource(),fl=ac.createBiquadFilter(),g=ac.createGain();s.buffer=nb;fl.type=type;fl.frequency.setValueAtTime(f,t);if(o.to)fl.frequency.exponentialRampToValueAtTime(o.to,t+d);fl.Q.value=o.q||.8;
    g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(v,t+(o.a||.005));g.gain.exponentialRampToValueAtTime(.0001,t+d);s.connect(fl);fl.connect(g);g.connect(o.dst||fx);s.start(t,Math.random()*2);s.stop(t+d+.05);};
  const K={
    launch:(t,v)=>{nz(t,.9,.32*v,'bandpass',350,{to:3200,q:1.4,a:.08});osc(t,62,1,'sine',.45*v,{to:40,a:.03});osc(t,140,.8,'sawtooth',.06*v,{to:620,lp:1800,a:.05});nz(t,.12,.25*v,'highpass',2500);},
    zap:(t,v)=>{osc(t,2600,.14,'square',.09,{to:500,lp:6000});nz(t,.28,.28,'highpass',3500);osc(t+.02,1760,.5,'sine',.1);osc(t+.02,2637,.35,'sine',.05);nz(t,.5,.22,'lowpass',1800,{to:200});duck(t,.4,.6);},
    boom:(t,v)=>{osc(t,68,1.6*v+.6,'sine',1.1*v,{to:24,tt:1.4*v+.5,a:.01});nz(t,2.6*v+.5,.85*v,'lowpass',2600,{to:45,a:.008});nz(t,.35,.45*v,'highpass',2400);osc(t,38,2.4*v+.4,'sine',.5*v,{a:.15});duck(t,2.2*v+.4,v>.7?.15:.4);},
    riser:(t,d)=>{nz(t,d,.22,'bandpass',300,{to:6500,q:2,a:d*.9});osc(t,110,d,'sawtooth',.05,{to:880,a:d*.9,lp:2200});},
    build:(t)=>{osc(t,170,.14,'square',.12,{to:100});osc(t+.07,520,.18,'triangle',.11);nz(t,.05,.2,'bandpass',3000,{q:2});},
    pop:(t)=>{osc(t,560,.09,'sine',.16,{to:1250,tt:.06});osc(t+.05,1500,.06,'triangle',.05);},
    cap:(t)=>{nz(t-.05,.28,.11,'bandpass',5200,{to:900,q:1.3,a:.06});},
    chime:(t)=>{for(const[f,k]of[[1174.7,0],[1568,.08],[2349.3,.16]])osc(t+k,f,.9,'sine',.12);},
    stab:(t)=>{nz(t,.35,.4,'highpass',3000,{to:9000});osc(t,1200,.5,'sawtooth',.08,{to:300,lp:4000});osc(t,55,1.2,'sine',.7,{to:30});duck(t,1,.2);},
    heart:(t)=>{osc(t,62,.25,'sine',.5,{to:40});osc(t+.18,58,.22,'sine',.35,{to:38});},
    march:(t)=>{for(let k=0;k<4;k++){osc(t+k*.22,150,.3,'sine',.4,{to:60,tt:.2});nz(t+k*.22,.1,.18,'bandpass',1600,{q:.8});}}
  };
  let sOn=null;for(const[t,k,v]of E.sort((a,b)=>a[0]-b[0])){
    if(k==='sirenOn'){sOn=t;continue;}
    if(k==='sirenOff'){if(sOn!=null){for(let x=sOn;x<t-.1;x+=.9){osc(x,560,.45,'sawtooth',.045,{to:860,lp:2400,a:.05});osc(x+.45,860,.45,'sawtooth',.045,{to:560,lp:2400,a:.05});}}sOn=null;continue;}
    if(K[k])K[k](t,v);}
  if(!(theme2&&SW!=null)){bg.gain.setValueAtTime(BV,Math.max(.4,LEN-1.6));bg.gain.linearRampToValueAtTime(0,LEN);}
  const r=await ac.startRendering(),N=r.length,L=r.getChannelData(0),R=r.getChannelData(1),dv=new DataView(new ArrayBuffer(44+N*4));const w=(o,x)=>{for(let i=0;i<x.length;i++)dv.setUint8(o+i,x.charCodeAt(i));};
  w(0,'RIFF');dv.setUint32(4,36+N*4,true);w(8,'WAVE');w(12,'fmt ');dv.setUint32(16,16,true);dv.setUint16(20,1,true);dv.setUint16(22,2,true);dv.setUint32(24,SR,true);dv.setUint32(28,SR*4,true);dv.setUint16(32,4,true);dv.setUint16(34,16,true);w(36,'data');dv.setUint32(40,N*4,true);
  for(let i=0;i<N;i++){dv.setInt16(44+i*4,Math.max(-1,Math.min(1,L[i]))*32767,true);dv.setInt16(46+i*4,Math.max(-1,Math.min(1,R[i]))*32767,true);}
  const u8=new Uint8Array(dv.buffer);let o='';for(let i=0;i<u8.length;i+=0x8000)o+=String.fromCharCode.apply(null,u8.subarray(i,i+0x8000));return btoa(o);},[theme,E,M.len,M.outro,theme2,SW]);
fs.writeFileSync(OUT,Buffer.from(b64,'base64'));await b.close();console.log('wrote',OUT,E.length,'sounds');})();
