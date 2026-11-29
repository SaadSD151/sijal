// ── SIJAL · procedural world generation (pure data, no DOM) ──
// a generator, so the loading screen can show real progress between steps; genMap runs it straight through
function genMap(o){const it=genMapSteps(o);let r=it.next();while(!r.done)r=it.next();return r.value;}
// the real world's dry and wet belts, as [lat from, lat to, lon from, lon to] (deserts, and thick forests)
const REAL_CANALS={world:[[31.3,32.3,29.9,32.55],[9.4,-79.9,8.9,-79.5],[41.25,29.1,40.95,28.95],[40.45,26.7,40.0,26.2]]};
const WDRY=[[15,32,-17,35],[12,32,35,60],[24,38,55,72],[24,29,69,75],[37,46,52,66],[36,46,75,112],[-32,-19,115,142],[-28,-17,12,24],[-28,-16,-71,-68],[25,37,-117,-103],[-50,-40,-71,-65]],
  WWET=[[-15,5,-75,-45],[-8,5,10,30],[-8,22,95,150],[50,63,-130,-60],[52,64,20,140]];
function* genMapSteps(o){
  // real-world maps have one fixed size, whatever size was picked
  // (o.thumb: a small preview of a real map, keeping its shape)
  const RT=typeof REAL_MAPS!=='undefined'&&REAL_MAPS[o.type];let RM=null;
  if(RT&&o.thumb){const A=realMask(o.type),w=o.w,h=o.h;RM=new Uint8Array(w*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++)RM[y*w+x]=A[((y+.5)*RT.H/h|0)*RT.W+((x+.5)*RT.W/w|0)];}
  else if(RT){RM=realMask(o.type);o.w=RT.W;o.h=RT.H;}
  // waterways too narrow for one tile are cut through by hand, so ships can pass (lat, lon from → to)
  if(RM&&REAL_CANALS[o.type])for(const[la0,lo0,la1,lo1]of REAL_CANALS[o.type]){const tx=lo=>(lo-RT.lon[0])/(RT.lon[1]-RT.lon[0])*o.w,ty=la=>(RT.lat[1]-la)/(RT.lat[1]-RT.lat[0])*o.h;
    let x0=tx(lo0),y0=ty(la0),x1=tx(lo1),y1=ty(la1);const L=Math.hypot(x1-x0,y1-y0)||1,ex=(x1-x0)/L*2,ey=(y1-y0)/L*2;x0-=ex;y0-=ey;x1+=ex;y1+=ey;const n=Math.ceil(Math.max(Math.abs(x1-x0),Math.abs(y1-y0))*2)+1;
    for(let k=0;k<=n;k++){const x=Math.round(x0+(x1-x0)*k/n),y=Math.round(y0+(y1-y0)*k/n);for(const[dx,dy]of[[0,0],[1,0],[0,1]]){const X=x+dx,Y=y+dy;if(X>=0&&Y>=0&&X<o.w&&Y<o.h)RM[Y*o.w+X]=0;}}}
  // real heights where we have them (the world map): metres at a tile, smoothed from the coarse grid
  const RE=RT&&typeof realElev==='function'?realElev(o.type):null,mAt=(x,y)=>{const fx=Math.max(0,(x+.5)/o.w*RE.W-.5),fy=Math.max(0,(y+.5)/o.h*RE.H-.5),x0=Math.min(RE.W-1,fx|0),y0=Math.min(RE.H-1,fy|0),x1=Math.min(RE.W-1,x0+1),y1=Math.min(RE.H-1,y0+1),tx=fx-x0,ty=fy-y0,b=v=>v>=128?(v-128)*50:-(127-v)*50,a=RE.a,W0=RE.W;
    return(b(a[y0*W0+x0])*(1-tx)+b(a[y0*W0+x1])*tx)*(1-ty)+(b(a[y1*W0+x0])*(1-tx)+b(a[y1*W0+x1])*tx)*ty;};
  // real map: how far each land tile is from the sea, so the ground rises inland and rivers run down to the coast
  const RD=RM?new Uint8Array(RM.length).fill(255):null,SD=RM?new Uint8Array(RM.length).fill(255):null;if(RM){const W0=o.w,q0=new Int32Array(RM.length);let h0=0,t0=0;for(let i=0;i<RM.length;i++)if(!RM[i]){RD[i]=0;q0[t0++]=i;}
    while(h0<t0){const c=q0[h0++],d=RD[c]+1,x=c%W0;if(d>80)continue;for(const n of[x>0?c-1:-1,x<W0-1?c+1:-1,c-W0,c+W0])if(n>=0&&n<RM.length&&RD[n]>d){RD[n]=d;q0[t0++]=n;}}
    // and for the sea, how far it is from land: shallow water hugs the coasts
    h0=t0=0;for(let i=0;i<RM.length;i++)if(RM[i]){RD[i]=Math.min(RD[i],255);q0[t0++]=i;SD[i]=0;}
    while(h0<t0){const c=q0[h0++],d=SD[c]+1,x=c%W0;if(d>40)continue;for(const n of[x>0?c-1:-1,x<W0-1?c+1:-1,c-W0,c+W0])if(n>=0&&n<RM.length&&SD[n]>d){SD[n]=d;q0[t0++]=n;}}}
  const W=o.w,H=o.h,N=W*H,rng=mulberry32(o.seed),fbm=makeNoise(o.seed*7+13),fb2=makeNoise(o.seed*31+7);
  const elev=new Float32Array(N),ter=new Uint8Array(N),val=new Float32Array(N),moist=new Float32Array(N),T=o.type||'continents',asp=W/H;
  const F={continents:2.4,pangaea:2.2,islands:4,inner:2.7,twin:2.5,shores:3.4,crescent:2.6,straits:2.5,lakes:3.6,flat:2.2,highlands:3}[T]||2.5;
  // bigger maps hold more of the world (more continents and coasts), not the same world drawn finer
  const SC=RT||T==='sandbox'||o.thumb?1:Math.max(1,H/340);
  for(let y=0,i=0;y<H;y++)for(let x=0;x<W;x++,i++){
    const u=x/H*SC,v=y/H*SC,nx=x/W,ny=y/H,wx=fb2(u*1.7+5.2,v*1.7+1.3,3)*.4,wy=fb2(u*1.7+9.1,v*1.7+7.7,3)*.4;
    let e=T==='sandbox'?.3+fbm(u*9,v*9,2)*.015:fbm((u+wx)*F,(v+wy)*F,6);
    const cx=(nx-.5)*2,cy=(ny-.5)*2,rc=hyp(cx,cy)/1.2,ed=Math.min(Math.min(nx,1-nx)*asp,Math.min(ny,1-ny));
    if(T==='pangaea')e=e*.75+(.55-rc)*.8;else if(T==='inner')e=e*.7+(rc-.45)*.75;else if(T==='twin')e=e*.8-bump(nx-.5,.008)*.8;
    else if(T==='shores')e=e*.95+(.5-rc)*.35;else if(T==='crescent')e=e*.6+(.26-Math.abs(hyp(cx+.35,cy*.9)-.78))*1.3;
    else if(T==='straits')e=e*.8-bump(ny-.34,.0032)*.8-bump(ny-.67,.0032)*.8;else if(T==='lakes')e=e*.9+(.6-rc)*.3;
    // real map: land and sea come from the real coastline; the noise only shapes hills, mountains and shallow water
    if(RM&&RE){let m=mAt(x,y);const la=RT.lat[1]-(y+.5)/H*(RT.lat[1]-RT.lat[0]);if(RM[i]){if(Math.abs(la)>60)m=Math.min(m,400);elev[i]=.004+Math.max(0,m)/5000+(e+.6)*.012;}else elev[i]=m<0?Math.min(-.001,m/5000):-.02;
      moist[i]=fb2(u*3+40,v*3+17,4);if(x===W-1&&y%Math.max(1,(H/10)|0)===0)yield .62*y/H;continue;}
    if(RM){elev[i]=RM[i]?.004+(e+.6)*.3+Math.min(RD[i],80)*.006*(o.thumb?RT.W/W:1):-.02-Math.min(SD[i],40)*.012*(o.thumb?RT.W/W:1)-Math.abs(e)*.04;moist[i]=fb2(u*3+40,v*3+17,4);if(x===W-1&&y%Math.max(1,(H/10)|0)===0)yield .62*y/H;continue;}
    if(T==='highlands')e=Math.abs(e)*1.25+fbm(u*6+3,v*6+9,4)*.25;else if(T==='flat')e*=.3;else if(T==='sandbox'){elev[i]=e;moist[i]=.05;if(x===W-1&&y%Math.max(1,(H/10)|0)===0)yield .62*y/H;continue;}
    elev[i]=T==='flat'||T==='highlands'?e:e-(1-smooth(0,.09,ed))*1.5;moist[i]=fb2(u*3+40,v*3+17,4);
    if(x===W-1&&y%Math.max(1,(H/10)|0)===0)yield .62*y/H;
  }
  const ratio={continents:.54,pangaea:.6,islands:.42,inner:.53,twin:.53,shores:.53,crescent:.47,straits:.56,lakes:.75,flat:1,highlands:1,sandbox:1}[T]||.45;
  const srt=Float32Array.from(elev).sort();let L0=Math.min(N-1,Math.floor(N*(1-ratio))),sea=srt[L0]-(ratio>=1?1e-6:0);
  if(RM){let n=0;for(let i=0;i<N;i++)n+=RM[i];L0=Math.min(N-1,N-n);sea=0;}
  const LN=N-L0;
  // no-sea worlds: flat ground has no hills at all; highlands are half hills, a fifth peaks
  let HQ=T==='flat'||T==='sandbox'?[2,2]:RT?[.84,.94]:T==='highlands'?[.55,.88]:[.74,.9],hHill=srt[Math.min(N-1,L0+Math.floor(LN*HQ[0]))]-sea+(T==='flat'||T==='sandbox'?1e9:0),hMnt=srt[Math.min(N-1,L0+Math.floor(LN*HQ[1]))]-sea+(T==='flat'||T==='sandbox'?1e9:0),hmax=srt[N-1]-sea;
  // real heights: hills from about 800 m, mountains from about 2000 m
  if(RE){hHill=.16;hMnt=.4;}
  for(let i=0;i<N;i++)elev[i]-=sea;
  yield .64;
  // remove specks & ponds, mark open water
  const land=new Uint8Array(N),lab=new Uint8Array(N),q=new Int32Array(N),big=new Uint8Array(N);
  for(let i=0;i<N;i++)land[i]=elev[i]>=0?1:0;
  const sN=Math.max(1,(N/6)|0);
  for(let s=0;s<N;s++){if(s%sN===0&&s)yield .62+.08*s/N;if(lab[s])continue;const k=land[s];let qh=0,qt=0;q[qt++]=s;lab[s]=1;
    while(qh<qt){const c=q[qh++],x=c%W;
      if(x>0&&!lab[c-1]&&land[c-1]===k){lab[c-1]=1;q[qt++]=c-1;}if(x<W-1&&!lab[c+1]&&land[c+1]===k){lab[c+1]=1;q[qt++]=c+1;}
      if(c>=W&&!lab[c-W]&&land[c-W]===k){lab[c-W]=1;q[qt++]=c-W;}if(c<N-W&&!lab[c+W]&&land[c+W]===k){lab[c+W]=1;q[qt++]=c+W;}}
    if(k&&qt<10)for(let j=0;j<qt;j++){land[q[j]]=0;elev[q[j]]=-.012;big[q[j]]=1;}
    else if(!k&&qt<40)for(let j=0;j<qt;j++){land[q[j]]=1;elev[q[j]]=.004;}
    else if(!k)for(let j=0;j<qt;j++)big[q[j]]=1;}
  let landN=0;
  for(let y=0,i=0;y<H;y++)for(let x=0;x<W;x++,i++){
    if(x===0&&y%Math.max(1,(H/4)|0)===0&&y)yield .7+.04*y/H;
    const e=elev[i];if(!land[i]){ter[i]=e>-.05?1:0;continue;}landN++;
    const u=x/H*SC,v=y/H*SC,m=moist[i];let temp=(y/H)*.9+.05+fb2(u*2+80,v*2+33,3)*.35-(e/hmax)*.2;
    // real map: snow toward the poles, deserts in the dry belts, green near the equator
    if(RT){const al=Math.abs(RT.lat[1]-(y+.5)/H*(RT.lat[1]-RT.lat[0]))+fb2(u*2+80,v*2+33,3)*6;temp=al>(RE?63:58)?.2:al>14&&al<33?.75:.45;}
    if(RE){const la=RT.lat[1]-(y+.5)/H*(RT.lat[1]-RT.lat[0]),lo=RT.lon[0]+(x+.5)/W*(RT.lon[1]-RT.lon[0]),jl=fb2(u*4+80,v*4+33,4)*10,jo=fb2(u*4+11,v*4+71,4)*12,inB=b=>la+jl>=b[0]&&la+jl<=b[1]&&lo+jo>=b[2]&&lo+jo<=b[3];
      ter[i]=e>=hMnt?6:temp<.26?7:WDRY.some(inB)?4:e>=hHill?5:WWET.some(inB)||m>.12?3:2;continue;}
    ter[i]=T==='sandbox'?2:e>=hMnt?6:e>=hHill?5:temp<.26?7:(temp>.6&&(m<.03||RT&&m<.35))?4:m>.07?3:2;
  }
  yield .74;
  // distance from land tiles to water
  const cd=new Uint8Array(N).fill(255);let qh=0,qt=0;
  for(let i=0;i<N;i++)if(!land[i]){cd[i]=0;q[qt++]=i;}
  while(qh<qt){const c=q[qh++],d=cd[c]+1,x=c%W;if(d>250)continue;
    if(x>0&&cd[c-1]>d){cd[c-1]=d;q[qt++]=c-1;}if(x<W-1&&cd[c+1]>d){cd[c+1]=d;q[qt++]=c+1;}if(c>=W&&cd[c-W]>d){cd[c-W]=d;q[qt++]=c-W;}if(c<N-W&&cd[c+W]>d){cd[c+W]=d;q[qt++]=c+W;}}
  const wd=new Uint8Array(N).fill(255);qh=0;qt=0;
  for(let i=0;i<N;i++)if(land[i]){wd[i]=0;q[qt++]=i;}
  while(qh<qt){const c=q[qh++],d=wd[c]+1,x=c%W;if(d>6)continue;
    if(x>0&&wd[c-1]>d){wd[c-1]=d;q[qt++]=c-1;}if(x<W-1&&wd[c+1]>d){wd[c+1]=d;q[qt++]=c+1;}if(c>=W&&wd[c-W]>d){wd[c-W]=d;q[qt++]=c-W;}if(c<N-W&&wd[c+W]>d){wd[c+W]=d;q[qt++]=c+W;}}
  yield .8;
  const lid=new Int32Array(N);let nl=0;
  for(let s=0;s<N;s++){if(!land[s]||lid[s])continue;nl++;let qh=0,qt=0;q[qt++]=s;lid[s]=nl;
    while(qh<qt){const c=q[qh++],x=c%W;for(const n of[x>0?c-1:-1,x<W-1?c+1:-1,c>=W?c-W:-1,c<N-W?c+W:-1])if(n>=0&&land[n]&&!lid[n]){lid[n]=nl;q[qt++]=n;}}}
  yield .84;
  // rivers: steepest descent from the highlands to the sea
  const riv=new Uint8Array(N),rivers=[],want=T==='flat'||T==='sandbox'?0:RE?Math.min(140,Math.round(landN/4000)):T==='highlands'?Math.min(40,Math.round(landN/2500)+6):Math.round(landN/2000)+2,noSea=T==='flat'||T==='highlands'||T==='sandbox';
  for(let t=0;t<want*10&&rivers.length<want;t++){
    let i=-1;for(let k=0;k<50;k++){const j=(rng()*N)|0;if(land[j]&&elev[j]>hHill*.85&&!riv[j]){i=j;break;}}if(i<0)continue;
    const path=[i],seen=new Set([i]);let ok=false;
    for(let s=0;s<500;s++){let best=-1,be=1e9;const x=i%W,y=(i/W)|0;
      for(let d=0;d<8;d++){const X=x+DX8[d],Y=y+DY8[d];if(X<0||Y<0||X>=W||Y>=H)continue;const n=Y*W+X;if(seen.has(n))continue;const e=elev[n]+rng()*.004;if(e<be){be=e;best=n;}}
      if(best<0||be>elev[i]+.02){if(noSea&&path.length>=25)ok=true;break;}i=best;path.push(i);seen.add(i);const X=i%W,Y=(i/W)|0;if(!land[i]||riv[i]||(noSea&&(X<2||Y<2||X>=W-2||Y>=H-2))){ok=true;break;}}
    if(ok&&path.length>=10){rivers.push(path);for(const p of path)riv[p]=1;}
  }
  // banks: only the tiles right next to a river (checking riv===1 so new bank tiles don't spread the banks across the whole land)
  for(let i=0;i<N;i++)if(riv[i]===1&&land[i]){const x=i%W;for(const n of[i,x>0?i-1:i,x<W-1?i+1:i,i>=W?i-W:i,i<N-W?i+W:i]){if(!land[n])continue;if(ter[n]===4)ter[n]=2;if(riv[n]<2)riv[n]=riv[n]||2;}}
  for(let i=0;i<N;i++)if(land[i])val[i]=T_VAL[ter[i]]+(riv[i]?.3:0);
  // keep the economy where it was: land is worth 0.9 on average (flat and sandbox worlds keep their own values)
  if(T!=='flat'&&T!=='sandbox'&&landN){let sv=0;for(let i=0;i<N;i++)if(land[i])sv+=val[i];const k=.9*landN/sv;if(sv>0)for(let i=0;i<N;i++)if(land[i])val[i]*=k;}
  yield .92;
  // neutral cities
  const cities=[],used=new Set(),nc=T==='sandbox'?0:clamp(Math.round(landN/1700),5,Math.min(280,Math.round(60*Math.max(SC*SC,N/180000))));
  for(let t=0;t<nc*120&&cities.length<nc;t++){
    const x=4+(rng()*(W-8))|0,y=4+(rng()*(H-8))|0,i=y*W+x,tt=ter[i];if(tt<2||tt===6)continue;
    if(rng()>(cd[i]<=2?.5:0)+(riv[i]?.4:0)+T_VAL[tt]*.5+.12)continue;
    if(cities.some(c=>(c.x-x)**2+(c.y-y)**2<169))continue;
    let nm;do{nm=(rng()*288)|0;}while(used.has(nm));used.add(nm);
    cities.push({x,y,i,level:1+(rng()<.35?1:0),name:nm});
  }
  return{W,H,N,seed:o.seed,type:T,ter,elev,val,moist,coastD:cd,wd,lid,big,riv,rivers,land:landN,cities,used,hHill,hMnt,hmax};
}
