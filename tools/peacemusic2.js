// Third peace theme: Rast colour on C (flat seventh), 96 BPM, lively and bright like the desert theme: oud strumming,
// a ney song, a kanun answer, strings, Khaleeji claps, doum and tak, riq. Mixed for phone speakers. 20 bars that loop.
//   node tools/peacemusic2.js <out.wav>
const {chromium}=require('playwright'),fs=require('fs');
const OUT=process.argv[2]||'peace.wav';
(async()=>{
  const b=await chromium.launch(),pg=await b.newPage();
  const b64=await pg.evaluate(async()=>{
    const SR=44100,BAR=4*60/96,BARS=20,LOOP=BAR*BARS,TAIL=3,LEN=LOOP+TAIL,ac=new OfflineAudioContext(2,Math.ceil(SR*LEN),SR);
    let seed=23;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
    const comp=ac.createDynamicsCompressor();comp.threshold.value=-18;comp.ratio.value=3;comp.attack.value=.005;comp.release.value=.25;comp.connect(ac.destination);
    const bus=ac.createGain();bus.gain.value=.85;bus.connect(comp);
    const verb=ac.createConvolver();{const n=SR*2.2,ir=ac.createBuffer(2,n,SR);for(let c=0;c<2;c++){const d=ir.getChannelData(c);for(let i=0;i<n;i++)d[i]=(rnd()*2-1)*Math.pow(1-i/n,2.6);}verb.buffer=ir;}
    const wet=ac.createGain();wet.gain.value=.22;verb.connect(wet);wet.connect(bus);
    const dry=ac.createGain();dry.connect(bus);dry.connect(verb);
    const pan=(p)=>{const s=ac.createStereoPanner();s.pan.value=p;s.connect(dry);return s;};
    const env=(g,t,a,v,d,rel)=>{g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(v,t+a);if(rel){g.gain.setValueAtTime(v,t+Math.max(a,d-rel));g.gain.linearRampToValueAtTime(.0001,t+d);}else g.gain.exponentialRampToValueAtTime(.0001,t+d);};
    const osc=(t,f,d,type,v,o={})=>{const s=ac.createOscillator(),g=ac.createGain();s.type=type;s.frequency.setValueAtTime(f,t);if(o.to)s.frequency.exponentialRampToValueAtTime(o.to,t+(o.tt||d));if(o.det)s.detune.value=o.det;
      if(o.vib){const l=ac.createOscillator(),lg=ac.createGain();l.frequency.value=5.2;lg.gain.setValueAtTime(0,t);lg.gain.linearRampToValueAtTime(o.vib,t+Math.min(.5,d*.6));l.connect(lg);lg.connect(s.detune);l.start(t);l.stop(t+d+.05);}
      let n=s;if(o.lp){const l=ac.createBiquadFilter();l.type='lowpass';l.frequency.setValueAtTime(o.lp,t);if(o.lpTo)l.frequency.linearRampToValueAtTime(o.lpTo,t+Math.min(d,o.lpT||d));l.Q.value=o.q||.7;s.connect(l);n=l;}
      if(o.bp){const l=ac.createBiquadFilter();l.type='bandpass';l.frequency.value=o.bp;l.Q.value=o.bq||3;n.connect(l);n=l;}
      env(g,t,o.a||.006,v,d,o.rel);n.connect(g);g.connect(o.dst||dry);s.start(t);s.stop(t+d+.05);};
    const noiseBuf=(()=>{const n=SR*3,bf=ac.createBuffer(1,n,SR),d=bf.getChannelData(0);for(let i=0;i<n;i++)d[i]=rnd()*2-1;return bf;})();
    const nz=(t,d,v,type,f,o={})=>{const s=ac.createBufferSource(),fl=ac.createBiquadFilter(),g=ac.createGain();s.buffer=noiseBuf;fl.type=type;fl.frequency.setValueAtTime(f,t);if(o.to)fl.frequency.exponentialRampToValueAtTime(o.to,t+d);fl.Q.value=o.q||.7;
      env(g,t,o.a||.003,v,d);s.connect(fl);fl.connect(g);g.connect(o.dst||dry);s.start(t,rnd()*1.5);s.stop(t+d+.05);};
    // ── instruments: bright enough for a phone speaker (most of the sound between 300 Hz and 5 kHz) ──
    const oud=(t,f,v=.16,p=-.3)=>{const dst=pan(p);osc(t,f,.55,'sawtooth',v*.55,{lp:4200,lpTo:900,lpT:.35,dst});osc(t,f,.6,'triangle',v*.6,{lp:3000,lpTo:700,lpT:.4,dst});osc(t,f*2.005,.3,'square',v*.12,{lp:3500,lpTo:900,lpT:.2,dst});nz(t,.025,.18*v,'bandpass',3200,{q:2,dst});};
    const kanun=(t,f,v=.1,p=.35)=>{const dst=pan(p);osc(t,f,.7,'triangle',v,{lp:7000,lpTo:2000,lpT:.4,dst});osc(t,f*2,.4,'sawtooth',v*.25,{lp:6000,lpTo:1500,lpT:.25,dst});nz(t,.015,.15*v,'highpass',4500,{dst});};
    const ney=(t,f,d,v=.15)=>{const dst=pan(.1);osc(t,f,d,'sine',v,{a:.06,vib:20,rel:.15,dst});osc(t,f*2,d,'sine',v*.35,{a:.07,vib:20,rel:.15,dst});osc(t,f*3,d,'sine',v*.12,{a:.08,vib:20,rel:.15,dst});nz(t,d,.12*v,'bandpass',f*2,{q:4,a:.05,dst});};
    const strings=(t,f,d,v=.06,p=0)=>{const dst=pan(p);for(const det of[-8,0,8])osc(t,f,d,'sawtooth',v/3,{a:Math.min(.25,d/4),lp:3600,vib:14,rel:.2,dst});};
    const bass=(t,f,d,v=.3)=>{osc(t,f,d,'triangle',v,{a:.01,lp:900,rel:.1});osc(t,f*2,d,'sawtooth',v*.18,{a:.01,lp:1200,rel:.1});};
    const doum=(t,v=1,p=0)=>{const d=pan(p);osc(t,150,.3,'sine',.6*v,{to:85,tt:.2,dst:d});osc(t,300,.08,'triangle',.18*v,{to:170,dst:d});nz(t,.08,.2*v,'bandpass',700,{q:1.4,dst:d});};
    const tak=(t,v=1,p=.25)=>{const d=pan(p);nz(t,.06,.35*v,'bandpass',2800,{q:1.8,dst:d});osc(t,700,.03,'triangle',.12*v,{dst:d});};
    // Khaleeji claps: a few hands a hair apart
    const clap=(t,v=1)=>{for(let k=0;k<4;k++)nz(t+k*.008+rnd()*.004,.09,.28*v,'bandpass',1300+rnd()*700,{q:1.1,dst:pan(rnd()*.8-.4)});};
    const riq=(t,v=1)=>nz(t,.07,.13*v,'highpass',6500,{dst:pan(-.3)});
    // ── C with a flat seventh (Rast without its quarter tones): bright and warm ──
    const N={C2:65.41,Bb1:58.27,F2:87.31,C3:130.81,D3:146.83,E3:164.81,F3:174.61,G3:196,A3:220,Bb3:233.08,C4:261.63,D4:293.66,E4:329.63,F4:349.23,G4:392,A4:440,Bb4:466.16,C5:523.25,D5:587.33,E5:659.25,F5:698.46,G5:783.99};
    const chords=[[N.C4,N.E4,N.G4],[N.Bb3,N.D4,N.F4],[N.A3,N.C4,N.F4],[N.C4,N.E4,N.G4]],roots=[N.C3,N.Bb3/2,N.F3/2*2,N.C3];
    const B=BAR/4,bt=(bar,beat=0)=>bar*BAR+beat*B;
    const song=[[0,'G4',1],[1,'A4',.5],[1.5,'G4',.5],[2,'E4',1],[3,'F4',.5],[3.5,'G4',.5],[4,'F4',1],[5,'D4',1],[6,'Bb4',1],[7,'A4',1],[8,'A4',1],[9,'C5',.5],[9.5,'A4',.5],[10,'G4',1],[11,'F4',1],[12,'E4',1],[13,'F4',.5],[13.5,'E4',.5],[14,'C4',2]];
    const song2=[[0,'C5',1.5],[1.5,'Bb4',.5],[2,'A4',1],[3,'G4',1],[4,'Bb4',1],[5,'A4',.5],[5.5,'G4',.5],[6,'F4',1],[7,'D4',1],[8,'F4',1],[9,'A4',1],[10,'C5',1],[11,'D5',.5],[11.5,'C5',.5],[12,'G4',2],[14,'E4',1],[15,'D4',1]];
    for(let bar=0;bar<BARS;bar++){
      const sec=bar<2?'I':bar<10?'A':bar<18?'B':'E',ph=bar%4,t0=bt(bar),ch=chords[ph];
      // the oud strums the chord in a Khaleeji lilt all through
      const pat=[[0,0,1],[.5,2,.6],[.75,1,.7],[1.5,0,.9],[2,2,.7],[2.5,1,.6],[3,0,.8],[3.5,2,.6]];for(const[bb,ni,v]of pat)oud(bt(bar,bb),ch[ni]/(ni?1:2),.15*v,-.3);
      bass(t0,roots[ph],B*1.4,.3);bass(bt(bar,1.5),roots[ph],B*.9,.22);bass(bt(bar,2.5),roots[ph]*1.5,B*1.2,.22);
      if(sec!=='I')for(const f of ch)strings(t0,f,BAR,.045,f===ch[1]?.35:-.35);
      // drums: doum and tak, claps on 2 and 4 once the song starts, riq eighths
      for(const bb of[0,1.5,2])doum(bt(bar,bb),bb?.8:1,-.1);for(const bb of[1,2.75,3,3.5])tak(bt(bar,bb),bb===3?1:.7);
      for(let i=0;i<8;i++)riq(bt(bar,i*.5),i%2?.5:.85);
      if(sec==='A'||sec==='B'){clap(bt(bar,1),sec==='B'?1:.8);clap(bt(bar,3),sec==='B'?1:.8);if(sec==='B')clap(bt(bar,3.5),.6);}
      if(sec==='E'&&bar===19)for(let i=0;i<4;i++)tak(bt(bar,2+i*.5),.6+i*.12,i%2?.3:-.3);
    }
    const play=(start,mel,fn,oct,v)=>{for(const [bb,n,l] of mel)fn(bt(start,bb),N[n]*oct,l*B,v);};
    const kan=(start,mel,oct,v)=>{for(const [bb,n,l] of mel){const f=N[n]*oct;for(let k=0;k<Math.max(1,l*2);k++)kanun(bt(start,bb+k*.5),f,k?v*.7:v);}};
    // the ney sings the tune, the kanun and strings answer, then everyone together
    play(2,song,ney,1,.16);play(6,song2,ney,1,.16);
    kan(10,song,2,.1);play(10,song,strings,1,.07);kan(14,song2,1,.1);play(14,song2,ney,1,.13);play(14,song2,strings,2,.035);
    // the intro and the turn back: a short kanun run
    for(const [bar,bb,n] of[[0,2,'C5'],[0,2.5,'D5'],[0,3,'E5'],[0,3.5,'G5'],[1,2,'F5'],[1,2.5,'E5'],[1,3,'D5'],[1,3.5,'Bb4'],[18,0,'C5'],[18,1,'E5'],[18,2,'G5'],[19,0,'F5'],[19,1,'D5'],[19,2,'Bb4'],[19,3,'G4']])kanun(bt(bar,bb),N[n],.09);
const buf=await ac.startRendering();
    // fold the tail past the loop point back onto the start, so the end flows into the beginning
    const L=Math.floor(SR*LOOP),T=Math.floor(SR*TAIL),ch2=[buf.getChannelData(0),buf.getChannelData(1)],out=ch2.map(c=>{const o=new Float32Array(L);o.set(c.subarray(0,L));for(let i=0;i<T;i++)o[i]+=c[L+i];return o;});
    let pk=0;for(const o of out)for(let i=0;i<L;i++)pk=Math.max(pk,Math.abs(o[i]));const gn=.92/pk;
    // 16-bit stereo WAV
    const wav=new DataView(new ArrayBuffer(44+L*4));const w=(o,s)=>{for(let i=0;i<s.length;i++)wav.setUint8(o+i,s.charCodeAt(i));};
    w(0,'RIFF');wav.setUint32(4,36+L*4,true);w(8,'WAVE');w(12,'fmt ');wav.setUint32(16,16,true);wav.setUint16(20,1,true);wav.setUint16(22,2,true);wav.setUint32(24,SR,true);wav.setUint32(28,SR*4,true);wav.setUint16(32,4,true);wav.setUint16(34,16,true);w(36,'data');wav.setUint32(40,L*4,true);
    for(let i=0;i<L;i++)for(let c=0;c<2;c++)wav.setInt16(44+i*4+c*2,Math.max(-32767,Math.min(32767,out[c][i]*gn*32767)),true);
    const bytes=new Uint8Array(wav.buffer);let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode.apply(null,bytes.subarray(i,i+8192));return btoa(s);
  });
  fs.writeFileSync(OUT,Buffer.from(b64,'base64'));await b.close();console.log('wrote',OUT);
})();
