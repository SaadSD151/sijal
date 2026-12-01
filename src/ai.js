// ── SIJAL · AI leaders: expansion, war, building, diplomacy ──
const SAY_EMO={war:11,betray:13,peace:22,ally:21,reject:7,arms:24};
function say(g,n,key,to){emit(g,'say',{a:n.id,key,to});const e=SAY_EMO[key];if(e&&(!n.pname||g.rng()<.1))setEmo(g,n.id,e,to);}
function commonEnemy(g,a,b){const now=g.tick;for(const e of g.nations)if(e&&e.alive&&e!==a&&e!==b&&now-a.lastHit[e.id]<600&&(now-b.lastHit[e.id]<600||now-b.lastAtk[e.id]<600))return true;return false;}
function aiAccepts(g,B,A){
  const P=PERS[B.pers];let allies=0;for(const n of g.nations)if(n&&n.alive&&B.ally[n.id])allies++;
  if(B.minor||allies>=2||g.hegemon===A.id||A.mon)return false;
  let s=B.att[A.id]+P.trust*30-15;if(g.tick-B.lastHit[A.id]<600)s-=40;if(A.troops>B.troops*1.3)s+=10;if(commonEnemy(g,B,A))s+=15;
  return s>20;
}
function aiThink(g,n){
  if(n.minor){
    // tribes are simple and greedy: everything above a 1000-man reserve goes on the attack, then they wait a moment to refill
    const K=g.nations.length,now=g.tick,rng=g.rng,ai=n.ai,boom=now<TRIBE_BOOM,spare=n.troops-1000;if(spare<300||now<(ai.nextHit||0))return;ai.nextHit=now+(boom?5:8)+((rng()*(boom?6:10))|0);
    const r=spare/n.troops;let cur=null;for(const k of g.attacks)if(k.a===n.id&&!k.naval){cur=k;break;}
    if(cur){launchAttack(g,n.id,cur.d,r,cur.tx,cur.ty,cur.focus);return;}
    if(g.nb[n.id*K]>0){launchAttack(g,n.id,0,r,-1,-1);return;}
    // no free land left next to them: now and then hit the weakest real realm next door (another tribe only rarely, never a player during the grace period)
    let best=null,bs=1e18;for(const m of g.nations){if(!m||!m.alive||m===n||g.nb[n.id*K+m.id]<1||n.ally[m.id]||now<n.truce[m.id])continue;
      if(m.human&&now<g.grace)continue;if(m.minor?rng()>.12:rng()>.35)continue;const s=m.troops/Math.max(1,m.tiles)+rng()*2;if(s<bs){bs=s;best=m;}}
    if(best)launchAttack(g,n.id,best.id,r,-1,-1);
    return;
  }
  const ai=n.ai,P=PERS[n.pers],now=g.tick,K=g.nations.length,id=n.id,rng=g.rng,U=FAC[n.fac].ult,ratio=n.troops/n.maxT;
  let myAtk=0,neut=null,inc=0,worst=0,wt=0;
  for(const k of g.attacks){if(k.a===id){myAtk++;if(!k.d&&!k.naval)neut=k;}else if(k.d===id){inc+=k.troops;if(k.troops>wt){wt=k.troops;worst=k.a;}}}
  if(n.era<4&&n.gold>=eraCost(n)*(n.cnt.city<2?1.6:1))eraUp(g,n);
  if(now>=ai.nextBuild){ai.nextBuild=now+25+rng()*30;aiBuild(g,n,worst);}
  // a tribe boxed in on every side by this realm is swallowed in one go, the way a player annexes it
  if((now+id)%30===0)for(const m of g.nations)if(m&&m.alive&&m.minor&&g.nb[id*K+m.id]>0&&canAnnex(g,id,m.id))annex(g,id,m.id);
  if(now>=ai.nextDip){ai.nextDip=now+50;aiDip(g,n);}
  if(inc>n.troops*.45){
    if(neut)neut.cancel=true;
    if(U==='wall'||U==='levy')useUlt(g,n);
    if(worst&&ratio>.15&&rng()<.5){const c=nearestCity(g,worst,n.cx,n.cy);launchAttack(g,id,worst,.5,c?c.x:-1,c?c.y:-1);}
    return;
  }
  const nbN=g.nb[id*K];
  // tribes are easy prey: raid a neighbouring one whenever the army allows
  if(myAtk<4&&ratio>.25&&now>=(ai.nextRaid||0)){ai.nextRaid=now+40+rng()*60;let tb=null,tv=0;
    for(const m of g.nations)if(m&&m.alive&&m.minor&&g.nb[id*K+m.id]>1){const v=n.troops/(m.troops+1)+rng();if(v>1.5&&v>tv){tv=v;tb=m;}}
    if(tb){const c=tb.cap;launchAttack(g,id,tb.id,.22,c?c.x:-1,c?c.y:-1);myAtk++;}}
  // keep the expansion front fed: start one, or top it up whenever it runs thin
  if(nbN>0&&(!neut||neut.troops<n.troops*.08)&&ratio>.2&&myAtk<MAX_ATK){
    const c=nearestCity(g,0,n.cx,n.cy),far=c?hyp(c.x-n.cx,c.y-n.cy):99;
    launchAttack(g,id,0,.3+.2*P.agg,far<50?c.x:-1,far<50?c.y:-1);
  }
  if(myAtk<3&&now>=ai.nextWar&&ratio>.25){
    // a full army may pick any war; a thinner one still pounces on a much weaker AI neighbour
    const full=ratio>(nbN>0?.4:.3);let best=null,bs=P.thr;const nd=n.troops/Math.max(n.tiles,1);
    for(const m of g.nations){
      if(!m||!m.alive||m.id===id||n.ally[m.id]||now<n.truce[m.id]||g.nb[id*K+m.id]<3||(m.human&&now<g.grace))continue;
      const prey=!m.human&&m.troops<n.troops*.4&&m.tiles<n.tiles*.6;if(!full&&!prey)continue;
      const md=m.troops/Math.max(m.tiles,1);
      const s=(prey?1.3:0)+clamp(nd/(md+1),0,2.5)*.6*(.5+P.agg)-n.att[m.id]/50+(now-m.lastHitAny<100?.35:0)+(g.hegemon===m.id?.9:0)
        +(ai.focus===m.id&&now<ai.focusUntil?1.5:0)+(m.human?g.diff.hate:0)+(m.mon?2:0)+(now<m.collapse?.6:0);
      if(s>bs){bs=s;best=m;}
    }
    if(best){
      const c=nearestCity(g,best.id,n.cx,n.cy);if(U==='blitz')useUlt(g,n);
      const r=launchAttack(g,id,best.id,full?.35+.3*P.agg:.45,c?c.x:-1,c?c.y:-1);
      ai.nextWar=now+110+rng()*220;ai.last=best.id;if(typeof r==='object'&&best.human&&now-(ai.saidWar||-999)>600){ai.saidWar=now;say(g,n,'war',best.id);}
    }else ai.nextWar=now+30;
  }
  // landings are rare: only once its own shore has no free land left, and at most every one to two and a half minutes
  if(now>=ai.nextNaval&&ratio>.5&&n.coast>3){ai.nextNaval=now+600+rng()*900;if(nbN===0&&rng()<.35)aiNaval(g,n);}
  if(n.era>=3&&n.cnt.silo&&now>=ai.nextMsl){ai.nextMsl=now+150+rng()*200;aiMissile(g,n);}
  if(ULT[U].tg)aiUlt(g,n);
}
function aiBuild(g,n,threat){
  const K=g.nations.length;let hostile=threat,type=null,enemySilo=false;
  if(!hostile){let w=-30;for(const m of g.nations)if(m&&m.alive&&m.id!==n.id&&!n.ally[m.id]&&g.nb[n.id*K+m.id]>2&&n.att[m.id]<w){w=n.att[m.id];hostile=m.id;}}
  for(const m of g.nations)if(m&&m.alive&&m.id!==n.id&&!n.ally[m.id]&&m.cnt.silo)enemySilo=true;
  // spare gold buys army upgrades now and then, cheapest first
  if(g.rng()<.1){let bk=null,bc=1e18;for(const k of["sol","tank","air","def","nav"])if(!canArmy(g,n,k)){const c=ARMY_UP[k].cost[n.up[k]|0];if(c<bc){bc=c;bk=k;}}if(bk&&n.gold>bc*4.5){armyUp(g,n,bk);return;}}
  // rebuild a bombed city first when there is gold to spare, the capital before the rest
  {const rs=g.structs.filter(s=>!s.dead&&s.owner===n.id&&s.type==='city'&&s.ruin>g.tick).sort((a,b)=>(b.capital?1:0)-(a.capital?1:0)||b.level-a.level);if(rs.length&&n.gold>repairCost(g,rs[0])*2.5&&!repairCity(g,n,rs[0]))return;}
  const wantCity=n.cnt.city<1+Math.floor(n.tiles/600),G=n.gold;
  if(wantCity&&G>=buildCost(g,n,'city'))type='city';
  else if(hostile&&n.cnt.fort<1+Math.floor(n.tiles/700)&&G>=buildCost(g,n,'fort')*(wantCity?2.5:1.2))type='fort';
  else if(n.era>=2&&n.coast>8&&n.cnt.port<Math.min(3,1+Math.floor(n.tiles/1500))&&G>=buildCost(g,n,'port')*1.5)type='port';
  else if(n.era>=2&&n.cnt.port&&n.cnt.coast<n.cnt.port&&G>=buildCost(g,n,'coast')*2)type='coast';
  else if(n.era>=2&&n.cnt.factory<Math.min(3,1+Math.floor(n.tiles/2500))&&G>=buildCost(g,n,'factory')*1.3)type='factory';
  else if(n.era>=3&&n.cnt.silo<(n.tiles>2500?2:1)&&G>=buildCost(g,n,'silo')*1.2)type='silo';
  else if(n.era>=3&&enemySilo&&n.cnt.shield<1+(n.mon?1:0)&&G>=buildCost(g,n,'shield')*1.4)type='shield';
  if(!type){
    // spare gold goes into upgrades, weakest buildings first
    if(G>2500&&g.rng()<.35){const own=g.structs.filter(s=>!s.dead&&s.owner===n.id&&!canUp(g,n,s));if(own.length){own.sort((a,b)=>a.level-b.level||a.i-b.i);upgrade(g,n,own[0]);}}
    return;}
  const i=aiSite(g,n,type,hostile);if(i>=0)build(g,n,type,i);
}
function aiSite(g,n,type,hostile){
  const W=g.W,H=g.H,rng=g.rng,own=g.owner,w=n.x1-n.x0+1,h=n.y1-n.y0+1;let best=-1,bs=-1e9;
  if(w<=0||h<=0||!n.cap)return -1;
  for(let t=0;t<80;t++){
    const x=n.x0+((rng()*w)|0),y=n.y0+((rng()*h)|0),i=y*W+x;if(own[i]!==n.id||canBuild(g,n,type,i))continue;
    let inner=0,enemy=0;
    for(let d=0;d<8;d++){const X=x+DX8[d]*4,Y=y+DY8[d]*4;if(X<0||Y<0||X>=W||Y>=H)continue;const o=own[Y*W+X];if(o===n.id)inner++;else if(o&&!n.ally[o]&&(!hostile||o===hostile))enemy++;}
    let cityD=1e9,sameD=1e9;
    for(const s of g.structs)if(!s.dead&&s.owner===n.id){const d=hyp(s.x-x,s.y-y);if(s.type==='city'&&d<cityD)cityD=d;if(s.type===type&&d<sameD)sameD=d;}
    let s=rng()*2;
    if(type==='city')s+=inner*1.5+g.M.val[i]*6+Math.min(24,cityD)*.5;
    else if(type==='fort'){if(!enemy||sameD<8)continue;s+=enemy*2+inner*.5-cityD*.25;}
    else if(type==='port')s+=inner-cityD*.2+Math.min(sameD,30)*.2;
    else s+=inner*2-(n.cap?hyp(n.cap.x-x,n.cap.y-y)*.25:0);
    if(s>bs){bs=s;best=i;}
  }
  return best;
}
function aiDip(g,n){
  const P=PERS[n.pers],now=g.tick,K=g.nations.length,id=n.id,rng=g.rng,ai=n.ai;let allies=0,foes=0;
  for(const m of g.nations){
    if(!m||!m.alive||m.id===id)continue;let a=n.att[m.id];
    if(n.ally[m.id]){allies++;a=Math.min(70,a+2);}
    // living side by side makes a realm wary, never hostile: hostility comes only from real attacks, and fades once they stop
    else if(g.nb[id*K+m.id]>2){foes++;if(a>-30)a=Math.max(-30,a-(1+3*P.agg));else if(now-n.lastHit[m.id]>900&&now-m.lastHit[id]>900)a+=.5;}
    else a+=a<0?1:-.3;
    if(g.hegemon===m.id&&a>-30)a=Math.max(-30,a-6);
    n.att[m.id]=clamp(a,-100,100);
  }
  for(const m of g.nations){
    if(!m||!m.alive||!n.ally[m.id])continue;const age=now-n.allyAt[m.id];let br=false;
    if(g.coalition===m.id||m.mon)br=true;
    else if(age>900&&foes===0&&g.nb[id*K]===0&&rng()<.15+.4*P.tre)br=true;
    else if(age>1200&&g.nb[id*K+m.id]>2&&m.troops<n.troops*.6&&rng()<.02+.06*P.tre)br=true;
    else if(!m.human&&age>2400&&rng()<.2)br=true;
    if(br){breakAlly(g,id,m.id);if(m.human)say(g,n,'betray',m.id);return;}
  }
  for(let k=1;k<K;k++)if(n.pg[k]>0)n.pg[k]=Math.max(0,n.pg[k]-.5);
  // losing a war against a much stronger realm: ask it for peace (players decide, AIs weigh it up)
  // only once the war has gone on for 12 s, and never two requests to a player within 12 s
  if(!n.minor){const W=ai.wt||(ai.wt={});for(const k in W)if(!atWar(g,id,+k))delete W[k];
  if(now-(ai.peaceAt||0)>600)for(const m of g.nations){
    if(!m||!m.alive||m.id===id||m.minor||!atWar(g,id,m.id))continue;
    if(W[m.id]==null)W[m.id]=now;if(now-W[m.id]<120||(m.human&&now<(g.peaceCd||0)))continue;
    if(m.troops>n.troops*1.8&&n.tiles<m.tiles&&rng()<.25+.2*(1-P.agg)){ai.peaceAt=now;if(m.human){g.peaceCd=now+120;proposePeace(g,id,m.id);say(g,n,'peace',m.id);}else if(peaceScore(g,m,n)>=20)makePeace(g,id,m.id);break;}
  }}
  if(allies<(P.trust>.6?2:1)&&rng()<.35&&now-ai.propAt>300){
    let best=null,bs=18;
    for(const m of g.nations){
      if(!m||!m.alive||m.id===id||n.ally[m.id]||g.hegemon===m.id||m.mon||now-n.lastHit[m.id]<600)continue;
      if(m.minor)continue;
      if(m.human&&(now<(g.propCd||0)||!(g.nb[id*K+m.id]>0||(n.cap&&m.cap&&hyp(n.cap.x-m.cap.x,n.cap.y-m.cap.y)<45))))continue;
      const s=n.att[m.id]+P.trust*20+(commonEnemy(g,n,m)?20:0);if(s>bs){bs=s;best=m;}
    }
    if(best){ai.propAt=best.human?now+1500:now;if(best.human)g.propCd=now+900;propose(g,id,best.id);}
  }
}
function aiNaval(g,n){
  const M=g.M,W=g.W,rng=g.rng,K=g.nations.length,nd=n.troops/Math.max(n.tiles,1),foc=g.tick<n.ai.focusUntil?n.ai.focus:0;let best=-1,bd=1e9;
  // only shores within reach of its own land: nobody sails across the whole world to start a war
  const R=Math.max(60,Math.min(W,g.H)*.18);
  for(let t=0;t<140;t++){
    const x=Math.round(n.cx+(rng()*2-1)*R),y=Math.round(n.cy+(rng()*2-1)*R);if(x<0||y<0||x>=W||y>=g.H)continue;
    const i=y*W+x;if(M.coastD[i]!==1||!portOk(g,i))continue;const o=g.owner[i];if(o===n.id)continue;
    if(o){const m=g.nations[o];if(n.ally[o]||g.tick<n.truce[o])continue;
      // a player it is not at war with is left alone most of the time
      if(m.human&&(g.tick<g.grace||(!atWar(g,n.id,o)&&rng()>.25)))continue;
      if(o!==foc){if(g.nb[n.id*K+o]>0)continue;if(m.troops/Math.max(m.tiles,1)>nd*.7&&g.hegemon!==o&&!m.mon)continue;}}
    else if(g.nb[n.id*K]>0&&rng()<.7)continue;
    const d=hyp(i%W-n.cx,((i/W)|0)-n.cy)*(o&&o!==foc?1.5:1);if(d>R*1.5)continue;if(d<bd){bd=d;best=i;}
  }
  if(best>=0)launchBoat(g,n.id,best,.3+rng()*.2);
}
function aiMissile(g,n){
  const now=g.tick;let tgt=null,ts=0;
  for(const m of g.nations){if(!m||!m.alive||m.id===n.id||n.ally[m.id]||now<n.truce[m.id])continue;
    let s=0;if(now-n.lastHit[m.id]<600||now-n.lastAtk[m.id]<600)s=1;if(g.hegemon===m.id)s+=1;if(m.mon)s+=3;if(s>ts){ts=s;tgt=m;}}
  if(!tgt)return;const doom=n.era>=4&&n.gold>=mslCost(n,'doom')*1.3,nuke=n.era>=4&&n.gold>=mslCost(n,'nuke')*1.15;if(!nuke&&n.gold<mslCost(n,'rocket')*1.8)return;
  // like a player: one of the few juiciest buildings, picked at random, and aimed a little off the exact spot
  const W8={mon:10,silo:6,shield:5,city:2,fort:3,port:2},C=[];
  for(const s of g.structs)if(!s.dead&&s.owner===tgt.id)C.push([W8[s.type]+(s.type==='city'?s.level:0)+g.rng()*3,s]);
  if(!C.length)return;C.sort((a,b)=>b[0]-a[0]||a[1].i-b[1].i);const best=C[Math.min(C.length-1,(g.rng()*Math.min(4,C.length))|0)][1];
  const type=doom?'doom':nuke?'nuke':'rocket',R=Math.max(1,Math.round(MSL[type].r*.45)),W=g.W;let ti=best.i;
  for(let k=0;k<8;k++){const x=best.x+Math.round((g.rng()*2-1)*R),y=best.y+Math.round((g.rng()*2-1)*R);if(x<0||y<0||x>=W||y>=g.H)continue;const j=y*W+x;if(g.M.ter[j]>1&&g.owner[j]===tgt.id){ti=j;break;}}
  launchMissile(g,n.id,type,ti);
}
function aiUlt(g,n){
  const U=FAC[n.fac].ult,now=g.tick,e=n.ai.last,m=e&&g.nations[e];
  if(now<n.ultAt||n.gold<ULT[U].cost*1.5||!m||!m.alive||n.ally[e]||now<n.truce[e]||now-n.lastAtk[e]>300)return;
  if(U==='bribe'){const k=g.attacks.find(k=>k.a===n.id&&k.d===e);if(k)useUlt(g,n,k.oy*g.W+k.ox);return;}
  let best=null;for(const s of g.structs)if(!s.dead&&s.owner===e&&(U==='beam'||g.M.coastD[s.i]<=4)&&(!best||s.level>best.level))best=s;
  if(best)useUlt(g,n,best.i);
}
