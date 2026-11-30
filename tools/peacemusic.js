// Second peace theme: maqam Kurd on D, 84 BPM, calm and slow: an oud walking the chords, a ney song, a kanun answer,
// a light Khaleeji step on the frame drum and a little desert wind. 16 bars that loop without a seam.
//   node tools/peacemusic.js <out.wav>
const {chromium}=require('playwright'),fs=require('fs');
const OUT=process.argv[2]||'peace.wav';
(async()=>{
  const b=await chromium.launch(),pg=await b.newPage();
  const b64=await pg.evaluate(async()=>{
    const SR=44100,BAR=4*60/84,BARS=16,LOOP=BAR*BARS,TAIL=3,LEN=LOOP+TAIL,ac=new OfflineAudioContext(2,Math.ceil(SR*LEN),SR);
    let seed=11;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
    const comp=ac.createDynamicsCompressor();comp.threshold.value=-20;comp.ratio.value=2.5;comp.attack.value=.005;comp.release.value=.25;comp.connect(ac.destination);
    const bus=ac.createGain();bus.gain.value=.85;bus.connect(comp);
    const verb=ac.createConvolver();{const n=SR*3.4,ir=ac.createBuffer(2,n,SR);for(let c=0;c<2;c++){const d=ir.getChannelData(c);for(let i=0;i<n;i++)d[i]=(rnd()*2-1)*Math.pow(1-i/n,2.6);}verb.buffer=ir;}
    const wet=ac.createGain();wet.gain.value=.38;verb.connect(wet);wet.connect(bus);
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
    // ── instruments, all soft ──
    const oud=(t,f,v=.12,p=-.3)=>{const dst=pan(p);osc(t,f,1.1,'triangle',v,{lp:2600,lpTo:450,lpT:.6,dst});osc(t,f*2.01,.45,'sawtooth',v*.16,{lp:2000,lpTo:400,lpT:.3,dst});nz(t,.02,.05*v,'bandpass',2600,{q:2,dst});};
    const kanun=(t,f,v=.07,p=.35)=>{const dst=pan(p);osc(t,f,.9,'triangle',v,{lp:5000,lpTo:1200,lpT:.5,dst});osc(t,f*3,.25,'sine',v*.18,{dst});nz(t,.015,.06*v,'highpass',5000,{dst});};
    const ney=(t,f,d,v=.13)=>{const dst=pan(.1);osc(t,f,d,'sine',v,{a:.18,vib:16,rel:.4,dst});osc(t,f*2,d,'sine',v*.14,{a:.2,vib:16,rel:.4,dst});nz(t,d,.07*v,'bandpass',f*2,{q:5,a:.15,dst});};
    const pad=(t,f,d,v=.035,p=0)=>{const dst=pan(p);for(const det of[-9,-3,3,9])osc(t,f,d,'sawtooth',v/4,{a:Math.min(1.2,d/3),lp:1100,vib:10,rel:1,dst});};
    const bass=(t,f,d,v=.22)=>{osc(t,f,d,'sine',v,{a:.03,rel:.4});osc(t,f*2,d,'triangle',v*.15,{a:.03,lp:500,rel:.4});};
    const duff=(t,v=1,p=0)=>{const d=pan(p);osc(t,110,.4,'sine',.32*v,{to:68,tt:.3,dst:d});nz(t,.1,.1*v,'bandpass',800,{q:1.2,dst:d});};
    const tak=(t,v=1)=>{nz(t,.05,.08*v,'bandpass',2800,{q:1.6,dst:pan(.3)});};
    const air=(t,d,v=.05)=>{nz(t,d,v,'bandpass',500,{to:1400,q:1.2,a:d*.5});};
    // ── Kurd on D: D Eb F G A Bb C, a slow desert evening ──
    const N={D2:73.42,Bb1:58.27,C2:65.41,Bb2:116.54,C3:130.81,D3:146.83,Eb3:155.56,F3:174.61,G3:196,A3:220,Bb3:233.08,C4:261.63,D4:293.66,Eb4:311.13,F4:349.23,G4:392,A4:440,Bb4:466.16,C5:523.25,D5:587.33,Eb5:622.25,F5:698.46};
    // D minor · Bb · C minor · D minor (the soft Eb of C minor falls back home to D)
    const chords=[[N.D3,N.F3,N.A3],[N.Bb2,N.D3,N.F3],[N.C3,N.Eb3,N.G3],[N.D3,N.F3,N.A3]],roots=[N.D2,N.Bb1,N.C2,N.D2];
    const B=BAR/4,bt=(bar,beat=0)=>bar*BAR+beat*B;
    const song=[[0,'A4',2],[2,'G4',1],[3,'F4',1],[4,'G4',1.5],[5.5,'F4',.5],[6,'Eb4',2],[8,'F4',1],[9,'G4',1],[10,'Bb4',1],[11,'A4',1],[12,'A4',4]];
    const song2=[[0,'D5',2],[2,'C5',1],[3,'Bb4',1],[4,'A4',2],[6,'G4',1],[7,'F4',1],[8,'G4',1.5],[9.5,'F4',.5],[10,'Eb4',2],[12,'D4',4]];
    for(let bar=0;bar<BARS;bar++){
      const sec=bar<4?'I':bar<12?'A':'B',ph=bar%4,t0=bt(bar),ch=chords[ph];
      // the oud walks the chord in gentle eighths all through
      const arp=[ch[0],ch[2],ch[1]*2,ch[2],ch[0]*2,ch[2],ch[1]*2,ch[2]];for(let i=0;i<8;i++)oud(bt(bar,i*.5),arp[i],i%2?.07:.11,i%2?-.15:-.35);
      pad(t0,ch[0],BAR,.03,-.3);pad(t0,ch[1],BAR,.025,.3);pad(t0,ch[2],BAR,.025,0);
      bass(t0,roots[ph],BAR*.95,sec==='I'?.16:.22);
      // a light Khaleeji step on the frame drum, from A on
      if(sec!=='I'){duff(t0,sec==='B'?.6:.8,-.2);duff(bt(bar,1.5),.5,.2);duff(bt(bar,2.5),.65,-.2);tak(bt(bar,1));tak(bt(bar,3),.8);tak(bt(bar,3.5),.5);}
      if(ph===0)air(t0,BAR*2,.035);
    }
    const play=(start,mel,fn,oct,v)=>{for(const [bb,n,l] of mel)fn(bt(start,bb),N[n]*oct,l*B,v);};
    // the ney sings, then the kanun answers with soft repeated plucks on the long notes
    play(4,song,ney,1,.13);play(8,song2,ney,1,.13);
    const kan=(start,mel,v)=>{for(const [bb,n,l] of mel){const f=N[n];for(let k=0;k<Math.max(1,l*2);k++)kanun(bt(start,bb+k*.5),f,k?v*.6:v);}};
    kan(12,song,.075);play(12,song,ney,.5,.05);
    // a few high kanun notes drift over the opening
    for(const [bar,bb,n] of[[1,2,'D5'],[1,3,'C5'],[2,2,'Eb5'],[3,0,'D5'],[3,2,'A4']])kanun(bt(bar,bb),N[n],.05);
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
