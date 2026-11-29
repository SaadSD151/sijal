// Soundtrack for a clip: the game's war theme looped under the whole clip, plus explosion sounds at the blast moments.
// Blasts in the first seconds (the hook) are kept soft so nobody is startled.
//   node sound.js <marks.json> <story> <out.wav>
const {chromium}=require('playwright'),fs=require('fs');
const M=JSON.parse(fs.readFileSync(process.argv[2],'utf8')),STORY=process.argv[3],OUT=process.argv[4];
const theme=fs.readFileSync('/home/user/sijal/src/assets/music/attack.mp3').toString('base64');
const m=k=>M[k]!=null&&isFinite(M[k])?M[k]:null;
// hits: [time, size 0..1]
const H={rain:[...['b1','b2','b3','b4'].map(k=>[m(k),.9])],dome:[[m('stop0'),.35],[m('stop1'),.4],[m('hit2'),1]],revenge:[[m('intercept'),.35],[m('doom'),1]]}[STORY]||[];
// rain opens on the blasts: add them softly at the start too
if(STORY==='rain')H.push([.35,.9]);
// several blasts in the same instant make one sound, not a stack
const HD=[];for(const h of H.filter(x=>x[0]!=null).sort((a,b)=>a[0]-b[0]))if(!HD.length||h[0]-HD[HD.length-1][0]>.25)HD.push(h);
// the clip is slowed down: stretch times and length
const SL=+(process.env.SLOW||1);for(const h of HD)h[0]*=SL;M.len*=SL;M.hook=(M.hook||0)*SL;
(async()=>{const b=await chromium.launch(),pg=await b.newPage();
const b64=await pg.evaluate(async([theme,H,LEN,hook,outro])=>{
  const SR=44100,ac=new OfflineAudioContext(2,Math.ceil(SR*LEN),SR);
  const comp=ac.createDynamicsCompressor();comp.threshold.value=-12;comp.ratio.value=3;comp.connect(ac.destination);
  const raw=Uint8Array.from(atob(theme),c=>c.charCodeAt(0)).buffer,buf=await ac.decodeAudioData(raw);
  const s=ac.createBufferSource(),g=ac.createGain();s.buffer=buf;s.loop=true;s.loopStart=1.4;s.loopEnd=29;
  g.gain.setValueAtTime(0,0);g.gain.linearRampToValueAtTime(.55,.8);g.gain.setValueAtTime(.55,Math.max(.9,LEN-2.2));g.gain.linearRampToValueAtTime(0,LEN);s.connect(g);g.connect(comp);s.start(0);
  const nb=(()=>{const n=SR*4,bf=ac.createBuffer(1,n,SR),d=bf.getChannelData(0);for(let i=0;i<n;i++)d[i]=Math.random()*2-1;return bf;})();
  const boom=(t,size)=>{if(t==null||t<0||t>LEN)return;
    // soft in the opening seconds, full later; the music dips under each blast
    const v=(t<hook+.5?.28:1)*(.45+.55*size);
    const o=ac.createOscillator(),og=ac.createGain();o.frequency.setValueAtTime(70,t);o.frequency.exponentialRampToValueAtTime(26,t+1.6*size+.4);og.gain.setValueAtTime(.0001,t);og.gain.linearRampToValueAtTime(.9*v,t+.02);og.gain.exponentialRampToValueAtTime(.0001,t+2.2*size+.5);o.connect(og);og.connect(comp);o.start(t);o.stop(t+3);
    const n=ac.createBufferSource(),lp=ac.createBiquadFilter(),ng=ac.createGain();n.buffer=nb;lp.type='lowpass';lp.frequency.setValueAtTime(2400,t);lp.frequency.exponentialRampToValueAtTime(60,t+2.5*size+.4);ng.gain.setValueAtTime(.0001,t);ng.gain.linearRampToValueAtTime(.7*v,t+.01);ng.gain.exponentialRampToValueAtTime(.0001,t+2.8*size+.4);n.connect(lp);lp.connect(ng);ng.connect(comp);n.start(t);n.stop(t+3.5);
    g.gain.setValueAtTime(.55,t);g.gain.linearRampToValueAtTime(t<hook?.45:.22,t+.05);g.gain.linearRampToValueAtTime(.55,t+1.8);};
  for(const[t,sz]of H)boom(t,sz);
  const r=await ac.startRendering(),N=r.length,L=r.getChannelData(0),R=r.getChannelData(1),dv=new DataView(new ArrayBuffer(44+N*4));const w=(o,x)=>{for(let i=0;i<x.length;i++)dv.setUint8(o+i,x.charCodeAt(i));};
  w(0,'RIFF');dv.setUint32(4,36+N*4,true);w(8,'WAVE');w(12,'fmt ');dv.setUint32(16,16,true);dv.setUint16(20,1,true);dv.setUint16(22,2,true);dv.setUint32(24,SR,true);dv.setUint32(28,SR*4,true);dv.setUint16(32,4,true);dv.setUint16(34,16,true);w(36,'data');dv.setUint32(40,N*4,true);
  for(let i=0;i<N;i++){dv.setInt16(44+i*4,Math.max(-1,Math.min(1,L[i]))*32767,true);dv.setInt16(46+i*4,Math.max(-1,Math.min(1,R[i]))*32767,true);}
  const u8=new Uint8Array(dv.buffer);let o='';for(let i=0;i<u8.length;i+=0x8000)o+=String.fromCharCode.apply(null,u8.subarray(i,i+0x8000));return btoa(o);},[theme,HD,M.len,M.hook||0,M.outro]);
fs.writeFileSync(OUT,Buffer.from(b64,'base64'));await b.close();console.log('wrote',OUT,JSON.stringify(HD));})();
