// the version a public room is for; the CrazyGames copy has rooms of its own
const PUB_VER=BUILD_ID+(CG?'cg':'');
// ── SIJAL · online play: host-run lockstep over WebRTC (PeerJS broker), every client simulates the same world ──
const NET={on:false,host:false,started:false,conns:[],players:[],q:[],code:'',peer:null,up:null,sums:{},last:0,acc:0,goAt:0,warned:false};
const BCMODE=/[?&]bc=1/.test(location.search);
// every player action goes through here: applied at once offline, or sent to the host online
// online, a command only runs when it comes back from the host or server (a ping plus the steady-play buffer later), so its sound
// is played right away on the click instead, and skipped when the command itself runs
const SFX_PRED={atk:'attack',sea:'boat',army:'build',fix:'build',up:'build',build:'build'};
function send(c){const g=G;if(!g)return;if(!NET.on)return applyCmd(g.human,c);if(c&&SFX_PRED[c.k]){sfx(SFX_PRED[c.k]);UI.sfxPred={n:SFX_PRED[c.k],at:performance.now()};}if(NET.host)NET.q.push([g.human,c]);else if(NET.up)NET.up.send({t:'c',c});}
function applyCmd(pid,c){UI.cmdMine=NET.on&&!!G&&pid===G.human;try{return applyCmd0(pid,c);}finally{UI.cmdMine=false;}}
function applyCmd0(pid,c){
  const g=G,n=g.nations[pid],mine=pid===g.human,W=g.W;if(!n||!c)return;let r=0;
  if(c.k==='spawn'){
    if(g.started||n.spawned||!(c.i>=0&&c.i<g.N)||!canSpawn(g,c.i)){if(mine)err('spawn');return;}
    if(FAC[c.fac])n.fac=c.fac;if(!g.o.mp){n.color=FAC[n.fac].c;natPix(n);R.full=true;}
    spawn(g,n,c.i);
    if(mine){const tx=c.i%W,ty=(c.i/W)|0;sfx('city');lookAt(tx,ty,Math.max(fitZoom(g)*3,UI.mob?7:8.5));for(let k=0;k<3;k++)addFx('ring',tx,ty,{r:6+k*3,dur:900+k*500,col:'#ffe9a8'});if(g.o.mp){UI.phase='wait';buildHud();hint(t('mpWait'),true);}}
    if(!g.o.mp){startGame(g);UI.phase='play';buildHud();UI.hintT=performance.now();hint(null);if(g.o.mod==='last'){banner(t('m_lastPrep'),'bad');sfx('alert');}else if(g.o.mod==='titan'){banner(t('m_titanPrep'),'bad');sfx('alert');}}
    return;
  }
  if(c.k==='hop'){spawnHop(g);return;}
  if(c.k==='go'){
    if(g.started)return;for(const m of g.nations)if(m&&m.human&&!m.spawned){const i=pickSpawn(g,12);if(i>=0)spawn(g,m,i);else m.alive=false;}
    startGame(g);UI.phase='play';renderFac();UI.hintT=performance.now();hint(null);const me=g.nations[g.human];if(me&&me.cap)lookAt(me.cap.x,me.cap.y,Math.max(fitZoom(g)*3,UI.mob?7:8.5));return;
  }
  if(c.k==='drop'){if(n.human){n.human=false;feed(t('mpLeft',nmh(n)),'warn');}return;}
  if(!g.started||!n.alive)return;
  const D=c.d!=null?g.nations[c.d]:null;if(c.d!=null&&(!D||!D.alive||c.d===pid))return;
  switch(c.k){
    case'atk':{const i=c.i;if(!(i>=0&&i<g.N)||g.M.ter[i]<2)return;const tx=i%W,ty=(i/W)|0,o=g.owner[i],ratio=clamp(+c.r||.4,.05,1);if(o===pid)return;
      if(o&&canAnnex(g,pid,o)){const T=g.nations[o],nm=nmh(T),pn=natName(T);annex(g,pid,o);if(mine){feed(t('m_annex',nm),'good');sfx('city');banner(t('m_annex',pn));}return;}
      // the tapped spot is on a landmass we do not stand on: go by sea, landing on that landmass
      const lid=g.M.lid[i];let onIt=false;for(let j=0;j<g.N;j++)if(g.owner[j]===pid&&g.M.lid[j]===lid){onIt=true;break;}
      // same landmass, but the land front is far away and the gap in front of us is sea: sail instead
      if(onIt&&seaIsShorter(g,pid,o,i)){const cc=shoreNear(g,i,o,10);if(cc>=0){r=launchBoat(g,pid,cc,ratio);if(typeof r==='object'||r!=='nopath'){if(mine){if(typeof r==='object'){sfx('boat');addFx('text',cc%W,(cc/W)|0,{s:fmt(r.troops),dur:1100,col:'#ffe9a8'});}else err(r);}return;}}}
      if(!onIt){let cc=g.M.coastD[i]===1&&portOk(g,i)?i:nearCoast(g,i,25);if(cc<0)cc=seaLanding(g,pid,o,lid);r=cc>=0?launchBoat(g,pid,cc,ratio):'nopath';
        if(mine){if(typeof r==='object'){sfx('boat');addFx('text',cc%W,(cc/W)|0,{s:fmt(r.troops),dur:1100,col:'#ffe9a8'});}else err(r);}return;}
      const before=n.troops;let boat=false;r=c.m==='all'?launchAttack(g,pid,o,ratio,-1,-1):launchAttack(g,pid,o,ratio,tx,ty,true);
      if(r==='noborder'){const cc=g.M.coastD[i]===1&&portOk(g,i)?i:nearCoast(g,i,8);r=cc>=0?launchBoat(g,pid,cc,ratio):'nopath';if(r==='nopath'){const sl=seaLanding(g,pid,o);if(sl>=0)r=launchBoat(g,pid,sl,ratio);}boat=typeof r==='object';}
      if(!mine)return;if(typeof r==='object'){sfx(boat?'boat':'attack');setTimeout(musTick,0);}if(r==='clash'){feed(t('m_clash'),'good');sfx('attack');}
      if(typeof r==='object'||r==='clash')addFx('text',tx,ty,{s:fmt(before-n.troops),dur:1100,col:'#ffe9a8'});else err(r);return;}
    case'sea':{const tgt=c.d!=null?c.d:(c.at&&c.i>=0&&c.i<g.N&&g.M.ter[c.i]>=2?g.owner[c.i]:-1);if(tgt<0||tgt===pid||(tgt&&!D&&!(g.nations[tgt]&&g.nations[tgt].alive)))return;const ratio=clamp(+c.r||.4,.05,1);let cc=-1;
      // a chosen spot lands exactly there (on their shore near the tap); without one, the nearest reachable shore
      if(c.at&&c.i>=0&&c.i<g.N){cc=shoreNear(g,c.i,tgt,10);r=cc<0?'noshore':launchBoat(g,pid,cc,ratio);}
      else{cc=c.i>=0&&c.i<g.N&&g.owner[c.i]===c.d?(g.M.coastD[c.i]===1&&portOk(g,c.i)?c.i:nearCoast(g,c.i,8)):-1;r=cc>=0?launchBoat(g,pid,cc,ratio):'nopath';if(r==='nopath'){cc=seaLanding(g,pid,c.d);if(cc>=0)r=launchBoat(g,pid,cc,ratio);}}
      if(mine){if(typeof r==='object'){sfx('boat');addFx('text',cc%W,(cc/W)|0,{s:fmt(r.troops),dur:1100,col:'#ffe9a8'});}else err(r);}return;}
    case'army':{r=armyUp(g,n,c.t);if(mine){if(r)err(r);else sfx('build');}return;}
    case'fix':{const si=c.i>=0&&c.i<g.N?g.structAt[c.i]:0,s=si?g.structs[si-1]:null;r=s?repairCity(g,n,s):'no';if(mine){if(r)err(r);else sfx('build');}return;}
    case'up':{const si=c.i>=0&&c.i<g.N?g.structAt[c.i]:0,s=si?g.structs[si-1]:null;r=s?upgrade(g,n,s,c.n|0||1):'no';if(mine){if(r)err(r);else sfx('build');}return;}
    case'build':if(!ST[c.s])return;r=build(g,n,c.s,c.s==='port'||c.s==='coast'?snapPort(g,n,c.i,clamp(c.R|0,0,8),c.s):c.i);if(mine){if(r)err(r);else sfx('build');}return;
    case'msl':if(!MSL[c.s])return;r=launchMissile(g,pid,c.s,c.i);if(mine&&r)err(r);return;
    case'ult':r=useUlt(g,n,c.i);if(mine&&r)err(r);return;
    case'era':if(n.era<4&&!eraUp(g,n)&&mine)err('gold');return;
    case'ally':if(D)propose(g,pid,c.d);return;
    case'break':if(D)breakAlly(g,pid,c.d);return;
    case'emb':setEmb(g,pid,c.d|0,c.v);return;
    case'emo':r=setEmo(g,pid,+c.e,c.d|0);if(mine&&r==='cd')err('emoCd');return;
    case'peace':if(D){r=proposePeace(g,pid,c.d);if(mine&&r==='cd')err('pcd');}return;
    case'gift':if(!D)return;r=gift(g,pid,c.d,+c.amt||0);if(mine){if(!r)err('gold');UI.cardGift=Math.max(50,Math.round(n.gold*.25/10)*10);UI.cardKey='';}return;
    case'renew':if(D&&n.ally[c.d])n.allyRen[c.d]=c.y?1:0;return;
    case'aid':if(D){r=sendAid(g,pid,c.d,+c.amt||0);if(mine&&r)err(r);}return;
    case'arms':if(D){const ok=callArms(g,pid,c.d,c.o|0);if(mine)feed(t(ok?'m_arms':'m_noAllies'));}return;
    case'cancel':{const q=g.attacks.find(q=>q.id===c.id&&q.a===pid);if(q)q.cancel=true;return;}
    // calling a fleet back: the troops come home and the boat slot frees up
    case'cancelB':{const j=g.boats.findIndex(b=>b.id===c.id&&b.a===pid);if(j>=0){n.troops+=g.boats[j].troops;g.boats.splice(j,1);}return;}
    case'acc':case'rej':{const j=g.proposals.findIndex(q=>q.from===c.d&&q.to===pid);if(j>=0){const q=g.proposals[j];g.proposals.splice(j,1);if(c.k==='acc'&&D){if(q.k==='peace'){if(atWar(g,c.d,pid))makePeace(g,c.d,pid);}else setAlly(g,c.d,pid);}else if(q.k==='peace')emit(g,'peaceRej',{a:pid,b:c.d,why:'no'});}return;}
  }
}
// ── transport: PeerJS data channels, or BroadcastChannel between tabs when testing (?bc=1) ──
// the site serves its own PeerJS build converted for older browsers; elsewhere the CDN copy is used
const PEER_CDN='https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js',PEER_LOCAL=/^https?:/.test(location.protocol)&&!/claude\.ai|claudeusercontent/.test(location.host)?'peer.js':null;
const rtcOk=()=>!!(window.RTCPeerConnection&&window.RTCPeerConnection.prototype&&'createDataChannel' in window.RTCPeerConnection.prototype);
function loadPeer(cb,fail){
  if(BCMODE||window.Peer)return cb();if(!rtcOk()){NET.diag='old';return fail('old');}
  const add=(src,next)=>{const s=document.createElement('script');s.src=src;s.onload=()=>window.Peer?cb():next();s.onerror=next;document.head.appendChild(s);};
  const cdn=()=>add(PEER_CDN,()=>{NET.diag='lib';fail('lib');});
  if(PEER_LOCAL)add(PEER_LOCAL,cdn);else cdn();
}
// what this device can do online, shown on the online screen
function diagDraw(){
  const e=$('#diag');if(!e)return;let k,c;
  if(!rtcOk()){k='diagOld';c='bad';}else if(NET.diag==='lib'){k='diagLib';c='bad';}
  else if(LOBBY.peer&&LOBBY.peer.open){k='diagOk';c='good';}
  else if(LOBBY.t0&&Date.now()-LOBBY.t0>10000){k='diagNet';c='warn';}else{k='diagWait';c='';}
  e.className='keys diag '+c;e.textContent=t(k);
}
function wrap(c){const k={c,ok:false,send:d=>{try{c.send(d);}catch(e){}}};c.on('open',()=>{k.ok=true;k.onOpen&&k.onOpen();});c.on('data',d=>k.onData&&k.onData(d));c.on('close',()=>{k.ok=false;k.onClose&&k.onClose();});c.on('error',()=>{});return k;}
function hostOpen(code,onConn,ready,fail){
  if(BCMODE){const ch=NET.peer=new BroadcastChannel('sijal-'+code),map={};ch.onmessage=e=>{const m=e.data;if(m.to!=='host')return;let k=map[m.from];
      if(m.hello){k=map[m.from]={ok:true,send:d=>ch.postMessage({to:m.from,d})};onConn(k);}else if(m.bye){if(k){k.ok=false;k.onClose&&k.onClose();}}else if(k&&k.onData)k.onData(m.d);};return ready();}
  try{const p=NET.peer=new Peer('sijal-'+code);p.on('open',ready);p.on('connection',c=>onConn(wrap(c)));p.on('error',e=>fail(e.type==='unavailable-id'?'retry':'net'));}catch(e){fail('net');}
}
function clientOpen(code,onOpen,fail){
  if(BCMODE){const ch=NET.peer=new BroadcastChannel('sijal-'+code),id='c'+Math.random().toString(36).slice(2),k={ok:true,send:d=>ch.postMessage({to:'host',from:id,d})};
    ch.onmessage=e=>{if(e.data.to===id&&k.onData)k.onData(e.data.d);};ch.postMessage({to:'host',from:id,hello:1});k.bye=()=>ch.postMessage({to:'host',from:id,bye:1});return setTimeout(()=>onOpen(k),80);}
  try{const p=NET.peer=new Peer();p.on('open',()=>{const k=wrap(p.connect('sijal-'+code,{reliable:true,serialization:'json'}));k.onOpen=()=>onOpen(k);});
    p.on('error',e=>fail(e.type==='peer-unavailable'?'room':'net'));}catch(e){fail('net');}
}
// host only: remove a player from the room (lobby or running match); they cannot come back to this room under the same name
function netKick(i){
  const pl=NET.players[i],k=pl&&pl.conn;if(!NET.host||!k||i===0)return;(NET.ban||(NET.ban=new Set())).add(pl.name);
  k.send({t:'kicked'});k.kicked=true;pl.in=false;pl.kicked=true;
  if(NET.started){if(k.pid)NET.q.push([k.pid,{k:'drop'}]);k.ok=false;NET.conns=NET.conns.filter(x=>x!==k);}
  else{NET.players=NET.players.filter(x=>x!==pl);NET.conns=NET.conns.filter(x=>x!==k);lobbyOut();regSend();}
  setTimeout(()=>{try{k.c&&k.c.close();}catch(e){}},400);toast(t('kicked',esc(pl.name)),'prop',2500);
}
function netClose(){
  cgRoom('left');regUnreg();try{if(NET.up&&NET.up.bye)NET.up.bye();if(NET.peer)(NET.peer.destroy||NET.peer.close).call(NET.peer);}catch(e){}
  Object.assign(NET,{on:false,host:false,srv:false,pubInfo:null,started:false,conns:[],players:[],q:[],code:'',peer:null,up:null,sums:{},warned:false,ban:new Set()});
}
function netFail(code){const was=NET.started;netClose();loading(false);if(was)toMenu();else{renderNet();show('net');}err(code);}
// ── public games on the server (same schedule as worker/index.js pubCfg; the server's copy decides, this one lists them):
//  the 5-minute battle every 3 minutes (kind q: small map, open 3 minutes, 10 players);
//  a small game every 2 minutes (open 2 minutes, 10 to 30 players, a real-world region); the big battle every 20 minutes (open 5 minutes, 50 players, the whole world)
const Q_TYPES=['continents','pangaea','islands','inner','twin','shores','crescent','straits','lakes'],qType=k=>Q_TYPES[pubHash(k,0x51ed270b)%Q_TYPES.length];
const PUB_EVERY=120000,Q_EVERY=180000,BIG_EVERY=1200000,BIG_OPEN=300000,PUB_TYPES=['europe','asia','africa','namerica','samerica','arab'];
const pubHash=(k,salt)=>{let h=Math.imul(k|0,2654435761)^salt;h^=h>>>15;h=Math.imul(h,2246822519);h^=h>>>13;return h>>>0;},pubStart=k=>k*PUB_EVERY+pubHash(k,0x2545f491)%60000,qStart=k=>k*Q_EVERY+pubHash(k,0x7f4a7c15)%60000;
function pubPerm(b){let h=pubHash(b,0x1b873593);const r=()=>(h=Math.imul(h^(h>>>15),2246822519)>>>0)/4294967296,a=[0,1,2,3,4,5];for(let i=5;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
function pubType(slot){const b=Math.floor(slot/6),a=pubPerm(b);if(a[0]===pubPerm(b-1)[5])[a[0],a[1]]=[a[1],a[0]];return PUB_TYPES[a[slot-b*6]];}
function pubCfg(kind,slot){const h=pubHash(slot,kind==='b'?0x6b43a9b5:0);
  if(kind==='b'){const at=slot*BIG_EVERY+45000;return{kind,slot,big:true,maxP:50,type:'world',startAt:at,openAt:at-BIG_OPEN};}
  if(kind==='q')return{kind,slot,big:false,rush:true,maxP:10,type:qType(slot),startAt:qStart(slot),openAt:qStart(slot-1)};
  return{kind,slot,big:false,maxP:10+(h%5)*5,type:pubType(slot),startAt:pubStart(slot),openAt:pubStart(slot-1)};}
const pubName=ty=>REAL_MAPS[ty]?t('rtypes')[ty]:t('types')[ty]||ty,mmss=ms=>{const s=Math.max(0,Math.ceil(ms/1000));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');};
function pubList(){const now=Date.now();let k=Math.floor(now/PUB_EVERY)-1;while(pubStart(k)<=now)k++;let m=Math.floor(now/BIG_EVERY);while(m*BIG_EVERY+45000<=now)m++;let q=Math.floor(now/Q_EVERY)-1;while(qStart(q)<=now)q++;return[pubCfg('b',m),pubCfg('q',q),pubCfg('s',k),pubCfg('s',k+1)];}
const PUBN={},PUBP={},PUBP2={};
function pubHtml(){if(!/^https?:/.test(location.protocol))return'';const now=Date.now();
  return`<div class="pubh"><h3>🌍 ${t('pubT')}</h3><small>${t('pubD')}</small></div><div class="pubs">${pubList().map(c=>{const open=now>=c.openAt,id=c.kind+c.slot;
    return`<div class="pubc${c.big?' big':c.rush?' rush':''}"><img src="${worldThumb(c.type,1)}" alt=""><div><b>${c.big?'👑 '+t('pubBig')+' · ':c.rush?'⏱️ '+t('pubRush')+' · ':''}${esc(pubName(c.type))}</b><small>👥 <span class="pubn" data-id="${id}" dir="ltr">${open?(PUBN[id]|0):0}/${c.maxP}</span> <span class="pubp" data-id="${id}">${PUBP[id]!=null?pingTag(PUBP[id]):''}</span></small></div>
    <div class="pubr"><span class="pubt" data-at="${open?c.startAt:c.openAt}">${mmss((open?c.startAt:c.openAt)-now)}</span><small>${t(open?'pubStarts':'pubOpens')}</small></div>${open?`<button class="btn sm ok" data-a="pubJoin:${c.kind}:${c.slot}">${t('pubJoin')}</button>`:''}</div>`;}).join('')}</div>`;}
// how many joined each open game: asked every 15 seconds, only while this list is on screen
function pubCount(){if(UI.screen!=='net'||NET.on||!/^https?:/.test(location.protocol))return;const now=Date.now();
  for(const c of pubList()){const id=c.kind+c.slot,t0=performance.now();fetch(API+'/api/pub?kind='+c.kind+'&slot='+c.slot+'&v='+encodeURIComponent(window.SIJAL_FAKE_VER||PUB_VER)).then(r=>r.ok?r.json():null).then(j=>{if(!j)return;PUBN[id]=j.n|0;const ms=Math.round(performance.now()-t0);PUBP[id]=PUBP[id]!=null?Math.min(PUBP[id],ms):ms;if(!PUBP2[id]){PUBP2[id]=1;setTimeout(pubCount,400);}{const g=document.querySelector('.pubp[data-id="'+id+'"]');if(g)g.outerHTML=`<span class="pubp" data-id="${id}">${pingTag(PUBP[id])}</span>`;}const e=document.querySelector('.pubn[data-id="'+id+'"]');if(e)e.textContent=(now>=c.openAt?PUBN[id]:0)+'/'+c.maxP;}).catch(()=>{});}}
setInterval(pubCount,15000);
function pubTick(){const L=document.querySelectorAll('.pubt');const now=Date.now();let redo=false;L.forEach(e=>{const ms=+e.dataset.at-now;e.textContent=mmss(ms);if(ms<=0)redo=true;});
  if(redo&&UI.screen==='net'&&!NET.on){renderNet();pubCount();}const c=$('#pubCount');if(c&&NET.pubInfo)c.textContent=mmss(NET.pubInfo.startAt-now);
  if(NET.srv&&NET.on&&NET.started&&NET.tok&&G&&G.o.mp&&G.started&&!G.over&&NET.ws&&Date.now()-(NET.lastF||0)>4000)pubRe();
  if(NET.srv&&NET.spawnEnd&&G&&G.o.mp&&!G.started){const left=NET.spawnEnd-now;if(left<=1500&&UI.spawnPick!=null&&UI.phase==='spawn')spawnGo();hint(t(UI.phase==='spawn'?'mpSpawnT':'mpWaitT',Math.max(0,Math.ceil(left/1000))),true);}}
setInterval(pubTick,1000);
// who you are, for ranked and the tournament: your sign-in token (site) or your CrazyGames user token; the server checks it
function rkTok(){const T=new Promise(res=>setTimeout(()=>res(null),4000));
  if(CG){try{const U=window.CrazyGames&&CrazyGames.SDK&&CrazyGames.SDK.user;if(!U||!UI.cgUser)return Promise.resolve(null);return Promise.race([Promise.resolve(U.getUserToken()).then(k=>k?{cg:String(k)}:null).catch(()=>null),T]);}catch(e){return Promise.resolve(null);}}
  if(!cloudOn())return Promise.resolve(null);return Promise.race([lbAuth().then(f=>f&&f.tok?{au:f.tok}:null).catch(()=>null),T]);}
// public battles report what every screen saw (a human realm falling, the end) so the server can rank players from results that agree
function rkEv(g,e){const H=(g.o.players||[]).length,ks=[];for(let i=1;i<=H;i++){const n=g.nations[i];ks.push(n&&n.st?n.st.rk|0:0);}
  if(e.t==='dead'&&e.d>=1&&e.d<=H)NET.up&&NET.up.send({t:'out',pid:e.d,ks});
  else if(e.t==='over'){const al=[];for(let i=1;i<=H;i++){const n=g.nations[i];if(n&&n.alive)al.push(i);}al.sort((a,b)=>g.nations[b].tiles-g.nations[a].tiles||a-b);NET.up&&NET.up.send({t:'end',w:e.w|0,al,ks});}}
function pubJoin(kind,slot){if(NET.on)return;if(!('WebSocket'in window))return err('old');loading(true);rkTok().then(id=>pubJoin2(kind,slot,id));}
function pubJoin2(kind,slot,id){
  const url=(CG?'wss://sijalwar.com':location.origin.replace(/^http/,'ws'))+'/api/pub?kind='+kind+'&slot='+slot+'&v='+encodeURIComponent(window.SIJAL_FAKE_VER||PUB_VER);
  pubSock(url,()=>{Object.assign(NET,{on:true,host:false,srv:true,started:false,code:'',players:[],url,fr:0,tok:'',reTry:0,pubKind:kind,pubSlot:slot});
    NET.up.send(Object.assign({t:'hi',name:myName(),fac:UI.prof.fac,v:window.SIJAL_FAKE_VER||PUB_VER},mySkin(),id||{}));});
}
// one socket to the game's room; if it drops during a battle, reconnect and catch up on the frames that were missed
function pubSock(url,onOpen){let ws;try{ws=new WebSocket(url);}catch(e){loading(false);return err('host');}NET.ws=ws;
  const to=setTimeout(()=>{if(NET.ws===ws&&ws.readyState!==1){try{ws.close();}catch(e){}if(!NET.on){loading(false);err('host');}}},12000);
  ws.onopen=()=>{clearTimeout(to);loading(false);NET.up={send:d=>{try{ws.send(JSON.stringify(d));}catch(e){}},bye:()=>{NET.ws=null;try{ws.close();}catch(e){}}};onOpen();};
  ws.onmessage=ev=>{if(NET.ws!==ws)return;let d;try{d=JSON.parse(ev.data);}catch(e){return;}if(!d)return;
    if(d.t==='lobby'){NET.started=false;NET.room=pubName(d.pub.type);NET.pubInfo=d.pub;NET.players=d.players;NET.you=d.you;renderLobby();show('net');}
    else if(d.t==='start'){NET.spawnEnd=d.spawnMs?Date.now()+d.spawnMs:0;NET.tok=d.tok||'';NET.fr=0;NET.lastF=Date.now();netStart(d.opt,d.me);}
    else if(d.t==='f'){NET.fr++;NET.lastF=Date.now();applyFrame(d);}
    else if(d.t==='catch'){NET.reTry=0;NET.lastF=Date.now();hint(null);for(const f of d.f||[]){NET.fr++;applyFrame(f);}toast('🔌 '+t('mpBack'),'prop',2500);}
    else if(d.t==='gone')netFail('host');
    else if(d.t==='full'||d.t==='started')netFail('full');
    else if(d.t==='ver')netFail('ver');
    else if(d.t==='pong'){NET.ping=Math.round(performance.now()-d.ts);const e=$('#myPing');if(e)e.outerHTML=pingTag(NET.ping,'myPing');}
    else if(d.t==='rk'){const p=UI.prof;if(d.r!=null){const old=p.rk;p.rk=d.r|0;saveProf();if(old!=null&&d.r!==old)toast('🏅 '+t('rkNew',d.r,(d.r>old?'+':'')+(d.r-old)),'prop',5000);}if(d.id)p.rkId=String(d.id);if(d.twT!=null){p.twT=d.twT|0;p.twK=d.wk|0;}if(d.tw)toast('🏆 '+t('twGot',d.tw),'prop',5000);saveProf();}
    else if(d.t==='desync'&&!NET.warned){NET.warned=true;toast(t('mpDesync'),'bad',6000);}};
  ws.onclose=()=>{clearTimeout(to);if(NET.ws!==ws)return;
    if(!(NET.on&&NET.srv)){loading(false);return;}if(G&&G.over)return;
    if(NET.started&&NET.tok)return pubRe();
    netFail('host');};
}
// during a battle a lost connection is retried for about 15 seconds; the room sends back every frame that was missed
function pubRe(){if(!(NET.on&&NET.srv))return;if((NET.reTry|0)>=7)return netFail('host');NET.reTry=(NET.reTry|0)+1;hint(t('mpRe'),true);
  const old=NET.ws;NET.ws=null;try{if(old)old.close();}catch(e){}NET.lastF=Date.now();
  setTimeout(()=>{if(NET.on&&NET.srv)pubSock(NET.url,()=>NET.up.send({t:'re',tok:NET.tok,n:NET.fr}));},600+NET.reTry*400);}

// ── lobby ──
const myName=()=>cleanName(UI.prof.name||t('defName'),t('defName')).slice(0,15),roomName=()=>(UI.prof.room&&!badName(UI.prof.room)?UI.prof.room:t('roomOf',myName())).slice(0,24);
function netHost(tries){
  if(!BCMODE&&!rtcOk())return err('old');loading(true);
  loadPeer(()=>{const A='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';let code='';for(let i=0;i<5;i++)code+=A[(Math.random()*A.length)|0];if(BCMODE&&window.SIJAL_CODE)code=window.SIJAL_CODE;
    hostOpen(code,k=>{const pl={name:'?',fac:'hawks',conn:k,in:false};
        k.onData=d=>{if(!d||k.kicked)return;
          if(d.t==='ping')return k.send({t:'pong',ts:d.ts});
          if(d.t==='hi'&&d.v!==PUB_VER)return k.send({t:'ver'});
          if(d.t==='ack'){k.ack=d.k;return;}
          if(d.t==='hi'){if(NET.ban&&NET.ban.has(String(d.name||'').slice(0,18)))return k.send({t:'kicked'});if(NET.started||pl.in||NET.players.length>=maxP())return k.send({t:'full'});pl.name=cleanName(String(d.name||'').slice(0,15))||'?';pl.fac=FAC[d.fac]?d.fac:'hawks';pl.pat=PATS.includes(d.pat)?d.pat:'';pl.bld=BLDS.includes(d.bld)?d.bld:'';pl.badge=d.badge?1:0;pl.pass=d.pass?1:0;pl.lux=LUXK.includes(d.lux)?d.lux:'';pl.in=true;NET.players.push(pl);NET.conns.push(k);lobbyOut();regSend();}
          else if(d.t==='skin'&&!NET.started&&pl.in){pl.pat=PATS.includes(d.pat)?d.pat:'';pl.bld=BLDS.includes(d.bld)?d.bld:'';pl.lux=LUXK.includes(d.lux)?d.lux:'';}
          else if(d.t==='c'&&NET.started&&k.pid)NET.q.push([k.pid,d.c]);
          else if(d.t==='sum'&&NET.sums[d.k]!=null&&NET.sums[d.k]!==d.v&&!k.bad){k.bad=true;k.send({t:'desync'});toast(t('mpDesync'),'bad',5000);}};
        k.onClose=()=>{if(!pl.in)return;pl.in=false;if(NET.started){if(k.pid)NET.q.push([k.pid,{k:'drop'}]);}else{NET.players=NET.players.filter(x=>x!==pl);NET.conns=NET.conns.filter(x=>x!==k);lobbyOut();regSend();}};},
      ()=>{loading(false);Object.assign(NET,{on:true,host:true,started:false,pub:UI.prof.pub!==false,code,players:[Object.assign({name:myName(),fac:UI.prof.fac,conn:null,in:true},mySkin())],conns:[],q:[]});renderLobby();show('net');regStart();regSend();},
      e=>{if(e==='retry'&&(tries|0)<4){try{NET.peer.destroy();}catch(_){}return netHost((tries|0)+1);}netFail('net');});},netFail);
}
function lobbyOut(){const list=NET.players.map(p=>({name:p.name,fac:p.fac,badge:p.badge?1:0}));NET.players.forEach((p,i)=>{if(p.conn)p.conn.send({t:'lobby',players:list,you:i,code:NET.code,room:roomName()});});if(UI.screen==='net')renderLobby();}
function netJoin(code){
  code=String(code||'').toUpperCase().replace(/[^A-Z0-9]/g,'');if(code.length<4)return err('room');if(!BCMODE&&!rtcOk())return err('old');loading(true);
  const to=setTimeout(()=>{if(!NET.on)netFail('room');},15000);
  loadPeer(()=>clientOpen(code,k=>{clearTimeout(to);loading(false);Object.assign(NET,{on:true,host:false,started:false,up:k,code,players:[]});
      k.onData=d=>{if(!d)return;
        if(d.t==='lobby'){NET.started=false;NET.room=d.room;NET.players=d.players;NET.you=d.you;renderLobby();show('net');}
        else if(d.t==='start')netStart(d.opt,d.me);
        else if(d.t==='f')applyFrame(d);
        else if(d.t==='full')netFail('full');
        else if(d.t==='kicked')netFail('kicked');
        else if(d.t==='ver')netFail('ver');
        else if(d.t==='pong'){NET.ping=Math.round(performance.now()-d.ts);const e=$('#myPing');if(e)e.outerHTML=pingTag(NET.ping,'myPing');}
        else if(d.t==='desync'&&!NET.warned){NET.warned=true;toast(t('mpDesync'),'bad',6000);}};
      k.onClose=()=>{if(NET.on)netFail('host');};
      k.send(Object.assign({t:'hi',name:myName(),fac:UI.prof.fac,v:window.SIJAL_FAKE_VER||PUB_VER},mySkin()));},e=>{clearTimeout(to);netFail(e);}),e=>{clearTimeout(to);netFail(e);});
}
function hostStart(){
  if(!NET.host||NET.started)return;const p=UI.prof;if(p.size<0)p.size=UI.mob?0:1;if(!p.botsN)p.botsN=UI.mob?10:14;
  const sz=Math.min(p.size,3),opt={w:SIZES[sz][0],h:SIZES[sz][1],seed:(Math.random()*2**31)|0,type:p.type,bots:clamp(p.botsN|0,6,80),xpm:xpMul(p),minors:tribesN(),diff:p.diff,mp:true,players:NET.players.map(x=>({name:x.name,fac:x.fac,pat:x.pat||'',bld:x.bld||'',lux:x.lux||'',badge:x.badge?1:0,pass:x.pass?1:0}))};
  regUnreg();NET.waitAt=0;NET.waitShown=0;NET.players.forEach((x,i)=>{if(x.conn){x.conn.pid=i+1;x.conn.ack=0;x.conn.send({t:'start',opt,me:i});}});netStart(opt,0);
}
function netStart(opt,me){
  cgRoom('playing');
  NET.started=true;NET.q=[];NET.sums={};NET.fb=[];NET.pOn=0;NET.pWait=0;loading(true);
  setTimeout(()=>{G=newGame(Object.assign({},opt,{me}));prep(G);UI.phase='spawn';UI.paused=false;UI.speed=1;buildHud();show(null);hint(t('mpSpawn'),true);loading(false);
    NET.last=performance.now();NET.acc=0;NET.goAt=NET.last+60000;if(NET.pend){const P=NET.pend;NET.pend=null;P.forEach(applyFrame);}},40);
}
// players (not the host) keep the frames from the host or server in a short buffer and play them at a steady 10 a second,
// so a late or bunched packet never makes the battle stop and then jump; the buffer is about two frames (0.2 s) and the
// pace eases up or down a little to keep it there
function applyFrame(f){
  const g=G;if(!g||!g.o.mp){(NET.pend||(NET.pend=[])).push(f);return;}
  if(!NET.host){(NET.fb||(NET.fb=[])).push(f);netPlay();return;}
  runFrame(f);
}
function netPlay(){
  const g=G,Q=NET.fb,now=performance.now();if(!Q||!g||!g.o.mp||NET.host){NET.pLast=now;return;}
  while(Q.length&&!Q[0].r)runFrame(Q.shift());
  const dt=Math.min(250,now-(NET.pLast||now));NET.pLast=now;let n=0;for(const f of Q)if(f.r)n++;
  // far behind (the tab was hidden, or a reconnect brought many frames): catch up at once
  if(n>40){while(Q.length)runFrame(Q.shift());NET.pOn=0;return;}
  if(!n){NET.pOn=0;NET.pWait=0;return;}
  if(!NET.pOn){if(!NET.pWait)NET.pWait=now;if(n<2&&now-NET.pWait<160)return;NET.pOn=1;NET.pWait=0;NET.pAcc=100;}
  NET.pAcc+=dt*(n>12?4:n>5?1.5:n>3?1.12:n>=2?1:.9);
  let k=0;while(NET.pAcc>=100&&k<8){let f=null;while(Q.length){f=Q.shift();runFrame(f);if(f.r)break;f=null;}if(!f)break;NET.pAcc-=100;k++;}
  while(Q.length&&!Q[0].r)runFrame(Q.shift());
  if(!Q.length)NET.pAcc=Math.min(NET.pAcc,100);
}
function runFrame(f){
  const g=G;if(!g)return;
  for(const pc of f.c)applyCmd(pc[0],pc[1]);
  if(f.r&&!g.over){tick(g);if(!NET.host&&NET.up&&!NET.srv&&g.tick%5===0)NET.up.send({t:'ack',k:g.tick});if(g.tick%100===0){let v=7;for(const n of g.nations)if(n)v=(v*31+n.tiles*7+Math.floor(n.troops))%1000000007;for(let i=0;i<g.N;i+=13)v=(v*33+g.owner[i])%1000000007;if(NET.host){NET.sums[g.tick]=v;delete NET.sums[g.tick-1000];}else if(NET.up)NET.up.send({t:'sum',k:g.tick,v});}}
}
function frameOut(r){const f={t:'f',c:NET.q,r};NET.q=[];for(const c of NET.conns)if(c.ok)c.send(f);applyFrame(f);}
function netTick(){
  const g=G;if(!NET.on||!NET.host||!NET.started||!g||!g.o.mp||g.over)return;const now=performance.now(),dt=Math.min(400,now-NET.last);NET.last=now;
  if(!g.started){if(now>(NET.hopAt||0)){NET.hopAt=now+1000;NET.q.push([g.human,{k:'hop'}]);}let all=true;for(const n of g.nations)if(n&&n.human&&!n.spawned)all=false;if((all||now>NET.goAt)&&!NET.q.some(c=>c[1].k==='go'))NET.q.push([g.human,{k:'go'}]);if(NET.q.length)frameOut(0);return;}
  if(UI.paused){if(NET.q.length)frameOut(0);return;}
  // never run more than ~2 s ahead of the slowest player; after 8 s of waiting, carry on without them
  let slow=null,lag=0;for(const p of NET.players){const c=p.conn;if(!p.in||!c||!c.ok||!c.pid)continue;const l=g.tick-(c.ack||0);if(l>lag){lag=l;slow=p;}}
  if(slow&&lag>20){if(!NET.waitAt)NET.waitAt=now;if(now-NET.waitAt<8000){NET.acc=0;if(NET.q.length)frameOut(0);if(!NET.waitShown){NET.waitShown=1;hint(t('mpSlow',slow.name),true);}return;}}
  else{NET.waitAt=0;if(NET.waitShown){NET.waitShown=0;hint(null);}}
  NET.acc+=dt*UI.speed;let k=0;while(NET.acc>=100&&k<6){frameOut(1);NET.acc-=100;k++;}if(k===6)NET.acc=0;
}
// host only: after a match, bring everyone back to the room and reopen the battle settings
function netRematch(){
  if(!NET.on||!NET.host)return;NET.started=false;NET.q=[];NET.players=NET.players.filter(p=>p.in);NET.conns=NET.conns.filter(k=>k.ok);
  G.over=G.over||{w:0,why:'dead'};UI.phase='';lobbyOut();regSend();cgRoom('open');renderSetup();show('setup');
}
// ── public room list: one browser holds the room book on a fixed PeerJS id; if it leaves, the next one takes over ──
const REG=window.SIJAL_REG||'sijal-rooms-v1',LOBBY={on:false,peer:null,hold:null,up:null,book:{},list:[],ok:false};
function regStart(){if(BCMODE||LOBBY.on)return;LOBBY.on=true;LOBBY.t0=Date.now();loadPeer(()=>{try{LOBBY.peer=new Peer();LOBBY.peer.on('open',regLink);LOBBY.peer.on('error',e=>{if(e.type==='peer-unavailable')regClaim();});}catch(e){LOBBY.on=false;}},()=>{LOBBY.on=false;});}
function regLink(){
  if(!LOBBY.peer||LOBBY.hold)return;const k=wrap(LOBBY.peer.connect(REG,{reliable:true,serialization:'json'}));
  // a holder that vanished without closing can leave the id taken for a while: give up after 6 s and try to take over
  const to=setTimeout(()=>{if(!k.ok){try{k.c.close();}catch(e){}regClaim();}},6000);
  k.onOpen=()=>{clearTimeout(to);LOBBY.up=k;LOBBY.ok=true;regSend();k.send({t:'list'});};k.onData=d=>{if(d&&d.t==='rooms'){LOBBY.list=d.rooms||[];regDraw();}};
  k.onClose=()=>{if(LOBBY.up===k){LOBBY.up=null;LOBBY.ok=false;setTimeout(()=>{if(!LOBBY.hold)regLink();},400+Math.random()*1600);}};
}
function regClaim(){
  if(LOBBY.hold)return;let h;try{h=new Peer(REG);}catch(e){return;}
  h.on('open',()=>{LOBBY.hold=h;LOBBY.ok=true;regSend();regDraw();});
  h.on('connection',c=>{const k=wrap(c);k.onData=d=>{if(!d)return;if(d.t==='reg'&&d.room&&typeof d.room.code==='string')LOBBY.book[d.room.code.slice(0,8)]=Object.assign({},d.room,{at:Date.now()});else if(d.t==='unreg')delete LOBBY.book[d.code];else if(d.t==='list')k.send({t:'rooms',rooms:regRooms()});};});
  h.on('error',e=>{if(e.type==='unavailable-id'){try{h.destroy();}catch(_){}setTimeout(regLink,800+Math.random()*1500);}});
}
function regRooms(){const now=Date.now(),out=[];for(const c in LOBBY.book){const r=LOBBY.book[c];if(now-r.at>25000)delete LOBBY.book[c];else out.push(r);}return out.slice(0,40);}
function myRoom(){return NET.on&&NET.host&&!NET.started&&NET.pub?{code:NET.code,name:roomName(),n:NET.players.length,m:maxP(),type:UI.prof.type,size:UI.prof.size<0?1:UI.prof.size,diff:UI.prof.diff|0}:null;}
function regSend(){const r=myRoom();if(LOBBY.hold){if(r)LOBBY.book[r.code]=Object.assign({},r,{at:Date.now()});}else if(LOBBY.up&&r)LOBBY.up.send({t:'reg',room:r});}
function regUnreg(){if(!NET.code)return;if(LOBBY.hold)delete LOBBY.book[NET.code];else if(LOBBY.up)LOBBY.up.send({t:'unreg',code:NET.code});}
function regTick(){diagDraw();if(NET.on&&!NET.host&&NET.up&&!NET.started)NET.up.send({t:'ping',ts:performance.now()});if(!LOBBY.on)return;pingRooms();regSend();if(LOBBY.hold){LOBBY.list=regRooms();regDraw();}else if(LOBBY.up)LOBBY.up.send({t:'list'});}
// connection speed to each listed room: a short PeerJS link per room, one ping, then close
const PING={};
function pingTag(ms,id){const c=ms==null?'':ms<80?'good':ms<200?'warn':'bad';return `<span class="ping ${c}"${id?` id="${id}"`:''} title="ping">${ms==null?'…':ms+'ms'}</span>`;}
function pingRooms(){
  if(!LOBBY.peer||NET.on||UI.screen!=='net')return;
  for(const r of LOBBY.list.slice(0,12)){const p=PING[r.code]||(PING[r.code]={ms:null,at:0});if(performance.now()-p.at<9000)continue;p.at=performance.now();
    try{const k=wrap(LOBBY.peer.connect('sijal-'+r.code,{reliable:true,serialization:'json'}));let done=false;
      k.onOpen=()=>k.send({t:'ping',ts:performance.now()});k.onData=d=>{if(d&&d.t==='pong'&&!done){done=true;p.ms=Math.round(performance.now()-d.ts);regDraw();try{k.c.close();}catch(e){}}};
      setTimeout(()=>{if(!done){try{k.c&&k.c.close();}catch(e){}}},6000);}catch(e){}}
}
function regDraw(){
  const e=$('#rooms');if(!e||NET.on)return;const L=LOBBY.list.filter(r=>r.code!==NET.code);
  e.innerHTML=!LOBBY.ok?`<p class="keys">${t('roomsWait')}</p>`:!L.length?`<p class="keys">${t('roomsNone')}</p>`:L.map(r=>`<div class="room"><div><b>${esc(cleanName(r.name))}</b><small>${esc(t('types')[r.type]||(t('rtypes')||{})[r.type]||'')} · ${esc(t('sizes')[r.size]||'')} · ${esc(t('diffs')[r.diff]||'')}</small></div><span>${r.n|0}/${(r.m|0)||16}</span><button class="btn sm ok" data-a="joinR:${esc(r.code)}"${(r.n|0)>=((r.m|0)||16)?' disabled':''}>${(r.n|0)>=((r.m|0)||16)?t('e_full'):t('join')}</button>${pingTag(PING[r.code]?PING[r.code].ms:null)}</div>`).join('');
}
function renderNet(){
  $('#net').innerHTML=`${UI.mob?mtabs('online'):''}<h2>${t('online')}</h2>${pubHtml()}<p class="keys">${t('netNote')}</p>
  <div class="opts" style="grid-template-columns:minmax(0,1fr);width:min(420px,100%)"><label class="fld"><h3>${t('code')}</h3><input id="inCode" maxlength="5" value="${esc(UI.joinCode||'')}" placeholder="ABCDE" autocomplete="off" style="text-transform:uppercase;letter-spacing:.3em;text-align:center" dir="ltr"></label></div>
  <div class="row"><button class="btn" data-a="menu">${t('back')}</button><button class="btn" data-a="hostSetup">${t('hostRoom')}</button><button class="btn big" data-a="join">${t('join')}</button></div>
  <p id="diag" class="keys diag"></p><div class="rmh"><h3>${t('rooms')}</h3><button class="btn sm" data-a="roomsRef">🔄 ${t('roomsRef')}</button></div><div id="rooms" class="rooms"></div>`;
  regStart();regDraw();diagDraw();setTimeout(pubCount,60);
}
// while waiting in a room: wear any skin you own; the host hears about it before the match starts
function lobbySkins(){const p=UI.prof,k=p.skin||{},row=ty=>{const L=ownedSkins(p,ty);if(!L.length)return'';return`<div class="lsk"><small>${t(ty==='pat'?'bpPat':'bpBld')}</small><div>${['',...L].map(id=>`<button class="${(k[ty]||'')===id?'on':''}" data-a="lobSkin:${ty}:${id}">${id?`<img src="${skinPreview(ty,id)}" alt="">`:'✕'}</button>`).join('')}</div></div>`;};
  const lux=SHOP.filter(([ty,id])=>ty==='lux'&&owns(p,ty,id)),lx=lux.length?`<div class="lsk"><small>💎 ${t('skShop')}</small><div>${['',...lux.map(e=>e[1])].map(id=>`<button class="${(k.lux||'')===id?'on':''}" data-a="lobSkin:lux:${id}">${id?`<img src="${luxPreview(id)}" alt="">`:'✕'}</button>`).join('')}</div></div>`:'';
  const h=lx+row('pat')+row('bld');return h?`<h3>🎨 ${t('lobSkin')}</h3>${h}`:'';}
function lobbySkin(ty,id){const p=UI.prof;if(id&&!owns(p,ty,id))return;const S=p.skin||(p.skin={});S[ty]=id||'';if(id&&ty==='lux')S.pat=S.bld='';else if(id)S.lux='';saveProf();const s=mySkin();if(NET.host)Object.assign(NET.players[0],{pat:s.pat,bld:s.bld,lux:s.lux});else if(NET.up)NET.up.send({t:'skin',pat:s.pat,bld:s.bld,lux:s.lux});renderLobby();}
function renderLobby(){
  cgRoom('open');
  if(NET.srv){const P=NET.pubInfo||{};$('#net').innerHTML=`<h2>${P.big?'👑 ':''}${esc(NET.room||'')}</h2><p class="keys">${t('pingHost')}: ${pingTag(NET.ping,'myPing')}</p><div class="code" dir="ltr" id="pubCount">${mmss((P.startAt||0)-Date.now())}</div><p class="keys">${t('pubWait')}</p>${P.realms?`<p class="keys">⚔️ ${t('pubRealms',P.realms)}</p>`:''}
    <h3>👥 <span dir="ltr">${NET.players.length}/${P.max||''}</span></h3><div class="pls">${NET.players.map((p,i)=>`<div class="pl"><i style="background:rgb(${PAL[i%PAL.length]})"></i><b>${p.cr?'<span class="crw">👑</span>':''}${p.badge?BADGE:''}${esc(p.name)}</b>${p.rk?tierTag(p.rk):''}</div>`).join('')}</div>${lobbySkins()}${CG?`<div class="row"><button class="btn ok" data-a="cgInvite">🔗 ${t('cgInvite')}</button></div>`:''}<div class="row"><button class="btn" data-a="leave">${t('leave')}</button></div>`;return;}
  const web=/^https?:/.test(location.protocol)&&!CG,link=web?location.href.split('#')[0]+'#'+NET.code:'';
  $('#net').innerHTML=`<h2>${esc(NET.host?roomName():NET.room||t('lobby'))}</h2>${NET.host?'':`<p class="keys">${t('pingHost')}: ${pingTag(NET.ping,'myPing')}</p>`}<div class="code" dir="ltr">${NET.code}</div>${link?`<p class="keys" style="user-select:text;-webkit-user-select:text" dir="ltr">${esc(link)}</p>`:''}
  <p class="keys">${t(NET.host?'lobbyHost':'lobbyWait')}</p>${NET.host?`<p class="keys"><b>${t(NET.pub?'roomPub':'roomPriv')}</b></p>`:''}<h3>${t('players',NET.players.length)} ${NET.host?'/ '+maxP():''}</h3>
  <div class="pls">${NET.players.map((p,i)=>`<div class="pl"><i style="background:rgb(${PAL[i%PAL.length]})"></i><b>${p.badge?BADGE:''}${esc(p.name)}</b><small>${i===0?t('hostTag'):''}</small>${NET.host&&i>0?`<button class="btn sm warn kick" data-a="kick:${i}">${t('kick')}</button>`:''}</div>`).join('')}</div>
  ${CG?`<div class="row"><button class="btn ok" data-a="cgInvite">🔗 ${t('cgInvite')}</button></div>`:''}${lobbySkins()}
  <div class="row"><button class="btn" data-a="leave">${t('leave')}</button>${NET.host?`<button class="btn big" data-a="netStart">${t('startNet')}</button>`:''}</div>`;
}
setInterval(regTick,4000);
// ── newer version on the site? tell open games so players refresh ──
function checkUpdate(){
  if($('#upd')||!/^https?:/.test(location.protocol)||document.hidden)return;
  fetch('version.json?t='+Date.now(),{cache:'no-store'}).then(r=>r.ok?r.json():null).then(j=>{if(!j||!j.build||j.build===BUILD_ID||j.build===UI.updSkip||$('#upd'))return;UI.updBuild=j.build;
    const d=document.createElement('div');d.id='upd';d.className='pn';d.innerHTML=`<span>${t(G&&!G.o.demo&&G.started&&!G.over?'updMp':'updNew')}</span><button class="btn sm ok" data-a="reload">${t('updGo')}</button><button class="btn sm" data-a="updX">${t('updLater')}</button>`;$('#app').appendChild(d);sfx('coin');}).catch(()=>{});
}
setInterval(checkUpdate,60000);setTimeout(checkUpdate,15000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkUpdate();});

// ── CrazyGames rooms (their copy only): the room a player is in is shared with their site so friends can join and be invited;
// a friends' room while waiting is joinable, a battle in progress is not; a public battle's waiting room can be shared too ──
function cgG(){try{const k=window.CrazyGames&&window.CrazyGames.SDK;return CG&&k&&k.game?k.game:null;}catch(e){return null;}}
function cgParams(){const o=NET.srv?{pub:(NET.pubKind||'s')+':'+(NET.pubSlot|0)}:{roomId:NET.code};if(UI.prof.rkId)o.inv=UI.prof.rkId;return o;}
function cgRoom(st){const g=cgG();if(!g)return;const id=NET.srv?'pub-'+(NET.pubKind||'s')+'-'+(NET.pubSlot|0)+'-'+PUB_VER:NET.code;const key=st+':'+id;if(UI.cgRoomK===key)return;UI.cgRoomK=key;
  try{if(st==='open'&&id){g.updateRoom({roomId:id,isJoinable:true,inviteParams:cgParams()});if(g.showInviteButton)g.showInviteButton(cgParams());}
    else if(st==='playing')g.updateRoom({roomId:id,isJoinable:false});
    else if(st==='left'){if(g.leftRoom)g.leftRoom();if(g.hideInviteButton)g.hideInviteButton();}}catch(e){}}
function cgInvite(){const g=cgG();if(!g)return;let link='';try{link=g.inviteLink(cgParams());}catch(e){}
  Promise.resolve(link).then(l=>{if(!l)return;const done=()=>toast('🔗 '+t('cgInvited'),'good',2500);try{navigator.clipboard.writeText(String(l)).then(done,done);}catch(e){done();}});}
// joining from an invite (when the game opens, or while it is open) and instant multiplayer from the CrazyGames page
function cgJoinFrom(ip){if(!ip)return false;
  if(ip.roomId){if(NET.on)netClose();if(G&&!G.o.demo)toMenu();netJoin(String(ip.roomId));return true;}
  if(ip.pub){const [kd,sl]=String(ip.pub).split(':');if(NET.on)netClose();if(G&&!G.o.demo)toMenu();pubJoin(kd==='b'||kd==='q'?kd:'s',+sl);return true;}
  return false;}
function cgMulti(){const g=cgG();if(!g)return;try{
  if(g.addJoinRoomListener)g.addJoinRoomListener(ip=>{UI.prof.tutAsk=1;cgJoinFrom(ip);});
  const ip=g.inviteParams;if(ip&&ip.inv)invArrive(ip.inv);if(ip&&(ip.roomId||ip.pub)){UI.prof.tutAsk=1;saveProf();setTimeout(()=>cgJoinFrom(ip),200);return;}
  if(g.isInstantMultiplayer){UI.prof.tutAsk=1;saveProf();setTimeout(()=>{if(!NET.on)netHost();},200);}}catch(e){}}
