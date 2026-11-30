// Second war theme: Nahawand maqam (Arabic minor) on D, 132 BPM, an Arabic 3-3-2 drum feel, racing staccato strings,
// a ney-like lead with war horns and choir hits. 28 bars that loop without a seam.
//   node tools/warmusic2.js <out.wav>
const {chromium}=require('playwright'),fs=require('fs');
const OUT=process.argv[2]||'war.wav';
(async()=>{
  const b=await chromium.launch(),pg=await b.newPage();
  const b64=await pg.evaluate(async()=>{
    const SR=44100,BAR=4*60/132,BARS=28,LOOP=BAR*BARS,TAIL=3,LEN=LOOP+TAIL,ac=new OfflineAudioContext(2,Math.ceil(SR*LEN),SR);
    let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
    const comp=ac.createDynamicsCompressor();comp.threshold.value=-16;comp.ratio.value=3.5;comp.attack.value=.005;comp.release.value=.25;comp.connect(ac.destination);
    const bus=ac.createGain();bus.gain.value=.85;bus.connect(comp);
    const verb=ac.createConvolver();{const n=SR*2.6,ir=ac.createBuffer(2,n,SR);for(let c=0;c<2;c++){const d=ir.getChannelData(c);for(let i=0;i<n;i++)d[i]=(rnd()*2-1)*Math.pow(1-i/n,2.6);}verb.buffer=ir;}
    const wet=ac.createGain();wet.gain.value=.26;verb.connect(wet);wet.connect(bus);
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
    // ── instruments ──
    const taiko=(t,v=1,p=0)=>{const d=p?pan(p):dry;osc(t,88,.9,'sine',.95*v,{to:44,tt:.6,dst:d});osc(t,176,.12,'triangle',.25*v,{to:90,dst:d});nz(t,.45,.4*v,'lowpass',700,{to:90,dst:d});};
    const tom=(t,f,v=1,p=0)=>{const d=pan(p);osc(t,f,.45,'sine',.6*v,{to:f*.55,tt:.35,dst:d});nz(t,.18,.18*v,'bandpass',f*3,{q:1.5,dst:d});};
    const snare=(t,v=1)=>{const d=pan(.12);nz(t,.2,.42*v,'bandpass',1900,{q:.8,dst:d});osc(t,210,.09,'triangle',.2*v,{to:160,dst:d});};
    const roll=(t,n,step,v0,v1)=>{for(let i=0;i<n;i++)snare(t+i*step,v0+(v1-v0)*i/n);};
    const hat=(t,v=1)=>nz(t,.04,.1*v,'highpass',8500,{dst:pan(-.25)});
    const cym=(t,v=1)=>{nz(t,2.2,.22*v,'highpass',5000,{dst:pan(.3)});nz(t,1.2,.12*v,'bandpass',9000,{q:.5,dst:pan(-.3)});};
    const bassN=(t,f,d,v=.55)=>{osc(t,f,d,'sawtooth',v*.5,{lp:380,a:.01});osc(t,f/2,d,'sine',v*.7,{a:.01});};
    const brass=(t,f,d,v=.16,p=0)=>{const dst=pan(p);for(const det of[-7,0,7])osc(t,f,d,'sawtooth',v/3,{a:.05,lp:700,lpTo:2400,lpT:.25,det,vib:12,rel:.12,dst});osc(t,f/2,d,'square',v*.18,{a:.06,lp:900,rel:.12,dst});};
    const strings=(t,f,d,v=.05,p=0)=>{const dst=pan(p);for(const det of[-11,-4,4,11])osc(t,f,d,'sawtooth',v/4,{a:Math.min(.4,d/3),lp:2200,vib:18,rel:.3,dst});};
    // choir: an "ah" vowel from two formants on a soft sawtooth stack
    const choir=(t,fs,d,v=.09)=>{for(const f of fs)for(const [fm,bq] of[[730,6],[1090,7]])for(const det of[-8,8])osc(t,f,d,'sawtooth',v/4,{a:.5,bp:fm,bq,vib:14,rel:.6,lp:3000,dst:pan(det>0?.35:-.35)});};
    const oud=(t,f,v=.2,p=-.3)=>{const dst=pan(p);osc(t,f,.7,'triangle',v,{lp:3200,lpTo:600,lpT:.4,dst});osc(t,f*2.01,.3,'sawtooth',v*.22,{lp:2500,lpTo:500,lpT:.25,dst});nz(t,.02,.08*v,'bandpass',3000,{q:2,dst});};
    const riser=(t,d,v=.22)=>{nz(t,d,v,'bandpass',250,{to:6000,q:2.5,a:d*.95});osc(t,98,d,'sawtooth',v*.2,{to:784,a:d*.95,lp:2500});};
    const boom=(t,v=1)=>{osc(t,60,1.8,'sine',v,{to:26,tt:1.5});nz(t,1.4,.5*v,'lowpass',2400,{to:50});cym(t,.8*v);};
        // ── more instruments for this piece ──
    const duff=(t,v=1,p=0)=>{const d=pan(p);osc(t,120,.32,'sine',.7*v,{to:70,tt:.22,dst:d});nz(t,.12,.3*v,'bandpass',900,{q:1.2,dst:d});};
    const tak2=(t,v=1)=>{nz(t,.06,.28*v,'bandpass',3200,{q:1.6,dst:pan(.3)});osc(t,520,.04,'triangle',.1*v,{dst:pan(.3)});};
    const stac=(t,f,v=.07,p=0)=>{const dst=pan(p);for(const det of[-6,6])osc(t,f,.16,'sawtooth',v/2,{a:.004,lp:3000,lpTo:900,lpT:.12,det,dst});};
    // ney: a breathy sine with vibrato and a little air
    const ney=(t,f,d,v=.16)=>{const dst=pan(.15);osc(t,f,d,'sine',v,{a:.06,vib:22,rel:.15,dst});osc(t,f*2,d,'sine',v*.18,{a:.08,vib:22,rel:.15,dst});nz(t,d,.05*v,'bandpass',f*2,{q:4,a:.05,dst});};
    const horn=(t,f,d,v=.16)=>{for(const det of[-5,5])osc(t,f,d,'sawtooth',v/2,{a:.12,lp:500,lpTo:1500,lpT:.5,det,rel:.25,dst:pan(-.2)});osc(t,f/2,d,'sine',v*.4,{a:.12,rel:.25,dst:pan(-.2)});};
    const hit=(t,fs,v=.12)=>{for(const f of fs){for(const [fm,bq] of[[730,5],[1090,6]])osc(t,f,.5,'sawtooth',v/3,{a:.01,bp:fm,bq,dst:pan(f%2?.3:-.3)});}taiko(t,.7);};
    // ── Nahawand on D: D E F G A Bb C# ──
    const N={D2:73.42,E2:82.41,F2:87.31,G2:98,A1:55,Bb1:58.27,C2:65.41,A2:110,Bb2:116.54,D3:146.83,E3:164.81,F3:174.61,G3:196,A3:220,Bb3:233.08,C3s:138.59,C4s:277.18,D4:293.66,E4:329.63,F4:349.23,G4:392,A4:440,Bb4:466.16,C5s:554.37,D5:587.33,E5:659.25,F5:698.46};
    // a four-bar turn: D minor · Bb · G minor · A (the dark major chord that pulls back home)
    const chords=[[N.D3,N.F3,N.A3],[N.Bb2,N.D3,N.F3],[N.G2*2,N.Bb3,N.D4],[N.A2,N.C3s*2,N.E3]],roots=[N.D2,N.Bb1,N.G2,N.A1];
    const B=BAR/4,bt=(bar,beat=0)=>bar*BAR+beat*B;
    // the ney's song (bars of 4 beats): [beat, note, length]
    const song=[[0,'A4',1],[1,'Bb4',.5],[1.5,'A4',.5],[2,'G4',1],[3,'F4',.5],[3.5,'E4',.5],[4,'D4',2],[6,'E4',1],[7,'F4',1],[8,'G4',1.5],[9.5,'A4',.5],[10,'Bb4',1],[11,'A4',.5],[11.5,'G4',.5],[12,'A4',3],[15,'C5s',1]];
    const song2=[[0,'D5',1.5],[1.5,'C5s',.5],[2,'Bb4',1],[3,'A4',1],[4,'G4',1],[5,'A4',.5],[5.5,'Bb4',.5],[6,'A4',2],[8,'F4',1],[9,'G4',1],[10,'A4',1],[11,'Bb4',.5],[11.5,'C5s',.5],[12,'D5',4]];
    for(let bar=0;bar<BARS;bar++){
      const sec=bar<4?'I':bar<12?'A':bar<20?'B':bar<26?'C':'E',ph=bar%4,t0=bt(bar),r=roots[ph],ch=chords[ph];
      // drums: the Arabic 3-3-2 feel on duff and taiko, with taks between
      if(sec==='I'){if(ph===0||ph===2)taiko(t0,.9);duff(bt(bar,3),.5);}
      else if(sec==='E'){taiko(t0,.9);if(bar===27){for(let i=0;i<8;i++)duff(bt(bar,2+i*.25),.4+i*.07,i%2?.3:-.3);}}
      else{for(const [bb,v] of[[0,1],[1.5,.85],[3,.9]])duff(bt(bar,bb),v,bb?.2:-.2);taiko(t0,sec==='A'?.8:1);
        for(const bb of[.5,1,2,2.5,3.5])tak2(bt(bar,bb),sec==='C'?.9:.6);
        if(sec!=='A')taiko(bt(bar,2),.6);if(sec==='C')for(let i=0;i<16;i++)hat(bt(bar,i*.25),i%4===0?1:.45);
        if(ph===3){tom(bt(bar,3),170,.7,.3);tom(bt(bar,3.33),135,.75,0);tom(bt(bar,3.66),100,.85,-.3);}}
      // racing staccato strings on the chord (sixteenths), from A on
      if(sec==='A'||sec==='B'||sec==='C'){const arp=[ch[0]*2,ch[1]*2,ch[2]*2,ch[1]*2];for(let i=0;i<16;i++)stac(bt(bar,i*.25),arp[i%4],sec==='A'?.06:.075,i%2?.3:-.3);}
      // bass: a driving pedal, stronger in C
      if(sec!=='I'&&sec!=='E'){for(const bb of[0,.75,1.5,2.5,3,3.5])bassN(bt(bar,bb),r,.3,sec==='C'?.6:.5);}else bassN(t0,r,BAR*.95,.45);
      // a low string drone under the intro and the end, chords elsewhere
      if(sec==='I'||sec==='E')strings(t0,ch[0],BAR,.07,-.3);else for(const f of ch)strings(t0,f,BAR,.045,f===ch[1]?.35:-.35);
      // choir hits on the off-beats at the top of C
      if(sec==='C'){hit(bt(bar,0),[ch[0],ch[2]],.13);if(ph%2)hit(bt(bar,2.5),[ch[1],ch[2]],.09);}
    }
    // the war horns call in the intro (a rising fourth, twice), the ney sings A, horns take the answer in B, everything in C
    horn(bt(0),N.A2,BAR*.9,.18);horn(bt(1),N.D3,BAR*.9,.18);horn(bt(2),N.A2,BAR*.6,.16);horn(bt(2,2.5),N.E3,BAR*.4,.16);horn(bt(3),N.D3,BAR*.95,.2);
    const play=(start,mel,fn,oct,v)=>{for(const [bb,n,l] of mel)fn(bt(start,bb),N[n]*oct,l*B,v);};
    play(4,song,ney,1,.17);play(8,song2,ney,1,.17);
    play(12,song,brass,1,.16);play(16,song2,brass,1,.17);play(16,song2,ney,2,.07);
    play(20,song,brass,1,.18);play(20,song,ney,2,.08);play(24,song2,brass,1,.19);play(24,song2,brass,.5,.1);
    // transitions
    riser(bt(3),BAR,.2);boom(bt(4),.6);riser(bt(11),BAR,.22);boom(bt(12),.75);riser(bt(19),BAR,.28);boom(bt(20),1);
    choir(bt(26),[N.D3,N.A3],BAR*2,.08);riser(bt(26),BAR*2,.25);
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
