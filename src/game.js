// ── SIJAL · simulation (pure logic, no DOM) ──
const R_CITY=7,R_CAP=8,R_FORT=8,CITY_MIN=9,COAST_R=17,ALLY_T=1200,PEACE_T=300,SHIELD_R=19,MAX_ATK=6,WIN_SHARE=.99,MON_TIME=1500;

function newGame(o){
  // a map made ahead of time (step by step, behind the loading bar) is used as is
  const M=o.M||genMap(o),N=M.N;if(o.M)delete o.M;
  // how hard each tile is to push through: flat green is fast but rises and falls with the small bumps of the land,
  // forest a little slower, hills slower, high mountains slowest of all (and the higher, the slower)
  {const mv=new Float32Array(N),hh=M.hHill<1e8?M.hHill:Math.max(1e-6,M.hmax),hm=M.hMnt<1e8?M.hMnt:hh*1.5,top=Math.max(hm+1e-6,M.hmax);
    for(let i=0;i<N;i++){const t=M.ter[i];if(t<2)continue;const e=Math.max(0,M.elev[i]),h=Math.min(1,e/hh),b=h*h;
      mv[i]=t===2?1.2*(1+.85*b):t===3?1.6*(1+.5*b):t===4?1.5*(1+.6*b):t===7?2*(1+.5*b):t===5?2.3+1.2*Math.min(1,Math.max(0,(e-hh)/Math.max(1e-6,hm-hh))):4.5+2*Math.min(1,Math.max(0,(e-hm)/(top-hm)));}
    M.mv=mv;}
  const g={o,M,W:M.W,H:M.H,N,tick:0,rng:mulberry32((o.seed^0x9e3779b9)>>>0),owner:new (N>900000?Uint16Array:Uint8Array)(N),NM:N>900000?640:256,fall:new Int32Array(N),fgen:new Uint8Array(N),structAt:new Int16Array(N),
    nations:[null],structs:[],attacks:[],boats:[],missiles:[],pending:[],proposals:[],trades:[],trains:[],rails:[],fills:[],tanks:[],ruins:[],fallList:[],dirty:[],ev:[],snaps:[],snapEvery:40,aid:0,
    season:0,sSpd:1,sCost:1,sGrow:1.3,sGold:1,nextEvent:1100,over:null,started:false,hegemon:0,coalition:0,human:0,
    q:new Int32Array(N),prev:new Int32Array(N),lab:new Int32Array(N),nb:null,diff:DIFF[o.diff==null?1:o.diff],ncity:[],ncDirty:true,used:M.used,grace:[1500,900,450,150][o.diff==null?1:o.diff]};
  for(const c of M.cities)addStruct(g,'city',c.i,0,c.level,c.name);
  setupNations(g);
  return g;
}
function emit(g,t,d){d=d||{};d.t=t;d.tick=g.tick;g.ev.push(d);}

function addNation(g,p){
  const id=g.nations.length,n={id,nameIdx:p.nameIdx,color:p.color,human:!!p.human,fac:p.fac,pers:p.pers||'conq',alive:true,spawned:false,
    troops:8000,gold:150,tiles:0,val:0,maxT:20000,income:5,era:1,cap:null,
    att:new Float32Array(g.NM),ally:new Uint8Array(g.NM),allyAt:new Int32Array(g.NM),allyUntil:new Int32Array(g.NM),allyRen:new Uint8Array(g.NM),allyWarn:new Uint8Array(g.NM),truce:new Int32Array(g.NM),lastHit:new Int32Array(g.NM).fill(-9999),lastAtk:new Int32Array(g.NM).fill(-9999),pg:new Float32Array(g.NM),emb:new Uint8Array(g.NM),embAll:0,emo:0,emoT:0,emoAt:-999,pAsk:new Int32Array(g.NM).fill(-9999),lastHitAny:-9999,
    blitz:0,wall:0,collapse:0,ultAt:500,ultN:0,mSpd:1,mAtk:1,mDef:1,up:{sol:0,tank:0,air:0,nav:0,def:0},cx:0,cy:0,x0:0,y0:0,x1:0,y1:0,coast:0,defS:[],defDirty:true,
    cnt:{city:0,fort:0,port:0,factory:0,camp:0,coast:0,silo:0,shield:0,mon:0},bc:{},mon:null,
    ai:{nextBuild:40+id*3,nextDip:30+id*5,nextWar:120+g.rng()*150,nextNaval:300+g.rng()*300,nextMsl:0,focus:0,focusUntil:0,last:0,propAt:-999},
    st:{conq:0,lost:0,cities:0,kills:0,peak:0,nukes:0}};
  g.nations.push(n);if(n.human)g.human=id;return n;
}
function setupNations(g){
  const o=g.o,rng=g.rng,idx=shuffle([...NAT.ar.keys()],rng),xi=shuffle([...NATX.ar.keys()],rng);
  if(o.players){o.players.forEach((p,i)=>{const n=addNation(g,{human:true,fac:FAC[p.fac]?p.fac:'hawks',color:PAL[i%PAL.length],nameIdx:-1});n.pname=String(p.name||'').slice(0,18)||'P'+(i+1);n.pat=PATS.includes(p.pat)?p.pat:'';n.bld=BLDS.includes(p.bld)?p.bld:'';n.badge=!!p.badge;n.pass=!!p.pass;if(LUXK.includes(p.lux)){n.lux=p.lux;n.pat=LUX[p.lux].pat;n.bld=LUX[p.lux].bld;}});g.human=(o.me|0)+1;}
  else if(!o.demo){const n=addNation(g,{human:true,fac:o.faction||'hawks',color:FAC[o.faction||'hawks'].c,nameIdx:-1}),k=o.skin||{};n.pat=PATS.includes(k.pat)?k.pat:'';n.bld=BLDS.includes(k.bld)?k.bld:'';n.badge=!!k.badge;n.pass=!!k.pass;if(LUXK.includes(k.lux)){n.lux=k.lux;n.pat=LUX[k.lux].pat;n.bld=LUX[k.lux].bld;}}
  const pc=o.demo||o.players?null:FAC[o.faction||'hawks'].c,pal=shuffle(PAL.filter((c,i)=>o.players?i>=o.players.length||o.players.length>=PAL.length:!pc||Math.abs(c[0]-pc[0])+Math.abs(c[1]-pc[1])+Math.abs(c[2]-pc[2])>90),rng);
  const hl=REAL_HOMES[o.type]?shuffle(REAL_HOMES[o.type].slice(),rng):null;
  for(let b=0;b<o.bots;b++){
    const n=addNation(g,{fac:FKEYS[(rng()*FKEYS.length)|0],pers:PKEYS[(rng()*PKEYS.length)|0],color:b<pal.length?pal[b]:pal[b%pal.length].map(v=>clamp(v+((rng()*90)|0)-45,30,240)),nameIdx:b<idx.length?idx[b]:1000+xi[b-idx.length]}),RH=REAL_HOMES[o.type],hs=RH&&b<RH.length*2?homeSpot(g,b,hl):-1,i=hs>=0?hs:pickSpawn(g);
    if(o.names&&b<o.names.length)n.pname=String(o.names[b]).slice(0,15);if(i<0){n.alive=false;continue;}spawn(g,n,i);
  }
  // minor tribes: weak villages scattered over the map, easy prey for whoever reaches them first
  // 'auto': enough tribes to fill the map, about one per 450 tiles of land, up to the most realms a game can hold
  let mc=o.minors==null?60:o.minors==='auto'?Math.max(120,Math.min(g.NM-6-g.nations.length,Math.round(g.M.land/450))):o.minors;
  // very big maps share one budget between big realms and tribes (each realm counts as two tribes)
  if(g.N>600000)mc=Math.max(60,Math.min(mc,650-2*(o.bots|0)));const _mc=mc,tn=shuffle([...Array(600).keys()],rng);
  const spots=tribeSpots(g,mc);
  for(let b=0;b<mc&&b<spots.length&&g.nations.length<g.NM-5;b++){const i=spots[b];
    const n=addNation(g,{fac:'merchants',pers:'sage',color:[135+((rng()*50)|0),125+((rng()*45)|0),105+((rng()*45)|0)],nameIdx:-2});n.minor=true;n.tribe=tn[b];n.ai.nextWar=60+rng()*120;n.troops=6000;spawn(g,n,i);n.cap.level=1;}
  if(o.mod==='hard')for(const n of g.nations)if(n&&!n.human&&!n.minor)n.troops*=2.5;
  // challenge 'titan': one realm starts as a giant (six times the army, rich, a step ahead in age)
  if(o.mod==='titan'){const M=g.nations.filter(n=>n&&!n.human&&!n.minor);if(M.length){const T=M[(rng()*M.length)|0];T.troops*=6;T.gold+=6000;T.era=Math.max(T.era,2);T.titan=true;}}
  for(const n of g.nations)if(n&&!n.human)for(const m of g.nations)if(m&&m!==n)n.att[m.id]=rng()*40-15+(PERS[n.pers].trust-.5)*20+(m.human?[30,10,-5,-20][o.diff==null?1:o.diff]:0);
}
// even spacing: one cell per tribe over the land, a random free spot inside each cell, cells taken in random order
function tribeSpots(g,mc){const W=g.W,H=g.H,M=g.M,rng=g.rng;if(mc<=0)return[];const d=Math.max(5,Math.sqrt(M.land/mc)),cw=Math.ceil(W/d),ch=Math.ceil(H/d),cells=shuffle([...Array(cw*ch).keys()],rng),out=[],min2=(d*.55)**2;
  for(const k of cells){if(out.length>=mc)break;const cx=(k%cw)*d,cy=((k/cw)|0)*d;
    for(let t=0;t<14;t++){const x=Math.min(W-1,(cx+rng()*d)|0),y=Math.min(H-1,(cy+rng()*d)|0),i=y*W+x;if(!canSpawn(g,i))continue;
      let ok=true;for(const j of out){const dx=j%W-x,dy=((j/W)|0)-y;if(dx*dx+dy*dy<min2){ok=false;break;}}if(!ok)continue;out.push(i);break;}}
  return out;}
// before the battle starts, the big realms keep moving around their home area every few seconds, so their spots can't be planned against
function spawnHop(g){if(g.started)return;const W=g.W,H=g.H,rng=g.rng,R=Math.max(15,Math.round(W/60));
  for(const n of g.nations){if(!n||!n.alive||n.human||n.minor||!n.cap||n.cap.dead)continue;if(n.home==null){n.home=n.cap.i;n.hopIn=3+((rng()*8)|0);}if(--n.hopIn>0)continue;n.hopIn=3+((rng()*8)|0);
    const hx=n.home%W,hy=(n.home/W)|0;let to=-1;
    for(let t=0;t<50&&to<0;t++){const x=hx+((rng()*2-1)*R|0),y=hy+((rng()*2-1)*R|0);if(x<0||y<0||x>=W||y>=H)continue;const i=y*W+x;if(!canSpawn(g,i))continue;
      let ok=true;for(const m of g.nations)if(m&&m!==n&&m.cap&&!m.cap.dead&&!m.minor&&(m.cap.x-x)**2+(m.cap.y-y)**2<144){ok=false;break;}if(ok)to=i;}
    if(to<0)continue;
    // lift the realm off its old spot, then set it down on the new one with the same capital
    // (the capital is moved first, so clearing its old tile is not taken as a capture)
    const s=n.cap,k=g.structAt[s.i],ox=s.x,oy=s.y;g.structAt[s.i]=0;s.i=to;s.x=to%W;s.y=(to/W)|0;g.structAt[to]=k;n.cx=s.x;n.cy=s.y;
    // new land first, then the old land is let go (a realm that dropped to no land at all would count as fallen)
    setOwner(g,to,n.id);for(let dy=-7;dy<=7;dy++)for(let dx=-7;dx<=7;dx++){const X=s.x+dx,Y=s.y+dy;if(X<0||Y<0||X>=W||Y>=H||dx*dx+dy*dy>50)continue;const j=Y*W+X;if(g.M.ter[j]>1&&!g.owner[j]&&!g.structAt[j])setOwner(g,j,n.id);}
    for(let dy=-8;dy<=8;dy++)for(let dx=-8;dx<=8;dx++){const X=ox+dx,Y=oy+dy;if(X<0||Y<0||X>=W||Y>=H)continue;const j=Y*W+X;if(g.owner[j]===n.id&&(X-s.x)**2+(Y-s.y)**2>50)setOwner(g,j,0);}}
}
// real maps: big realms start near real cities (lat, lon), then move around them until the battle starts
const REAL_HOMES={world:[[61.2,-149.9],[49.3,-123.1],[47.6,-122.3],[37.8,-122.4],[34.1,-118.2],[33.4,-112.1],[39.7,-105],[32.8,-96.8],[29.8,-95.4],[41.9,-87.6],[33.7,-84.4],[25.8,-80.2],[40.7,-74],[43.7,-79.4],[45.5,-73.6],[49.9,-97.1],[51,-114.1],[19.4,-99.1],[25.7,-100.3],[14.6,-90.5],[23.1,-82.4],[9,-79.5],[62.5,-114.4],[64.2,-51.7],
[4.7,-74.1],[10.5,-66.9],[-0.2,-78.5],[-12,-77],[-3.1,-60],[-1.5,-48.5],[-8,-34.9],[-15.8,-47.9],[-22.9,-43.2],[-23.5,-46.6],[-16.5,-68.1],[-33.4,-70.6],[-34.6,-58.4],[-25.3,-57.6],[-45,-69],
[64.1,-21.9],[53.3,-6.3],[51.5,-0.1],[48.9,2.4],[40.4,-3.7],[38.7,-9.1],[41.9,12.5],[52.5,13.4],[52.2,21],[59.3,18.1],[59.9,10.8],[60.2,24.9],[50.5,30.5],[55.8,37.6],[38,23.7],[44.4,26.1],[48.2,16.4],
[41,29],[39.9,32.9],[24.7,46.7],[21.5,39.2],[30,31.2],[33.3,44.4],[35.7,51.4],[33.5,36.3],[23.6,58.4],[15.4,44.2],[25.2,55.3],[29.4,48],[31.9,35.9],
[33.6,-7.6],[36.8,3],[36.8,10.2],[32.9,13.2],[15.6,32.5],[9,38.7],[-1.3,36.8],[2,45.3],[6.5,3.4],[14.7,-17.5],[12.6,-8],[5.6,-0.2],[-4.3,15.3],[-8.8,13.2],[-6.8,39.3],[-15.4,28.3],[-26.2,28],[-33.9,18.4],[-18.9,47.5],[13.5,2.1],[12.1,15],[16.8,-3],
[24.9,67],[28.6,77.2],[19.1,72.9],[22.6,88.4],[13.1,80.3],[34.5,69.2],[41.3,69.3],[43.2,76.9],[55,82.9],[56.8,60.6],[52.3,104.3],[62,129.7],[43.1,131.9],[39.9,116.4],[31.2,121.5],[30.7,104.1],[23.1,113.3],[43.8,87.6],[29.7,91.1],[47.9,106.9],[37.6,127],[35.7,139.7],[34.7,135.5],[25,121.5],[14.6,121],[21,105.8],[13.8,100.5],[16.8,96.2],[23.8,90.4],[3.1,101.7],[-6.2,106.8],[0.5,114],[-6,145],[59.6,150.8],[53,158.6],[69.3,88.2],
[-31.9,115.9],[-12.5,130.8],[-23.7,133.9],[-27.5,153],[-33.9,151.2],[-37.8,145],[-36.8,174.8],[-43.5,172.6]]};
function homeSpot(g,b,list){const M=REAL_MAPS[g.o.type],W=g.W,H=g.H,[la,lo]=list[b%list.length],L=lo<M.lon[0]?lo+360:lo,cx=Math.round((L-M.lon[0])/(M.lon[1]-M.lon[0])*W),cy=Math.round((M.lat[1]-la)/(M.lat[1]-M.lat[0])*H);
  for(let r=0;r<=24;r++)for(let t=0;t<12+r*4;t++){const x=cx+((g.rng()*2-1)*r|0),y=cy+((g.rng()*2-1)*r|0);if(x<0||y<0||x>=W||y>=H)continue;const i=y*W+x;if(!canSpawn(g,i))continue;
    let ok=true;for(const n of g.nations)if(n&&n.cap&&(n.cap.x-x)**2+(n.cap.y-y)**2<100){ok=false;break;}if(ok)return i;}return -1;}
function canSpawn(g,i){
  const M=g.M;if(i<0||M.ter[i]<2||M.ter[i]===6||g.owner[i]||g.structAt[i])return false;
  const x=i%g.W,y=(i/g.W)|0;
  for(const s of g.structs)if(!s.dead&&s.type==='city'){const d=(s.x-x)**2+(s.y-y)**2;if(d<(!s.owner?49:g.nations[s.owner].minor?100:196))return false;}
  return true;
}
function pickSpawn(g,md){
  const W=g.W,M=g.M,rng=g.rng;let minD=md||Math.sqrt(M.land/(g.o.bots+1)/3.14)*1.25;
  for(let t=0;t<4000;t++){if(t%300===299)minD*=.85;const i=(rng()*g.N)|0;if(!canSpawn(g,i))continue;const x=i%W,y=(i/W)|0;
    let ok=true;for(const n of g.nations)if(n&&n.cap&&hyp(n.cap.x-x,n.cap.y-y)<minD){ok=false;break;}if(!ok)continue;
    let c=0;for(let d=0;d<8;d++){const X=x+DX8[d]*3,Y=y+DY8[d]*3;if(X>=0&&Y>=0&&X<W&&Y<g.H&&M.ter[Y*W+X]>1)c++;}if(c>=6)return i;}
  return -1;
}
function spawn(g,n,i){
  const W=g.W,x=i%W,y=(i/W)|0;n.spawned=true;
  // the daily challenge's rule of the day
  if(n.human&&g.o.mod==='army')n.troops=Math.max(n.troops,50000);if(n.human&&g.o.mod==='rich')n.gold=(n.gold||0)+6000;const R2=n.minor?20:50;
  for(let dy=-7;dy<=7;dy++)for(let dx=-7;dx<=7;dx++){const X=x+dx,Y=y+dy;if(X<0||Y<0||X>=W||Y>=g.H||dx*dx+dy*dy>R2)continue;const j=Y*W+X;if(g.M.ter[j]>1&&!g.owner[j]&&!g.structAt[j])setOwner(g,j,n.id);}
  setOwner(g,i,n.id);n.cap=addStruct(g,'city',i,n.id,2,newCityName(g));n.cap.capital=true;n.cx=x;n.cy=y;
}
function startGame(g){g.started=true;waterIds(g);structPass(g);statsPass(g);if(g.o.mod==='last'&&!g.o.mp)lastStand(g);
  // the titan waits 40 seconds before it moves, so you can get ready
  if(g.o.mod==='titan'&&!g.o.mp){g.calmAt=g.tick+LAST_PREP;for(const n of g.nations)if(n&&n.titan&&n.ai)n.ai.nextWar=g.calmAt;}}
// challenge 'last stand': the match fast-forwards a few minutes, then your neighbours turn on you at once and your army is worn down
function lastStand(g){const me=g.nations[g.human];if(!me)return;
  for(let k=0;k<700&&me.alive;k++){if(k%8===0&&!g.attacks.some(q=>q.a===me.id&&q.d===0&&!q.cancel))launchAttack(g,me.id,0,.3,-1,-1);tick(g);}
  const K=g.nations.length,N=g.nations.filter(n=>n&&n.alive&&!n.human&&!n.minor&&g.nb[me.id*K+n.id]>0).sort((a,b)=>b.tiles-a.tiles).slice(0,3);
  const foes=N.length?N:g.nations.filter(n=>n&&n.alive&&!n.human&&!n.minor).sort((a,b)=>b.tiles-a.tiles).slice(0,2);
  // they mass on your border now and strike in 40 seconds: time to get ready
  for(const n of foes){n.att[me.id]=-100;n.troops=Math.max(n.troops,me.troops*2.6);n.ally[me.id]=0;me.ally[n.id]=0;me.truce[n.id]=0;n.truce[me.id]=0;if(n.ai)n.ai.nextWar=g.tick+LAST_PREP+5;}
  for(const n of g.nations)if(n&&n.ai&&!n.human&&n.ai.nextWar<g.tick+LAST_PREP)n.ai.nextWar=g.tick+LAST_PREP;
  me.troops*=.35;me.gold=Math.min(me.gold,300);g.lastFoes=foes.map(n=>n.id);g.lastAt=g.tick+LAST_PREP;g.ev.length=0;}
const LAST_PREP=400;
function lastStrike(g){const me=g.nations[g.human];if(!me||!me.alive)return;for(const id of g.lastFoes||[]){const n=g.nations[id];if(n&&n.alive){n.troops=Math.max(n.troops,me.troops*2.2);launchAttack(g,n.id,me.id,.55,-1,-1);}}emit(g,'lastStrike',{a:0});}
function newCityName(g){let nm,t=0;do{nm=(g.rng()*288)|0;}while(g.used.has(nm)&&t++<400);g.used.add(nm);return nm;}

// ── structures ──
function addStruct(g,type,i,owner,level,name){
  const s={type,i,x:i%g.W,y:(i/g.W)|0,owner,level:level||1,cd:0,grow:0,dead:false,capital:false,name:name==null?-1:name,born:g.tick};
  g.structs.push(s);g.structAt[i]=g.structs.length;touchStruct(g,s,owner,1);return s;
}
function touchStruct(g,s,o,d){if(o){const n=g.nations[o];n.cnt[s.type]+=d;n.defDirty=true;}else g.ncDirty=true;}
function killStruct(g,s){
  if(s.dead)return;s.dead=true;g.structAt[s.i]=0;touchStruct(g,s,s.owner,-1);emit(g,'razed',{s,a:s.owner});
  if(s.type==='mon'){const n=g.nations[s.owner];if(n)n.mon=null;emit(g,'monLost',{a:s.owner});}
}
function defOf(g,n){
  if(n.defDirty){n.defDirty=false;const a=n.defS=[];
    for(const s of g.structs)if(!s.dead&&!s.build&&s.owner===n.id){if(s.type==='city')a.push(s.x,s.y,s.capital?R_CAP*R_CAP:R_CITY*R_CITY,s.ruin>g.tick?1.1:s.capital?2.2:1.5);else if(s.type==='fort')a.push(s.x,s.y,FT_R(s.level)**2,9+s.level);}}
  return n.defS;
}
function neutCities(g){if(g.ncDirty){g.ncDirty=false;g.ncity=g.structs.filter(s=>!s.dead&&s.type==='city'&&!s.owner);}return g.ncity;}
function nearestCity(g,owner,x,y){let b=null,bd=1e9;for(const s of g.structs)if(!s.dead&&s.type==='city'&&s.owner===owner){const d=(s.x-x)**2+(s.y-y)**2;if(d<bd){bd=d;b=s;}}return b;}
function portOk(g,i){const W=g.W,b=g.M.big,x=i%W;return(x>0&&b[i-1])||(x<W-1&&b[i+1])||(i>=W&&b[i-W])||(i<g.N-W&&b[i+W])?true:false;}
// price rises with how many of that kind you have built yourself (captured ones do not count): ×mul for the first 6, then +12% of that each
function buildCost(g,n,type){const s=ST[type],b=n.bc[type]|0;let c=s.cost;for(let k=0;k<Math.min(b,6);k++)c*=s.mul;if(b>6)c*=1+.12*(b-6);if(type==='fort'&&FAC[n.fac].fort)c*=FAC[n.fac].fort;return Math.round(c/10)*10;}
function canBuild(g,n,type,i){
  const s=ST[type];if(type==='silo'&&g.o.mod==='nomsl')return'mod';if(type==='city'&&g.o.mod==='nocity')return'mod';if(n.era<s.era)return'era';if(n.gold<buildCost(g,n,type))return'gold';if(type==='mon'&&n.mon)return'busy';
  if(i==null||i<0)return 0;
  if(g.owner[i]!==n.id)return'own';if(g.structAt[i]||g.fall[i]>g.tick)return'busy';
  const x=i%g.W,y=(i/g.W)|0;
  for(const t of g.structs)if(!t.dead){const d=(t.x-x)**2+(t.y-y)**2;if(d<16)return'near';if(type==='city'&&t.type==='city'&&d<CITY_MIN*CITY_MIN)return'cnear';}
  if((type==='port'||type==='coast')&&!portOk(g,i))return'coast';
  return 0;
}
function build(g,n,type,i){
  const r=canBuild(g,n,type,i);if(r)return r;n.gold-=buildCost(g,n,type);n.bc[type]=(n.bc[type]|0)+1;
  const s=addStruct(g,type,i,n.id,1,type==='city'?newCityName(g):-1);s.build=g.tick+60;s.bt=60;
  if(type==='mon'){n.mon=s;s.cd=g.tick+MON_TIME;emit(g,'monBuilt',{a:n.id,s});for(const m of g.nations)if(m&&m.alive&&m.id!==n.id&&!m.human)m.att[n.id]=-100;}
  emit(g,'built',{a:n.id,s});return 0;
}
function eraCost(n){return Math.round(ERA_COST[n.era]*(FAC[n.fac].era||1));}
function eraUp(g,n){if(n.era>=4||n.gold<eraCost(n))return false;n.gold-=eraCost(n);n.era++;emit(g,'era',{a:n.id,era:n.era});return true;}

// ── territory ──
function setOwner(g,i,o){
  const old=g.owner[i];if(old===o)return;
  g.owner[i]=o;const v=g.M.val[i];
  if(old){const O=g.nations[old];O.tiles--;O.val-=v;}
  if(o){const P=g.nations[o];P.tiles++;P.val+=v;}
  g.dirty.push(i);
  const si=g.structAt[i];if(si)captured(g,g.structs[si-1],old,o);
  if(old){const O=g.nations[old];if(O.alive&&O.tiles<=0)killNation(g,O,o,i%g.W,(i/g.W)|0);}
}
function captured(g,s,old,o){
  if(g.annexing&&s.type==='city'){touchStruct(g,s,old,-1);s.owner=o;touchStruct(g,s,o,1);s.capital=false;s.grow=0;return;}
  if(s.type!=='city'){
    if(o&&s.type!=='mon'){touchStruct(g,s,old,-1);s.owner=o;touchStruct(g,s,o,1);if(s.type==='factory'){s.rr=0;s.rt2=null;s.tcd=g.tick+100;}}else killStruct(g,s);
    return;
  }
  touchStruct(g,s,old,-1);s.owner=o;touchStruct(g,s,o,1);s.grow=0;
  const P=g.nations[o];if(P)P.st.cities++;
  if(!old){emit(g,'cityJoin',{a:o,s});if(P)P.gold+=60*s.level;flipAround(g,s,o,4);return;}
  const O=g.nations[old];if(s.level>1)s.level--;
  emit(g,'cityFall',{a:o,d:old,s,cap:s.capital});
  if(s.capital){
    s.capital=false;let best=null;
    for(const c of g.structs)if(!c.dead&&c.type==='city'&&c.owner===old&&(!best||c.level>best.level))best=c;
    if(best){best.capital=true;O.cap=best;O.defDirty=true;O.troops*=.75;O.collapse=g.tick+250;emit(g,'capMoved',{d:old,s:best});}
    else{O.cap=null;lostCities(g,O,o);}
  }
}
// a fallen city drags its province with it
function surrender(g,s,O,o){
  const R=6+s.level,W=g.W,H=g.H,oth=[];for(const c of g.structs)if(!c.dead&&c.type==='city'&&c.owner===O.id)oth.push(c);
  for(let y=Math.max(0,s.y-R);y<=Math.min(H-1,s.y+R);y++)for(let x=Math.max(0,s.x-R);x<=Math.min(W-1,s.x+R);x++){
    const d=(x-s.x)**2+(y-s.y)**2;if(d>R*R)continue;const i=y*W+x;if(g.owner[i]!==O.id)continue;
    const si=g.structAt[i];if(si&&g.structs[si-1].type==='city')continue;
    let near=false;for(const c of oth)if((x-c.x)**2+(y-c.y)**2<d){near=true;break;}
    if(!near)setOwner(g,i,o);
  }
}
function flipAround(g,s,o,R){
  const W=g.W;for(let y=Math.max(0,s.y-R);y<=Math.min(g.H-1,s.y+R);y++)for(let x=Math.max(0,s.x-R);x<=Math.min(W-1,s.x+R);x++){
    const i=y*W+x;if((x-s.x)**2+(y-s.y)**2<=R*R&&g.M.ter[i]>1&&!g.owner[i]&&!g.structAt[i]&&g.fall[i]<=g.tick)setOwner(g,i,o);}
}
// a realm that lost every city lives on in whatever land it still holds, until someone takes all of it
function lostCities(g,O,o){O.defDirty=true;O.troops*=.75;O.collapse=g.tick+250;emit(g,'collapse',{d:O.id,a:o});}
// a tribe with no city left falls apart: the conqueror takes the heartland, the rest turns lawless
function collapseNation(g,O,o,s){
  if(!O.alive)return;emit(g,'collapse',{d:O.id,a:o});
  // the conqueror takes the whole fallen realm, buildings included
  const own=g.owner;for(let i=0;i<g.N;i++)if(own[i]===O.id)setOwner(g,i,o);
  if(O.alive)killNation(g,O,o,s.x,s.y);
}
function killNation(g,O,by,x,y){
  if(!O.alive)return;O.alive=false;O.deadAt=g.tick;
  // the victor takes in what is left of the fallen army, its marching columns included
  let left=O.troops;for(const k of g.attacks)if(k.a===O.id){left+=k.troops;k.troops=0;}const B=g.nations[by],tr=B&&B.alive?Math.floor(left*(O.minor?1:.6)):0;O.troops=0;
  // a fallen tribe hands over its whole army and a random purse: 50 to 300 gold, mostly small (200+ about 1 in 16)
  const gd=B&&B.alive?Math.round(O.minor?50+250*g.rng()**8:O.gold*.5):0;
  if(B){B.gold+=gd;B.st.kills++;if(!O.minor)B.st.rk=(B.st.rk|0)+1;B.troops+=tr;}O.gold=0;if(x==null&&B&&B.cap){x=B.cap.x;y=B.cap.y;}
  for(const s of g.structs)if(!s.dead&&s.owner===O.id)killStruct(g,s);
  for(const n of g.nations)if(n){n.ally[O.id]=0;O.ally[n.id]=0;}
  emit(g,'dead',{d:O.id,a:by,tr,gd,x:x|0,y:y|0});
}

// annexation: a realm whose every land border is yours, and whose army is smaller, can be absorbed without a fight
function canAnnex(g,a,d){
  const A=g.nations[a],D=g.nations[d],K=g.nations.length,nb=g.nb;if(!A||!D||a===d||!D.minor||!A.alive||!D.alive||A.ally[d]||!nb||nb.length!==K*K||nb[d*K+a]<1||A.troops<=D.troops)return false;
  for(let x=0;x<K;x++)if(x!==a&&x!==d&&nb[d*K+x]>0)return false;
  return true;
}
function annex(g,a,d){
  if(!canAnnex(g,a,d))return false;const D=g.nations[d],own=g.owner;D.cap=null;g.annexing=true;
  for(let i=0;i<g.N;i++)if(own[i]===d)setOwner(g,i,a);
  g.annexing=false;if(D.alive)killNation(g,D,a);emit(g,'annex',{a,d});return true;
}
// ── attacks: fronts spread tile by tile from a priority queue ──
function adjOwn(g,i,a){const W=g.W,own=g.owner,x=i%W;return(x>0&&own[i-1]===a)||(x<W-1&&own[i+1]===a)||(i>=W&&own[i-W]===a)||(i<g.N-W&&own[i+W]===a);}
// a fort is at full strength against attacks of up to 70K troops, then fades, and is useless (and razed) at 700K
function fortF(k,lv){lv=lv||1;return clamp(1-(k.troops-70000*lv)/(630000*lv),0,1);}
function tileDelay(g,k,n,par){
  let dl=g.M.mv?g.M.mv[n]:T_DELAY[g.M.ter[n]];
  // how much stronger the attack is than the defenders' whole army
  const r=k.d?(k.troops+g.nations[k.a].troops*.25)/Math.max(1000,g.nations[k.d].troops):1;
  // a fort slows attacks around it, less and less as the attack outnumbers the defenders: a realm down to its last few hundred men cannot hold off a huge army for long
  if(k.d){const ds=defOf(g,g.nations[k.d]),W=g.W,x=n%W,y=(n/W)|0;for(let j=0;j<ds.length;j+=4)if(ds[j+3]>=9){const dx=x-ds[j],dy=y-ds[j+1];if(dx*dx+dy*dy<=ds[j+2]){const lv=ds[j+3]-9;dl*=1+3*(1+.25*(lv-1))*fortF(k,lv)*Math.min(1,2/Math.max(1,r));break;}}}
  if(k.tx>=0&&par>=0){const W=g.W;dl*=1+(k.d?.75:.4)*(hyp(n%W-k.tx,((n/W)|0)-k.ty)-hyp(par%W-k.tx,((par/W)|0)-k.ty));}
  // an attack that outnumbers the defenders sweeps through: twice their army is 2.1x the pace, four times 3.2x, at most 4x
  if(r>1)dl/=Math.min(4,1+1.1*Math.log2(r));
  return dl*(k.d?2.6:1)*(.7+g.rng()*.6)*g.sSpd*g.nations[k.a].mSpd*(g.o.rush?RUSH_SPD:1);
}
function tileCost(g,k,i,A,D){
  const t=g.M.ter[i],W=g.W,x=i%W,y=(i/W)|0;
  if(!D){let c=T_COST[t];const si=g.structAt[i];
    if(si&&g.structs[si-1].type==='city')c=600*g.structs[si-1].level+400;
    else for(const s of neutCities(g)){const dx=x-s.x,dy=y-s.y;if(dx*dx+dy*dy<=10){c*=3;break;}}
    return c*g.sCost/(A.mAtk*(1+(k.tb||0)));}
  const dens=D.troops/Math.max(D.tiles,25),ds=defOf(g,D);let z=1;
  for(let j=0;j<ds.length;j+=4){const dx=x-ds[j],dy=y-ds[j+1];if(dx*dx+dy*dy>ds[j+2])continue;const m=ds[j+3]>=9?1+(4+ds[j+3]-9)*fortF(k,ds[j+3]-9):ds[j+3];if(m>z)z=m;}
  return(T_COST[t]*.3+dens*T_DEF[t]*z*D.mDef+garrison(g,i,D)*D.mDef)*g.sCost/(A.mAtk*(1+(k.tb||0)));
}
// a city is held by a share of its nation's whole army: sieges need real force
function garrison(g,i,D){const si=g.structAt[i];if(!si||!D)return 0;const s=g.structs[si-1];return s.type==='city'?D.troops*(.07+.02*s.level)*(s.capital?2:1)*(s.ruin>g.tick?.4:1):0;}
function seedAttack(g,k){
  const own=g.owner,ter=g.M.ter,W=g.W,N=g.N,now=g.tick,seeds=[];let dmin=1e9,ob=-1;
  // only look where the two realms can touch: the attacker's box (refreshed every second, so with a wide margin) cut by the defender's
  const A=g.nations[k.a],D=k.d?g.nations[k.d]:null,H=g.H,mg=30;let bx0=0,by0=0,bx1=W-1,by1=H-1;
  if(A&&A.bbOk&&A.x1>=A.x0){bx0=Math.max(0,A.x0-mg);by0=Math.max(0,A.y0-mg);bx1=Math.min(W-1,A.x1+mg);by1=Math.min(H-1,A.y1+mg);}
  if(D&&D.bbOk&&D.x1>=D.x0){bx0=Math.max(bx0,D.x0-mg);by0=Math.max(by0,D.y0-mg);bx1=Math.min(bx1,D.x1+mg);by1=Math.min(by1,D.y1+mg);}
  for(let y=by0;y<=by1;y++)for(let i=y*W+bx0,ie=y*W+bx1;i<=ie;i++){if(own[i]!==k.d||ter[i]<2||!adjOwn(g,i,k.a))continue;seeds.push(i);
    if(k.tx>=0){const d=hyp(i%W-k.tx,((i/W)|0)-k.ty);if(d<dmin){dmin=d;ob=i;}}}
  if(!seeds.length)return 0;
  if(ob<0)ob=seeds[(g.rng()*seeds.length)|0];k.ox=ob%W;k.oy=(ob/W)|0;
  if(k.focus){const f=seeds.filter(s=>(s%W-k.ox)**2+(((s/W)|0)-k.oy)**2<=49);seeds.length=0;for(const s of f)seeds.push(s);}
  const kk=k.d?1.1:.2;
  for(const s of seeds){let p=now+tileDelay(g,k,s,-1);if(k.tx>=0)p+=kk*(hyp(s%W-k.tx,((s/W)|0)-k.ty)-dmin);k.heap.push(p,s);}
  return seeds.length;
}
function inCor(k,x,y){const dx=k.tx-k.ox,dy=k.ty-k.oy,L=dx*dx+dy*dy;let t=L?((x-k.ox)*dx+(y-k.oy)*dy)/L:0;t=t<0?0:t>1?1:t;const ex=k.ox+dx*t-x,ey=k.oy+dy*t-y;return ex*ex+ey*ey<=64||(x-k.tx)**2+(y-k.ty)**2<=100;}
// each newly reached tile is timed from when its neighbour fell, not from the current tick, so a strong attack can cross several tiles per tick
function pushNb(g,k,i,base){
  const W=g.W,own=g.owner,ter=g.M.ter,x=i%W,h=k.heap,now=base==null?g.tick:Math.max(base,g.tick-1),f=k.focus;let n;
  if(x>0&&own[n=i-1]===k.d&&ter[n]>1&&(!f||inCor(k,n%W,(n/W)|0)))h.push(now+tileDelay(g,k,n,i),n);
  if(x<W-1&&own[n=i+1]===k.d&&ter[n]>1&&(!f||inCor(k,n%W,(n/W)|0)))h.push(now+tileDelay(g,k,n,i),n);
  if(i>=W&&own[n=i-W]===k.d&&ter[n]>1&&(!f||inCor(k,n%W,(n/W)|0)))h.push(now+tileDelay(g,k,n,i),n);
  if(i<g.N-W&&own[n=i+W]===k.d&&ter[n]>1&&(!f||inCor(k,n%W,(n/W)|0)))h.push(now+tileDelay(g,k,n,i),n);
}
// big AI realms answer a player's moves with an emoji (indices into EMO, 1-based)
function react(g,B,A,e){if(B&&A&&B.alive&&!B.human&&!B.minor&&A.human&&(!B.pname||g.rng()<.1))setEmo(g,B.id,e,A.id);}
function warMark(g,A,D){const now=g.tick;if(now-D.lastHit[A.id]>300){emit(g,'war',{a:A.id,d:D.id});react(g,D,A,D.troops<A.troops*.5?10:D.troops>A.troops*1.5?12:11);}D.lastHit[A.id]=now;A.lastAtk[D.id]=now;D.att[A.id]=Math.max(-100,Math.min(D.att[A.id]-35,-45));A.att[D.id]=Math.min(A.att[D.id],-45);}
function launchAttack(g,a,d,ratio,tx,ty,focus){focus=!!focus;
  const A=g.nations[a];if(!A||!A.alive||a===d)return'no';
  const D=d?g.nations[d]:null,now=g.tick;
  if(D){if(!D.alive)return'no';if(A.ally[d])return'ally';if(now<A.truce[d])return'truce';}
  const com=Math.floor(A.troops*ratio);if(com<100)return'few';
  if(tx==null)tx=ty=-1;
  let cnt=0,same=null;for(const k of g.attacks)if(k.a===a&&!k.cancel){cnt++;if(k.d===d&&!k.naval&&!!k.focus===focus&&(tx<0||k.tx<0||hyp(k.tx-tx,k.ty-ty)<10))same=k;}
  let k=same;
  if(!k){if(cnt>=MAX_ATK)return'max';k={id:++g.aid,a,d,troops:0,heap:new Heap(),tx,ty,ox:0,oy:0,born:now,gain:0,reseed:now,focus:focus&&tx>=0};if(!seedAttack(g,k))return'noborder';}
  A.troops-=com;let tr=com;
  // a counter-attack along every border meets all their attacks head on; one aimed at a point only meets their point attacks nearby,
  // and otherwise pushes in normally, taking the ground back where it lands
  if(D)for(const e of g.attacks){if(e.a!==d||e.d!==a||e.troops<=0)continue;if(k.focus&&!(e.focus&&hyp(e.tx-k.tx,e.ty-k.ty)<18))continue;const c=Math.min(e.troops,tr);e.troops-=c;tr-=c;if(tr<=0)break;}
  if(D)warMark(g,A,D);
  if(tr<=0)return'clash';
  k.troops+=tr;if(same){if(tx>=0){k.tx=tx;k.ty=ty;}}else g.attacks.push(k);
  return k;
}
function tickAttacks(g){
  const own=g.owner,now=g.tick;
  for(let ai=g.attacks.length-1;ai>=0;ai--){
    const k=g.attacks[ai],A=g.nations[k.a],D=k.d?g.nations[k.d]:null,h=k.heap;
    let done=!A.alive||(D&&(!D.alive||A.ally[k.d]))||k.troops<=0||k.cancel;
    if(!done){
      let pops=0;
      while(h.size&&h.peek()<=now&&pops++<1500){
        const pr=h.peek(),i=h.pop();if(own[i]!==k.d)continue;
        if(g.fall[i]>now){h.push(g.fall[i]+1,i);continue;}
        if(!adjOwn(g,i,k.a))continue;
        const c=tileCost(g,k,i,A,D);if(k.troops<c){done=true;break;}
        k.troops-=c;k.gain++;A.st.conq++;{const x=i%g.W,y=(i/g.W)|0;if(k.fx==null){k.fx=x;k.fy=y;}else{k.fx+=(x-k.fx)*.08;k.fy+=(y-k.fy)*.08;}}
        if(D){D.troops-=Math.min(D.troops,D.troops/Math.max(D.tiles,25)+garrison(g,i,D)*.5);D.st.lost++;D.lastHitAny=now;D.lastHit[k.a]=now;A.lastAtk[k.d]=now;}
        if(g.structAt[i]){const fs=g.structs[g.structAt[i]-1];if(fs.type==='fort'&&k.troops>=60000*fs.level)killStruct(g,fs);}
        // the exact moment this tile fell (between ticks), so the map can draw the front creeping smoothly
        if(g.rvq)g.rvq.push(i,pr);
        setOwner(g,i,k.a);
        if(D&&!D.alive){done=true;break;}
        pushNb(g,k,i,pr);
      }
      // the front ran dry: find it again right away (at most once a tick) so the attack does not stop for a moment
      if(!done&&!h.size){if(k.focus)done=true;else if(now-k.reseed>=1){k.reseed=now;if(!seedAttack(g,k))done=true;}}
    }
    if(done){if(A.alive&&k.troops>0)A.troops+=k.troops;emit(g,'atkEnd',{a:k.a,d:k.d,gain:k.gain,id:k.id});g.attacks[ai]=g.attacks[g.attacks.length-1];g.attacks.pop();}
  }
}

// ── naval landings ──
function boatSlots(n){const v=n.up?n.up.nav|0:0;return 2+n.cnt.port+(FAC[n.fac].slots||0)+(v>=3?1:0)+(v>=5?1:0);}
function waterPath(g,a,ti){
  const W=g.W,H=g.H,ter=g.M.ter,prev=g.prev,q=g.q;prev.fill(-1);let qh=0,qt=0;const tx=ti%W,ty=(ti/W)|0;
  for(let d=0;d<8;d++){const x=tx+DX8[d],y=ty+DY8[d];if(x<0||y<0||x>=W||y>=H)continue;const j=y*W+x;if(ter[j]<2&&prev[j]<0){prev[j]=j;q[qt++]=j;}}
  while(qh<qt){const c=q[qh++];
    if(adjOwn(g,c,a)){const p=[c];let k=c;while(prev[k]!==k){k=prev[k];p.push(k);}return p;}
    const cx=c%W,cy=(c/W)|0;
    for(let d=0;d<8;d++){const x=cx+DX8[d],y=cy+DY8[d];if(x<0||y<0||x>=W||y>=H)continue;const j=y*W+x;if(ter[j]<2&&prev[j]<0){prev[j]=c;q[qt++]=j;}}}
  return null;
}
// nearest coastal tile (same owner as i) around i
function nearCoast(g,i,R){
  const W=g.W,o=g.owner[i],x0=i%W,y0=(i/W)|0;let b=-1,bd=1e9;
  for(let y=Math.max(0,y0-R);y<=Math.min(g.H-1,y0+R);y++)for(let x=Math.max(0,x0-R);x<=Math.min(W-1,x0+R);x++){
    const j=y*W+x;if(g.M.coastD[j]!==1||g.owner[j]!==o||!portOk(g,j))continue;const d=(x-x0)**2+(y-y0)**2;if(d<bd){bd=d;b=j;}}
  return b;
}
function launchBoat(g,a,ti,ratio){
  const A=g.nations[a],o=g.owner[ti];if(!A.alive||o===a||g.M.ter[ti]<2)return'no';
  if(o){if(A.ally[o])return'ally';if(g.tick<A.truce[o])return'truce';}
  let c=0;for(const b of g.boats)if(b.a===a)c++;if(c>=boatSlots(A))return'maxb';
  const tr=Math.floor(A.troops*ratio);if(tr<200)return'few';
  const path=waterPath(g,a,ti);if(!path)return'nopath';
  A.troops-=tr;const b={id:++g.aid,a,troops:tr,path,p:0,ti,spd:.5*(FAC[A.fac].boat||1)*(1+.15*(A.up?A.up.nav|0:0))};g.boats.push(b);emit(g,'boat',{a,d:o});return b;
}
function landing(g,b){
  const i=b.ti,o=g.owner[i],A=g.nations[b.a],D=o?g.nations[o]:null,now=g.tick;
  if(o===b.a||(D&&(A.ally[o]||now<A.truce[o]))||g.fall[i]>now){A.troops+=b.troops;return;}
  const k={id:++g.aid,a:b.a,d:o,troops:Math.floor(b.troops*(FAC[A.fac].land||1)),heap:new Heap(),tx:-1,ty:-1,ox:i%g.W,oy:(i/g.W)|0,born:now,gain:1,reseed:now,naval:true};
  const c=tileCost(g,k,i,A,D);if(D)warMark(g,A,D);
  if(k.troops<c){emit(g,'landFail',{a:b.a,d:o,x:k.ox,y:k.oy});return;}
  k.troops-=c;if(D){D.troops-=Math.min(D.troops,D.troops/Math.max(D.tiles,25));D.lastHitAny=now;}
  setOwner(g,i,b.a);pushNb(g,k,i);g.attacks.push(k);emit(g,'landed',{a:b.a,d:o,x:k.ox,y:k.oy});
}
function tickBoats(g){
  // coastal batteries shell hostile ships in range once a second
  if(g.tick%10===0){const W=g.W;for(const s of g.structs){if(s.dead||s.build||s.type!=='coast')continue;const O=g.nations[s.owner];let best=null,bd=CO_R(s.level)**2,bc=0;
    for(const b of g.boats){if(b.a===s.owner||O.ally[b.a]||b.sunk)continue;const c=b.path[Math.min(b.path.length-1,Math.floor(b.p))],d=(c%W-s.x)**2+(((c/W)|0)-s.y)**2;if(d<bd){bd=d;best=b;bc=c;}}
    if(best){best.troops-=Math.max(800,best.troops*.15)*(1+.35*(s.level-1));emit(g,'shot',{x:s.x,y:s.y,tx:bc%W,ty:(bc/W)|0});if(best.troops<300){best.sunk=true;emit(g,'sunk',{a:s.owner,d:best.a,x:bc%W,y:(bc/W)|0});}}}}
  for(let j=g.boats.length-1;j>=0;j--){const b=g.boats[j];let rm=!g.nations[b.a].alive||b.sunk;
    if(!rm){b.p+=b.spd;if(b.p>=b.path.length-1){landing(g,b);rm=true;}}
    if(rm){g.boats[j]=g.boats[g.boats.length-1];g.boats.pop();}}
}

// ── trade ships: each port sends a ship to a foreign port and back; the round trip pays gold ──
// sea lanes between two ports: A* (8 ways, every step costs 1, so the length is the same as a plain flood would give)
// ports on seas that never meet are skipped at once, and a lane that must keep off the shore gives up early when it cannot,
// so a new trade route never freezes the game on the big world map
function waterIds(g){if(g.wid)return g.wid;const W=g.W,H=g.H,N=g.N,ter=g.M.ter,id=g.wid=new Int32Array(N),q=g.q;let n=0;
  for(let s=0;s<N;s++){if(ter[s]>1||id[s])continue;n++;let qh=0,qt=0;q[qt++]=s;id[s]=n;
    while(qh<qt){const c=q[qh++],cx=c%W,cy=(c/W)|0;for(let d=0;d<8;d++){const x=cx+DX8[d],y=cy+DY8[d];if(x<0||y<0||x>=W||y>=H)continue;const j=y*W+x;if(ter[j]<2&&!id[j]){id[j]=n;q[qt++]=j;}}}}
  return id;}
function portPath(g,a,b){
  const W=g.W,H=g.H,ter=g.M.ter,wd=g.M.wd,prev=g.prev,dist=g.bfs||(g.bfs=new Int32Array(g.N)),wid=waterIds(g),goal=[],h=new Heap();
  for(let d=0;d<8;d++){const x=b.x+DX8[d],y=b.y+DY8[d];if(x>=0&&y>=0&&x<W&&y<H&&ter[y*W+x]<2)goal.push(y*W+x);}
  if(!goal.length)return null;const gw={};for(const j of goal)gw[wid[j]]=1;
  // guide: a rough sea map in 4x4 blocks (a block is sea if any of its tiles is), flooded once from the destination;
  // the block distance steers the search along the real way round the land instead of into every bay
  const CB=4,cw=Math.ceil(W/CB),ch=Math.ceil(H/CB);if(!g.wcs){const m=g.wcs=new Uint8Array(cw*ch);for(let i=0;i<g.N;i++)if(ter[i]<2)m[((((i/W)|0)/CB)|0)*cw+(((i%W)/CB)|0)]=1;}
  const cs=g.wcs,cd=g.wcd||(g.wcd=new Int32Array(cw*ch)),cq=g.wcq||(g.wcq=new Int32Array(cw*ch));cd.fill(-1);{let qh=0,qt=0;
    for(const j of goal){const c=(((j/W)|0)/CB|0)*cw+(((j%W)/CB)|0);if(cd[c]<0){cd[c]=0;cq[qt++]=c;}}
    while(qh<qt){const c=cq[qh++],cx=c%cw,cy=(c/cw)|0;for(let d=0;d<8;d++){const x=cx+DX8[d],y=cy+DY8[d];if(x<0||y<0||x>=cw||y>=ch)continue;const k=y*cw+x;if(cs[k]&&cd[k]<0){cd[k]=cd[c]+1;cq[qt++]=k;}}}}
  // ships keep 4+ tiles off the shore where they can (a step there costs 2, near the shore 5) except while leaving or entering harbour;
  // the guess is weighted so the search runs straight down the lane instead of opening every equal way
  const step=(j,x,y)=>wd[j]>=4||(x-a.x)**2+(y-a.y)**2<=64||(x-b.x)**2+(y-b.y)**2<=64?2:5;
  const hh=(x,y)=>{const c=cd[((y/CB)|0)*cw+((x/CB)|0)];return c<0?-1:5*Math.max(Math.abs(x-b.x),Math.abs(y-b.y),CB*(c-1));};prev.fill(-1);let st=0;
  for(let d=0;d<8;d++){const x=a.x+DX8[d],y=a.y+DY8[d];if(x<0||y<0||x>=W||y>=H)continue;const j=y*W+x;if(ter[j]<2&&prev[j]<0&&gw[wid[j]]){const e=hh(x,y);if(e<0)continue;prev[j]=j;dist[j]=0;h.push(e,j);st++;}}
  if(!st)return null;
  while(h.size){const c=h.pop();
    if(goal.indexOf(c)>=0){const p=[c];let k=c;while(prev[k]!==k){k=prev[k];p.push(k);}return p.reverse();}
    const cx=c%W,cy=(c/W)|0;
    for(let d=0;d<8;d++){const x=cx+DX8[d],y=cy+DY8[d];if(x<0||y<0||x>=W||y>=H)continue;const j=y*W+x;if(prev[j]<0&&ter[j]<2){const e=hh(x,y);if(e<0)continue;const dc=dist[c]+step(j,x,y);prev[j]=c;dist[j]=dc;h.push(dc+e,j);}}}
  return null;
}
// ── factories and railways: track to nearby own cities and ports, trains that trade with neighbours at peace ──
function landPath(g,a,b,max){
  const W=g.W,H=g.H,ter=g.M.ter,prev=g.prev,q=g.q,dist=g.bfs||(g.bfs=new Int32Array(g.N));prev.fill(-1);let qh=0,qt=0;prev[a]=a;dist[a]=0;q[qt++]=a;
  while(qh<qt){const c=q[qh++];if(c===b){const p=[c];let k=c;while(prev[k]!==k){k=prev[k];p.push(k);}return p.reverse();}
    if(dist[c]>=max)continue;const cx=c%W,cy=(c/W)|0;
    for(let d=0;d<8;d++){const x=cx+DX8[d],y=cy+DY8[d];if(x<0||y<0||x>=W||y>=H)continue;const j=y*W+x;if(ter[j]>1&&prev[j]<0){prev[j]=c;dist[j]=dist[c]+1;q[qt++]=j;}}}
  return null;
}
// tracks a factory at tile i would lay: to up to 4 of the owner's cities and ports within 40 tiles
function railPlan(g,owner,i){
  const W=g.W,x0=i%W,y0=(i/W)|0,c=[];
  for(const s of g.structs)if(!s.dead&&s.owner===owner&&(s.type==='city'||s.type==='port')&&s.i!==i){const d=(s.x-x0)**2+(s.y-y0)**2;if(d<=1600)c.push([d,s]);}
  c.sort((a,b)=>a[0]-b[0]||a[1].i-b[1].i);const out=[];for(const[,s]of c.slice(0,4)){const p=landPath(g,i,s.i,70);if(p)out.push(p);}return out;
}
function railBuild(g,f){g.rails=g.rails.filter(r=>r.f!==f||r.trade);for(const p of railPlan(g,f.owner,f.i))g.rails.push({f,a:f.owner,path:p});}
// the up-to-3 nearest cities of neighbours at peace that trains from (x,y) can reach
function trainTargets(g,owner,x,y){
  const A=g.nations[owner],now=g.tick,c=[];
  for(const s of g.structs){if(s.dead||s.type!=='city'||!s.owner||s.owner===owner||!tradeOk(g,owner,s.owner))continue;const O=g.nations[s.owner];if(O.minor||now-A.lastHit[s.owner]<=300||now-O.lastHit[owner]<=300)continue;
    const d=(s.x-x)**2+(s.y-y)**2;if(d<=4900)c.push([d,s]);}
  c.sort((a,b)=>a[0]-b[0]||a[1].i-b[1].i);return c.slice(0,3).map(e=>e[1]);
}
function launchTrain(g,f){
  const c=trainTargets(g,f.owner,f.x,f.y);
  if(!c.length)return;const pick=c[(g.rng()*c.length)|0],rt=f.rt2||(f.rt2={});
  let path=rt[pick.i];if(path===undefined){path=rt[pick.i]=landPath(g,f.i,pick.i,110)||0;if(path)g.rails.push({f,a:f.owner,path,trade:1});}
  if(!path||path.length<4)return;g.trains.push({a:f.owner,lv:f.level,from:f,to:pick,toOwner:pick.owner,path,p:0,dir:1,spd:.6});
}
function tickTrains(g){
  if(g.tick%10===0)g.rails=g.rails.filter(r=>!r.f.dead&&r.f.owner===r.a);
  for(let j=g.trains.length-1;j>=0;j--){const b=g.trains[j],A=g.nations[b.a];let rm=!A.alive||b.from.dead||b.from.owner!==b.a;
    if(!rm){b.p+=b.spd*b.dir;
      if(b.dir>0&&b.p>=b.path.length-1){b.p=b.path.length-1;b.dir=-1;if(b.to.dead||b.to.owner!==b.toOwner)rm=true;else g.nations[b.to.owner].gold+=b.path.length*.5;}
      else if(b.dir<0&&b.p<=0&&b.empty)rm=true;
      else if(b.dir<0&&b.p<=0){const amt=Math.round((50+b.path.length*2)*(1+.25*(A.era-1))*(1+.35*((b.lv||1)-1)));A.gold+=amt;emit(g,'train',{a:b.a,amt,x:b.from.x,y:b.from.y});rm=true;}}
    if(rm){g.trains[j]=g.trains[g.trains.length-1];g.trains.pop();}}
}
// trade embargo: a realm can stop trading with one neighbour or with everyone; either side refusing stops ships and trains
function tradeOk(g,a,b){const A=g.nations[a],B=g.nations[b];return!A.embAll&&!B.embAll&&!A.emb[b]&&!B.emb[a];}
function setEmb(g,a,d,v){const A=g.nations[a];if(!A)return;v=v?1:0;if(d){if(g.nations[d])A.emb[d]=v;}else{A.embAll=v;if(!v)A.emb.fill(0);}
  // ships and trains on their way out turn round and go home empty; those already coming back finish their trip
  for(const L of[g.trades,g.trains])for(const b of L){const o=b.to&&b.to.owner;if((b.a===a||o===a)&&o&&!tradeOk(g,b.a,o)&&b.dir>0){b.dir=-1;b.empty=1;}}emit(g,'emb',{a,d,v});}
// emoji over a realm for everyone to see (optionally aimed at one realm), at most one every 3 seconds
function setEmo(g,a,e,to){const A=g.nations[a];if(!A||!A.alive||!(e>=1&&e<=EMO.length)||g.tick-A.emoAt<30)return'cd';if(EMO[e-1]==='67'&&!A.pass)return'pass';A.emo=e;A.emoT=g.tick+60;A.emoAt=g.tick;emit(g,'emo',{a,e,to:to|0});return 0;}
function launchTrade(g,s){
  const A=g.nations[s.owner],now=g.tick,c=[];
  for(const p of g.structs)if(!p.dead&&!p.build&&p.type==='port'&&p.owner&&p.owner!==s.owner&&tradeOk(g,s.owner,p.owner)&&now-A.lastHit[p.owner]>300&&now-g.nations[p.owner].lastHit[s.owner]>300)c.push(p);
  if(!c.length)return;const d=c[(g.rng()*c.length)|0],rt=s.rt||(s.rt={});let path=rt[d.i];
  if(path===undefined){const back=d.rt&&d.rt[s.i];
    // at most one new sea lane is worked out per tick, so many ports opening at once never add up to a freeze
    if(back===undefined){if(g.ppAt===now){s.tcd=now+1+((g.rng()*5)|0);return;}g.ppAt=now;}path=rt[d.i]=back!==undefined?(back&&back.slice().reverse()):portPath(g,s,d);}if(!path||path.length<4)return;
  g.trades.push({a:s.owner,lv:s.level,from:s,to:d,path,p:0,dir:1,spd:.45*(FAC[A.fac].boat||1)});
}
function tickTrades(g){
  for(let j=g.trades.length-1;j>=0;j--){const b=g.trades[j],A=g.nations[b.a];let rm=!A.alive||b.from.dead||b.from.owner!==b.a;
    if(!rm){b.p+=b.spd*b.dir;
      if(b.dir>0&&b.p>=b.path.length-1){b.p=b.path.length-1;b.dir=-1;if(b.to.dead||!b.to.owner)rm=true;else g.nations[b.to.owner].gold+=b.path.length*.6;}
      else if(b.dir<0&&b.p<=0&&b.empty)rm=true;
      else if(b.dir<0&&b.p<=0){const amt=Math.round((60+b.path.length*2.2)*(1+.25*(A.era-1))*(FAC[A.fac].port||1)*(1+.35*((b.lv||1)-1)));A.gold+=amt;emit(g,'trade',{a:b.a,amt,x:b.from.x,y:b.from.y});rm=true;}}
    if(rm){g.trades[j]=g.trades[g.trades.length-1];g.trades.pop();}}
}
// nearest enemy shore reachable by sea from our own coast (used when the tapped spot has no usable beach)
// nearest shore tile of realm o within R of a tapped spot (land or sea), facing open water
// ── building upgrades: every building can be raised to level 5 ──
const UP_MULT=[0,0,1,1.6,2.6,4],SH_P={rocket:[0,.7,.8,.9,.95,1],nuke:[0,.25,.4,.6,.8,.95],doom:[0,0,0,.15,.4,.75]};
// defence range grows a lot with each upgrade
const FT_R=lv=>Math.round(R_FORT+2.5*(lv-1)),CO_R=lv=>COAST_R+4*(lv-1),SH_R=lv=>SHIELD_R+4*(lv-1),SH_CD=lv=>48-7*(lv-1),SH_N=lv=>[0,1,2,3,3,4][lv]||1;
// a dome holds a few interceptors at once (more with each level), each reloading on its own, faster with each level
function shReady(s,now){const n=SH_N(s.level),q=s.ics||(s.ics=[]);while(q.length<n)q.push(0);for(let k=0;k<n;k++)if(q[k]<=now)return k;return -1;}
function upCost(s){return s.level>=5?0:Math.round((s.type==='city'?500:ST[s.type].cost)*UP_MULT[s.level+1]/10)*10;}
function upEra(s){return s.level+1>=5?4:s.level+1>=4?3:1;}
function canUp(g,n,s){if(!s||s.dead||s.owner!==n.id||!ST[s.type]||s.type==='mon')return'no';if(s.level>=5)return'lvmax';if(s.build>g.tick||s.upAt>g.tick||(s.ruin>g.tick))return'upbusy';if(n.era<upEra(s))return'era';if(n.gold<upCost(s))return'gold';return 0;}
// a city hit by a missile works at a fraction until it is rebuilt; paying fixes it at once, priced by the time left and the city's size
function repairCost(g,s){const left=Math.max(0,(s.ruin||0)-g.tick);return left?Math.max(50,Math.round(Math.ceil(left/TPS)*(10+6*s.level)*(s.capital?1.5:1)/10)*10):0;}
function repairCity(g,n,s){if(!s||s.dead||s.owner!==n.id||s.type!=='city'||!(s.ruin>g.tick))return'no';const c=repairCost(g,s);if(n.gold<c)return'gold';
  n.gold-=c;s.ruin=g.tick;n.defDirty=true;emit(g,'repair',{s,a:n.id});return 0;}
// army upgrades: soldiers (a bigger, faster-growing army), tanks (stronger attacks), planes (faster attacks); five levels each
const ARMY_UP={sol:{cost:[600,1400,3000,5600,9500],era:[1,1,2,3,4]},tank:{cost:[1500,3200,5800,9500,15000],era:[2,3,3,4,4]},air:{cost:[2500,5200,8500,13000,20000],era:[3,3,4,4,4]},nav:{cost:[1200,2600,4800,8000,12500],era:[2,2,3,3,4]},def:{cost:[800,1800,3600,6500,10500],era:[1,2,2,3,4]}};
function canArmy(g,n,k){const A=ARMY_UP[k];if(!A||!n||!n.alive)return'no';const lv=(n.up||(n.up={sol:0,tank:0,air:0,nav:0,def:0}))[k]|0;if(lv>=5)return'lvmax';if(n.era<A.era[lv])return'era';if(n.gold<A.cost[lv])return'gold';return 0;}
function armyUp(g,n,k){const r=canArmy(g,n,k);if(r)return r;const lv=n.up[k]|0;n.gold-=ARMY_UP[k].cost[lv];n.up[k]=lv+1;emit(g,'armyUp',{a:n.id,k,lv:lv+1});return 0;}
// several levels in one go: all of them are paid now, then they finish one after another
function upPlan(n,s,cnt){let lv=s.level,cost=0,k=0;for(;k<cnt&&lv<5;k++){const t=Object.assign({},s,{level:lv});if(n.era<upEra(t))break;cost+=upCost(t);lv++;}return{k,cost};}
function upgrade(g,n,s,cnt){const r=canUp(g,n,s);if(r)return r;const P=upPlan(n,s,Math.max(1,Math.min(5,cnt|0||1)));if(n.gold<P.cost)return'gold';n.gold-=P.cost;s.upQ=P.k-1;s.upAt=g.tick+60;emit(g,'upStart',{a:n.id,s});return 0;}
// is the target reached sooner by sea? walks the land from the target to our realm (breadth-first) and compares that
// with the straight gap from our nearest tile, which must be mostly water
function seaIsShorter(g,a,o,i){
  const W=g.W,H=g.H,N=g.N,own=g.owner,ter=g.M.ter,tx=i%W,ty=(i/W)|0;let dOwn=1e9,ox=0,oy=0;
  for(let j=0;j<N;j++){if(own[j]!==a)continue;const x=j%W,y=(j/W)|0,d=(x-tx)**2+(y-ty)**2;if(d<dOwn){dOwn=d;ox=x;oy=y;}}
  dOwn=Math.sqrt(dOwn);if(dOwn<4)return false;
  let w=0,n=0;const steps=Math.max(4,Math.ceil(dOwn));for(let k=1;k<steps;k++){const x=Math.round(ox+(tx-ox)*k/steps),y=Math.round(oy+(ty-oy)*k/steps);n++;if(ter[y*W+x]<2)w++;}
  if(w/n<=.35)return false;
  const lim=dOwn*1.7+10,dist=g.bfs||(g.bfs=new Int32Array(N)),q=g.q;dist.fill(-1);let qh=0,qt=0;dist[i]=0;q[qt++]=i;
  while(qh<qt){const c=q[qh++],dc=dist[c];if(own[c]===a)return false;if(dc>=lim)continue;const x=c%W;
    for(const nb of[x>0?c-1:-1,x<W-1?c+1:-1,c>=W?c-W:-1,c<N-W?c+W:-1])if(nb>=0&&dist[nb]<0&&ter[nb]>1){dist[nb]=dc+1;q[qt++]=nb;}}
  return true;
}
function shoreNear(g,i,o,R){
  const W=g.W,x0=i%W,y0=(i/W)|0;let b=-1,bd=1e9;
  for(let y=Math.max(0,y0-R);y<=Math.min(g.H-1,y0+R);y++)for(let x=Math.max(0,x0-R);x<=Math.min(W-1,x0+R);x++){
    const j=y*W+x;if(g.owner[j]!==o||g.M.ter[j]<2||g.M.coastD[j]!==1||!portOk(g,j)||g.fall[j]>g.tick)continue;const d=(x-x0)**2+(y-y0)**2;if(d<bd&&d<=R*R){bd=d;b=j;}}
  return b;
}
function seaLanding(g,a,o,lid){
  const W=g.W,H=g.H,N=g.N,ter=g.M.ter,own=g.owner,prev=g.prev,q=g.q,now=g.tick;prev.fill(-1);let qh=0,qt=0;
  for(let i=0;i<N;i++)if(ter[i]<2&&adjOwn(g,i,a)){prev[i]=i;q[qt++]=i;}
  while(qh<qt){const c=q[qh++],cx=c%W,cy=(c/W)|0;
    for(let d=0;d<4;d++){const x=cx+DX8[d],y=cy+DY8[d];if(x<0||y<0||x>=W||y>=H)continue;const j=y*W+x;if(ter[j]>1&&own[j]===o&&g.fall[j]<=now&&(lid==null||g.M.lid[j]===lid))return j;}
    for(let d=0;d<8;d++){const x=cx+DX8[d],y=cy+DY8[d];if(x<0||y<0||x>=W||y>=H)continue;const j=y*W+x;if(ter[j]<2&&prev[j]<0){prev[j]=c;q[qt++]=j;}}}
  return -1;
}
// a port may be placed a little inland: it snaps to the nearest free shore tile
function snapPort(g,n,i,R,ty){ty=ty||'port';
  if(!canBuild(g,n,ty,i))return i;const W=g.W,x0=i%W,y0=(i/W)|0;let b=i,bd=1e9;
  for(let y=Math.max(0,y0-R);y<=Math.min(g.H-1,y0+R);y++)for(let x=Math.max(0,x0-R);x<=Math.min(W-1,x0+R);x++){const d=(x-x0)**2+(y-y0)**2;if(d<bd&&d<=R*R&&!canBuild(g,n,ty,y*W+x)){bd=d;b=y*W+x;}}
  return b;
}
// ── missiles, blasts, ultimates ──
function mslCost(n,type){return Math.round(MSL[type].cost*(FAC[n.fac].msl||1));}
function launchMissile(g,a,type,ti){
  const A=g.nations[a],m=MSL[type],now=g.tick;if(g.o.mod==='nomsl')return'mod';if(A.era<m.era)return'era';const cost=mslCost(A,type);if(A.gold<cost)return'gold';
  if(ti==null||ti<0||g.M.ter[ti]<2)return'no';const o=g.owner[ti];if(o&&A.ally[o])return'ally';if(o&&now<A.truce[o])return'truce';
  const tx=ti%g.W,ty=(ti/g.W)|0;let silo=null,bd=1e9;
  for(const s of g.structs)if(!s.dead&&s.owner===a&&s.type==='silo'&&!s.build&&s.cd<=now){const d=hyp(s.x-tx,s.y-ty);if(d<bd){bd=d;silo=s;}}
  if(!silo)return A.cnt.silo?'cd':'nosilo';
  A.gold-=cost;silo.cd=now+Math.round(m.cd*(1-.15*(silo.level-1)));if(o)react(g,g.nations[o],A,type==='rocket'?28:10);if(type==='nuke')A.st.nukes++;
  g.missiles.push({a,type,sx:silo.x,sy:silo.y,tx,ty,t:0,dur:clamp(bd*.55,22,80)});emit(g,'launch',{a,type,x:tx,y:ty,d:o});return 0;
}
const IC_SEE=.3,IC_MEET=.62;
function tickMissiles(g){
  for(let j=g.missiles.length-1;j>=0;j--){const m=g.missiles[j];m.t+=1/m.dur;
    // a dome spots the missile early in its flight and fires right away; the interceptor meets it high in the air, well short of the target
    if(!m.ck&&m.t>=IC_SEE){m.ck=1;let ic=null;
      for(const s of g.structs)if(!s.dead&&!s.build&&s.type==='shield'&&s.owner!==m.a&&!g.nations[s.owner].ally[m.a]&&(s.x-m.tx)**2+(s.y-m.ty)**2<=SH_R(s.level)**2){const kk=shReady(s,g.tick);if(kk<0)continue;
        s.ics[kk]=g.tick+SH_CD(s.level);ic={s:s.i,a:s.owner,l:m.t,at:IC_MEET,ok:g.rng()<SH_P[m.type][s.level]};if(ic.ok)break;}
      if(ic)m.ic=ic;}
    if(m.ic&&m.ic.ok&&m.t>=m.ic.at){g.missiles.splice(j,1);emit(g,'intercept',{x:m.tx,y:m.ty,a:m.ic.a});continue;}
    if(m.t<1)continue;g.missiles.splice(j,1);
    {const R2=MSL[m.type].r**2;for(const T of g.tanks)if(T.a!==m.a&&!g.nations[T.a].ally[m.a]&&(T.x-.5-m.tx)**2+(T.y-.5-m.ty)**2<=R2)T.hp=0;
      const nk=m.type==='nuke',dm=m.type==='doom';blast(g,m.tx,m.ty,MSL[m.type].r,m.a,{fall:dm?460:nk?320:70,kill:dm?4:nk?3:1.6,lvl:dm?3:nk?2:1,ruin:nk?900:400,wipe:dm});emit(g,'boom',{x:m.tx,y:m.ty,r:MSL[m.type].r,type:m.type,a:m.a});}}
}
// missile damage to a city: rockets and bombs leave it in ruins (no growth, no income, weaker defence) for a while;
// an atom bomb erases a small city, and the doomsday bomb erases every building it touches
function hitCity(g,s,o,by){
  if(o.wipe||(o.lvl>=2&&s.level-o.lvl<1)){destroyCity(g,s,by);return true;}
  s.level=Math.max(1,s.level-o.lvl);s.ruin=Math.max(s.ruin||0,g.tick+(o.ruin||300));s.grow=0;if(s.owner)g.nations[s.owner].defDirty=true;
  emit(g,'cityHit',{s,a:by,d:s.owner});return false;
}
function destroyCity(g,s,by){
  if(s.dead)return;const O=s.owner?g.nations[s.owner]:null,cap=s.capital;s.capital=false;killStruct(g,s);g.ruins.push({x:s.x,y:s.y,until:g.tick+1500});
  emit(g,'cityGone',{s,a:by,d:O?O.id:0});
  if(O&&O.alive&&cap){let best=null;for(const c of g.structs)if(!c.dead&&c.type==='city'&&c.owner===O.id&&(!best||c.level>best.level))best=c;
    if(best){best.capital=true;O.cap=best;O.defDirty=true;O.collapse=g.tick+250;emit(g,'capMoved',{d:O.id,s:best});}else{O.cap=null;lostCities(g,O,by||0);}}
}
function blast(g,cx,cy,R,by,o){
  const W=g.W,H=g.H,now=g.tick,hits=new Map();
  for(let y=Math.max(0,Math.floor(cy-R));y<=Math.min(H-1,Math.ceil(cy+R));y++)for(let x=Math.max(0,Math.floor(cx-R));x<=Math.min(W-1,Math.ceil(cx+R));x++){
    const d=hyp(x-cx,y-cy);if(d>R)continue;const i=y*W+x;if(g.M.ter[i]<2||(o.coast&&g.M.coastD[i]>o.coast))continue;
    const si=g.structAt[i];
    if(si&&g.structs[si-1].type==='city'){const s=g.structs[si-1];if(d<=R*.85){if(!hitCity(g,s,o,by))continue;}else if(!o.wipe)continue;else destroyCity(g,s,by);}
    else if(si&&o.wipe)killStruct(g,g.structs[si-1]);
    const ow=g.owner[i];if(ow&&g.rng()<1.2-d/R*.6){hits.set(ow,(hits.get(ow)||0)+1);setOwner(g,i,0);}
    // the burning ground thins out toward the edge, so it is never a clean circle; snow and winter cut it short
    if(o.fall&&(d<=R*.65||g.rng()<1-(d/R-.65)/.32)){if(g.fall[i]<=now)g.fallList.push(i);g.fgen[i]=0;g.fall[i]=Math.floor(now+o.fall*(.6+.4*g.rng())*(g.season===3||g.M.ter[i]===7?.55:1));g.dirty.push(i);}
  }
  for(const[ow,c]of hits){const O=g.nations[ow];if(!O.alive)continue;
    O.troops=Math.max(0,O.troops-Math.min(O.troops*.7,c*(O.troops/Math.max(O.tiles+c,25))*o.kill));O.lastHitAny=now;
    if(by&&by!==ow){O.lastHit[by]=now;O.att[by]=Math.max(-100,O.att[by]-50);if(O.ally[by])breakAlly(g,by,ow);}}
}
function useUlt(g,n,ti){
  const u=FAC[n.fac].ult,U=ULT[u],now=g.tick,W=g.W;if((n.ultN|0)>=ULT_MAX)return'ulim';if(now<n.ultAt)return'cd';if(n.gold<U.cost)return'gold';
  let x=-1,y=-1;
  if(U.tg){
    if(ti==null||ti<0)return'target';x=ti%W;y=(ti/W)|0;
    if(u==='bribe'){
      const R=9,list=[];let ok=false;
      for(let Y=Math.max(0,y-R);Y<=Math.min(g.H-1,y+R);Y++)for(let X=Math.max(0,x-R);X<=Math.min(W-1,x+R);X++){
        if((X-x)**2+(Y-y)**2>R*R)continue;const i=Y*W+X,o=g.owner[i];if(o===n.id){ok=true;continue;}
        if(o&&!n.ally[o]&&!(g.structAt[i]&&g.structs[g.structAt[i]-1].type==='city'))list.push(i);}
      if(!ok)return'far';if(!list.length)return'no';
      for(const i of list){const o=g.owner[i];if(!o)continue;const O=g.nations[o];if(now-O.lastHit[n.id]>50)warMark(g,n,O);setOwner(g,i,n.id);}
    }else g.pending.push({type:u,x,y,at:now+(u==='beam'?12:18),by:n.id});
  }else if(u==='blitz')n.blitz=now+220;else if(u==='wall')n.wall=now+250;else n.troops+=n.maxT*.2;
  n.gold-=U.cost;n.ultAt=now+U.cd;n.ultN=(n.ultN|0)+1;emit(g,'ult',{a:n.id,u,x,y});return 0;
}
function tickPending(g){
  const now=g.tick;for(let j=g.pending.length-1;j>=0;j--){const p=g.pending[j];if(now<p.at)continue;g.pending.splice(j,1);
    if(p.type==='meteor')blast(g,p.x,p.y,6,0,{fall:110,kill:1.5,lvl:1});
    else if(p.type==='tsunami')blast(g,p.x,p.y,10,p.by,{coast:4,kill:2,lvl:1});
    else blast(g,p.x,p.y,5,p.by,{fall:60,kill:2.5,lvl:1});
    emit(g,'boom',{x:p.x,y:p.y,r:p.type==='tsunami'?10:6,type:p.type,a:p.by||0});}
}

// ── diplomacy ──
function setAlly(g,a,b){
  const A=g.nations[a],B=g.nations[b];A.ally[b]=B.ally[a]=1;A.allyAt[b]=B.allyAt[a]=g.tick;A.allyUntil[b]=B.allyUntil[a]=g.tick+ALLY_T;A.allyRen[b]=B.allyRen[a]=A.allyWarn[b]=B.allyWarn[a]=0;A.att[b]=Math.max(A.att[b],30);B.att[a]=Math.max(B.att[a],30);
  for(const k of g.attacks)if((k.a===a&&k.d===b)||(k.a===b&&k.d===a))k.cancel=true;emit(g,'ally',{a,b});react(g,A,B,21);react(g,B,A,21);
}
const BETRAY_T=600,BETRAY_DEF=.4;
function breakAlly(g,a,b){
  const A=g.nations[a],B=g.nations[b];if(!A.ally[b])return;A.ally[b]=B.ally[a]=0;
  // the one who breaks it is branded a traitor: much weaker defence for a minute, and everyone can see it
  A.traitor=g.tick+BETRAY_T;A.truce[b]=B.truce[a]=g.tick+150;react(g,B,A,g.rng()<.5?33:11);
  B.att[a]=Math.min(B.att[a],-40);for(const n of g.nations)if(n&&n.id!==a&&n.id!==b)n.att[a]=Math.max(-100,n.att[a]-10);emit(g,'betray',{a,b});
}
// alliances last two minutes; 20 seconds before the end each side says whether it wants to carry on
function aiRenew(g,A,B){return A.att[B.id]>0&&g.hegemon!==B.id&&g.rng()<.85?1:0;}
function allyPass(g){
  const now=g.tick,ns=g.nations;
  for(const A of ns){if(!A||!A.alive)continue;for(const B of ns){if(!B||B.id<=A.id||!B.alive||!A.ally[B.id])continue;const a=A.id,b=B.id,u=A.allyUntil[b];
    if(!A.allyWarn[b]&&u-now<=200){A.allyWarn[b]=B.allyWarn[a]=1;if(!A.human)A.allyRen[b]=aiRenew(g,A,B);if(!B.human)B.allyRen[a]=aiRenew(g,B,A);emit(g,'allyWarn',{a,b});}
    if(now>=u){if(A.allyRen[b]&&B.allyRen[a]){A.allyUntil[b]=B.allyUntil[a]=u+ALLY_T;A.allyWarn[b]=B.allyWarn[a]=A.allyRen[b]=B.allyRen[a]=0;emit(g,'allyRenew',{a,b});}
      else{const by=A.allyRen[b]?b:a;A.ally[b]=B.ally[a]=0;A.truce[b]=B.truce[a]=now+150;emit(g,'allyEnd',{a,b,by});const X=by===a?B:A,Y=by===a?A:B;if(X.allyRen[Y.id])react(g,X,Y,g.rng()<.5?8:33);}}}}
}
function propose(g,a,b){
  const A=g.nations[a],B=g.nations[b];if(!A.alive||!B.alive||A.ally[b])return'no';
  if(B.human){if(g.proposals.some(p=>p.from===a&&p.to===b))return'wait';g.proposals.push({from:a,to:b,until:g.tick+250});emit(g,'proposal',{a,b});return'wait';}
  // a player's request gets an answer after 3 to 5 seconds, as if the realm thought it over
  if(A.human&&!B.human){const Q=g.allyQ||(g.allyQ=[]);if(Q.some(q=>q.a===a&&q.b===b))return'wait';Q.push({a,b,at:g.tick+30+((g.rng()*21)|0)});emit(g,'allyAsk',{a,b});return'wait';}
  return allyAnswer(g,a,b);
}
function allyAnswer(g,a,b){
  const A=g.nations[a],B=g.nations[b];if(!A.alive||!B.alive||A.ally[b])return'no';
  if(aiAccepts(g,B,A)){setAlly(g,a,b);return'yes';}let al=0;for(const n of g.nations)if(n&&n.alive&&B.ally[n.id])al++;
  const why=al>=2?'full':g.hegemon===A.id||A.mon?'heg':g.tick-B.lastHit[a]<600?'war':'trust';emit(g,'reject',{a:b,b:a,why});react(g,B,A,{full:6,heg:28,war:11,trust:7}[why]);return'rejected';
}
// peace: a 3-minute treaty that stops the war between two realms and sends running offensives home
function atWar(g,a,b){const A=g.nations[a],B=g.nations[b],now=g.tick;if(A.ally[b]||now<A.truce[b])return false;return now-A.lastHit[b]<300||now-B.lastHit[a]<300||g.attacks.some(k=>(k.a===a&&k.d===b)||(k.a===b&&k.d===a));}
function makePeace(g,a,b){
  const A=g.nations[a],B=g.nations[b],now=g.tick;A.truce[b]=B.truce[a]=now+PEACE_T;A.pg[b]=B.pg[a]=0;A.att[b]=Math.max(A.att[b],0);B.att[a]=Math.max(B.att[a],0);
  for(let j=g.attacks.length-1;j>=0;j--){const k=g.attacks[j];if((k.a===a&&k.d===b)||(k.a===b&&k.d===a)){g.nations[k.a].troops+=k.troops;g.attacks.splice(j,1);}}
  emit(g,'peace',{a,b});react(g,A,B,22);react(g,B,A,22);
}
// how willing an AI realm B is to make peace with A (accepts at 20 or more)
function peaceScore(g,B,A){
  const P=PERS[B.pers],r=A.troops/Math.max(B.troops,1);let s=-30+P.trust*20-P.agg*20+clamp((B.att[A.id]+100)/5,0,40)+B.pg[A.id];
  if(r>=3)s+=45;else if(r>=2)s+=30;else if(r>=1.3)s+=15;else if(r<.7)s-=25;
  if(commonEnemy(g,B,A))s+=10;if(g.hegemon===A.id)s-=40;if(A.mon)s-=40;return s;
}
function proposePeace(g,a,b){
  const A=g.nations[a],B=g.nations[b],now=g.tick;if(!A.alive||!B.alive||B.minor||!atWar(g,a,b))return'no';
  if(now-A.pAsk[b]<150)return'cd';A.pAsk[b]=now;
  if(B.human){if(g.proposals.some(p=>p.from===a&&p.to===b))return'wait';g.proposals.push({from:a,to:b,until:now+250,k:'peace'});emit(g,'peaceProp',{a,b});return'wait';}
  if(peaceScore(g,B,A)>=20){makePeace(g,a,b);return'yes';}
  const why=g.hegemon===A.id||A.mon?'heg':A.troops<B.troops?'weak':PERS[B.pers].agg>.7?'agg':'trust';
  emit(g,'peaceRej',{a:b,b:a,why});react(g,B,A,{heg:28,weak:5,agg:24,trust:7}[why]);return'rejected';
}
function gift(g,a,b,amt){
  const A=g.nations[a],B=g.nations[b];amt=Math.floor(Math.min(amt,A.gold));if(amt<10)return false;A.gold-=amt;B.gold+=amt;
  B.att[a]=Math.min(100,B.att[a]+Math.min(40,amt/(B.income*2+20)*10));B.pg[a]=Math.min(80,B.pg[a]+Math.min(40,amt/(B.income*10+100)*15));emit(g,'gift',{a,b,amt});react(g,B,A,amt>B.income*30+300?4:2);return true;
}
function sendAid(g,a,b,amt){
  const A=g.nations[a],B=g.nations[b];if(!A||!B||!A.alive||!B.alive||!A.ally[b])return'no';amt=Math.floor(Math.min(amt,A.troops-100));if(amt<100)return'few';
  A.troops-=amt;B.troops+=amt;B.att[a]=Math.min(100,B.att[a]+Math.min(45,amt/(B.troops+2000)*80));emit(g,'aid',{a,b,amt});return 0;
}
// ask allies (or just one, 'only') to attack a target with you
function callArms(g,a,target,only){
  let any=false;for(const m of g.nations)if(m&&m.alive&&!m.human&&m.ally[a]&&!m.ally[target]&&m.id!==target&&(!only||m.id===only)){
    m.ai.focus=target;m.ai.focusUntil=g.tick+900;m.ai.nextWar=Math.min(m.ai.nextWar,g.tick+20);m.att[target]=Math.max(-100,m.att[target]-30);any=true;
    // an ally that borders the target strikes right away
    {const K=g.nations.length;if(g.nb&&g.nb[m.id*K+target]>0&&!g.attacks.some(q=>q.a===m.id&&q.d===target&&!q.cancel))launchAttack(g,m.id,target,.3,-1,-1);}emit(g,'say',{a:m.id,key:'arms',to:a});}
  return any;
}

// ── economy, seasons, world ──
// the army refills at one and a half times the pace its ceiling alone would give (the ceiling comes from cities only)
const GROW_PACE=1.5;
// tribes boom at the start (big armies, fast growth, wide land), then their ceiling drops and they shrink into easy prey
const TRIBE_BOOM=1500;
function economy(g){
  const now=g.tick;for(const n of g.nations){if(!n||!n.alive)continue;const f=FAC[n.fac];
    // a realm without a capital crowns its first city again, built or taken
    if(!n.cap&&n.spawned&&now%10===0){let best=null;for(const c of g.structs)if(!c.dead&&c.type==='city'&&c.owner===n.id&&(!best||c.level>best.level))best=c;if(best){best.capital=true;n.cap=best;n.defDirty=true;}}
    const U=n.up||(n.up={sol:0,tank:0,air:0,nav:0,def:0});n.mSpd=(f.spd||1)*(now<n.blitz?.5:1)/(1+.12*U.air);n.mAtk=(1+.08*(n.era-1))*(now<n.blitz?1.25:1)*(1+.1*U.tank);n.mDef=(f.def||1)*(now<n.wall?2.5:1)*(now<n.collapse?.55:1)*(now<(n.traitor|0)?BETRAY_DEF:1)*(1+.1*(U.def|0));
    const x=clamp(n.troops/n.maxT,.04,2),xg=n.human||n.minor?x:Math.max(x,.2);let gr=x<1?n.maxT*GROW_PACE*.0046*xg*(1-xg):-(n.troops-n.maxT)*.02;
    if(gr>0)gr*=(1+.15*(n.up?n.up.sol:0))*(f.grow||1)*g.sGrow*(n.human?1:g.diff.grow)*(n.minor?(g.tick<TRIBE_BOOM?1.3:.3):1)*(1-clamp((n.tiles/g.M.land-.2)*1.6,0,.6))*(g.o.rush?RUSH_GROW:1);
    n.troops+=gr;n.gold+=n.income/TPS*(g.o.rush?RUSH_GOLD:1);
    // a tribe never stays under 1000 men: below that it musters back quickly
    if(n.minor&&n.troops<1000)n.troops=Math.min(1000,n.troops+40);
    // custom-battle cheats for the player (solo only, never online)
    const C=g.o.cheats;if(C&&n.human){if(C.gold)n.gold=Math.max(n.gold,1e9);if(C.troops)n.troops=Math.max(n.troops,9999999);if(C.era&&n.era<4)n.era=4;if(C.msl){n.ultAt=0;for(const s of g.structs)if(!s.dead&&s.owner===n.id&&s.type==='silo')s.cd=0;}}}
}
function structPass(g){
  const ns=g.nations;let ports=0;for(const n of ns)if(n){n._pop=0;n._inc=0;}
  for(const s of g.structs)if(!s.dead&&s.type==='port')ports++;
  const CB=g.o.cheats&&g.o.cheats.build;
  for(const s of g.structs){if(s.dead||!s.owner)continue;const n=ns[s.owner];if(CB&&n.human){if(s.build>g.tick)s.build=g.tick;if(s.upAt>g.tick)s.upAt=g.tick;}if(s.build){if(s.build>g.tick)continue;s.build=0;n.defDirty=true;if(s.type==='factory')railBuild(g,s);}
    if(s.upAt&&s.upAt<=g.tick){s.upAt=0;s.level=Math.min(5,s.level+1);n.defDirty=true;emit(g,'upDone',{a:n.id,s});if(s.upQ>0&&s.level<5){s.upQ--;s.upAt=g.tick+60;}else s.upQ=0;}
    if(s.type==='city'){const rn=s.ruin>g.tick;n._pop+=s.level*(s.capital?1.5:1)*(rn?.3:1);if(!rn)n._inc+=1+s.level;
      if(!rn&&!s.upAt&&s.level<5&&g.tick-n.lastHitAny>150&&++s.grow>=40+35*s.level){s.grow=0;s.level++;emit(g,'cityUp',{a:n.id,s});}}
    else if(s.type==='factory'){n._inc+=3*s.level;if(g.tick>=(s.rr||0)){s.rr=g.tick+600;railBuild(g,s);}if(g.tick>=(s.tcd||0)){s.tcd=g.tick+Math.max(110,240-28*(s.level-1))+((g.rng()*100)|0);launchTrain(g,s);}}
    else if(s.type==='port'){n._inc+=2*s.level*(FAC[n.fac].port||1);if(g.tick>=(s.tcd||0)){s.tcd=g.tick+Math.max(120,250-30*(s.level-1))+((g.rng()*120)|0);launchTrade(g,s);}}}
  for(const n of ns)if(n&&n.alive){const f=FAC[n.fac];
    // troop ceiling grows with cities only (diminishing returns, so huge empires do not reach millions)
    n.maxT=18000+9500*Math.sqrt(n._pop);if(n.minor)n.maxT*=g.tick<TRIBE_BOOM?.9:.3;if(n.up)n.maxT*=1+.15*n.up.sol;
    n.income=(3+n._inc)*(f.gold||1)*g.sGold*(1+.1*(n.era-1))*(n.human?1:g.diff.gold);
    if(n.tiles>n.st.peak)n.st.peak=n.tiles;}
}
function seasonTick(g){const s=Math.floor(g.tick/SEASON_LEN)%4;if(s!==g.season){g.season=s;const S=SEAS[s];g.sSpd=S.spd;g.sCost=S.cost;g.sGrow=S.grow;g.sGold=S.gold;emit(g,'season',{s});}}
// centroids, bounding boxes, border lengths between every pair (index 0 = neutral)
// statistics over the whole map (borders between realms, bounding boxes, label spots), worked out in slices of rows:
// a sweep runs over 8 ticks so no single tick has to walk the whole map; the results replace the old ones at the end of the sweep
const SWEEP=8;
function statsPass(g){g.st=null;while(!statsStep(g));}
function statsStep(g){
  const K=g.nations.length,W=g.W,H=g.H,own=g.owner,ter=g.M.ter,cd=g.M.coastD,ns=g.nations;
  let S=g.st;if(!S||S.K!==K){S=g.st={K,y:0,nb:new Int32Array(K*K),sx:new Float64Array(K),sy:new Float64Array(K),ct:new Int32Array(K),x0:new Int32Array(K).fill(W),y0:new Int32Array(K).fill(H),x1:new Int32Array(K),y1:new Int32Array(K),co:new Int32Array(K),
    ids:g.splitIds||new Map(),hist:null};S.hist=[...S.ids.keys()].map(()=>new Map());}
  const C=32,cw=Math.ceil(W/C),rows=Math.ceil(H/SWEEP),y1=Math.min(H,S.y+rows),nb=S.nb;
  for(let y=S.y,i=S.y*W;y<y1;y++)for(let x=0;x<W;x++,i++){
    if(ter[i]<2)continue;const o=own[i];
    if(o){S.sx[o]+=x;S.sy[o]+=y;S.ct[o]++;if(x<S.x0[o])S.x0[o]=x;if(x>S.x1[o])S.x1[o]=x;if(y<S.y0[o])S.y0[o]=y;if(y>S.y1[o])S.y1[o]=y;if(cd[i]===1)S.co[o]++;
      const j=S.ids.get(o);if(j!==undefined){const k=((y/C)|0)*cw+((x/C)|0),m=S.hist[j];m.set(k,(m.get(k)||0)+1);}}
    if(x<W-1&&ter[i+1]>1){const p=own[i+1];if(p!==o){nb[o*K+p]++;nb[p*K+o]++;}}
    if(y<H-1&&ter[i+W]>1){const p=own[i+W];if(p!==o){nb[o*K+p]++;nb[p*K+o]++;}}
  }
  S.y=y1;if(y1<H)return false;
  // the sweep is done: publish it
  g.nb=nb;g.st=null;const split=[];
  for(const n of ns)if(n){const o=n.id;n.x0=S.x0[o];n.y0=S.y0[o];n.x1=S.x1[o];n.y1=S.y1[o];n.coast=S.co[o];n.bbOk=1;
    if(!n.alive||!S.ct[o])continue;const x=Math.round(S.sx[o]/S.ct[o]),y=Math.round(S.sy[o]/S.ct[o]);
    // (spread thin over a wide box also counts as in pieces, even if the middle lands on a small island of its own)
    if(own[y*W+x]===o&&S.ct[o]>(n.x1-n.x0+1)*(n.y1-n.y0+1)*.2){n.lt=0;n.cx=x;n.cy=y;}else split.push(n);}
  // a realm in pieces: its name goes on its biggest piece (from this sweep's counts when we had them, otherwise next sweep)
  [...S.ids.keys()].forEach((id,j)=>{const n=ns[id];if(!n||!split.includes(n))return;const m=S.hist[j];let best=-1,bv=-1;for(const[k,v]of m){let t=0;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)t+=m.get(k+dy*cw+dx)||0;if(t>bv){bv=t;best=k;}}
    if(best<0)return;n.lt=bv;const bx=(best%cw)*C,by=((best/cw)|0)*C;let sx2=0,sy2=0,c2=0;
    for(let y=Math.max(0,by-C);y<Math.min(H,by+2*C);y++)for(let x=Math.max(0,bx-C);x<Math.min(W,bx+2*C);x++)if(own[y*W+x]===id){sx2+=x;sy2+=y;c2++;}
    if(!c2)return;let x=Math.round(sx2/c2),y=Math.round(sy2/c2);
    if(own[y*W+x]!==id){let bd=1e9,X=x,Y=y;for(let yy=Math.max(0,by-C);yy<Math.min(H,by+2*C);yy++)for(let xx=Math.max(0,bx-C);xx<Math.min(W,bx+2*C);xx++)if(own[yy*W+xx]===id){const d=(xx-x)**2+(yy-y)**2;if(d<bd){bd=d;X=xx;Y=yy;}}x=X;y=Y;}
    n.cx=x;n.cy=y;});
  g.splitIds=new Map(split.map((n,j)=>[n.id,j]));
  return true;
}
// encirclement: small landlocked enemy pockets and tiny neutral gaps fall to whoever surrounds them
function pocketPass(g){g.pkS=0;while(pocketStep(g));}
// (one slice of the map's starting points per call; returns true while there is more of the sweep to do)
function pocketStep(g){
  const W=g.W,N=g.N,own=g.owner,ter=g.M.ter,lab=g.lab,q=g.q,now=g.tick;if(!g.pkS){g.pkS=0;lab.fill(0);g.pkId=0;}const s0=g.pkS,s1=Math.min(N,s0+Math.ceil(N/SWEEP));g.pkS=s1>=N?0:s1;
  // the sweep is spread over several ticks while battles go on: each search marks its tiles with its own number, and a region that
  // reaches a tile already marked by an earlier search (that tile has changed hands since, or belongs to a region already judged)
  // is not judged now, so a piece of a realm is never mistaken for a small surrounded pocket and handed to its neighbour
  for(let s=s0;s<s1;s++){
    if(lab[s]||ter[s]<2)continue;const o=own[s],id=++g.pkId;let qh=0,qt=0,nbo=-1,water=false,bad=false,hasS=false,edge=false;q[qt++]=s;lab[s]=id;
    while(qh<qt){const c=q[qh++],x=c%W;if(g.fall[c]>now)bad=true;if(g.structAt[c])hasS=true;
      for(let d=0;d<4;d++){let j;if(d===0){if(x===0){edge=true;continue;}j=c-1;}else if(d===1){if(x===W-1){edge=true;continue;}j=c+1;}else if(d===2){if(c<W){edge=true;continue;}j=c-W;}else{if(c>=N-W){edge=true;continue;}j=c+W;}
        if(ter[j]<2){water=true;continue;}const p=own[j];
        if(p===o){if(!lab[j]){lab[j]=id;q[qt++]=j;}else if(lab[j]!==id)bad=true;}else if(nbo===-1)nbo=p;else if(nbo!==p)nbo=-2;}}
    if(bad||nbo<=0)continue;const K=g.nations[nbo];if(!K.alive)continue;const open=water||edge;
    // no man's land wholly ringed by one realm (not touching sea or the map edge) joins it whatever its size; open pockets only when tiny
    if(o===0){if(open?(qt>45||(hasS&&qt>25)):qt>4000)continue;}
    else if(qt>800||(hasS&&qt>25))continue;
    else{const O=g.nations[o];if((water&&!hasS)||O.ally[nbo]||now<K.truce[o])continue;O.troops*=Math.max(.3,1-qt/Math.max(O.tiles,1));emit(g,'pocket',{a:nbo,d:o,n:qt,x:s%W,y:(s/W)|0});}
    // fill from the rim inward over about a second and a half
    const list=q.slice(0,qt);if(qt<=45){for(const i of list)setOwner(g,i,nbo);continue;}
    const dist=new Map();let h=0;const ord=[];for(const i of list){const x=i%W;if((x>0&&own[i-1]===nbo)||(x<W-1&&own[i+1]===nbo)||(i>=W&&own[i-W]===nbo)||(i<N-W&&own[i+W]===nbo)){dist.set(i,0);ord.push(i);}}
    const inP=new Set(list);while(h<ord.length){const c=ord[h++],x=c%W;for(const j of[x>0?c-1:-1,x<W-1?c+1:-1,c>=W?c-W:-1,c<N-W?c+W:-1])if(j>=0&&inP.has(j)&&!dist.has(j)){dist.set(j,dist.get(c)+1);ord.push(j);}}
    let cx=0,cy=0;for(const i of list){cx+=i%W;cy+=(i/W)|0;}g.fills.push({a:nbo,o,tiles:ord,p:0,step:Math.ceil(ord.length/15)});emit(g,'enclave',{a:nbo,d:o,n:qt,x:Math.round(cx/qt),y:Math.round(cy/qt)});
  }
  return g.pkS>0;
}
// ── tank camps: each finished camp rolls out up to 5 tanks, one every 3 seconds. Tanks only ever drive over their own land.
// At peace they patrol the border near where they are; in an offensive each tank takes its own spot along the front line ──
const TANK_N=5,TANK_R=50;
// shortest walk over the owner's land from tile s to tile e (8 directions), capped so it stays cheap
function ownPath(g,a,s,e,cap){
  const W=g.W,H=g.H,own=g.owner,prev=g.prev,q=g.q;if(s===e)return[s];prev.fill(-1);let qh=0,qt=0;prev[s]=s;q[qt++]=s;
  while(qh<qt&&qt<cap){const c=q[qh++];if(c===e)break;const cx=c%W,cy=(c/W)|0;
    for(let d=0;d<8;d++){const x=cx+DX8[d],y=cy+DY8[d];if(x<0||y<0||x>=W||y>=H)continue;const j=y*W+x;if(prev[j]<0&&own[j]===a){prev[j]=c;q[qt++]=j;}}}
  if(prev[e]<0)return null;const P=[e];let k=e;while(k!==s){k=prev[k];P.push(k);}return P.reverse();
}
// own tiles touching the enemy land an offensive is eating, ordered along the front
// side 'a': the attacker's tiles behind the front; side 'd': the defender's tiles being hit
function frontLine(g,k,side){
  const W=g.W,H=g.H,own=g.owner,T=k.heap.v,seen=new Set(),L=[];
  for(let m=0;m<T.length&&L.length<400;m++){const i=T[m];if(own[i]!==k.d)continue;if(side==='d'){if(!seen.has(i)){seen.add(i);L.push(i);}continue;}const x=i%W,y=(i/W)|0;
    for(let d=0;d<8;d++){const X=x+DX8[d],Y=y+DY8[d];if(X<0||Y<0||X>=W||Y>=H)continue;const j=Y*W+X;if(own[j]===k.a&&!seen.has(j)){seen.add(j);L.push(j);}}}
  if(L.length<2)return L;let mx=0,my=0;for(const i of L){mx+=i%W;my+=(i/W)|0;}mx/=L.length;my/=L.length;
  let sxx=0,syy=0,sxy=0;for(const i of L){const dx=i%W-mx,dy=((i/W)|0)-my;sxx+=dx*dx;syy+=dy*dy;sxy+=dx*dy;}
  // order along the longer spread of the front (no trigonometry, so the simulation stays identical on every device)
  const l=(sxx+syy)/2+Math.sqrt(((sxx-syy)/2)**2+sxy*sxy);let ax=sxy,ay=l-sxx;if(Math.abs(ax)+Math.abs(ay)<1e-9){ax=sxx>=syy?1:0;ay=sxx>=syy?0:1;}
  L.sort((p,q)=>((p%W)*ax+((p/W)|0)*ay)-((q%W)*ax+((q/W)|0)*ay)||p-q);return L;
}
function borderNear(g,a,x0,y0,R){
  const W=g.W,H=g.H,own=g.owner;for(let t=0;t<16;t++){const x=x0+(((g.rng()*(2*R+1))|0)-R),y=y0+(((g.rng()*(2*R+1))|0)-R);if(x<1||y<1||x>=W-1||y>=H-1)continue;const i=y*W+x;
    if(own[i]!==a)continue;if(own[i-1]!==a||own[i+1]!==a||own[i-W]!==a||own[i+W]!==a)return i;}return -1;
}
function tickTanks(g){
  const now=g.tick,W=g.W,own=g.owner;
  for(const s of g.structs){if(s.dead||s.type!=='camp'||s.build||!s.owner)continue;
    if(s.tkOwner!==s.owner){s.tkOwner=s.owner;s.tk=0;s.tkAt=now+30;}
    if(s.tk<TANK_N&&now>=s.tkAt){s.tk++;s.tkAt=now+30;g.tanks.push({id:++g.aid,a:s.owner,c:s,x:s.x+.5,y:s.y+.5,vx:1,vy:0,k:0,path:null,pi:0,re:now,fire:0,hp:100});}}
  for(const k of g.attacks)k.tb=0;
  // fronts per realm, refreshed when tanks re-plan
  // each realm's tanks answer its own offensives and any land offensive another realm makes against it
  const byA={};for(const k of g.attacks){if(k.naval||k.troops<1)continue;(byA[k.a]||(byA[k.a]=[])).push(k);if(k.d&&k.a)(byA[k.d]||(byA[k.d]=[])).push(k);}
  const live=[];for(let j=g.tanks.length-1;j>=0;j--){const T=g.tanks[j],c=T.c,A=g.nations[T.a];
    const killed=T.hp<=0;if(killed||c.dead||c.owner!==T.a||!A||!A.alive){if(c.tk>0&&c.tkOwner===T.a){c.tk--;if(killed&&!c.dead)c.tkAt=Math.max(c.tkAt,now+200);}if(killed)emit(g,'tankDown',{a:T.a,x:T.x,y:T.y});g.tanks[j]=g.tanks[g.tanks.length-1];g.tanks.pop();continue;}live.push(T);}
  live.sort((p,q)=>p.id-q.id);const slot={};
  for(const T of live){const ti=Math.floor(T.y)*W+Math.floor(T.x),F=byA[T.a];
    // nearest offensive of this realm
    // only tanks within reach of a front answer it; the rest keep guarding their own stretch of border
    let k=null,bd=TANK_R*TANK_R;if(F)for(const q of F){const fx=q.fx!=null?q.fx:q.ox,fy=q.fx!=null?q.fy:q.oy,d=(fx-T.x)**2+(fy-T.y)**2;if(d<=bd){bd=d;k=q;}}
    if(k){const key=k.id;slot[key]=(slot[key]||0)+1;T.slot=slot[key]-1;}
    const lost=own[ti]!==T.a;
    if(lost||now>=T.re||(k?T.k!==k.id:T.k)){
      T.re=now+(k?20:60+((g.rng()*40)|0));let tgt=-1;
      if(k){const sd=k.a===T.a?'a':'d',fk='_fl'+sd;if(!k[fk]||now-k[fk+'T']>=20){k[fk]=frontLine(g,k,sd);k[fk+'T']=now;}const L=k[fk];
        if(L.length){const n=live.filter(o=>o.a===T.a).length;tgt=L[Math.min(L.length-1,Math.floor((T.slot+.5)/Math.max(1,n)*L.length))];}}
      for(const R of k?[6,20]:[10,25,50]){if(tgt>=0)break;tgt=borderNear(g,T.a,Math.floor(T.x),Math.floor(T.y),R);}
      T.k=k?k.id:0;let start=ti;if(own[start]!==T.a){let b=-1;for(const R of[2,5,10,20]){if(b>=0)break;b=borderNear(g,T.a,Math.floor(T.x),Math.floor(T.y),R);}if(b<0){b=T.c.i;}start=b;T.x=b%W+.5;T.y=((b/W)|0)+.5;}
      T.path=tgt>=0&&own[start]===T.a?ownPath(g,T.a,start,tgt,g.N):null;T.pi=0;}
    // drive along the path; never onto land that is not ours
    const sp=T.k?.55:.14;let left=sp;
    while(T.path&&T.pi<T.path.length&&left>0){const n=T.path[T.pi];if(own[n]!==T.a){T.path=null;T.re=now;break;}const nx=n%W+.5,ny=((n/W)|0)+.5,dx=nx-T.x,dy=ny-T.y,d=hyp(dx,dy);
      if(d<=left){T.x=nx;T.y=ny;left-=d;T.pi++;}else{T.x+=dx/d*left;T.y+=dy/d*left;T.vx=dx/d;T.vy=dy/d;left=0;}}
    if(T.k&&(!T.path||T.pi>=T.path.length)){const kk=F&&F.find(q=>q.id===T.k&&q.a===T.a);if(kk){const lv=T.c.level||1;kk.tb=Math.min(2.5,(kk.tb||0)+.22*(1+.15*(lv-1)));T.fire=now;}}}
  // enemy tanks that meet fight: each one in reach knocks 4 hit points a tick off the other (about 2.5 s one on one)
  for(let i=0;i<live.length;i++){const P=live[i];for(let j=i+1;j<live.length;j++){const Q=live[j];if(P.a===Q.a||(P.x-Q.x)**2+(P.y-Q.y)**2>16)continue;
    const A=g.nations[P.a];if(A.ally[Q.a]||!atWar(g,P.a,Q.a))continue;P.hp-=4;Q.hp-=4;P.fire=Q.fire=now;}}
}
function tickFills(g){
  for(let j=g.fills.length-1;j>=0;j--){const f=g.fills[j],K=g.nations[f.a];if(!K.alive){g.fills.splice(j,1);continue;}
    const end=Math.min(f.tiles.length,f.p+f.step);for(;f.p<end;f.p++){const i=f.tiles[f.p];if(g.owner[i]===f.o&&g.fall[i]<=g.tick)setOwner(g,i,f.a);}
    if(f.p>=f.tiles.length)g.fills.splice(j,1);}
}
function worldEvent(g){
  const r=g.rng(),now=g.tick,W=g.W;g.nextEvent=now+500+g.rng()*500;
  const al=g.nations.filter(n=>n&&n.alive);if(al.length<2)return;
  if(r<.34){for(let t=0;t<60;t++){const i=(g.rng()*g.N)|0;if(g.M.ter[i]>1&&!g.structAt[i]){g.pending.push({type:'meteor',x:i%W,y:(i/W)|0,at:now+50});emit(g,'meteorWarn',{x:i%W,y:(i/W)|0});break;}}}
  else if(r<.62){const top=al.reduce((a,b)=>b.tiles>a.tiles?b:a);if(top.tiles<500)return;
    for(let t=0;t<90;t++){const x=top.x0+((g.rng()*(top.x1-top.x0+1))|0),y=top.y0+((g.rng()*(top.y1-top.y0+1))|0);if(g.owner[y*W+x]!==top.id)continue;
      let near=false;for(const s of g.structs)if(!s.dead&&s.type==='city'&&s.owner===top.id&&(s.x-x)**2+(s.y-y)**2<81){near=true;break;}if(near)continue;
      const R=6+g.rng()*5;let c=0;
      for(let Y=Math.max(0,Math.floor(y-R));Y<=Math.min(g.H-1,y+R);Y++)for(let X=Math.max(0,Math.floor(x-R));X<=Math.min(W-1,x+R);X++){
        const d=hyp(X-x,Y-y),i=Y*W+X;if(d<=R&&g.owner[i]===top.id&&!g.structAt[i]&&g.rng()<1.15-d/R*.5){setOwner(g,i,0);c++;}}
      top.troops*=Math.max(.5,1-c/(top.tiles+c));emit(g,'rebel',{d:top.id,x,y});break;}}
  else if(r<.8){const top=al.reduce((a,b)=>b.troops>a.troops?b:a);top.troops*=.75;emit(g,'plague',{d:top.id});}
  else{for(const n of al)n.gold+=70*n.cnt.city*n.era;emit(g,'caravan',{});}
}
function checkOver(g){
  let alive=0,last=null,top=null;for(const n of g.nations)if(n&&n.alive){alive++;last=n;if(!top||n.tiles>top.tiles)top=n;}
  if(!top)return;let w=null,why='';
  const share=top.tiles/g.M.land;let h=share>.3?top.id:0;
  for(const n of g.nations)if(n&&n.alive&&n.mon){h=n.id;if(g.tick>=n.mon.cd){w=n;why='mon';}}
  g.hegemon=h;const c=h&&(share>.4||g.nations[h].mon)?h:0;if(c&&g.coalition!==c)emit(g,'coalition',{d:c});g.coalition=c;
  if(!w){if(alive===1){w=last;why='last';}else if(share>=(g.o.winAt||(g.o.mp?.99:WIN_SHARE))){w=top;why='dom';}}
  const hu=g.nations[g.human];
  if(w)g.over={win:w.id===g.human,w:w.id,why};else if(hu&&!hu.alive&&!g.o.mp)g.over={win:false,w:0,why:'dead'};
  // a challenge against the clock: not won in time, it is lost
  if(!g.over&&g.o.limit&&g.tick>g.o.limit&&!g.o.mp)g.over={win:false,w:0,why:'time'};
  // the 5-minute battle: when the clock (counted in ticks, the same on every screen) runs out, the realm with the most land wins
  if(!g.over&&g.o.rush&&g.tick>=RUSH_T)g.over={win:top.id===g.human,w:top.id,why:'rush'};
  if(g.over)emit(g,'over',g.over);
}
function snapshot(g){
  const W=g.W,dv=g.N>250000?4:g.N>120000?3:2,w=(W/dv)|0,h=(g.H/dv)|0,s=new g.owner.constructor(w*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++)s[y*w+x]=g.owner[y*dv*W+x*dv];
  g.snaps.push(s);if(g.snaps.length>360){g.snaps=g.snaps.filter((_,i)=>i%2===0);g.snapEvery*=2;}
}
// fire spreads by the ground it is on: slowly over grass, fast through forest (but never the whole forest), a little on hills,
// not at all on sand, rock or snow; in winter it does not spread and burns out twice as fast
const FIRE={2:{p:.15,gen:4,d:75},3:{p:.62,gen:10,d:110},5:{p:.07,gen:2,d:55}};
function tickFire(g){
  const W=g.W,H=g.H,now=g.tick,fl=g.fallList,ter=g.M.ter,gen=g.fgen,winter=g.season===3,n0=fl.length;
  for(let j=0;j<n0;j++){const i=fl[j],rem=g.fall[i]-now;if(rem<=0)continue;
    if(winter||ter[i]===7){g.fall[i]-=5;continue;}
    if(rem<25)continue;const gi=gen[i],x=i%W,y=(i/W)|0;
    for(let d=0;d<4;d++){const nx=x+DX8[d],ny=y+DY8[d];if(nx<0||ny<0||nx>=W||ny>=H)continue;const k=ny*W+nx;if(g.fall[k]>now||g.structAt[k])continue;
      const F=FIRE[ter[k]];if(!F||gi>=F.gen)continue;if(g.rng()>=F.p*.5*(1-gi/F.gen*.6))continue;
      gen[k]=gi+1;fl.push(k);g.fall[k]=Math.floor(now+F.d*(.6+.4*g.rng())*(1-gi/(F.gen+2)));g.dirty.push(k);}}
}
function tick(g){
  if(g.over||!g.started)return;const now=++g.tick;
  if(g.allyQ&&g.allyQ.length){const Q=g.allyQ;for(let j=Q.length-1;j>=0;j--)if(Q[j].at<=now){const q=Q.splice(j,1)[0];allyAnswer(g,q.a,q.b);}}if(g.lastAt&&now===g.lastAt)lastStrike(g);
  seasonTick(g);economy(g);if(now%5===0&&g.fallList.length)tickFire(g);tickAttacks(g);tickBoats(g);tickTrades(g);tickTrains(g);tickFills(g);tickTanks(g);tickMissiles(g);tickPending(g);
  if(now%10===0){
    structPass(g);allyPass(g);if(g.ruins.length&&now%100===0)g.ruins=g.ruins.filter(r=>r.until>now);if(now%50===0)for(const n of g.nations)if(n)n.defDirty=true;const fl=g.fallList;for(let j=fl.length-1;j>=0;j--)if(g.fall[fl[j]]<=now){g.dirty.push(fl[j]);fl[j]=fl[fl.length-1];fl.pop();}
    for(let j=g.proposals.length-1;j>=0;j--)if(now>g.proposals[j].until||!g.nations[g.proposals[j].from].alive)g.proposals.splice(j,1);
    if(now>=g.nextEvent)worldEvent(g);
    checkOver(g);if(g.over)return;
  }
  // the two whole-map sweeps, each spread over 8 ticks, never on the same tick
  {const k=now%20;if(k>=1&&k<=SWEEP)statsStep(g);else if(k>=11&&k<11+SWEEP)pocketStep(g);}
  for(const n of g.nations)if(n&&n.alive&&!n.human&&(now+n.id)%10===0)aiThink(g,n);
  if(now%g.snapEvery===0)snapshot(g);
  if(g.ev.length>4000)g.ev.splice(0,2000);
}
