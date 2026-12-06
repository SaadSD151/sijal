// Renders the web game's own sound effects (the synth in src/ui.js, unchanged) into one file, roblox/sounds/sfx.ogg,
// and writes src/shared/SfxMap.lua: where each effect starts and how long it is. Copies the music next to it.
//   node roblox/tools/sfx.js
const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),{execSync}=require('child_process');
const ui=fs.readFileSync(path.join(__dirname,'../../src/ui.js'),'utf8');
const sfxSrc=ui.slice(ui.indexOf('const SFX={'),ui.indexOf('function sfx(n)'));
const NAMES=['click','err','attack','build','coin','boat','launch','boom','nuke','alert','siren','city','cap','era','ult','win','lose','win1','lose1','trade'];
const OUT=path.join(__dirname,'../sounds');
(async()=>{
  const b=await chromium.launch(),pg=await b.newPage();
  const res=await pg.evaluate(async([sfxSrc,NAMES])=>{
    const SR=44100,LEN=60,a=new OfflineAudioContext(1,SR*LEN,SR);
    // the master level the game uses: out .55, sound effects at 70% x 1.2
    const out=a.createGain();out.gain.value=.55*.84;out.connect(a.destination);
    const AU={ctx:a,dst:out,fx:out,t0:0,end:0};
    // tone() and noise() exactly as in src/ui.js, started at AU.t0 instead of "now"
    function tone(f,d,type,v,slide,delay){const t0=AU.t0+(delay||0),o=a.createOscillator(),g=a.createGain();o.type=type||'sine';o.frequency.setValueAtTime(f,t0);
      if(slide)o.frequency.exponentialRampToValueAtTime(Math.max(20,f*slide),t0+d);
      g.gain.setValueAtTime(.0001,t0);g.gain.linearRampToValueAtTime(v||.15,t0+.012);g.gain.exponentialRampToValueAtTime(.0001,t0+d);o.connect(g);g.connect(AU.dst);o.start(t0);o.stop(t0+d+.05);AU.end=Math.max(AU.end,t0+d+.05);}
    function noise(d,v,f0,f1){const n=Math.floor(a.sampleRate*d),bf=a.createBuffer(1,n,a.sampleRate),ch=bf.getChannelData(0);for(let i=0;i<n;i++)ch[i]=Math.random()*2-1;
      const s=a.createBufferSource(),fl=a.createBiquadFilter(),g=a.createGain(),t0=AU.t0;s.buffer=bf;fl.type='lowpass';fl.frequency.setValueAtTime(f0,t0);fl.frequency.exponentialRampToValueAtTime(f1,t0+d);
      g.gain.setValueAtTime(v,t0);g.gain.exponentialRampToValueAtTime(.0001,t0+d);s.connect(fl);fl.connect(g);g.connect(AU.dst);s.start(t0);AU.end=Math.max(AU.end,t0+d);}
    const SFX=eval('(()=>{'+sfxSrc+';return SFX;})()');
    const map={};let cur=.1;
    for(const n of NAMES){AU.t0=cur;AU.end=cur;SFX[n]();const len=AU.end-cur+.05;map[n]=[+cur.toFixed(3),+len.toFixed(3)];cur=Math.ceil((AU.end+.3)*10)/10;}
    const buf=await a.startRendering(),L=Math.ceil((cur+.2)*SR),d=buf.getChannelData(0),dv=new DataView(new ArrayBuffer(44+L*2));
    const w=(o,s)=>{for(let i=0;i<s.length;i++)dv.setUint8(o+i,s.charCodeAt(i));};
    w(0,'RIFF');dv.setUint32(4,36+L*2,true);w(8,'WAVE');w(12,'fmt ');dv.setUint32(16,16,true);dv.setUint16(20,1,true);dv.setUint16(22,1,true);dv.setUint32(24,SR,true);dv.setUint32(28,SR*2,true);dv.setUint16(32,2,true);dv.setUint16(34,16,true);w(36,'data');dv.setUint32(40,L*2,true);
    for(let i=0;i<L;i++)dv.setInt16(44+i*2,Math.max(-1,Math.min(1,d[i]))*32767,true);
    const u8=new Uint8Array(dv.buffer);let s='';for(let i=0;i<u8.length;i+=0x8000)s+=String.fromCharCode.apply(null,u8.subarray(i,i+0x8000));return{map,wav:btoa(s)};
  },[sfxSrc,NAMES]);
  await b.close();
  const wav=path.join(OUT,'sfx.wav');fs.writeFileSync(wav,Buffer.from(res.wav,'base64'));
  execSync(`ffmpeg -y -loglevel error -i "${wav}" -c:a libvorbis -q:a 6 "${path.join(OUT,'sfx.ogg')}"`);fs.unlinkSync(wav);
  for(const m of ['main','peace_rast','war_hijaz','war_nahawand'])fs.copyFileSync(path.join(__dirname,'../../src/assets/music/'+m+'.mp3'),path.join(OUT,m+'.mp3'));
  fs.writeFileSync(path.join(__dirname,'../src/shared/SfxMap.lua'),'-- Where each sound effect sits inside sounds/sfx.ogg: {start, length} in seconds. Made by roblox/tools/sfx.js.\nreturn {\n'+
    Object.entries(res.map).map(([k,v])=>`\t${k} = {${v[0]}, ${v[1]}},`).join('\n')+'\n}\n');
  console.log(res.map);
})();
