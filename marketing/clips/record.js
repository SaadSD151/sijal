// Pass 1 of the TikTok clips: films one story from the real game, frame by frame, with no captions.
//   node marketing/clips/record.js <empire|revenge|naval> <outdir> [seed]
// The game's own clock is paused; every frame runs a set number of game ticks, so the pacing is chosen per scene.
// Writes <outdir>/f/00000.jpg… (1080x1920) and <outdir>/marks.json (scene name -> frame index).
const {chromium}=require('playwright'),fs=require('fs'),path=require('path');
const STORY=process.argv[2]||'empire',OUT=path.resolve(process.argv[3]||'clip-'+STORY),FPS=30;
const SEEDS={empire:11,revenge:22,naval:33,swarm:44,betray:55,speed:66,dome:77,upgrades:88,comeback:99,mercy:111,six7:167,survive:122,tribes:133,dome5:178,royale:144,rain:155,online:201,onuke:211,oduo:221,oquad:231,ofall:241,oback:251,rush:301},SEED=+(process.argv[4]||SEEDS[STORY]);
const SETUP={rush:{type:'pangaea',fac:'hawks',size:0,bots:14},online:{type:'world',fac:'hawks',size:2,bots:70},onuke:{type:'world',fac:'scholars',size:2,bots:70},oduo:{type:'world',fac:'scholars',size:2,bots:70},oquad:{type:'world',fac:'scholars',size:2,bots:70},ofall:{type:'arab',fac:'hawks',size:2,bots:30},oback:{type:'arab',fac:'hawks',size:2,bots:30},empire:{type:'continents',fac:'hawks'},revenge:{type:'continents',fac:'bastion'},naval:{type:'islands',fac:'mariners'},swarm:{type:'continents',fac:'bastion'},betray:{type:'continents',fac:'merchants'},speed:{type:'continents',fac:'hawks'},dome:{type:'continents',fac:'scholars'},upgrades:{type:'pangaea',fac:'hawks'},comeback:{type:'continents',fac:'bastion'},mercy:{type:'continents',fac:'hawks'},six7:{type:'continents',fac:'hawks'},survive:{type:'continents',fac:'hawks'},tribes:{type:'continents',fac:'hawks'},royale:{type:'pangaea',fac:'hawks',size:2,bots:30},rain:{type:'continents',fac:'scholars'},dome5:{type:'continents',fac:'scholars'}}[STORY];

// helpers that live in the page
function lib(){
  const S=__sijal;
  window.KL={
    g:()=>S.G,me:()=>S.G.nations[S.G.human],
    mark(n){const M=window.__M||(window.__M={});if(M[n]==null)M[n]=window.__F;},
    major:n=>n&&n.alive&&!n.minor&&n.id!==S.G.human,
    d2:(a,b)=>(a.x-b.x)**2+(a.y-b.y)**2,
    // keep expanding into free land: one modest push at a time, like a real player
    expand(r){const g=S.G,me=KL.me();if(!g.attacks.some(k=>k.a===me.id&&k.d===0&&!k.cancel))S.fn.launchAttack(g,me.id,0,r,-1,-1);},
    neighbor(min){const g=S.G,me=KL.me(),K=g.nations.length;let b=null,bv=0;for(const n of g.nations)if(KL.major(n)){const v=g.nb[me.id*K+n.id];if(v>bv){bv=v;b=n;}}return bv>=(min||1)?b:null;},
    contact(o){const g=S.G,me=KL.me(),W=g.W,O=g.owner;let sx=0,sy=0,c=0;for(let i=W;i<g.N-W;i++){if(O[i]!==me.id)continue;if(O[i+1]===o||O[i-1]===o||O[i+W]===o||O[i-W]===o){sx+=i%W;sy+=(i/W)|0;c++;}}return c?{x:sx/c,y:sy/c,c}:null;},
    cities(o){return S.G.structs.filter(s=>!s.dead&&s.type==='city'&&s.owner===o);},
    cam(x,y,z){const C=window.__CT;C.x=x;C.y=y;if(z)C.z=z;},
    zFor(tiles){return Math.max(2.2,Math.min(6,95/Math.sqrt(Math.max(tiles,120))));},
    atkOn(o){const g=S.G,me=KL.me();return g.attacks.some(k=>k.a===me.id&&k.d===o&&!k.cancel);},
    placeNear(n,type,x,y,minD){const g=S.G;let bi=-1,bd=1e18;for(let i=0;i<g.N;i++){if(g.owner[i]!==n.id||S.cb(g,n,type,i))continue;const d=(i%g.W-x)**2+(((i/g.W)|0)-y)**2;if(minD&&d<minD*minD)continue;if(d<bd){bd=d;bi=i;}}
      if(bi<0)return null;S.fn.build(g,n,type,bi);const s=g.structs[g.structAt[bi]-1];if(s)s.build=0;return s;},
    spawn(pref){const g=S.G;let best=-1,bs=-1e9;for(let k=0;k<8000;k++){const i=(Math.random()*g.N)|0,x=i%g.W,y=(i/g.W)|0;if(g.M.ter[i]!==2||g.owner[i]||g.M.coastD[i]<(pref.coast||4))continue;if(!g.structs.every(s=>(s.x-x)**2+(s.y-y)**2>240))continue;
        const sc=-((x-g.W*(pref.x||.5))**2/g.W**2+(y-g.H*(pref.y||.5))**2/g.H**2);if(sc>bs){bs=sc;best=i;}}
      if(best>=0)S.tap(best,0,0);let me=KL.me();for(let k=0;k<20000&&!(me&&me.cap);k++){const i=(Math.random()*g.N)|0;if(g.M.ter[i]<2||g.M.ter[i]===6||g.owner[i]||g.structAt[i])continue;S.tap(i,0,0);me=KL.me();}
      for(const n of g.nations)if(n&&!n.human&&n.ai){n.ai.nextMsl=1e9;n.ultAt=1e9;}g.grace=1e9;return me;},
    // fast-forward off camera: grow like a player until a realm touches ours, then a little longer
    // a spotlight on what matters (the rest of the map dims) and name tags pinned to places on the map
    spot(x,y,r){window.__spot=x==null?null:{x,y,r};},
    tag(k,x,y,txt,col){(window.__tags||(window.__tags={}))[k]={x,y,txt,col:col||'#ffd23f'};},
    untag(k){if(window.__tags){if(k==null)window.__tags={};else delete window.__tags[k];}},
    // the camera puts its target a little below the middle, under the captions
    camF(x,y,z){const C=window.__CT;C.x=x;C.y=y-innerHeight*.1/(z||C.z||2);if(z)C.z=z;},
    ov(){const c=S.cam;let sp=document.getElementById('kspot');if(!sp){sp=document.createElement('div');sp.id='kspot';sp.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:9998;transition:none';document.body.appendChild(sp);
        const tg=document.createElement('div');tg.id='ktags';tg.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:9999';document.body.appendChild(tg);}
      const w2=(x,y)=>({x:(x+.5-c.x)*c.z+innerWidth/2,y:(y+.5-c.y)*c.z+innerHeight/2});
      const T=window.__spot;if(T){const p=w2(T.x,T.y),V=window.__spV||(window.__spV={x:p.x,y:p.y,r:T.r*c.z});V.x+=(p.x-V.x)*.25;V.y+=(p.y-V.y)*.25;V.r+=(Math.max(40,T.r*c.z)-V.r)*.2;
        sp.style.background=`radial-gradient(circle at ${V.x}px ${V.y}px, rgba(0,0,0,0) ${V.r}px, rgba(0,0,0,.62) ${V.r*1.35+30}px)`;sp.style.boxShadow='';}else{sp.style.background='none';window.__spV=null;}
      const box=document.getElementById('ktags'),TG=window.__tags||{},seen={};
      for(const k in TG){const t=TG[k],p=w2(t.x,t.y);let e=box.querySelector(`[data-k="${k}"]`);if(!e){e=document.createElement('div');e.dataset.k=k;e.style.cssText='position:absolute;transform:translate(-50%,-100%);padding:3px 10px;border-radius:12px;background:rgba(6,12,22,.85);font:800 15px "IBM Plex Sans Arabic",sans-serif;white-space:nowrap;direction:rtl;box-shadow:0 4px 14px rgba(0,0,0,.6)';box.appendChild(e);}
        e.textContent=t.txt;e.style.color=t.col;e.style.border='2px solid '+t.col;e.style.left=p.x+'px';e.style.top=p.y+'px';seen[k]=1;}
      for(const e of [...box.children])if(!seen[e.dataset.k])e.remove();
      // no floating income numbers in the clips
      if(S.R.fx)for(let j=S.R.fx.length-1;j>=0;j--)if(S.R.fx[j].type==='text')S.R.fx.splice(j,1);},
    // online look: every big realm carries a player's name, nearest first
    pnames(me){const L=['ذيب الشمال','Falcon_302','ابو فهد','KSA_Rider','بدر','IronHawk','شاهين الحجاز','نواف_19','ليث الجزيرة','xXViper','مشعل','Desert_Wolf','عقاب البر','Storm_66','فارس','SavageLion','ابو تركي','Raven_21','زعيم الديرة','Night_Cobra','سلطان','BlackEagle','حمود_81','LoneRanger','ريان','KingSultan','ذيب ماجد'];
      const g=S.G;let j=0;const B=g.nations.filter(n=>KL.major(n)).sort((a,b)=>KL.d2(a.cap||{x:0,y:0},me.cap)-KL.d2(b.cap||{x:0,y:0},me.cap));for(const n of B)n.pname=L[j++%L.length];
      for(const n of g.nations)if(n&&!n.human&&n.ai){n.ai.nextWar=1e9;n.ai.nextMsl=1e9;}},
    emo(n,e,t){const g=S.G;n.emo=e;n.emoT=g.tick+(t||55);n.emoAt=g.tick;},
    // count new explosions / interceptions since the scene began
    fxNew(type,key){const fx=S.R.fx,seen=window['__s'+key]||(window['__s'+key]=new Set());let c=0;for(const f of fx)if(f.type===type&&!seen.has(f)){seen.add(f);c++;}return c;},
    noShield(o){const g=S.G;for(const s of g.structs)if(!s.dead&&s.owner===o.id&&s.type==='shield'){s.dead=true;g.structAt[s.i]=0;}},
    readySilos(n){for(const s of S.G.structs)if(!s.dead&&s.type==='silo'&&s.owner===n.id){s.build=0;s.cd=0;}n.gold=1e8;},
    preroll(extra,r){const g=S.G;let met=-1;for(let s=0;s<6000;s++){S.run(1);if(s%5===0)KL.expand(r||.3);if(met<0&&KL.neighbor(6))met=s;if(met>=0&&s>met+extra)break;}}
  };
}

// each story: scenes run in order; start() once, then frame(k) every frame until it returns true or max frames pass
const STORIES={
  empire:[
    {name:'spawn',max:34,tpf:0,start:()=>{const me=KL.spawn({x:.5,y:.5});KL.cam(me.cap.x,me.cap.y,6.5);window.__CT.snap=1;}},
    {name:'expand',max:150,tpf:4,start:()=>{},frame:k=>{const me=KL.me();if(k%3===0)KL.expand(.3);KL.cam(me.cx,me.cy,KL.zFor(me.tiles));return k>40&&!!KL.neighbor(6);}},
    {name:'met',max:30,tpf:1,start:()=>{const o=KL.neighbor(1);window.__o=o.id;const c=KL.contact(o.id);KL.cam(c.x,c.y,4.6);}},
    {name:'camp',max:36,tpf:1,start:()=>{const g=__sijal.G,me=KL.me(),o=g.nations[window.__o],c=KL.contact(o.id);me.era=4;me.gold=Math.max(me.gold,4e5);me.troops=Math.max(me.troops,o.troops*1.25,20000);o.troops=Math.max(o.troops,me.troops*.75);
        const camp=KL.placeNear(me,'camp',c.x,c.y,4);if(camp){camp.tkOwner=me.id;camp.tk=5;camp.tkAt=g.tick+1e6;for(let k=0;k<5;k++)g.tanks.push({id:++g.aid,a:me.id,c:camp,x:camp.x+.5+(k-2)*.9,y:camp.y+.5,vx:1,vy:0,k:0,path:null,pi:0,re:g.tick,fire:0,hp:100});KL.cam(camp.x,camp.y,6.5);}}},
    {name:'attack',max:170,tpf:1,start:()=>{const g=__sijal.G,me=KL.me(),o=window.__o,cs=KL.cities(o).sort((a,b)=>KL.d2(a,{x:me.cx,y:me.cy})-KL.d2(b,{x:me.cx,y:me.cy}));const c=g.nations[o].cap||cs[0];window.__tc=c?c.i:-1;
        if(c)__sijal.fn.launchAttack(g,me.id,o,.28,c.x,c.y,true);},
      frame:k=>{const g=__sijal.G,me=KL.me(),o=window.__o,si=g.structAt[window.__tc],s=si?g.structs[si-1]:null;if(!s)return true;
        if(s.owner!==me.id&&!KL.atkOn(o)){me.troops=Math.max(me.troops,g.nations[o].troops*1.3);__sijal.fn.launchAttack(g,me.id,o,.28,s.x,s.y,true);}
        const T=g.tanks.filter(t=>t.a===me.id);let x=s.x,y=s.y;if(T.length){let ax=0,ay=0;for(const t of T){ax+=t.x;ay+=t.y;}x=ax/T.length*.6+s.x*.4;y=ay/T.length*.6+s.y*.4;}KL.cam(x,y,5.6);
        if(s.owner===me.id){KL.mark('cityFall');window.__fall=window.__fall||k;return k>window.__fall+18;}return false;}},
    {name:'conquer',max:190,tpf:2,start:()=>{},frame:k=>{const g=__sijal.G,me=KL.me(),o=g.nations[window.__o];if(!o.alive){KL.mark('kill');return(window.__dead=window.__dead||k)&&k>window.__dead+14;}
        if(k%6===0&&!KL.atkOn(o.id)){me.troops=Math.max(me.troops,o.troops*1.6);__sijal.fn.launchAttack(g,me.id,o.id,.45,-1,-1);}KL.cam(o.cx,o.cy,Math.max(2.6,KL.zFor(o.tiles+me.tiles*.4)));return false;}},
    {name:'end',max:50,tpf:3,start:()=>{},frame:k=>{const me=KL.me();if(k%3===0)KL.expand(.25);KL.cam(me.cx,me.cy,KL.zFor(me.tiles*1.6));return false;}}
  ],
  revenge:[
    {name:'enemyAtk',max:70,tpf:2,start:()=>{const g=__sijal.G,me=KL.spawn({x:.45,y:.55});KL.preroll(160,.3);const o=KL.neighbor(6);window.__o=o.id;
        // my defences: a fort on the front, a silo at home; the enemy gets a shield dome by a city
        me.era=4;me.gold=1e6;const c=KL.contact(o.id);KL.placeNear(me,'silo',me.cap.x,me.cap.y,5);
        o.era=4;o.gold=1e6;o.troops=Math.max(o.troops,me.troops*2.4,50000);me.troops=Math.min(me.troops,o.troops*.35);
        const mc=KL.cities(me.id).concat([me.cap]).sort((a,b)=>KL.d2(a,c)-KL.d2(b,c))[0];__sijal.fn.launchAttack(g,o.id,me.id,.55,mc.x,mc.y,true);
        KL.cam(c.x,c.y,4.4);window.__CT.snap=1;window.__c=c;},
      frame:k=>{const c=window.__c;KL.cam(c.x,c.y,4.4);return false;}},
    {name:'defend',max:60,tpf:2,start:()=>{const g=__sijal.G,me=KL.me(),o=g.nations[window.__o];me.troops=Math.max(me.troops,o.troops*1.5);__sijal.fn.launchAttack(g,me.id,o.id,.4,-1,-1);},
      frame:k=>{const c=KL.contact(window.__o)||window.__c;KL.cam(c.x,c.y,4);return false;}},
    {name:'launch1',max:48,tpf:1,start:()=>{const g=__sijal.G,me=KL.me(),o=g.nations[window.__o];
        const cs=KL.cities(o.id).filter(s=>!s.capital).sort((a,b)=>KL.d2(a,me.cap)-KL.d2(b,me.cap)),r=cs[0]||o.cap;
        let put=false;for(let dy=-4;dy<=4&&!put;dy++)for(let dx=-4;dx<=4&&!put;dx++){const i=(r.y+dy)*g.W+r.x+dx+3;if(!__sijal.cb(g,o,'shield',i)){__sijal.fn.build(g,o,'shield',i);const sh=g.structs[g.structAt[i]-1];sh.build=0;sh.level=3;put=true;}}
        for(const s of g.structs)if(s.type==='silo'&&s.owner===me.id){s.build=0;s.cd=0;}__sijal.fn.launchMissile(g,me.id,'rocket',r.i);window.__r=r;KL.cam((r.x*2+me.cap.x)/3,(r.y*2+me.cap.y)/3,3.4);},
      frame:k=>{const r=window.__r,fx=__sijal.R.fx;if(fx.some(f=>f.type==='airburst'))KL.mark('intercept');if(fx.some(f=>f.type==='boom'))KL.mark('boom1');if(k>14)KL.cam(r.x,r.y,4.2);return false;}},
    {name:'launch2',max:120,tpf:1,slow:k=>window.__boomAt!=null&&k>=window.__boomAt-2&&k<window.__boomAt+40?.35:1,start:()=>{const g=__sijal.G,me=KL.me(),o=g.nations[window.__o];
        for(const s of g.structs)if(s.type==='silo'&&s.owner===me.id){s.build=0;s.cd=0;}me.gold=Math.max(me.gold,1e5);__sijal.fn.launchMissile(g,me.id,'doom',o.cap.i);window.__n={x:o.cap.x,y:o.cap.y};KL.cam((o.cap.x+me.cap.x)/2,(o.cap.y+me.cap.y)/2,2.8);},
      frame:k=>{const n=window.__n;if(window.__boomAt==null&&__sijal.R.fx.some(f=>f.type==='boom'&&f.dur>=3000)){window.__boomAt=k;KL.mark('doom');}if(k>18)KL.cam(n.x,n.y,window.__boomAt!=null?3.2:3.6);return window.__boomAt!=null&&k>window.__boomAt+60;}},
    {name:'end',max:60,tpf:3,start:()=>{},frame:k=>{const g=__sijal.G,me=KL.me(),o=g.nations[window.__o];if(o.alive&&k%6===0&&!KL.atkOn(o.id)){me.troops=Math.max(me.troops,o.troops*4);__sijal.fn.launchAttack(g,me.id,o.id,.7,-1,-1);}KL.cam(o.alive?o.cx:me.cx,o.alive?o.cy:me.cy,2.6);return false;}}
  ],
  naval:[
    {name:'sea',max:68,tpf:1,start:()=>{const g=__sijal.G,me=KL.spawn({x:.4,y:.5,coast:3});for(let s=0;s<520;s++){__sijal.run(1);if(s%5===0)KL.expand(.3);}
        // the target: the nearest real realm across the water that our boats can reach
        const K=g.nations.length;let best=null,bd=1e18;for(const n of g.nations){if(!KL.major(n)||g.nb[me.id*K+n.id]>0||!n.cap||n.tiles<Math.max(700,me.tiles*.45))continue;const d=KL.d2(n.cap,me.cap);if(d<bd){const ts=KL.coastOf(n);if(ts.length&&__sijal.fn.waterPath(g,me.id,ts[0])){bd=d;best=n;}}}
        me.troops=Math.max(me.troops,40000);window.__o=best.id;best.troops=Math.max(best.troops,30000);const ts=KL.coastOf(best);window.__ts=ts;const t0=ts[0],tx=t0%g.W,ty=(t0/g.W)|0;
        let mi=-1,md=1e18;for(let i=g.W;i<g.N-g.W;i++){if(g.owner[i]!==me.id)continue;const tr=g.M.ter;if(!(tr[i+1]<2||tr[i-1]<2||tr[i+g.W]<2||tr[i-g.W]<2))continue;const d=(i%g.W-tx)**2+(((i/g.W)|0)-ty)**2;if(d<md){md=d;mi=i;}}
        const mx=mi%g.W,my=(mi/g.W)|0,mid={x:(mx+tx)/2,y:(my+ty)/2};window.__mid=mid;window.__zs=Math.max(2.4,Math.min(5.2,330/(Math.sqrt(md)+30)));
        KL.cam(mid.x,mid.y,window.__zs);window.__CT.snap=1;}},
    {name:'port',max:36,tpf:1,start:()=>{const g=__sijal.G,me=KL.me(),t=window.__ts[0],tx=t%g.W,ty=(t/g.W)|0;me.gold=Math.max(me.gold,2e5);
        let bi=-1,bd=1e18;for(let i=0;i<g.N;i++){if(g.owner[i]!==me.id||__sijal.cb(g,me,'port',i))continue;const d=(i%g.W-tx)**2+(((i/g.W)|0)-ty)**2;if(d<bd){bd=d;bi=i;}}
        if(bi>=0){__sijal.fn.build(g,me,'port',bi);const s=g.structs[g.structAt[bi]-1];if(s)s.build=0;window.__port={x:bi%g.W,y:(bi/g.W)|0};KL.cam(window.__port.x,window.__port.y,5.2);}}},
    {name:'boats',max:190,tpf:2,start:()=>{const g=__sijal.G,me=KL.me();me.troops=Math.max(me.troops,90000);window.__nb=0;window.__bt=window.__ts.slice();},
      frame:k=>{const g=__sijal.G,me=KL.me();
        // a fleet: one boat every few frames, each to a different beach
        if(k%7===0&&window.__nb<5){for(let a=0;a<window.__bt.length;a++){const t=window.__bt[(window.__nb+a)%window.__bt.length],b=__sijal.fn.launchBoat(g,me.id,t,.1);if(b&&typeof b==='object'){window.__nb++;break;}}}
        const B=g.boats.filter(b=>b.a===me.id);if(!B.length&&k>30){KL.mark('land');return(window.__landK=window.__landK||k)&&k>window.__landK+12;}let x=0,y=0;for(const b of B){const c=b.path[Math.min(b.path.length-1,Math.floor(b.p))];x+=c%g.W;y+=(c/g.W)|0;}KL.cam(x/B.length,y/B.length,4.6);return false;}},
    {name:'assault',max:170,tpf:2,start:()=>{const g=__sijal.G,o=g.nations[window.__o],c=o.cap||KL.cities(o.id)[0]||{x:window.__mid.x,y:window.__mid.y,i:-1};window.__capS={x:c.x,y:c.y,i:c.i};},frame:k=>{const g=__sijal.G,me=KL.me(),o=g.nations[window.__o];const cap=o.cap||window.__capS;if(o.cap)window.__capS={x:o.cap.x,y:o.cap.y,i:o.cap.i};
        const si=g.structAt[window.__capS.i],s=si?g.structs[si-1]:null;const mine=!o.alive||(s&&s.owner===me.id);
        if(!mine&&k%5===0&&!KL.atkOn(o.id)){me.troops=Math.max(me.troops,o.troops*3,60000);__sijal.fn.launchAttack(g,me.id,o.id,.6,window.__capS.x,window.__capS.y,true);}
        const c=KL.contact(o.id);const x=c?c.x*.5+window.__capS.x*.5:window.__capS.x,y=c?c.y*.5+window.__capS.y*.5:window.__capS.y;KL.cam(x,y,4.2);
        if(mine){KL.mark('capital');window.__took=window.__took||k;return k>window.__took+20;}return false;}},
    {name:'end',max:50,tpf:3,start:()=>{},frame:k=>{const g=__sijal.G,me=KL.me(),o=g.nations[window.__o];if(o.alive&&k%6===0&&!KL.atkOn(o.id))__sijal.fn.launchAttack(g,me.id,o.id,.6,-1,-1);const m=window.__mid;KL.cam(m.x,m.y,Math.max(2.4,window.__zs*.75));return false;}}
  ],
  // ── 'they all came for me': three neighbours attack at once, I hold, then sweep them one by one ──
  swarm:[
    {name:'hook',max:66,tpf:2,start:()=>{const g=__sijal.G,me=KL.spawn({x:.5,y:.5});const K=g.nations.length;let foes=[];
        for(let s=0;s<6000;s++){__sijal.run(1);if(s%5===0)KL.expand(.3);foes=g.nations.filter(n=>KL.major(n)&&g.nb[me.id*K+n.id]>4);if(foes.length>=3&&s>200)break;}
        foes.sort((a,b)=>g.nb[me.id*K+b.id]-g.nb[me.id*K+a.id]);foes=foes.slice(0,3);window.__foes=foes.map(n=>n.id);
        for(const n of foes){n.troops=Math.max(n.troops,me.troops*.9,30000);__sijal.fn.launchAttack(g,n.id,me.id,.5,-1,-1);}
        me.troops=Math.max(me.troops,40000);KL.cam(me.cx,me.cy,KL.zFor(me.tiles*3));window.__CT.snap=1;KL.mark('atk');},
      frame:k=>{const me=KL.me();KL.cam(me.cx,me.cy,KL.zFor(me.tiles*3));return false;}},
    {name:'hold',max:54,tpf:2,start:()=>{const g=__sijal.G,me=KL.me();let sum=0;for(const id of window.__foes)sum+=g.nations[id].troops;me.troops=Math.max(me.troops,sum*1.5);
        for(const id of window.__foes)if(g.nations[id].alive)__sijal.fn.launchAttack(g,me.id,id,.18,-1,-1);KL.mark('turn');},
      frame:k=>{const me=KL.me();KL.cam(me.cx,me.cy,KL.zFor(me.tiles*3));return false;}},
    {name:'sweep',max:300,tpf:1,start:()=>{window.__fi=0;},
      frame:k=>{const g=__sijal.G,me=KL.me();const L=window.__foes.map(id=>g.nations[id]);let i=window.__fi;while(i<3&&!L[i].alive){KL.mark('k'+(i+1));i++;}window.__fi=i;
        if(i>=3){window.__done=window.__done||k;return k>window.__done+12;}const o=L[i];
        if(!KL.atkOn(o.id)){me.troops=Math.max(me.troops,o.troops*2.1);__sijal.fn.launchAttack(g,me.id,o.id,.6,-1,-1);}
        KL.cam(o.cx*.6+me.cx*.4,o.cy*.6+me.cy*.4,Math.max(2.2,KL.zFor(o.tiles+me.tiles*.6)));return false;}},
    {name:'end',max:45,tpf:2,start:()=>{},frame:k=>{const me=KL.me();if(k%4===0)KL.expand(.25);KL.cam(me.cx,me.cy,KL.zFor(me.tiles*1.8));return false;}}
  ],
  // ── 'he trusted me': an alliance, a gift, quiet preparations, then the knife ──
  betray:[
    {name:'ally',max:60,tpf:1,start:()=>{const g=__sijal.G,me=KL.spawn({x:.45,y:.5});KL.preroll(140,.3);const o=KL.neighbor(6);window.__o=o.id;
        o.troops=Math.max(o.troops,me.troops*1.1,25000);__sijal.fn.setAlly(g,me.id,o.id);const c=KL.contact(o.id);window.__c=c;KL.cam(c.x,c.y,4.4);window.__CT.snap=1;KL.mark('ally');},
      frame:k=>{const c=window.__c;KL.cam(c.x,c.y,4.4);return false;}},
    {name:'gift',max:42,tpf:1,start:()=>{const g=__sijal.G,me=KL.me();me.gold=Math.max(me.gold,3000);__sijal.fn.gift(g,me.id,window.__o,1500);KL.mark('gift');},
      frame:k=>{const c=window.__c;KL.cam(c.x,c.y,4.2);return false;}},
    {name:'prep',max:54,tpf:1,start:()=>{const g=__sijal.G,me=KL.me(),o=g.nations[window.__o],c=window.__c;me.era=4;me.gold=Math.max(me.gold,4e5);
        const camp=KL.placeNear(me,'camp',c.x,c.y,5);if(camp){camp.tkOwner=me.id;camp.tk=5;camp.tkAt=g.tick+1e6;for(let q=0;q<5;q++)g.tanks.push({id:++g.aid,a:me.id,c:camp,x:camp.x+.5+(q-2)*.9,y:camp.y+.5,vx:1,vy:0,k:0,path:null,pi:0,re:g.tick,fire:0,hp:100});window.__camp=camp;}
        KL.placeNear(me,'fort',c.x,c.y,3);KL.mark('prep');},
      frame:k=>{const cp=window.__camp||window.__c;KL.cam(cp.x,cp.y,6);return false;}},
    {name:'stab',max:170,tpf:1,start:()=>{const g=__sijal.G,me=KL.me(),o=g.nations[window.__o];__sijal.fn.breakAlly(g,me.id,o.id);me.truce[o.id]=0;o.truce[me.id]=0;
        me.troops=Math.max(me.troops,o.troops*2.4);__sijal.fn.launchAttack(g,me.id,o.id,.7,-1,-1);KL.mark('stab');},
      frame:k=>{const g=__sijal.G,me=KL.me(),o=g.nations[window.__o];if(!o.alive){KL.mark('kill');window.__dead=window.__dead||k;return k>window.__dead+16;}
        if(!KL.atkOn(o.id)){me.troops=Math.max(me.troops,o.troops*2);__sijal.fn.launchAttack(g,me.id,o.id,.6,-1,-1);}KL.cam(o.cx,o.cy,Math.max(2.4,KL.zFor(o.tiles*1.6)));return false;}},
    {name:'end',max:42,tpf:2,start:()=>{},frame:k=>{const me=KL.me();KL.cam(me.cx,me.cy,KL.zFor(me.tiles*1.6));return false;}}
  ],
  // ── 'five minutes to win': a rush game; a bigger rival hits me, a nuke turns it, I pass him in the last seconds ──
  rush:[
    {name:'hook',max:60,tpf:0,start:()=>{const g=__sijal.G;g.o.rush=1;window.__t0=g.tick;const me=KL.spawn({x:.5,y:.5});window.__ser=[];
        window.RS=()=>{const g=__sijal.G,me=KL.me(),r=g.nations[window.__o]||null;window.__ser[window.__F]=[Math.max(0,(3000-(g.tick-window.__t0))/10),me.tiles/g.M.land,r?r.tiles/g.M.land:0];};
        window.TL=()=>3000-(__sijal.G.tick-window.__t0);KL.cam(g.W/2,g.H/2,.1);window.__CT.snap=1;},
      frame:k=>{const g=__sijal.G,me=KL.me();window.RS();if(k>30)KL.cam(me.cap.x,me.cap.y,4.5);return false;}},
    {name:'grow',max:400,tpf:8,start:()=>{const g=__sijal.G,me=KL.me();KL.mark('go');
        let L=null;for(const n of g.nations)if(KL.major(n)&&n.cap&&(!L||KL.d2(n.cap,me.cap)<KL.d2(L.cap,me.cap)))L=n;window.__o=L.id;},
      frame:k=>{const g=__sijal.G,me=KL.me(),K=g.nations.length,L=g.nations[window.__o],adj=g.nb[me.id*K+L.id]>0;
        // the nearest bot is the rival: it eats everything toward me and grows faster than me
        if(k%3===0&&L.tiles<g.M.land*.3&&!g.attacks.some(q=>q.a===L.id&&!q.cancel)){let t=null,td=1e18;for(const n of g.nations)if(n&&n.alive&&n.id!==L.id&&n.id!==me.id&&g.nb[L.id*K+n.id]>0){const d=n.cap?KL.d2(n.cap,me.cap):KL.d2({x:n.cx,y:n.cy},me.cap);if(d<td){td=d;t=n;}}
          L.troops=Math.max(L.troops,(t?t.troops:0)*2.2+8000);__sijal.fn.launchAttack(g,L.id,t?t.id:0,.5,-1,-1);}
        if(me.tiles<L.tiles*.6&&!g.attacks.some(q=>q.a===me.id&&!q.cancel)){let free=false;for(let i=0;i<g.N&&!free;i+=5)if(g.M.ter[i]>=2&&!g.owner[i]){const x=i%g.W,y=(i/g.W)|0;if((x-me.cx)**2+(y-me.cy)**2<(Math.sqrt(me.tiles)*.9+14)**2)free=true;}
          let t=null;for(const n of g.nations)if(n&&n.alive&&n.id!==L.id&&n.id!==me.id&&g.nb[me.id*K+n.id]>0&&(!t||n.troops<t.troops))t=n;
          if(t&&(!free||k%2)){me.troops=Math.max(me.troops,t.troops*2+4000);__sijal.fn.launchAttack(g,me.id,t.id,.5,-1,-1);}else KL.expand(.35);}
        for(const n of g.nations)if(n&&n.ai&&n.id!==L.id)n.ai.nextWar=1e9;if(L.ai)L.ai.nextWar=1e9;for(const n of g.nations)if(KL.major(n)&&n.id!==L.id&&n.tiles>L.tiles*.75)for(const q of g.attacks)if(q.a===n.id)q.cancel=true;
        window.RS();KL.cam(me.cx,me.cy,KL.zFor(me.tiles*1.3));return window.TL()<=1720&&adj;}},
    {name:'rival',max:50,tpf:1,start:()=>{const g=__sijal.G,o=g.nations[window.__o];o.pname='المتصدر';for(const n of g.nations)if(n&&n.ai)n.ai.nextWar=1e9;
        KL.cam((o.cx+KL.me().cx)/2,(o.cy+KL.me().cy)/2,KL.zFor((o.tiles+KL.me().tiles)*1.2));},
      frame:k=>{const g=__sijal.G,o=g.nations[window.__o];if(k===14)KL.emo(o,3,60);window.RS();return false;}},
    {name:'hit',max:160,tpf:1,start:()=>{const g=__sijal.G,me=KL.me(),o=g.nations[window.__o];KL.untag('r');o.troops=Math.max(o.troops,me.troops*1.2);__sijal.fn.launchAttack(g,o.id,me.id,.15,-1,-1);},
      frame:k=>{const g=__sijal.G,me=KL.me(),o=g.nations[window.__o];if(!g.attacks.some(q=>q.a===o.id&&q.d===me.id&&!q.cancel)&&me.tiles>o.tiles*.45){o.troops=Math.max(o.troops,me.troops*1.2);__sijal.fn.launchAttack(g,o.id,me.id,.15,-1,-1);}
        if(k===10)KL.emo(me,10,50);const c=KL.contact(o.id);if(c)KL.cam(c.x,c.y,KL.zFor(me.tiles*1.6));window.RS();
        if(me.tiles<o.tiles*.42||window.TL()<=1150){for(const q of g.attacks)if(q.a===o.id)q.cancel=true;return true;}return false;}},
    {name:'nuke',max:150,tpf:1,start:()=>{const g=__sijal.G,me=KL.me(),o=g.nations[window.__o];me.era=4;KL.noShield(o);for(const n of g.nations)if(n&&n.ai){n.ai.nextMsl=1e9;n.ai.nextWar=1e9;}
        const s=KL.placeNear(me,'silo',me.cap.x,me.cap.y,3);KL.readySilos(me);window.__ab=null;window.__nkAt=null;KL.cam((me.cap.x+o.cap.x)/2,(me.cap.y+o.cap.y)/2,KL.zFor((o.tiles+me.tiles)*.9));},
      frame:k=>{const g=__sijal.G,me=KL.me(),o=g.nations[window.__o];if(k===14){KL.readySilos(me);__sijal.fn.launchMissile(g,me.id,'nuke',o.cap.i);KL.mark('launch');}
        if(k>14&&window.__nkAt==null&&__sijal.R.fx.some(f=>f.type==='boom')){window.__nkAt=k;KL.mark('nk');}
        const ms=g.missiles.find(m=>m.a===me.id);if(ms){const f=Math.min(1,ms.t/ms.dur);KL.cam(ms.sx+(ms.tx-ms.sx)*f,ms.sy+(ms.ty-ms.sy)*f,3.6);}else if(k>14)KL.cam(o.cap.x,o.cap.y,3.4);window.RS();
        return window.__nkAt!=null&&k>window.__nkAt+30;}},
    {name:'push',max:300,tpf:10,start:()=>{KL.mark('push');},
      frame:k=>{const g=__sijal.G,me=KL.me(),o=g.nations[window.__o],tl=window.TL();
        // close the gap, but stay just behind until the last seconds
        const want=o.tiles*(.55+.4*Math.min(1,(1050-tl)/(1050-150)));
        if(me.tiles<want&&!KL.atkOn(o.id)){me.troops=Math.max(me.troops,o.troops*2.2);__sijal.fn.launchAttack(g,me.id,o.id,.35,-1,-1);}
        if(me.tiles>o.tiles*.96)for(const q of g.attacks)if(q.a===me.id)q.cancel=true;
        KL.cam((me.cx*2+o.cx)/3,(me.cy*2+o.cy)/3,KL.zFor((me.tiles+o.tiles)*1.1));window.RS();return tl<=150;}},
    {name:'final',max:220,tpf:1,start:()=>{KL.mark('final');},
      frame:k=>{const g=__sijal.G,me=KL.me(),o=g.nations[window.__o],tl=window.TL();
        if(tl>38){if(me.tiles>o.tiles*.97)for(const q of g.attacks)if(q.a===me.id)q.cancel=true;else if(!KL.atkOn(o.id)&&me.tiles<o.tiles*.93){me.troops=Math.max(me.troops,o.troops*2);__sijal.fn.launchAttack(g,me.id,o.id,.2,-1,-1);}}
        else if(!KL.atkOn(o.id)){me.troops=Math.max(me.troops,o.troops*4);__sijal.fn.launchAttack(g,me.id,o.id,.8,-1,-1);}
        if(me.tiles>o.tiles&&!window.__pass){window.__pass=1;KL.mark('pass');KL.emo(o,9,70);}
        const c=KL.contact(o.id)||{x:me.cx,y:me.cy};KL.cam(c.x,c.y,KL.zFor((me.tiles+o.tiles)*.8));window.RS();return tl<=0;}},
    {name:'end',max:60,tpf:0,start:()=>{KL.mark('done');const g=__sijal.G;window.__dbg=g.over;window.__fin=Math.round(KL.me().tiles/__sijal.G.M.land*100);},frame:k=>{const g=__sijal.G,me=KL.me();window.RS();KL.cam(me.cx,me.cy,KL.zFor(me.tiles*2.4));return false;}}
  ],
  // ── 'how long to rule the map?': a whole game fast-forwarded, with a clock and the share of the map ──
  speed:[
    {name:'run',max:330,tpf:7,start:()=>{const me=KL.spawn({x:.5,y:.5});KL.cam(me.cap.x,me.cap.y,6);window.__CT.snap=1;window.__ser=[];},
      frame:k=>{const g=__sijal.G,me=KL.me(),K=g.nations.length;if(!me.alive)return true;
        if(!g.attacks.some(q=>q.a===me.id&&!q.cancel)){let free=false;for(let i=0;i<g.N&&!free;i+=7)if(g.M.ter[i]>=2&&!g.owner[i]){const x=i%g.W,y=(i/g.W)|0;if((x-me.cx)**2+(y-me.cy)**2<(Math.sqrt(me.tiles)*1.2+20)**2)free=true;}
          if(free&&k<120)KL.expand(.35);else{let t=null;for(const n of g.nations)if(n&&n.alive&&n.id!==me.id&&g.nb[me.id*K+n.id]>2&&(!t||n.troops<t.troops))t=n;
            if(t){me.troops=Math.max(me.troops,t.troops*2.6);__sijal.fn.launchAttack(g,me.id,t.id,.6,-1,-1);}else KL.expand(.35);}}
        for(const n of g.nations)if(n&&!n.alive&&!n.__seen){n.__seen=1;if(!n.minor)KL.mark('kill'+(window.__kc=(window.__kc||0)+1));}
        window.__ser[window.__F]=[g.tick/10,me.tiles/g.M.land];KL.cam(me.cx,me.cy,KL.zFor(me.tiles*1.15));return me.tiles/g.M.land>.55;}},
    {name:'end',max:50,tpf:2,start:()=>{KL.mark('done');},frame:k=>{const g=__sijal.G,me=KL.me();window.__ser[window.__F]=[g.tick/10,me.tiles/g.M.land];KL.cam(g.W/2,g.H/2,.1);return false;}}
  ],
  // ── 'can the dome stop it?': a rocket and a nuke are shot down, the doomsday bomb is not ──
  dome:[
    {name:'aim',max:40,tpf:1,start:()=>{const g=__sijal.G,me=KL.spawn({x:.4,y:.5});KL.preroll(180,.3);me.era=4;me.gold=1e7;
        const foes=g.structs.filter(s=>!s.dead&&s.type==='city'&&s.owner&&s.owner!==me.id&&!g.nations[s.owner].minor).sort((a,b)=>KL.d2(a,me.cap)-KL.d2(b,me.cap));
        const T=foes.find(s=>KL.d2(s,me.cap)>500&&KL.d2(s,me.cap)<3500)||foes[2]||foes[0];window.__T={x:T.x,y:T.y,i:T.i,o:T.owner};const O=g.nations[T.owner];O.era=4;O.gold=1e7;
        let put=null;for(let r=3;r<9&&!put;r++)for(let a=0;a<12&&!put;a++){const i=Math.round(T.y+Math.sin(a/12*6.28)*r)*g.W+Math.round(T.x+Math.cos(a/12*6.28)*r);if(!__sijal.cb(g,O,'shield',i)){__sijal.fn.build(g,O,'shield',i);put=g.structs[g.structAt[i]-1];}}
        put.build=0;put.level=5;window.__sh=put.i;KL.placeNear(me,'silo',me.cap.x,me.cap.y,4);KL.placeNear(me,'silo',me.cap.x,me.cap.y,6);
        for(const n of g.nations)if(n&&!n.human){n.ai.nextWar=1e9;}KL.cam(T.x,T.y-2,5.5);window.__CT.snap=1;}},
    {name:'rocket',max:false?150:75,tpf:1,slow:false?(k=>window.__bAt!=null&&k>=window.__bAt-3&&k<window.__bAt+45?.33:1):null,
      start:()=>{const g=__sijal.G,me=KL.me(),T=window.__T,si=g.structAt[window.__sh],sh=si?g.structs[si-1]:null;if(sh){sh.cd=0;if(false)sh.level=2;}
        for(const s of g.structs)if(s.type==='silo'&&s.owner===me.id){s.build=0;s.cd=0;}me.gold=1e7;__sijal.fn.launchMissile(g,me.id,'rocket',T.i);window.__bAt=null;KL.cam((T.x*2+me.cap.x)/3,(T.y*2+me.cap.y)/3-2,3.6);},
      frame:k=>{const T=window.__T,fx=__sijal.R.fx;if(k===0)window.__ab0=new Set(fx.filter(f=>f.type==='airburst'));if(fx.some(f=>f.type==='airburst'&&!window.__ab0.has(f)))KL.mark('stop0');if(window.__bAt==null&&fx.some(f=>f.type==='boom')){window.__bAt=k;KL.mark('hit0');}
        if(k>12)KL.cam(T.x,T.y-2,false&&window.__bAt!=null?3.4:5);const g=__sijal.G;return k>20&&!g.missiles.length&&(window.__bAt!=null?k>window.__bAt+(false?70:12):k>40);}},
    {name:'nuke',max:false?150:75,tpf:1,slow:false?(k=>window.__bAt!=null&&k>=window.__bAt-3&&k<window.__bAt+45?.33:1):null,
      start:()=>{const g=__sijal.G,me=KL.me(),T=window.__T,si=g.structAt[window.__sh],sh=si?g.structs[si-1]:null;if(sh){sh.cd=0;if(false)sh.level=2;}
        for(const s of g.structs)if(s.type==='silo'&&s.owner===me.id){s.build=0;s.cd=0;}me.gold=1e7;__sijal.fn.launchMissile(g,me.id,'nuke',T.i);window.__bAt=null;KL.cam((T.x*2+me.cap.x)/3,(T.y*2+me.cap.y)/3-2,3.6);},
      frame:k=>{const T=window.__T,fx=__sijal.R.fx;if(k===0)window.__ab0=new Set(fx.filter(f=>f.type==='airburst'));if(fx.some(f=>f.type==='airburst'&&!window.__ab0.has(f)))KL.mark('stop1');if(window.__bAt==null&&fx.some(f=>f.type==='boom')){window.__bAt=k;KL.mark('hit1');}
        if(k>12)KL.cam(T.x,T.y-2,false&&window.__bAt!=null?3.4:5);const g=__sijal.G;return k>20&&!g.missiles.length&&(window.__bAt!=null?k>window.__bAt+(false?70:12):k>40);}},
    {name:'doom',max:true?150:75,tpf:1,slow:true?(k=>window.__bAt!=null&&k>=window.__bAt-3&&k<window.__bAt+45?.33:1):null,
      start:()=>{const g=__sijal.G,me=KL.me(),T=window.__T,si=g.structAt[window.__sh],sh=si?g.structs[si-1]:null;if(sh){sh.cd=0;if(true)sh.level=2;}
        for(const s of g.structs)if(s.type==='silo'&&s.owner===me.id){s.build=0;s.cd=0;}me.gold=1e7;__sijal.fn.launchMissile(g,me.id,'doom',T.i);window.__bAt=null;KL.cam((T.x*2+me.cap.x)/3,(T.y*2+me.cap.y)/3-2,3.6);},
      frame:k=>{const T=window.__T,fx=__sijal.R.fx;if(k===0)window.__ab0=new Set(fx.filter(f=>f.type==='airburst'));if(fx.some(f=>f.type==='airburst'&&!window.__ab0.has(f)))KL.mark('stop2');if(window.__bAt==null&&fx.some(f=>f.type==='boom')){window.__bAt=k;KL.mark('hit2');}
        if(k>12)KL.cam(T.x,T.y-2,true&&window.__bAt!=null?3.4:5);const g=__sijal.G;return k>20&&!g.missiles.length&&(window.__bAt!=null?k>window.__bAt+(true?70:12):k>40);}},
    {name:'end',max:40,tpf:2,start:()=>{},frame:k=>{const T=window.__T;KL.cam(T.x,T.y-2,3);return false;}}
  ],
  // ── 'the dome at max level': same test, the dome upgraded to 5; the doomsday bomb is shot down this time ──
  dome5:[
    {name:'aim',max:40,tpf:1,start:()=>{const g=__sijal.G,me=KL.spawn({x:.4,y:.5});KL.preroll(180,.3);me.era=4;me.gold=1e7;
        const foes=g.structs.filter(s=>!s.dead&&s.type==='city'&&s.owner&&s.owner!==me.id&&!g.nations[s.owner].minor).sort((a,b)=>KL.d2(a,me.cap)-KL.d2(b,me.cap));
        const T=foes.find(s=>KL.d2(s,me.cap)>500&&KL.d2(s,me.cap)<3500)||foes[2]||foes[0];window.__T={x:T.x,y:T.y,i:T.i,o:T.owner};const O=g.nations[T.owner];O.era=4;O.gold=1e7;
        let put=null;for(let r=3;r<9&&!put;r++)for(let a=0;a<12&&!put;a++){const i=Math.round(T.y+Math.sin(a/12*6.28)*r)*g.W+Math.round(T.x+Math.cos(a/12*6.28)*r);if(!__sijal.cb(g,O,'shield',i)){__sijal.fn.build(g,O,'shield',i);put=g.structs[g.structAt[i]-1];}}
        put.build=0;put.level=5;window.__sh=put.i;KL.placeNear(me,'silo',me.cap.x,me.cap.y,4);KL.placeNear(me,'silo',me.cap.x,me.cap.y,6);
        for(const n of g.nations)if(n&&!n.human){n.ai.nextWar=1e9;}KL.cam(T.x,T.y-2,5.5);window.__CT.snap=1;}},
    {name:'rocket',max:false?150:75,tpf:1,slow:false?(k=>window.__bAt!=null&&k>=window.__bAt-3&&k<window.__bAt+45?.33:1):null,
      start:()=>{const g=__sijal.G,me=KL.me(),T=window.__T,si=g.structAt[window.__sh],sh=si?g.structs[si-1]:null;if(sh){sh.cd=0;if(false)sh.level=2;}
        for(const s of g.structs)if(s.type==='silo'&&s.owner===me.id){s.build=0;s.cd=0;}me.gold=1e7;__sijal.fn.launchMissile(g,me.id,'rocket',T.i);window.__bAt=null;KL.cam((T.x*2+me.cap.x)/3,(T.y*2+me.cap.y)/3-2,3.6);},
      frame:k=>{const T=window.__T,fx=__sijal.R.fx;if(k===0)window.__ab0=new Set(fx.filter(f=>f.type==='airburst'));if(fx.some(f=>f.type==='airburst'&&!window.__ab0.has(f)))KL.mark('stop0');if(window.__bAt==null&&fx.some(f=>f.type==='boom')){window.__bAt=k;KL.mark('hit0');}
        if(k>12)KL.cam(T.x,T.y-2,false&&window.__bAt!=null?3.4:5);const g=__sijal.G;return k>20&&!g.missiles.length&&(window.__bAt!=null?k>window.__bAt+(false?70:12):k>40);}},
    {name:'nuke',max:false?150:75,tpf:1,slow:false?(k=>window.__bAt!=null&&k>=window.__bAt-3&&k<window.__bAt+45?.33:1):null,
      start:()=>{const g=__sijal.G,me=KL.me(),T=window.__T,si=g.structAt[window.__sh],sh=si?g.structs[si-1]:null;if(sh){sh.cd=0;if(false)sh.level=2;}
        for(const s of g.structs)if(s.type==='silo'&&s.owner===me.id){s.build=0;s.cd=0;}me.gold=1e7;__sijal.fn.launchMissile(g,me.id,'nuke',T.i);window.__bAt=null;KL.cam((T.x*2+me.cap.x)/3,(T.y*2+me.cap.y)/3-2,3.6);},
      frame:k=>{const T=window.__T,fx=__sijal.R.fx;if(k===0)window.__ab0=new Set(fx.filter(f=>f.type==='airburst'));if(fx.some(f=>f.type==='airburst'&&!window.__ab0.has(f)))KL.mark('stop1');if(window.__bAt==null&&fx.some(f=>f.type==='boom')){window.__bAt=k;KL.mark('hit1');}
        if(k>12)KL.cam(T.x,T.y-2,false&&window.__bAt!=null?3.4:5);const g=__sijal.G;return k>20&&!g.missiles.length&&(window.__bAt!=null?k>window.__bAt+(false?70:12):k>40);}},
    {name:'doom',max:true?150:75,tpf:1,slow:true?(k=>window.__bAt!=null&&k>=window.__bAt-3&&k<window.__bAt+45?.33:1):null,
      start:()=>{const g=__sijal.G,me=KL.me(),T=window.__T,si=g.structAt[window.__sh],sh=si?g.structs[si-1]:null;if(sh){sh.cd=0;if(true)sh.level=5;}
        for(const s of g.structs)if(s.type==='silo'&&s.owner===me.id){s.build=0;s.cd=0;}me.gold=1e7;__sijal.fn.launchMissile(g,me.id,'doom',T.i);window.__bAt=null;KL.cam((T.x*2+me.cap.x)/3,(T.y*2+me.cap.y)/3-2,3.6);},
      frame:k=>{const T=window.__T,fx=__sijal.R.fx;if(k===0)window.__ab0=new Set(fx.filter(f=>f.type==='airburst'));if(fx.some(f=>f.type==='airburst'&&!window.__ab0.has(f)))KL.mark('stop2');if(window.__bAt==null&&fx.some(f=>f.type==='boom')){window.__bAt=k;KL.mark('hit2');}
        if(k>12)KL.cam(T.x,T.y-2,true&&window.__bAt!=null?3.4:5);const g=__sijal.G;return k>20&&!g.missiles.length&&(window.__bAt!=null?k>window.__bAt+(true?70:12):k>40);}},
    {name:'end',max:40,tpf:2,start:()=>{},frame:k=>{const T=window.__T;KL.cam(T.x,T.y-2,3);return false;}}
  ],
  // ── 'same army, one upgraded': the same attack twice, without and with maxed tanks and planes (UPG=1 for the upgraded run) ──
  upgrades:[
    {name:'go',max:420,tpf:1,start:()=>{const g=__sijal.G,me=KL.spawn({x:.45,y:.5});KL.preroll(520,.3);const K=g.nations.length;let o=null;for(const n of g.nations)if(KL.major(n)&&g.nb[me.id*K+n.id]>3&&(!o||n.tiles>o.tiles))o=n;window.__o=o.id;
        for(const n of g.nations)if(n&&!n.human){n.ai.nextWar=1e9;}o.troops=45000;me.troops=110000;me.era=4;if(window.__UPG)me.up={sol:0,tank:5,air:5,nav:0,def:0};
        __sijal.fn.launchAttack(g,me.id,o.id,.8,-1,-1);KL.cam(o.cx,o.cy,Math.max(2.6,KL.zFor(o.tiles*1.3)));window.__CT.snap=1;KL.mark('go');},
      frame:k=>{const g=__sijal.G,me=KL.me(),o=g.nations[window.__o];if(!o.alive){KL.mark('kill');window.__d=window.__d||k;return k>window.__d+20;}
        if(!KL.atkOn(o.id))__sijal.fn.launchAttack(g,me.id,o.id,.6,-1,-1);KL.cam(o.cx,o.cy,Math.max(2.6,KL.zFor(o.tiles*1.3)));return false;}}
  ],
  // ── 'I lost everything but the capital': squeezed to one city, then one bomb on his capital and his whole realm falls ──
  comeback:[
    {name:'lose',max:75,tpf:2,start:()=>{const g=__sijal.G,me=KL.spawn({x:.5,y:.5});KL.preroll(220,.3);const K=g.nations.length;
        let o=null;for(const n of g.nations)if(KL.major(n)&&g.nb[me.id*K+n.id]>3&&(!o||n.tiles>o.tiles))o=n;window.__o=o.id;
        // only his capital stands, so the bomb brings the whole realm down
        for(const s of g.structs)if(!s.dead&&s.owner===o.id&&s.type==='city'&&s!==o.cap){s.dead=true;g.structAt[s.i]=0;}
        const W=g.W;for(let i=0;i<g.N;i++)if(g.owner[i]===me.id&&((i%W-me.cap.x)**2+(((i/W)|0)-me.cap.y)**2)>64)__sijal.setOwnerX(i,o.id);
        for(const n of g.nations)if(n&&!n.human){n.ai.nextWar=1e9;}o.troops=70000;o.gold=0;o.ai.nextBuild=1e9;me.troops=2500;me.era=4;me.gold=1e7;__sijal.fn.launchAttack(g,o.id,me.id,.45,-1,-1);
        KL.cam(me.cap.x,me.cap.y,6);window.__CT.snap=1;KL.mark('lose');},
      frame:k=>{const me=KL.me();if(KL.me().troops<800)KL.me().troops=800;KL.cam(me.cap.x,me.cap.y,6-k*.02);return false;}},
    {name:'silo',max:36,tpf:1,start:()=>{const me=KL.me();const s=KL.placeNear(me,'silo',me.cap.x,me.cap.y,2);if(s)s.cd=0;KL.cam(me.cap.x,me.cap.y,6.5);KL.mark('silo');}},
    {name:'doom',max:170,tpf:1,slow:k=>window.__bAt!=null&&k>=window.__bAt-3&&k<window.__bAt+50?.33:1,
      start:()=>{const g=__sijal.G,me=KL.me(),o=g.nations[window.__o];for(const c of g.structs)if(!c.dead&&c.owner===o.id&&c.type==='city'&&c!==o.cap){c.dead=true;g.structAt[c.i]=0;}o.gold=0;o.ai.nextBuild=1e9;for(const q of g.attacks)if(q.a===o.id)q.cancel=true;o.ai.nextWar=1e9;for(const s of g.structs)if(s.type==='silo'&&s.owner===me.id){s.build=0;s.cd=0;}window.__oc={x:o.cap.x,y:o.cap.y};__sijal.fn.launchMissile(g,me.id,'doom',o.cap.i);window.__bAt=null;
        KL.cam((o.cap.x+me.cap.x)/2,(o.cap.y+me.cap.y)/2,Math.max(2.4,KL.zFor(o.tiles)));KL.mark('launch');},
      frame:k=>{const g=__sijal.G,o=g.nations[window.__o],c=window.__oc;if(window.__bAt==null&&o.cap)for(const q of g.structs)if(!q.dead&&q.owner===o.id&&q.type==='city'&&q!==o.cap){q.dead=true;g.structAt[q.i]=0;}if(window.__bAt==null&&__sijal.R.fx.some(f=>f.type==='boom')){window.__bAt=k;KL.mark('doom');}if(window.__bAt!=null&&k===window.__bAt+8)window.__dbg={alive:o.alive,cap:o.cap&&{dead:o.cap.dead,x:o.cap.x,y:o.cap.y},cities:g.structs.filter(s=>!s.dead&&s.type==='city'&&s.owner===o.id).length,tgt:window.__oc,ms:g.missiles.length};if(!o.alive)KL.mark('fall');
        if(k>16)KL.cam(c.x,c.y,window.__bAt!=null?2.8:3.6);return window.__bAt!=null&&!o.alive&&k>window.__bAt+75;}},
    {name:'retake',max:150,tpf:3,start:()=>{const me=KL.me();me.troops=Math.max(me.troops,60000);KL.mark('retake');},
      frame:k=>{const me=KL.me();if(k%2===0)KL.expand(.5);KL.cam(me.cx,me.cy,KL.zFor(me.tiles*1.6));return false;}}
  ]
  ,
  // ── 'he begged for peace': a war going his way… until he sends a peace request; I say no ──
  mercy:[
    {name:'war',max:240,tpf:2,start:()=>{const g=__sijal.G,me=KL.spawn({x:.5,y:.5});KL.preroll(160,.3);const K=g.nations.length;for(let s2=0;s2<3000&&me.tiles<3500;s2++){__sijal.run(1);if(s2%5===0)KL.expand(.35);me.troops=Math.max(me.troops,me.maxT*.5);}
        // a real realm next door, smaller than us (a losing side only asks a bigger one for peace); grow until there is one
        let o=null;for(let tr=0;tr<12&&!o;tr++){if(tr)for(let s2=0;s2<200;s2++){__sijal.run(1);if(s2%5===0){KL.expand(.35);
            // boxed in: swallow the weakest neighbour off camera to get room
            if(!g.attacks.some(q=>q.a===me.id&&q.d)){let w=null;for(const n of g.nations)if(n&&n.alive&&n.id!==me.id&&g.nb[me.id*K+n.id]>0&&(!w||n.troops<w.troops))w=n;if(w){me.troops=Math.max(me.troops,w.troops*3+20000);__sijal.fn.launchAttack(g,me.id,w.id,.5,-1,-1);}}}}
          for(const n of g.nations)if(KL.major(n)&&g.nb[me.id*K+n.id]>0&&n.tiles<me.tiles*.8&&n.tiles>500&&(!o||n.tiles>o.tiles))o=n;
          window.__dbg=(window.__dbg||[]).concat([[me.tiles,g.nations.filter(n=>KL.major(n)&&g.nb[me.id*K+n.id]>0).map(n=>n.tiles).join('/')]]);}
        o=o||KL.neighbor(1);window.__o=o.id;window.__al=[];window.__oc={x:o.cx,y:o.cy};
        for(const n of g.nations)if(n&&!n.human&&n!==o){n.ai.nextWar=1e9;n.ai.peaceAt=1e9;}g.peaceCd=0;o.ai.peaceAt=-1e9;
        o.troops=Math.max(o.troops,30000);me.troops=Math.max(me.troops,o.troops*2.2);__sijal.fn.launchAttack(g,me.id,o.id,.15,-1,-1);
        const c=KL.contact(o.id);window.__c=c;KL.cam(c.x*.6+o.cx*.4,c.y*.6+o.cy*.4,Math.max(3.6,KL.zFor(o.tiles*.7)));window.__CT.snap=1;},
      frame:k=>{const g=__sijal.G,me=KL.me(),o=g.nations[window.__o];if(g.proposals.some(p=>p.from===o.id&&p.to===me.id)){KL.mark('ask');window.__keepTs=1;return true;}
        window.__al.push(o.alive?o.tiles:-1);if(k%8===0&&!KL.atkOn(o.id))__sijal.fn.launchAttack(g,me.id,o.id,.12,-1,-1);me.troops=Math.max(me.troops,o.troops*2.2);
        const c=KL.contact(o.id)||window.__c;KL.cam(c.x*.6+o.cx*.4,c.y*.6+o.cy*.4,Math.max(3.6,KL.zFor(o.tiles*.7)));return false;}},
    {name:'ask',max:80,tpf:0,start:()=>{window.__keepTs=1;},frame:k=>{const o=__sijal.G.nations[window.__o],c=KL.contact(o.id)||window.__c;KL.cam(c.x*.6+o.cx*.4,c.y*.6+o.cy*.4,Math.max(3.6,KL.zFor(o.tiles*.7)));return false;}},
    {name:'no',max:20,tpf:0,start:()=>{window.__keepTs=1;const b=document.querySelector('.ts [data-a^="rej:"]');if(b)b.classList.add('pressed');},frame:k=>{if(k===10){__sijal.act('rej:'+window.__o);window.__keepTs=0;}return false;}},
    {name:'crush',max:130,tpf:7,start:()=>{window.__keepTs=0;},
      frame:k=>{const g=__sijal.G,me=KL.me(),o=g.nations[window.__o];if(k===0)window.__t0=o.tiles;if(!o.alive||o.tiles<window.__t0*.25){KL.mark('kill');window.__dead=window.__dead||k;return k>window.__dead+16;}
        me.troops=Math.max(me.troops,o.troops*4,150000);if(!KL.atkOn(o.id))__sijal.fn.launchAttack(g,me.id,o.id,.8,-1,-1);
        const oc=window.__oc;KL.cam(oc.x,oc.y,Math.max(2.6,KL.zFor(window.__t0*.9)));return false;}},
    {name:'end',max:42,tpf:2,start:()=>{},frame:k=>{const me=KL.me();KL.cam(me.cx,me.cy,KL.zFor(me.tiles*1.6));return false;}}
  ],
  // ── '67': a neighbour laughs at me, I wipe him out, and answer with the 67 emoji ──
  six7:[
    {name:'mock',max:80,tpf:1,start:()=>{const g=__sijal.G,me=KL.spawn({x:.5,y:.5});KL.preroll(200,.3);const K=g.nations.length;
        let o=null;for(const n of g.nations)if(KL.major(n)&&g.nb[me.id*K+n.id]>3&&n.tiles>1200&&(!o||n.tiles>o.tiles))o=n;o=o||KL.neighbor(1);window.__o=o.id;
        for(const n of g.nations)if(n&&!n.human){n.ai.nextWar=1e9;n.ai.peaceAt=1e9;}me.pass=true;
        o.emo=3;/* 😂 */o.emoT=g.tick+40;__sijal.UI.emoZ=2.2;o.troops=Math.max(o.troops,30000);
        KL.cam(o.cx,o.cy-2,5);window.__CT.snap=1;},
      frame:k=>{const g=__sijal.G,o=g.nations[window.__o];o.emoT=g.tick+40;KL.cam(o.lx!=null?o.lx:o.cx,(o.ly!=null?o.ly:o.cy)-2,5-k*.01);return false;}},
    {name:'attack',max:240,tpf:1,start:()=>{const g=__sijal.G,me=KL.me(),o=g.nations[window.__o];window.__t0=o.tiles;me.troops=Math.max(me.troops,o.troops*1.8,40000);__sijal.fn.launchAttack(g,me.id,o.id,.3,-1,-1);window.__oc={x:o.cx,y:o.cy};},
      frame:k=>{const g=__sijal.G,me=KL.me(),o=g.nations[window.__o];if(o.alive&&o.tiles>window.__t0*.5)o.emoT=g.tick+40;else o.emoT=0;
        if(!o.alive){KL.mark('kill');window.__dead=window.__dead||k;return k>window.__dead+10;}
        me.troops=Math.max(me.troops,o.troops*1.8);if(!KL.atkOn(o.id))__sijal.fn.launchAttack(g,me.id,o.id,.35,-1,-1);
        const oc=window.__oc;KL.cam(oc.x,oc.y,Math.max(2.8,KL.zFor(window.__t0*1.1)));return false;}},
    {name:'six7',max:100,tpf:0,start:()=>{const g=__sijal.G,me=KL.me();me.emo=37;/* 67 */me.emoT=g.tick+40;__sijal.UI.emoZ=2.1;me.emoAt=g.tick;window.__lb=null;KL.mark('67');},
      frame:k=>{const me=KL.me(),x=me.lx!=null?me.lx:me.cx,y=me.ly!=null?me.ly:me.cy,z=k<12?4:5.4;KL.cam(x,y-62/z,z);return false;}},
    {name:'end',max:30,tpf:0,start:()=>{},frame:k=>{const me=KL.me();KL.cam(me.lx!=null?me.lx:me.cx,(me.ly!=null?me.ly:me.cy)-2,5);return false;}}
  ],
  // ── 'I took every city… and he is still alive': cities fall one by one, then every last tile has to be taken ──
  survive:[
    {name:'look',max:60,tpf:1,start:()=>{const g=__sijal.G,me=KL.spawn({x:.5,y:.5});KL.preroll(200,.3);const K=g.nations.length;
        let o=null;for(const n of g.nations)if(KL.major(n)&&g.nb[me.id*K+n.id]>3&&n.tiles>1500&&(!o||n.tiles>o.tiles))o=n;o=o||KL.neighbor(1);window.__o=o.id;
        for(const n of g.nations)if(n&&!n.human){n.ai.nextWar=1e9;}o.ai.nextBuild=1e9;o.gold=0;
        // three cities to take, spread over his land
        for(let t=0;t<6&&KL.cities(o.id).length<3;t++){const cs=KL.cities(o.id);KL.placeNear(o,'city',o.cx+(t%2?6:-6),o.cy+(t>2?5:-5),5);}
        while(KL.cities(o.id).length>3){const cs=KL.cities(o.id).filter(s=>!s.capital);const s=cs[cs.length-1];s.dead=true;__sijal.G.structAt[s.i]=0;}
        o.troops=Math.max(o.troops,60000);me.troops=Math.max(me.troops,140000);window.__n0=KL.cities(o.id).length;
        KL.cam(o.cx,o.cy,Math.max(2.6,KL.zFor(o.tiles*1.5)));window.__CT.snap=1;},
      frame:k=>{const o=__sijal.G.nations[window.__o];KL.cam(o.cx,o.cy,Math.max(2.6,KL.zFor(o.tiles*1.5)));return false;}},
    {name:'cities',max:420,tpf:1,start:()=>{window.__left=[];},
      frame:k=>{const g=__sijal.G,me=KL.me(),o=g.nations[window.__o],cs=KL.cities(o.id);window.__left[window.__F]=cs.length;
        if(window.__last!=null&&cs.length<window.__last)KL.mark('c'+(window.__n0-cs.length));window.__last=cs.length;
        if(!cs.length){KL.mark('zero');window.__z=window.__z||k;return k>window.__z+10;}
        const t=cs.sort((a,b)=>KL.d2(a,{x:me.cx,y:me.cy})-KL.d2(b,{x:me.cx,y:me.cy}))[0];
        if(!KL.atkOn(o.id)){me.troops=Math.max(me.troops,o.troops*1.6);__sijal.fn.launchAttack(g,me.id,o.id,.3,t.x,t.y,true);}
        KL.cam(t.x,t.y,4.4);return false;}},
    {name:'alive',max:70,tpf:1,start:()=>{const g=__sijal.G;for(const q of g.attacks)if(q.a===KL.me().id)q.cancel=true;},
      frame:k=>{const o=__sijal.G.nations[window.__o];window.__left[window.__F]=0;KL.cam(o.cx,o.cy,Math.max(2.4,KL.zFor(o.tiles*1.8)));return false;}},
    {name:'hunt',max:360,tpf:1,start:()=>{},
      frame:k=>{const g=__sijal.G,me=KL.me(),o=g.nations[window.__o];window.__left[window.__F]=0;if(!o.alive){KL.mark('kill');window.__dead=window.__dead||k;return k>window.__dead+16;}
        if(o.tiles<60)KL.mark('last');
        if(!KL.atkOn(o.id)){me.troops=Math.max(me.troops,o.troops*2.5);__sijal.fn.launchAttack(g,me.id,o.id,.35,-1,-1);}
        KL.cam(o.cx,o.cy,Math.max(2.6,KL.zFor(o.tiles*1.5)));return false;}},
    {name:'end',max:40,tpf:2,start:()=>{},frame:k=>{const me=KL.me();KL.cam(me.cx,me.cy,KL.zFor(me.tiles*1.6));return false;}}
  ],
  // ── 'battle royale': thirty realms on one big map, a counter of who is left, and I take the whole world ──
  royale:[
    {name:'map',max:45,tpf:0,start:()=>{const g=__sijal.G,me=KL.spawn({x:.5,y:.5});window.__ser=[];window.__n0=g.nations.filter(n=>KL.major(n)).length;KL.cam(g.W/2,g.H/2,.1);window.__CT.snap=1;},
      frame:k=>{const g=__sijal.G;window.__ser[window.__F]=[g.nations.filter(n=>KL.major(n)).length];KL.cam(g.W/2,g.H/2,.1);return false;}},
    {name:'war',max:900,tpf:9,start:()=>{KL.mark('go');window.__mine=new Set();},
      frame:k=>{const g=__sijal.G,me=KL.me(),K=g.nations.length;if(!me.alive)return true;
        for(const id of [...window.__mine]){const n=g.nations[id];if(!n.alive||!KL.atkOn(id))window.__mine.delete(id);}
        let free=false;for(let i=0;i<g.N&&!free;i+=9)if(g.M.ter[i]>=2&&!g.owner[i]){const x=i%g.W,y=(i/g.W)|0;if((x-me.cx)**2+(y-me.cy)**2<(Math.sqrt(me.tiles)*1.2+20)**2)free=true;}
        if(free&&k%3===0)KL.expand(.3);
        const T=g.nations.filter(n=>n&&n.alive&&n.id!==me.id&&g.nb[me.id*K+n.id]>2&&!window.__mine.has(n.id)).sort((a,b)=>(a.minor?1:0)-(b.minor?1:0)||a.troops-b.troops);
        for(const n of T){if(window.__mine.size>=(k<60?1:3))break;me.truce[n.id]=0;n.truce[me.id]=0;me.ally[n.id]=0;n.ally[me.id]=0;me.troops=Math.max(me.troops,n.troops*2.8+5000);const r=__sijal.fn.launchAttack(g,me.id,n.id,.5,-1,-1);if(r&&typeof r==='object')window.__mine.add(n.id);}
        // the last few may sit across the water: send boats at their coasts
        if(window.__lastL!==g.nations.filter(n=>KL.major(n)).length){window.__lastL=g.nations.filter(n=>KL.major(n)).length;window.__stall=k;}
        if(window.__lastL<=4&&k-window.__stall>20&&k%4===0)for(const n of g.nations)if(KL.major(n)&&!KL.atkOn(n.id)&&!g.boats.some(b=>b.a===me.id)){const c=KL.coastOf(n);for(const t of c){me.troops=Math.max(me.troops,n.troops*3+20000);const b=__sijal.fn.launchBoat(g,me.id,t,.25);if(b&&typeof b==='object'){KL.mark('boat');break;}}}
        const left=g.nations.filter(n=>KL.major(n)).length;window.__ser[window.__F]=[left];
        for(const c of[25,20,15,10,5,3,2,1,0])if(left<=c)KL.mark('n'+c);
        KL.cam(g.W/2,g.H/2,.1);if(left===0){window.__z=window.__z||k;return k>window.__z+20;}return false;}},
    {name:'end',max:55,tpf:2,start:()=>{KL.mark('done');const g=__sijal.G,me=KL.me(),K=g.nations.length;window.__dbg=g.nations.filter(n=>KL.major(n)).map(n=>({id:n.id,t:n.tiles,tr:Math.round(n.troops),nb:g.nb[me.id*K+n.id],cap:!!n.cap,lid:n.cap?g.M.lid[n.cap.i]:-1,mylid:g.M.lid[me.cap.i],coast:KL.coastOf(n).length,boats:g.boats.length,res:n.cap?__sijal.fn.launchBoat(g,me.id,KL.coastOf(n)[0],.25):null}));},frame:k=>{const g=__sijal.G;window.__ser[window.__F]=[g.nations.filter(n=>KL.major(n)).length];KL.cam(g.W/2,g.H/2,.1);return false;}}
  ],
  // ── 'missile rain': he has five cities, I have five silos; all of them at once ──
  rain:[
    {name:'look',max:60,tpf:1,start:()=>{const g=__sijal.G,me=KL.spawn({x:.42,y:.5});KL.preroll(200,.3);const K=g.nations.length;
        let o=null;for(const n of g.nations)if(KL.major(n)&&g.nb[me.id*K+n.id]>3&&(!o||n.tiles>o.tiles))o=n;o=o||KL.neighbor(1);window.__o=o.id;
        for(const n of g.nations)if(n&&!n.human){n.ai.nextWar=1e9;n.ai.nextMsl=1e9;}o.ai.nextBuild=1e9;
        for(const s of g.structs)if(!s.dead&&s.owner===o.id&&s.type==='shield'){s.dead=true;g.structAt[s.i]=0;}
        const oc=()=>KL.cities(o.id).filter(s=>!s.capital&&s!==o.cap);o.gold=1e9;o.era=Math.max(o.era||0,2);
        for(let t=0;t<40&&oc().length<4;t++){const a=t/8*6.28,r=6+(t>>3)*3;KL.placeNear(o,'city',o.cx+Math.cos(a)*r,o.cy+Math.sin(a)*r*.8,3);}window.__dbg=[o.tiles,oc().length,String(__sijal.cb(g,o,'city',Math.round(o.cy)*g.W+Math.round(o.cx)))];o.gold=0;
        while(oc().length>4){const cs=oc();const s=cs[cs.length-1];s.dead=true;g.structAt[s.i]=0;}
        for(const s of oc())s.level=1;window.__tg=oc().map(s=>s.i);window.__nt=window.__tg.length;
        me.era=4;me.gold=1e8;for(let j=0;j<window.__nt;j++){const s=KL.placeNear(me,'silo',me.cap.x+(j-1.5)*3,me.cap.y+3,2.5);if(s){s.build=0;s.cd=0;}}
        KL.cam(o.cx,o.cy,4.6);window.__CT.snap=1;},
      frame:k=>{const o=__sijal.G.nations[window.__o];KL.cam(o.cx,o.cy,4.6);return false;}},
    {name:'silos',max:45,tpf:1,start:()=>{const me=KL.me();KL.cam(me.cap.x,me.cap.y+3,7);},frame:k=>false},
    {name:'launch',max:150,tpf:1,start:()=>{const g=__sijal.G,me=KL.me(),o=g.nations[window.__o];me.gold=1e8;for(const s of g.structs)if(s.type==='silo'&&s.owner===me.id){s.build=0;s.cd=0;}
        window.__eat=0;for(const i of window.__tg)if(__sijal.fn.launchMissile(g,me.id,'nuke',i)===0)window.__eat++;window.__nb=0;window.__seen=new Set(__sijal.R.fx.filter(f=>f.type==='boom'));
        KL.cam((o.cx+me.cap.x)/2,(o.cy+me.cap.y)/2,3.4);},
      frame:k=>{const g=__sijal.G,o=g.nations[window.__o],fx=__sijal.R.fx;for(const f of fx)if(f.type==='boom'&&!window.__seen.has(f)){window.__seen.add(f);window.__nb++;KL.mark('b'+window.__nb);}
        if(k>14)KL.cam(o.cx,o.cy,4.2);if(!g.missiles.length&&window.__nb){window.__q=window.__q||k;return k>window.__q+24;}return false;}},
    {name:'after',max:70,tpf:1,start:()=>{const g=__sijal.G;window.__left=window.__tg.map(i=>{const si=g.structAt[i];const s=si?g.structs[si-1]:null;return s&&!s.dead&&s.type==='city'?1:0;}).reduce((a,b)=>a+b,0);},
      frame:k=>{const o=__sijal.G.nations[window.__o];KL.cam(o.cx,o.cy,4.2);return false;}},
    {name:'end',max:30,tpf:2,start:()=>{},frame:k=>{const o=__sijal.G.nations[window.__o];KL.cam(o.cx,o.cy,3.2);return false;}}
  ],
  // ── 'Sijal is online': the public games list, a lobby filling up, then a world battle among players, emojis, an alliance and a joint kill ──
  online:[
    {name:'list',max:80,tpf:0,start:()=>{for(const st of document.querySelectorAll('style'))if(st.textContent.includes('#hud,#amode'))st.media='not all';
        const F=window.fetch;window.fetch=(u,o)=>/\/api\/pub/.test(String(u))?new Promise(r=>setTimeout(()=>r(new Response(JSON.stringify({n:/kind=b/.test(String(u))?37:14}))),70)):F(u,o);
        __sijal.UI.paused=true;__sijal.act('online');},frame:k=>false},
    {name:'lobby',max:120,tpf:0,start:()=>{const N=__sijal.NET;window.__ln=['ذيب الشمال','Falcon_302','ابو فهد','KSA_Rider','صقر نجد','toxicjaguar90','بدر','IronHawk','شاهين الحجاز','نواف_19','GhostKnight','ليث الجزيرة','xXViper','مشعل','Desert_Wolf','عقاب البر','Storm_66','فارس','SavageLion','ابو تركي','Raven_21','زعيم الديرة'];
        Object.assign(N,{on:true,srv:true,started:false,room:'الوطن العربي',pubInfo:{startAt:Date.now()+52000,max:30,type:'arab',big:false,realms:42},players:[{name:'أنا',fac:'hawks',badge:1}],you:0});__sijal.lobbyShow();},
      frame:k=>{const N=__sijal.NET;if(k%5===2&&N.players.length<=window.__ln.length)N.players.push({name:window.__ln[N.players.length-1],fac:'',badge:N.players.length%5===0?1:0});__sijal.lobbyShow();return false;}},
    {name:'map',max:95,tpf:1,start:()=>{const S=__sijal,N=S.NET;Object.assign(N,{on:false,srv:false,pubInfo:null,players:[]});S.view(null);S.UI.screen=null;
        for(const st of document.querySelectorAll('style'))if(st.textContent.includes('#hud,#amode'))st.media='all';
        S.UI.prof.name='أنا';const me=KL.spawn({x:.59,y:.37});KL.preroll(60,.3);
        // the other realms carry player names, like a real online battle
        const L=['ذيب الشمال','Falcon_302','ابو فهد','KSA_Rider','صقر نجد','toxicjaguar90','بدر','IronHawk','شاهين الحجاز','نواف_19','GhostKnight','ليث الجزيرة','xXViper','مشعل','Desert_Wolf','عقاب البر','Storm_66','فارس','SavageLion','ابو تركي','Raven_21','زعيم الديرة','Night_Cobra','سلطان','BlackEagle','حمود_81','LoneRanger','ريان','KingSultan','ذيب ماجد'];
        const g=S.G;let j=0;const B=g.nations.filter(n=>KL.major(n)).sort((a,b)=>KL.d2(a.cap||{x:0,y:0},me.cap)-KL.d2(b.cap||{x:0,y:0},me.cap));for(const n of B)n.pname=L[j++%L.length];
        KL.cam(g.W/2,g.H/2,.1);window.__CT.snap=1;},
      frame:k=>{const g=__sijal.G,me=KL.me();if(k<38)KL.cam(g.W/2,g.H/2,.1);else KL.cam(me.cx,me.cy,3.4);if(k%3===0)KL.expand(.25);return false;}},
    {name:'emoji',max:70,tpf:1,start:()=>{const g=__sijal.G,me=KL.me(),K=g.nations.length;window.__nbs=g.nations.filter(n=>KL.major(n)&&n.cap).sort((a,b)=>KL.d2(a.cap,me.cap)-KL.d2(b.cap,me.cap)).slice(0,5).map(n=>n.id);},
      frame:k=>{const g=__sijal.G,me=KL.me(),E=[1,3,5,7,9,11,2,4];if(k%10===1){const n=g.nations[window.__nbs[(k/10|0)%window.__nbs.length]];if(n){n.emo=E[(k/10|0)%E.length];n.emoT=g.tick+50;n.emoAt=g.tick;}}
        if(k===35){me.emo=2;me.emoT=g.tick+50;me.emoAt=g.tick;}KL.cam(me.cx,me.cy,3.0);if(k%3===0)KL.expand(.2);return false;}},
    {name:'ally',max:50,tpf:1,start:()=>{const S=__sijal,g=S.G,me=KL.me(),K=g.nations.length;const N=g.nations.filter(n=>KL.major(n)&&g.nb[me.id*K+n.id]>0).sort((a,b)=>b.tiles-a.tiles);
        const al=N[0]||g.nations[window.__nbs[0]];window.__ally=al.id;S.fn.setAlly(g,me.id,al.id);al.emo=6;al.emoT=g.tick+60;al.emoAt=g.tick;KL.mark('ally');},
      frame:k=>{const g=__sijal.G,me=KL.me(),al=g.nations[window.__ally];KL.cam((me.cx+al.cx)/2,(me.cy+al.cy)/2,2.6);return false;}},
    {name:'war',max:190,tpf:2,start:()=>{const S=__sijal,g=S.G,me=KL.me(),al=g.nations[window.__ally],K=g.nations.length;
        // the target: a realm next to both of us, or next to me
        const C=g.nations.filter(n=>KL.major(n)&&n.id!==al.id&&g.nb[me.id*K+n.id]>0);const o=C.sort((a,b)=>(g.nb[al.id*K+b.id]>0)-(g.nb[al.id*K+a.id]>0)||a.tiles-b.tiles)[0];window.__o=o.id;
        me.era=3;me.troops=Math.max(me.troops,o.troops*1.8,30000);al.troops=Math.max(al.troops,o.troops*1.2);S.fn.launchAttack(g,me.id,o.id,.5,-1,-1);if(g.nb[al.id*K+o.id]>0)S.fn.launchAttack(g,al.id,o.id,.5,-1,-1);me.emo=8;me.emoT=g.tick+50;me.emoAt=g.tick;},
      frame:k=>{const S=__sijal,g=S.G,me=KL.me(),al=g.nations[window.__ally],o=g.nations[window.__o],K=g.nations.length;if(!o.alive){KL.mark('kill');return(window.__dead=window.__dead||k)&&k>window.__dead+16;}
        if(k%6===0){if(!KL.atkOn(o.id)){me.troops=Math.max(me.troops,o.troops*1.6);S.fn.launchAttack(g,me.id,o.id,.45,-1,-1);}if(g.nb[al.id*K+o.id]>0&&!g.attacks.some(q=>q.a===al.id&&q.d===o.id)){al.troops=Math.max(al.troops,o.troops);S.fn.launchAttack(g,al.id,o.id,.4,-1,-1);}}
        KL.cam(o.cx,o.cy,Math.max(2.4,KL.zFor(o.tiles+me.tiles*.5)));return false;}},
    {name:'end',max:45,tpf:2,start:()=>{},frame:k=>{const g=__sijal.G,me=KL.me();if(k%3===0)KL.expand(.25);KL.cam(me.cx,me.cy,KL.zFor(me.tiles*2.2));return false;}}
  ],
  // ── online, 'he laughed at me': a player mocks me and attacks; two rockets on his cities, then a nuke on his capital ──
  onuke:[
    {name:'look',max:110,tpf:1,start:()=>{const S=__sijal,g=S.G;S.UI.prof.name='أنا';const me=KL.spawn({x:.56,y:.38});KL.preroll(220,.3);KL.pnames(me);const K=g.nations.length;
        let o=null;for(const n of g.nations)if(KL.major(n)&&g.nb[me.id*K+n.id]>3&&(!o||n.tiles>o.tiles))o=n;o=o||KL.neighbor(1);window.__o=o.id;o.pname='toxicjaguar90';o.ai.nextBuild=1e9;KL.noShield(o);
        const oc=()=>KL.cities(o.id).filter(c=>!c.capital&&c!==o.cap);o.gold=1e9;o.era=Math.max(o.era||0,2);
        for(let t=0;t<40&&oc().length<2;t++){const a=t/8*6.28,r=6+(t>>3)*3;KL.placeNear(o,'city',o.cx+Math.cos(a)*r,o.cy+Math.sin(a)*r*.8,3);}o.gold=0;
        window.__tg=oc().sort((a,b)=>KL.d2(a,me.cap)-KL.d2(b,me.cap)).slice(0,2).map(c=>c.i);
        me.era=4;me.gold=1e8;o.troops=Math.max(o.troops,me.troops*2.2,40000);KL.cam((me.cx+o.cx)/2,(me.cy+o.cy)/2,3);window.__CT.snap=1;},
      frame:k=>{const g=__sijal.G,me=KL.me(),o=g.nations[window.__o];if(k===12)KL.emo(o,3,50);if(k===66)KL.emo(o,14,50);KL.cam((me.cx+o.cx)/2,(me.cy+o.cy)/2,3);return false;}},
    {name:'attack',max:100,tpf:2,start:()=>{const g=__sijal.G,me=KL.me(),o=g.nations[window.__o];__sijal.fn.launchAttack(g,o.id,me.id,.55,-1,-1);KL.emo(o,13,40);window.__c=KL.contact(o.id)||{x:me.cx,y:me.cy};},
      frame:k=>{const c=KL.contact(window.__o)||window.__c;KL.cam(c.x,c.y,3.6);return false;}},
    {name:'silos',max:85,tpf:1,start:()=>{const me=KL.me();KL.cam(me.cap.x,me.cap.y+2,6);},
      frame:k=>{const me=KL.me();if(k===8||k===24||k===40){const j=(k-8)/16;const s=KL.placeNear(me,'silo',me.cap.x+(j-1)*3.5,me.cap.y+3.5,2.5);if(s){s.build=0;s.cd=0;}}KL.cam(me.cap.x,me.cap.y+2,6);return false;}},
    {name:'rockets',max:200,tpf:1,start:()=>{const g=__sijal.G,me=KL.me();KL.readySilos(me);KL.fxNew('boom','r');__sijal.fn.launchMissile(g,me.id,'rocket',window.__tg[0]);window.__nb=0;},
      frame:k=>{const g=__sijal.G,me=KL.me(),o=g.nations[window.__o];if(k===66){KL.readySilos(me);__sijal.fn.launchMissile(g,me.id,'rocket',window.__tg[1]||window.__tg[0]);KL.mark('r2');}
        const n=KL.fxNew('boom','r');for(let i=0;i<n;i++){window.__nb++;KL.mark('b'+window.__nb);}
        const T=g.structs[(g.structAt[window.__tg[0]]||1)-1];KL.cam(k<12?(me.cap.x+o.cx)/2:o.cx,k<12?(me.cap.y+o.cy)/2:o.cy,3.6);
        if(k>70&&!g.missiles.length){window.__q=window.__q||k;return k>window.__q+30;}return false;}},
    {name:'nuke',max:190,tpf:1,slow:k=>window.__bAt!=null&&k>=window.__bAt-3&&k<window.__bAt+45?.33:1,start:()=>{const me=KL.me();KL.fxNew('boom','n');window.__bAt=null;KL.cam(me.cap.x,me.cap.y+2,5);},
      frame:k=>{const g=__sijal.G,me=KL.me(),o=g.nations[window.__o];if(k===30){KL.readySilos(me);__sijal.fn.launchMissile(g,me.id,'nuke',o.cap.i);}
        if(window.__bAt==null&&k>30&&KL.fxNew('boom','n')){window.__bAt=k;KL.mark('nk');}
        if(k<34)KL.cam(me.cap.x,me.cap.y+2,5);else KL.cam(o.cap.x,o.cap.y,window.__bAt!=null?3.2:3.8);return window.__bAt!=null&&k>window.__bAt+62;}},
    {name:'fall',max:170,tpf:2,start:()=>{const g=__sijal.G,me=KL.me(),o=g.nations[window.__o];me.troops=Math.max(me.troops,o.troops*3,60000);__sijal.fn.launchAttack(g,me.id,o.id,.7,-1,-1);
        window.__wit=g.nations.filter(n=>KL.major(n)&&n.id!==o.id&&n.cap).sort((a,b)=>KL.d2(a.cap,o.cap)-KL.d2(b.cap,o.cap)).slice(0,4).map(n=>n.id);},
      frame:k=>{const g=__sijal.G,me=KL.me(),o=g.nations[window.__o];const W=window.__wit;if(k===8||k===20||k===32||k===44){const n=g.nations[W[(k-8)/12]];if(n)KL.emo(n,10,60);}if(k===70)KL.emo(o,9,70);if(k===100)KL.emo(me,5,60);
        if(o.alive&&!KL.atkOn(o.id)){me.troops=Math.max(me.troops,o.troops*3);__sijal.fn.launchAttack(g,me.id,o.id,.6,-1,-1);}if(!o.alive)KL.mark('kill');
        KL.cam(o.alive?o.cx:me.cx,o.alive?o.cy:me.cy,Math.max(2.4,KL.zFor((o.alive?o.tiles:0)+me.tiles*.4)));return false;}},
    {name:'end',max:70,tpf:2,start:()=>{},frame:k=>{const me=KL.me();if(k%3===0)KL.expand(.2);KL.cam(me.cx,me.cy,KL.zFor(me.tiles*2.2));return false;}}
  ],
  // ── online, 'two players teamed up against me': their nukes die on my domes, then two nukes of mine end their alliance ──
  oduo:[
    {name:'look',max:110,tpf:1,start:()=>{const S=__sijal,g=S.G;S.UI.prof.name='أنا';const me=KL.spawn({x:.5,y:.36});KL.preroll(260,.3);KL.pnames(me);const K=g.nations.length;
        const N=g.nations.filter(n=>KL.major(n)&&n.cap&&g.nb[me.id*K+n.id]>0).sort((a,b)=>b.tiles-a.tiles);let o1=N[0],o2=N[1];
        if(!o2){const F=g.nations.filter(n=>KL.major(n)&&n.cap&&n!==o1).sort((a,b)=>KL.d2(a.cap,me.cap)-KL.d2(b.cap,me.cap));o2=F[0];}
        window.__o1=o1.id;window.__o2=o2.id;o1.pname='GhostKnight';o2.pname='صقر نجد';S.fn.setAlly(g,o1.id,o2.id);
        for(const o of[o1,o2]){KL.noShield(o);o.era=4;o.gold=1e9;o.ai.nextBuild=1e9;const s=KL.placeNear(o,'silo',o.cap.x,o.cap.y,3);if(s){s.build=0;s.cd=0;}}
        // my targets: the capital and my biggest other city, each with a dome right beside it
        const mc=KL.cities(me.id).filter(c=>!c.capital&&c!==me.cap).sort((a,b)=>KL.d2(b,me.cap)-KL.d2(a,me.cap))[0]||me.cap;window.__mt=[me.cap.i,mc.i];
        me.era=4;me.gold=1e9;for(const c of[me.cap,mc]){const sh=KL.placeNear(me,'shield',c.x+2,c.y+1,1.5);if(sh){sh.build=0;sh.level=5;sh.cd=0;}}
        for(let j=0;j<2;j++){const s=KL.placeNear(me,'silo',me.cap.x+(j?3:-3),me.cap.y-3,2.5);if(s){s.build=0;s.cd=0;}}
        KL.cam((o1.cx+o2.cx+me.cx)/3,(o1.cy+o2.cy+me.cy)/3,2.2);window.__CT.snap=1;},
      frame:k=>{const g=__sijal.G,me=KL.me(),o1=g.nations[window.__o1],o2=g.nations[window.__o2];if(k===14){KL.emo(o1,21,50);KL.emo(o2,21,50);}if(k===68){KL.emo(o1,13,50);KL.emo(o2,27,50);}
        KL.cam((o1.cx+o2.cx+me.cx)/3,(o1.cy+o2.cy+me.cy)/3,2.2);return false;}},
    {name:'incoming',max:240,tpf:1,start:()=>{KL.fxNew('airburst','i');KL.fxNew('boom','i');window.__ns=0;},
      frame:k=>{const S=__sijal,g=S.G,me=KL.me(),o1=g.nations[window.__o1],o2=g.nations[window.__o2];
        if(k===40){KL.readySilos(o1);S.fn.launchMissile(g,o1.id,'nuke',window.__mt[0]);}if(k===56){KL.readySilos(o2);S.fn.launchMissile(g,o2.id,'nuke',window.__mt[1]);}
        // the domes always win in this story
        for(const s of g.structs)if(!s.dead&&s.type==='shield'&&s.owner===me.id)s.cd=0;for(const m of g.missiles)if(m.a!==me.id&&m.ic)m.ic.ok=true;
        const n=KL.fxNew('airburst','i');for(let i=0;i<n;i++){window.__ns++;KL.mark('stop'+window.__ns);}
        const A=g.nations[g.human].cap,B=g.structs[(g.structAt[window.__mt[1]]||1)-1];KL.cam((A.x+B.x)/2,(A.y+B.y)/2,Math.max(2.4,Math.min(4,60/Math.sqrt(KL.d2(A,B)+1))));
        if(window.__ns>=2){window.__q=window.__q||k;return k>window.__q+66;}return k>60&&!g.missiles.length&&k>150;}},
    {name:'counter',max:230,tpf:1,slow:k=>window.__bAt!=null&&k>=window.__bAt-3&&k<window.__bAt+45?.33:1,start:()=>{const me=KL.me();KL.fxNew('boom','c');window.__bAt=null;window.__nk=0;KL.cam(me.cap.x,me.cap.y-2,5);},
      frame:k=>{const S=__sijal,g=S.G,me=KL.me(),o1=g.nations[window.__o1],o2=g.nations[window.__o2];
        if(k===40){KL.readySilos(me);S.fn.launchMissile(g,me.id,'nuke',o1.cap.i);}if(k===46){S.fn.launchMissile(g,me.id,'nuke',o2.cap.i);}
        const n=KL.fxNew('boom','c');for(let i=0;i<n;i++){window.__nk++;KL.mark('nk'+window.__nk);if(window.__bAt==null)window.__bAt=k;}
        if(k<44)KL.cam(me.cap.x,me.cap.y-2,5);else KL.cam((o1.cap.x+o2.cap.x)/2,(o1.cap.y+o2.cap.y)/2,Math.max(2.2,Math.min(3.6,70/Math.sqrt(KL.d2(o1.cap,o2.cap)+1))));
        return window.__nk>=2&&k>window.__bAt+70;}},
    {name:'push',max:170,tpf:2,start:()=>{const S=__sijal,g=S.G,me=KL.me();S.fn.breakAlly&&0;me.troops=Math.max(me.troops,200000);
        for(const id of[window.__o1,window.__o2]){const o=g.nations[id];if(o.alive)S.fn.launchAttack(g,me.id,id,.35,-1,-1);}KL.emo(me,15,60);
        window.__wit=g.nations.filter(n=>KL.major(n)&&n.id!==window.__o1&&n.id!==window.__o2&&n.cap).sort((a,b)=>KL.d2(a.cap,me.cap)-KL.d2(b.cap,me.cap)).slice(0,3).map(n=>n.id);},
      frame:k=>{const S=__sijal,g=S.G,me=KL.me(),o1=g.nations[window.__o1],o2=g.nations[window.__o2];if(k===20||k===34||k===48){const n=g.nations[window.__wit[(k-20)/14]];if(n)KL.emo(n,10,60);}if(k===80){if(o1.alive)KL.emo(o1,9,60);if(o2.alive)KL.emo(o2,23,60);}
        for(const o of[o1,o2])if(o.alive&&!KL.atkOn(o.id)){me.troops=Math.max(me.troops,o.troops*3,100000);S.fn.launchAttack(g,me.id,o.id,.35,-1,-1);}
        const L=[o1,o2].filter(o=>o.alive);const x=L.length?L.reduce((a,o)=>a+o.cx,0)/L.length:me.cx,y=L.length?L.reduce((a,o)=>a+o.cy,0)/L.length:me.cy;KL.cam(x,y,Math.max(2,KL.zFor(L.reduce((a,o)=>a+o.tiles,0)*2+me.tiles*.3)));return false;}},
    {name:'end',max:70,tpf:2,start:()=>{},frame:k=>{const me=KL.me();if(k%3===0)KL.expand(.2);KL.cam(me.cx,me.cy,KL.zFor(me.tiles*2.2));return false;}}
  ],
  // ── online, 'four nukes at once': four players fire at my capital together; the level-5 dome now stops all four; then one back ──
  oquad:[
    {name:'incoming',max:260,tpf:0,start:()=>{const S=__sijal,g=S.G;S.UI.prof.name='أنا';const me=KL.spawn({x:.52,y:.37});KL.preroll(260,.3);KL.pnames(me);
        me.era=4;me.gold=1e9;const sh=KL.placeNear(me,'shield',me.cap.x+2,me.cap.y+1,1.5);if(sh){sh.build=0;sh.level=5;sh.ics=[];}window.__sh=sh&&sh.i;
        for(let j=0;j<1;j++){const s=KL.placeNear(me,'silo',me.cap.x-3,me.cap.y-2,2.5);if(s){s.build=0;s.cd=0;}}
        const d=n=>Math.sqrt(KL.d2(n.cap,me.cap));let F=g.nations.filter(n=>KL.major(n)&&n.cap&&d(n)>=90&&d(n)<=260).sort((a,b)=>d(a)-d(b)).slice(0,4);if(F.length<4)F=g.nations.filter(n=>KL.major(n)&&n.cap&&d(n)>=45).sort((a,b)=>d(a)-d(b)).slice(0,4);window.__dbg=F.map(n=>Math.round(d(n)));window.__L=F.map(n=>n.id);
        for(const o of F){KL.noShield(o);o.era=4;o.gold=1e9;const s=KL.placeNear(o,'silo',o.cap.x,o.cap.y,3);if(s){s.build=0;s.cd=0;}o.lastHit[me.id]=g.tick;}
        for(const n of g.nations)if(n&&!n.human&&n.ai){n.ai.nextMsl=1e9;n.ultAt=1e9;}g.missiles.length=0;window.__dbg=window.__dbg.concat(F.map(o=>S.fn.launchMissile(g,o.id,'nuke',me.cap.i)),[g.missiles.length]);for(const o of F)KL.emo(o,13,70);
        window.__t0=g.tick;KL.fxNew('boom','q');window.__ns=0;window.__hit=0;KL.cam(me.cap.x,me.cap.y,2.4);window.__CT.snap=1;},
      frame:k=>{const S=__sijal,g=S.G,me=KL.me();const pre=g.missiles.filter(m=>m.ic&&m.ic.ok&&m.a!==me.id);if(k%2===0)S.run(1);for(const m of pre)if(!g.missiles.includes(m)){window.__ns++;KL.mark('stop'+window.__ns);}
        // the dome's four shots all land in this story (each has a 95% chance in the game)
        for(const m of g.missiles)if(m.ic)m.ic.ok=true;
        // only the four players' nukes in this story
        for(let j=g.missiles.length-1;j>=0;j--)if(!window.__L.includes(g.missiles[j].a)&&g.missiles[j].a!==me.id)g.missiles.splice(j,1);
        // real interceptions from the game's own events (a missed shot also flashes in the sky)
        if(KL.fxNew('boom','q')){window.__hit++;KL.mark('hit');}
        if(window.__ns+window.__hit>=4){window.__q=window.__q||k;if(k===window.__q+20)KL.emo(me,5,70);return k>window.__q+75;}KL.cam(me.cap.x,me.cap.y,2.4);return false;}},
    {name:'back',max:230,tpf:1,slow:k=>window.__bAt!=null&&k>=window.__bAt-3&&k<window.__bAt+45?.33:1,start:()=>{const me=KL.me();KL.fxNew('boom','b');window.__bAt=null;KL.cam(me.cap.x-2,me.cap.y-1,4.5);},
      frame:k=>{const S=__sijal,g=S.G,me=KL.me(),o=g.nations[window.__L[0]];if(k===50){KL.readySilos(me);S.fn.launchMissile(g,me.id,'nuke',o.cap.i);}
        if(window.__bAt==null&&k>50&&KL.fxNew('boom','b')){window.__bAt=k;KL.mark('nk');}
        if(k<54)KL.cam(me.cap.x-2,me.cap.y-1,4.5);else KL.cam(o.cap.x,o.cap.y,window.__bAt!=null?3.2:2.6);return window.__bAt!=null&&k>window.__bAt+66;}},
    {name:'end',max:70,tpf:2,start:()=>{const g=__sijal.G;const W=g.nations.filter(n=>KL.major(n)&&n.cap).slice(0,3);for(const n of W)KL.emo(n,10,60);},frame:k=>{const me=KL.me();KL.cam(me.cap.x,me.cap.y,2.4);return false;}}
  ],
  // ── online, a story with pain: 'I held a huge share of the world… and lost it in 40 seconds' — my ally of the whole battle stabs me ──
  ofall:[
    {name:'top',max:120,tpf:0,start:()=>{const S=__sijal,g=S.G;S.UI.prof.name='أنا';const me=KL.spawn({x:.55,y:.36});KL.pnames(me);const K=g.nations.length;
        // my ally from the start of the battle: the biggest realm met early on; I never attack it
        KL.preroll(40,.3);const A=KL.neighbor(1)||g.nations.filter(n=>KL.major(n)&&n.cap).sort((a,b)=>KL.d2(a.cap,me.cap)-KL.d2(b.cap,me.cap))[0];window.__A=A.id;A.pname='ذيب الشمال';S.fn.setAlly(g,me.id,A.id);
        // grow off camera like a winning player until I hold a big piece of the map
        for(let s=0;s<9000;s++){A.troops=Math.max(A.troops,me.troops*.3);S.run(1);if(s%8===0){me.troops=Math.max(me.troops,250000+me.tiles*12);if(!g.attacks.some(k=>k.a===me.id&&k.d===0))S.fn.launchAttack(g,me.id,0,.25,-1,-1);
            const L=g.nations.filter(n=>KL.major(n)&&n.id!==A.id&&g.nb[me.id*K+n.id]>0&&!me.ally[n.id]&&n.tiles<me.tiles*.25);for(const n of L.slice(0,3))if(!KL.atkOn(n.id))S.fn.launchAttack(g,me.id,n.id,.12,-1,-1);
            for(const n of g.nations)if(n&&n.minor&&n.alive&&g.nb[me.id*K+n.id]>0&&!KL.atkOn(n.id))S.fn.launchAttack(g,me.id,n.id,.08,-1,-1);}
          if(me.tiles/g.M.land>=.55)break;}
        for(const k of g.attacks)if(k.a===me.id)k.cancel=true;S.run(2);if(!me.ally[A.id])S.fn.setAlly(g,me.id,A.id);
        window.__pk=Math.round(me.tiles/g.M.land*100);window.__ser=[];me.era=4;
        KL.cam(g.W/2,g.H/2,.1);window.__CT.snap=1;KL.spot(me.cx,me.cy,Math.sqrt(me.tiles)*.75);KL.tag('me',me.cx,me.cy-Math.sqrt(me.tiles)*.35,'👑 أنا','#ffd23f');},
      frame:k=>{const g=__sijal.G,me=KL.me();window.__ser[window.__F]=[0,me.tiles/g.M.land];KL.cam(g.W/2,g.H/2,.1);return false;}},
    {name:'ally',max:100,tpf:1,start:()=>{const g=__sijal.G,me=KL.me(),A=g.nations[window.__A];KL.untag();const r=Math.sqrt(A.tiles);
        window.__az=Math.max(1.2,Math.min(3.2,KL.zFor(A.tiles*2.5)));KL.spot(A.cx,A.cy,r*.7);KL.tag('A',A.cx,A.cy-r*.45,'🤝 حليفي','#7ee08a');},
      frame:k=>{const g=__sijal.G,me=KL.me(),A=g.nations[window.__A];if(k===12)KL.emo(A,21,60);if(k===50)KL.emo(me,32,60);
        window.__ser[window.__F]=[0,me.tiles/g.M.land];KL.camF(A.cx,A.cy,window.__az);return false;}},
    {name:'stab',max:230,tpf:1,start:()=>{const g=__sijal.G,me=KL.me(),A=g.nations[window.__A];window.__c=KL.contact(A.id)||{x:A.cx,y:A.cy};
        // my army is far away on the other side, and the border with my friend is empty
        me.troops=Math.min(me.troops,40000);A.era=4;A.gold=1e9;{const cs=KL.cities(me.id).filter(c=>c!==me.cap&&KL.d2(c,A.cap)>=26*26&&KL.d2(c,me.cap)<=70*70&&KL.d2(c,me.cap)>=10*10).sort((a,b)=>KL.d2(a,me.cap)-KL.d2(b,me.cap)),pick=[];for(const c of cs)if(pick.every(o=>KL.d2(o,c)>=12*12)&&pick.length<2)pick.push(c);window.__tgt=[me.cap].concat(pick).map(c=>c.i);window.__dbg=window.__tgt.map(i=>Math.round(Math.hypot(i%g.W-A.cap.x,((i/g.W)|0)-A.cap.y)));}
        for(let j=0;j<3;j++){let s=KL.placeNear(A,'silo',A.cap.x+(j-1)*3,A.cap.y+2,2.5)||KL.placeNear(A,'silo',A.cx+(j-1)*4,A.cy,2);if(s){s.build=0;s.cd=0;}}KL.noShield(me);KL.fxNew('boom','s');window.__nb=0;
        const c=window.__c;KL.untag();KL.spot(c.x,c.y,16);KL.tag('A',A.cx,A.cy-Math.sqrt(A.tiles)*.3,'🤝 حليفي','#7ee08a');KL.tag('b',c.x,c.y-4,'الحدود فاضية 😌','#ffffff');},
      frame:k=>{const S=__sijal,g=S.G,me=KL.me(),A=g.nations[window.__A],c=window.__c;
        if(k===70){S.fn.breakAlly(g,A.id,me.id);KL.emo(A,13,70);A.troops=Math.max(A.troops,me.troops*8,300000);S.fn.launchAttack(g,A.id,me.id,.7,me.cap.x,me.cap.y);KL.mark('break');KL.untag('b');KL.tag('A',A.cx,A.cy-Math.sqrt(A.tiles)*.3,'🗡️ غدر فيني','#ff4d4d');}
        if(k===85){KL.readySilos(A);for(const i of window.__tgt){for(const s of g.structs)if(s.owner===A.id&&s.type==='silo')s.cd=0;S.fn.launchMissile(g,A.id,'nuke',i);}KL.mark('nukes');
          KL.untag();const T=window.__tgt.map(i=>({x:i%g.W,y:(i/g.W)|0}));
          const mx=T.reduce((a,p)=>a+p.x,0)/T.length,my=T.reduce((a,p)=>a+p.y,0)/T.length,sp=Math.max(...T.map(p=>Math.hypot(p.x-mx,p.y-my)));window.__tc={x:mx,y:my,r:sp};KL.spot(mx,my,sp+10);KL.tag('t',mx,my-sp-4,'☢️ نوويات على مدني','#ff4d4d');}
        const n=KL.fxNew('boom','s');for(let i=0;i<n;i++){window.__nb++;KL.mark('b'+window.__nb);}if(n)KL.untag('t');
        window.__ser[window.__F]=[0,me.tiles/g.M.land];
        if(k<85)KL.camF(c.x,c.y,2.6);else{const C=window.__tc;KL.camF(C.x,C.y,Math.max(1.4,Math.min(3,140/(C.r*2+30))));}
        if(k>85&&!g.missiles.length&&window.__nb>0){window.__lb=window.__lb||k;return k>window.__lb+60;}return false;}},
    {name:'collapse',max:330,tpf:4,start:()=>{const g=__sijal.G,me=KL.me();KL.untag();KL.tag('me',me.cx,me.cy,'أرضي 😰','#ffd23f');},
      frame:k=>{const S=__sijal,g=S.G,me=KL.me(),K=g.nations.length;me.troops=Math.min(me.troops,30000);
        if(k%12===0)for(const n of g.nations)if(KL.major(n)&&g.nb[me.id*K+n.id]>0&&!g.attacks.some(q=>q.a===n.id&&q.d===me.id)){n.troops=Math.max(n.troops,150000);S.fn.launchAttack(g,n.id,me.id,.5,me.cx|0,me.cy|0);if(k<120&&g.rng()<.4)KL.emo(n,[13,3,30][(k/12|0)%3],50);}
        window.__ser[window.__F]=[0,me.tiles/g.M.land];if(me.tiles/g.M.land<=.12&&!window.__low){window.__low=1;KL.mark('low');}
        if(me.alive){KL.spot(me.cx,me.cy,Math.sqrt(me.tiles)*.8+6);KL.tag('me',me.cx,me.cy-Math.sqrt(me.tiles)*.3,'أرضي 😰','#ffd23f');}
        KL.cam(g.W/2,g.H/2,.1);return window.__low&&k>(window.__lk=window.__lk||k)+30;}},
    {name:'end',max:75,tpf:1,start:()=>{const me=KL.me();if(me.alive)KL.emo(me,9,80);window.__fin=Math.round(me.tiles/__sijal.G.M.land*100);KL.untag();if(me.alive){KL.tag('me',me.cx,me.cy-3,'هذا اللي بقى لي 💔','#ffd23f');KL.spot(me.cx,me.cy,Math.sqrt(me.tiles)*.8+5);}},
      frame:k=>{const g=__sijal.G,me=KL.me();window.__ser[window.__F]=[0,me.tiles/g.M.land];if(me.alive)KL.camF(me.cx,me.cy,Math.max(1.5,KL.zFor(me.tiles*3)));return false;}}
  ],
  // ── online, 'one city left': a big realm nuked and swarmed down to its last city, which fires back at the one who started it ──
  oback:[
    {name:'top',max:80,tpf:0,start:()=>{const S=__sijal,g=S.G;S.UI.prof.name='أنا';const me=KL.spawn({x:.5,y:.4});KL.pnames(me);const K=g.nations.length;
        for(let s=0;s<9000;s++){S.run(1);if(s%8===0){me.troops=Math.max(me.troops,250000+me.tiles*12);if(!g.attacks.some(k=>k.a===me.id&&k.d===0))S.fn.launchAttack(g,me.id,0,.25,-1,-1);
            const L=g.nations.filter(n=>KL.major(n)&&g.nb[me.id*K+n.id]>0&&n.tiles<me.tiles*.2);for(const n of L.slice(0,3))if(!KL.atkOn(n.id))S.fn.launchAttack(g,me.id,n.id,.12,-1,-1);
            for(const n of g.nations)if(n&&n.minor&&n.alive&&g.nb[me.id*K+n.id]>0&&!KL.atkOn(n.id))S.fn.launchAttack(g,me.id,n.id,.08,-1,-1);}
          if(me.tiles/g.M.land>=.4)break;}
        for(const k of g.attacks)if(k.a===me.id)k.cancel=true;S.run(2);
        // the rival: the biggest player touching my border
        let o=null;for(const n of g.nations)if(KL.major(n)&&g.nb[me.id*K+n.id]>0&&(!o||n.tiles>o.tiles))o=n;window.__o=o.id;o.pname='Storm_66';o.ai.nextBuild=1e9;KL.noShield(o);KL.noShield(me);
        o.troops=Math.max(o.troops,me.troops*.5);window.__nc=KL.cities(me.id).length;window.__pk=Math.round(me.tiles/g.M.land*100);window.__ser=[];me.era=4;S.R.fx.length=0;g.ev.length=0;window.__home={x:me.cx,y:me.cy};
        KL.wide=()=>{const g=__sijal.G,H=window.__home;KL.cam(H.x,H.y,Math.max(innerWidth/g.W,innerHeight/g.H)*1.35);};KL.wide();window.__CT.snap=1;KL.spot(me.cx,me.cy,Math.sqrt(me.tiles)*.75);KL.tag('me',me.cx,me.cy-Math.sqrt(me.tiles)*.35,'👑 أنا','#ffd23f');},
      frame:k=>{const g=__sijal.G,me=KL.me();window.__ser[window.__F]=[KL.cities(me.id).length,me.tiles/g.M.land];KL.wide();return false;}},
    {name:'rival',max:95,tpf:1,start:()=>{const g=__sijal.G,o=g.nations[window.__o];KL.untag();const r=Math.sqrt(o.tiles);window.__oz=Math.max(1.4,Math.min(3.2,KL.zFor(o.tiles*2.5)));
        KL.spot(o.cx,o.cy,r*.7);KL.tag('o',o.cx,o.cy-r*.45,'😈 Storm_66','#ff6b6b');},
      frame:k=>{const g=__sijal.G,me=KL.me(),o=g.nations[window.__o];if(k===10)KL.emo(o,3,60);if(k===55)KL.emo(o,14,60);window.__ser[window.__F]=[KL.cities(me.id).length,me.tiles/g.M.land];KL.camF(o.cx,o.cy,window.__oz);return false;}},
    {name:'nukes',max:240,tpf:1,start:()=>{const g=__sijal.G,me=KL.me(),o=g.nations[window.__o];
        // four of my cities nearest to him (never the capital): those are the targets
        const cs=KL.cities(me.id).filter(c=>c!==me.cap&&!c.capital).sort((a,b)=>KL.d2(a,o.cap)-KL.d2(b,o.cap)),pick=[];for(const c of cs)if(pick.every(p=>KL.d2(p,c)>=14*14)&&pick.length<4)pick.push(c);window.__tgt=pick.map(c=>c.i);
        o.era=4;o.gold=1e9;for(let j=0;j<4;j++){const s=KL.placeNear(o,'silo',o.cap.x+(j-1.5)*3,o.cap.y+2,2.5)||KL.placeNear(o,'silo',o.cx+(j-1.5)*4,o.cy,2);if(s){s.build=0;s.cd=0;}}
        KL.fxNew('boom','s');window.__nb=0;const T=pick.map(c=>({x:c.x,y:c.y})),mx=T.reduce((a,p)=>a+p.x,0)/T.length,my=T.reduce((a,p)=>a+p.y,0)/T.length,sp=Math.max(...T.map(p=>Math.hypot(p.x-mx,p.y-my)));window.__tc={x:mx,y:my,r:sp};
        KL.untag();KL.tag('o',o.cx,o.cy-Math.sqrt(o.tiles)*.3,'😈 Storm_66','#ff6b6b');KL.spot(o.cap.x,o.cap.y,14);},
      frame:k=>{const S=__sijal,g=S.G,me=KL.me(),o=g.nations[window.__o],C=window.__tc;
        if(k===20){KL.readySilos(o);for(const i of window.__tgt){for(const s of g.structs)if(s.owner===o.id&&s.type==='silo')s.cd=0;S.fn.launchMissile(g,o.id,'nuke',i);}KL.mark('launch0');KL.emo(o,13,70);
          KL.untag();KL.spot(C.x,C.y,C.r+10);KL.tag('t',C.x,C.y-C.r-4,'☢️ نوويات على مدني','#ff4d4d');}
        const n=KL.fxNew('boom','s');for(let i=0;i<n;i++){window.__nb++;KL.mark('b'+window.__nb);}if(n)KL.untag('t');
        window.__ser[window.__F]=[KL.cities(me.id).length,me.tiles/g.M.land];
        if(k<22)KL.camF(o.cap.x,o.cap.y,2.6);else KL.camF(C.x,C.y,Math.max(1.4,Math.min(3,140/(C.r*2+30))));
        if(k>22&&!g.missiles.length&&window.__nb>0){window.__lb=window.__lb||k;return k>window.__lb+55;}return false;}},
    {name:'collapse',max:420,tpf:4,start:()=>{const g=__sijal.G,me=KL.me();KL.untag();KL.tag('me',me.cx,me.cy,'أرضي 😰','#ffd23f');},
      frame:k=>{const S=__sijal,g=S.G,me=KL.me(),K=g.nations.length,nc=KL.cities(me.id).length;me.troops=Math.min(me.troops,30000);
        if(nc>1&&k%12===0)for(const n of g.nations)if(KL.major(n)&&g.nb[me.id*K+n.id]>0&&!g.attacks.some(q=>q.a===n.id&&q.d===me.id)){n.troops=Math.max(n.troops,150000);S.fn.launchAttack(g,n.id,me.id,.5,me.cap.x,me.cap.y);if(k<150&&g.rng()<.4)KL.emo(n,[13,3,30][(k/12|0)%3],50);}
        // the last city stands: every attack on me stops once only one is left
        if(nc<=1){for(const q of g.attacks)if(q.d===me.id)q.cancel=true;if(!window.__one){window.__one=1;KL.mark('one');}}
        window.__ser[window.__F]=[nc,me.tiles/g.M.land];
        if(me.alive){KL.spot(me.cx,me.cy,Math.sqrt(me.tiles)*.8+6);KL.tag('me',me.cx,me.cy-Math.sqrt(me.tiles)*.3,'أرضي 😰','#ffd23f');}
        KL.wide();return window.__one&&k>(window.__ok1=window.__ok1||k)+8;}},
    {name:'last',max:150,tpf:1,start:()=>{const g=__sijal.G,me=KL.me();for(const q of g.attacks)if(q.d===me.id)q.cancel=true;const L=KL.cities(me.id)[0]||me.cap;window.__L=L.i;
        KL.untag();KL.tag('L',L.x,L.y-4,'آخر مدينة لي 💔','#ffd23f');KL.spot(L.x,L.y,9);me.gold=1e8;me.era=4;KL.emo(me,9,80);},
      frame:k=>{const S=__sijal,g=S.G,me=KL.me(),o=g.nations[window.__o],L={x:window.__L%g.W,y:(window.__L/g.W)|0};for(const q of g.attacks)if(q.d===me.id)q.cancel=true;
        if(k===60||k===78){const s=KL.placeNear(me,'silo',L.x+(k===60?-3:3),L.y+3,2);if(s){s.build=0;s.cd=0;}if(k===60){KL.mark('silos');KL.untag('L');KL.tag('L',L.x,L.y-5,'🚀 منصات صواريخ','#ffd23f');}}
        if(k===110){KL.readySilos(me);S.fn.launchMissile(g,me.id,'doom',o.cap.i);KL.mark('launch');KL.untag();KL.tag('o',o.cap.x,o.cap.y-6,'🎯 عاصمته','#ff4d4d');}
        window.__ser[window.__F]=[KL.cities(me.id).length,me.tiles/g.M.land];KL.camF(L.x,L.y,k<110?6:4.5);return false;}},
    {name:'strike',max:200,tpf:1,slow:k=>window.__bAt!=null&&k>=window.__bAt-3&&k<window.__bAt+45?.33:1,start:()=>{KL.fxNew('boom','n');window.__bAt=null;},
      frame:k=>{const g=__sijal.G,me=KL.me(),o=g.nations[window.__o];if(window.__bAt==null&&KL.fxNew('boom','n')){window.__bAt=k;KL.mark('hit');KL.untag();KL.emo(o,9,80);}
        KL.spot(o.cap.x,o.cap.y,window.__bAt!=null?26:12);window.__ser[window.__F]=[KL.cities(me.id).length,me.tiles/g.M.land];
        KL.camF(o.cap.x,o.cap.y,window.__bAt!=null?2.4:3.2);return window.__bAt!=null&&k>window.__bAt+60;}},
    {name:'retake',max:330,tpf:3,start:()=>{const S=__sijal,g=S.G,me=KL.me(),o=g.nations[window.__o];o.troops=Math.min(o.troops,20000);me.troops=Math.max(me.troops,400000);S.fn.launchAttack(g,me.id,o.id,.7,-1,-1);
        KL.untag();KL.spot(null);window.__wit=g.nations.filter(n=>KL.major(n)&&n.id!==o.id&&n.cap).sort((a,b)=>KL.d2(a.cap,o.cap)-KL.d2(b.cap,o.cap)).slice(0,4).map(n=>n.id);},
      frame:k=>{const S=__sijal,g=S.G,me=KL.me(),o=g.nations[window.__o],K=g.nations.length;if(k%6===0){me.troops=Math.max(me.troops,300000+me.tiles*10);o.troops=Math.min(o.troops,20000);}
        if(o.alive&&!KL.atkOn(o.id))S.fn.launchAttack(g,me.id,o.id,.6,-1,-1);
        if(k%9===0)for(const n of g.nations)if(n&&n.alive&&n.id!==me.id&&n.id!==o.id&&g.nb[me.id*K+n.id]>0&&!KL.atkOn(n.id)&&n.tiles<me.tiles*1.5)S.fn.launchAttack(g,me.id,n.id,.15,-1,-1);
        if([10,24,38,52].includes(k)){const n=g.nations[window.__wit[(k-10)/14]];if(n)KL.emo(n,10,60);}
        if(!o.alive&&!window.__kd){window.__kd=1;KL.mark('kill');}window.__ser[window.__F]=[KL.cities(me.id).length,me.tiles/g.M.land];
        if(me.alive)KL.tag('me',me.cx,me.cy-Math.sqrt(me.tiles)*.3,'👑 أنا','#ffd23f');if(o.alive)KL.tag('o',o.cx,o.cy-Math.sqrt(o.tiles)*.3,'💀 Storm_66','#ff6b6b');else KL.untag('o');
        KL.wide();return window.__kd&&me.tiles/g.M.land>=.25&&k>(window.__kk=window.__kk||k)+40;}},
    {name:'end',max:75,tpf:1,start:()=>{const g=__sijal.G,me=KL.me();KL.emo(me,5,80);window.__fin=Math.round(me.tiles/g.M.land*100);KL.untag();KL.tag('me',me.cx,me.cy-Math.sqrt(me.tiles)*.35,'👑 رجعت','#ffd23f');KL.spot(me.cx,me.cy,Math.sqrt(me.tiles)*.75);},
      frame:k=>{const g=__sijal.G,me=KL.me();window.__ser[window.__F]=[KL.cities(me.id).length,me.tiles/g.M.land];KL.wide();return false;}}
  ],
  // ── 'a map full of tribes': how many can I eat before the big realms do? A clock and a counter ──
  tribes:[
    {name:'map',max:80,tpf:0,start:()=>{const g=__sijal.G,me=KL.spawn({x:.5,y:.5});window.__nt=g.nations.filter(n=>n&&n.alive&&n.minor).length;KL.cam(g.W/2,g.H/2,.1);window.__CT.snap=1;window.__ser=[];window.__eat=0;window.__mine=new Set();},
      frame:k=>{const g=__sijal.G,me=KL.me();window.__ser[window.__F]=[0,0];if(k>40)KL.cam(me.cap.x,me.cap.y,3.2);else KL.cam(g.W/2,g.H/2,.1);return false;}},
    {name:'race',max:330,tpf:5,start:()=>{const g=__sijal.G;for(const n of g.nations)if(n&&!n.human&&!n.minor)n.ai.nextWar=1e9;KL.mark('go');},
      frame:k=>{const g=__sijal.G,me=KL.me(),K=g.nations.length;
        for(const id of [...window.__mine]){const n=g.nations[id];if(!n.alive){window.__mine.delete(id);window.__eat++;window.__lastEat=k;KL.mark('t'+window.__eat);}else if(!KL.atkOn(id))window.__mine.delete(id);}
        if(k>150&&k-(window.__lastEat||0)>40)return true;
        // always pressing two or three tribes at once, and the free land around
        let busy=window.__mine.size;const T=g.nations.filter(n=>n&&n.alive&&n.minor&&g.nb[me.id*K+n.id]>0&&!window.__mine.has(n.id)).sort((a,b)=>a.troops-b.troops);
        for(const n of T){if(busy>=3)break;if(me.troops>n.troops*1.6+3000){const r=__sijal.fn.launchAttack(g,me.id,n.id,Math.min(.5,(n.troops*1.8+2000)/me.troops),-1,-1);if(r&&typeof r==='object'){window.__mine.add(n.id);busy++;}}}
        me.troops=Math.max(me.troops,12000+me.tiles*6);if(k%3===0)KL.expand(.2);window.__ser[window.__F]=[g.tick/10,window.__eat];KL.cam(me.cx,me.cy,KL.zFor(me.tiles*1.5));return false;}},
    {name:'end',max:60,tpf:2,start:()=>{KL.mark('done');},frame:k=>{const g=__sijal.G,me=KL.me();window.__ser[window.__F]=[null,window.__eat];KL.cam(me.cx,me.cy,KL.zFor(me.tiles*2.6));return false;}}
  ]
};

(async()=>{
  fs.rmSync(OUT,{recursive:true,force:true});fs.mkdirSync(path.join(OUT,'f'),{recursive:true});
  const b=await chromium.launch();
  // ORIENT=h records a 1920x1080 version for the computer trailer
  const ctx=await b.newContext(process.env.ORIENT==='h'?{viewport:{width:640,height:360},deviceScaleFactor:3}:{viewport:{width:360,height:640},deviceScaleFactor:3,isMobile:true,hasTouch:true});
  const pg=await ctx.newPage();const errs=[];pg.on('pageerror',e=>errs.push(e.message));
  await pg.clock.install({time:new Date('2026-11-23T20:00:00')});await pg.clock.pauseAt(new Date('2026-11-23T20:00:01'));
  await pg.addInitScript(([seed,fac,process_UPG])=>{let a=seed;Math.random=()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
    window.__UPG=!!+(process_UPG);try{localStorage.setItem('sijal.v1',JSON.stringify({seen:'9.9',sound:false,music:false,games:9,gfx:2,fac,skin:{pat:'',bld:'gold'},passT:20}));}catch(e){}},[SEED,SETUP.fac,process.env.UPG||'0']);
  // the online clip needs a web address (the public games list only shows on the web); CLIP_URL points at a local server of dist/
  await pg.goto(process.env.CLIP_URL||'file://'+path.resolve(__dirname,'../../dist/sijal.html'));
  await pg.waitForTimeout(2500);await pg.clock.runFor(500);
  await pg.evaluate(lib);
  await pg.evaluate(()=>{KL.coastOf=n=>{const g=__sijal.G,W=g.W,r=[];for(let i=W;i<g.N-W;i++){if(g.owner[i]!==n.id)continue;const t=g.M.ter;if(t[i+1]<2||t[i-1]<2||t[i+W]<2||t[i-W]<2)r.push(i);}r.sort((a,b)=>((a%W-n.cap.x)**2+(((a/W)|0)-n.cap.y)**2)-((b%W-n.cap.x)**2+(((b/W)|0)-n.cap.y)**2));
      const out=[];for(const i of r){if(out.every(j=>(i%W-j%W)**2+(((i/W)|0)-((j/W)|0))**2>36))out.push(i);if(out.length>=6)break;}return out;};});
  await pg.evaluate(()=>{const st=document.createElement('style');st.textContent='#hud,#annc,#amode,#feed,#hint,#fpick,.anx,#threat,#mini,#lb,#menu,#help,#net,#end,#radial,body:not(.keepts) .ts{display:none!important}.ts .pressed{transform:scale(.9);filter:brightness(1.3)}body.keepts #hud{display:block!important;pointer-events:none}body.keepts #hud>*:not(#toasts){display:none!important}body.keepts #toasts{top:58%!important;bottom:auto!important;transform:translateX(-50%) scale(1.08)!important;transform-origin:50% 0;width:80vw!important;max-width:80vw!important}';document.head.appendChild(st);window.__CT={};window.__ZM=1;});
  await pg.evaluate(t=>{const S=__sijal;Object.assign(S.UI.prof,{size:t[1],botsN:t[2],diff:1,type:t[0]});S.act('go');},[SETUP.type,SETUP.size!=null?SETUP.size:1,SETUP.bots||10]);
  await pg.clock.runFor(400);await pg.evaluate(()=>{__sijal.R.q=2;});
  const marks={};let f=0;
  for(const sc of STORIES[STORY]){
    await pg.evaluate(([fn,nm])=>{window.__SC=nm;eval('('+fn+')')();__sijal.UI.paused=true;},[sc.start.toString(),sc.name]);marks[sc.name]=f;
    for(let k=0;k<sc.max;k++){
      const r=await pg.evaluate(([fn,k,tpf,F])=>{const S=__sijal;window.__F=F;S.UI.paused=true;if(tpf)S.run(tpf);const done=fn?eval('('+fn+')')(k):false;
        // camera: critically damped spring toward the target, zooming out a little while it travels far, never past the map edge
        const C=window.__CT,cam=S.cam,g=S.G;if(C.x!=null){if(C.snap||!window.__VC){window.__VC={x:C.x,y:C.y,lz:Math.log(C.z),vx:0,vy:0,vz:0};C.snap=0;}
          const V=window.__VC,w=2.6,dt=1/30,dist=Math.hypot(C.x-V.x,C.y-V.y),lz=Math.log(C.z)-Math.log(1+dist/50);
          V.vx+=(w*w*(C.x-V.x)-2*w*V.vx)*dt;V.vy+=(w*w*(C.y-V.y)-2*w*V.vy)*dt;V.vz+=(w*w*(lz-V.lz)-2*w*V.vz)*dt;V.x+=V.vx*dt;V.y+=V.vy*dt;V.lz+=V.vz*dt;
          const vw=innerWidth,vh=innerHeight,z=Math.max(Math.exp(V.lz),Math.max(vw/g.W,vh/g.H)*1.04),hx=vw/2/z,hy=vh/2/z,cl=(v,a,b)=>a>b?(a+b)/2:Math.max(a,Math.min(b,v));
          cam.tz=cam.z=z;cam.tx=cam.x=cl(V.x,hx,g.W-hx);cam.ty=cam.y=cl(V.y,hy,g.H-hy);}
        if(window.KL&&KL.ov)KL.ov();if(!window.__keepTs)for(const d of document.querySelectorAll('.ts'))d.remove();else for(const d of document.querySelectorAll('.ts:not(.prop)'))d.remove();document.body.classList.toggle('keepts',!!window.__keepTs);return !!done;},[sc.frame?sc.frame.toString():null,k,sc.tpf,f]);
      const slow=sc.slow?await pg.evaluate(([fn,k])=>eval('('+fn+')')(k),[sc.slow.toString(),k]):1;
      await pg.clock.runFor(1000/FPS*slow);
      await pg.screenshot({path:path.join(OUT,'f',String(f).padStart(5,'0')+'.jpg'),type:'jpeg',quality:92});f++;
      if(r)break;
    }
    process.stdout.write(sc.name+'@'+marks[sc.name]+' ');
  }
  marks.total=f;
  // extra moments the editor and the music need
  const extra=await pg.evaluate(()=>({dbg:window.__dbg,ser:window.__ser||null,left:window.__left||null,al:window.__al?window.__al.filter((v,i)=>i%20===0):null,nt:window.__nt,eat:window.__eat,M:window.__M||{},boomAt:window.__boomAt,fall:window.__fall,dead:window.__dead,landK:window.__landK,took:window.__took,pk:window.__pk,nc:window.__nc,fin:window.__fin,state:(()=>{const g=__sijal.G,me=g.nations[g.human];return{alive:me.alive,tiles:me.tiles};})()}));
  marks.extra=extra;
  fs.writeFileSync(path.join(OUT,'marks.json'),JSON.stringify(marks));
  console.log('\n'+STORY,JSON.stringify(marks),errs.length?'ERR '+errs.join('|'):'no errors');
  await b.close();
})();
