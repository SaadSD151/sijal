// Builds src/realmaps.js: land masks of real-world regions for the game's fixed-size "real world" maps.
// Data: Natural Earth (public domain) through the world-atlas package (ISC licence); rasterised in a headless browser.
//   node tools/realmaps.js <path to world-atlas package dir> <path to topojson-client dist js> [path to NOAA ETOPO5.DAT]
// With ETOPO5 (public domain, NOAA), the world map also gets real heights: mountains, and shallow water near coasts.
const {chromium}=require('playwright'),fs=require('fs'),path=require('path');
const WA=process.argv[2],TC=process.argv[3],ET=process.argv[4];
// each map: lon/lat box, grid size (about 300,000 tiles), and for the Arab map the countries kept
const ARAB=['012','048','174','262','818','368','400','414','422','434','478','504','512','275','634','682','706','729','760','788','784','887','732'];
const MAPS={
  world:{lon:[-169,191],lat:[-85,85],W:2000,H:944,elev:[500,236]},
  asia:{lon:[25,150],lat:[-12,62],W:690,H:450},
  africa:{lon:[-20,55],lat:[-36,38],W:560,H:552},
  europe:{lon:[-25,45],lat:[34,72],W:600,H:540},
  namerica:{lon:[-170,-50],lat:[7,75],W:640,H:480},
  samerica:{lon:[-85,-32],lat:[-56,13],W:470,H:650},
  arab:{lon:[-18,60],lat:[-3,38],W:760,H:410,only:ARAB}
};
(async()=>{
  const land=JSON.parse(fs.readFileSync(path.join(WA,'land-50m.json'),'utf8')),countries=JSON.parse(fs.readFileSync(path.join(WA,'countries-50m.json'),'utf8'));
  const b=await chromium.launch(),pg=await b.newPage();await pg.addScriptTag({content:fs.readFileSync(TC,'utf8')});
  const out={};
  for(const[k,m]of Object.entries(MAPS)){
    out[k]=await pg.evaluate(([land,countries,m])=>{
      const fc=m.only?{type:'FeatureCollection',features:topojson.feature(countries,countries.objects.countries).features.filter(f=>m.only.includes(String(f.id).padStart(3,'0'))||/Somaliland/.test((f.properties||{}).name||''))}:topojson.feature(land,land.objects.land);
      const c=document.createElement('canvas');c.width=m.W;c.height=m.H;const x=c.getContext('2d');x.fillStyle='#000';x.fillRect(0,0,m.W,m.H);x.fillStyle='#fff';
      const px=lon=>{let L=lon;if(L<m.lon[0])L+=360;return(L-m.lon[0])/(m.lon[1]-m.lon[0])*m.W;},py=lat=>(m.lat[1]-lat)/(m.lat[1]-m.lat[0])*m.H;
      const ring=r=>{let prev=null;x.moveTo(px(r[0][0]),py(r[0][1]));for(const[a,b2]of r){let X=px(a);if(prev!=null&&Math.abs(X-prev)>m.W/2)X+=X<prev?m.W*360/(m.lon[1]-m.lon[0]):-m.W*360/(m.lon[1]-m.lon[0]);x.lineTo(X,py(b2));prev=X;}x.closePath();};
      // draw each polygon twice (shifted by 360°) so maps that cross the date line keep everything
      for(const sh of[0,360,-360]){x.save();x.translate(sh/(m.lon[1]-m.lon[0])*m.W,0);
        for(const f of fc.features||[fc]){const g=f.geometry||f;const polys=g.type==='Polygon'?[g.coordinates]:g.type==='MultiPolygon'?g.coordinates:[];for(const P of polys){x.beginPath();for(const r of P)ring(r);x.fill('evenodd');}}x.restore();}
      const d=x.getImageData(0,0,m.W,m.H).data,runs=[];let cur=0,n=0;
      for(let i=0;i<m.W*m.H;i++){const v=d[i*4]>127?1:0;if(v===cur)n++;else{runs.push(n);cur=v;n=1;}}runs.push(n);
      return runs.map(v=>v.toString(36)).join(',');},[land,countries,m]);
    process.stdout.write(k+' '+out[k].length+'  ');
  }
  await b.close();
  // heights on a coarse grid, one byte each: 128+ = metres above sea / 50, below 128 = metres below sea / 50
  const elev={};if(ET){const buf=fs.readFileSync(ET),at=(la,lo)=>{let r=Math.round((90-la)*12),c=Math.round(((lo%360)+360)%360*12);r=Math.max(0,Math.min(2159,r));c=c%4320;return buf.readInt16BE((r*4320+c)*2);};
    for(const[k,m]of Object.entries(MAPS))if(m.elev){const[EW,EH]=m.elev,out=Buffer.alloc(EW*EH);
      for(let y=0;y<EH;y++)for(let x=0;x<EW;x++){let s=0,n=0;const la0=m.lat[1]-(y/EH)*(m.lat[1]-m.lat[0]),la1=m.lat[1]-((y+1)/EH)*(m.lat[1]-m.lat[0]),lo0=m.lon[0]+(x/EW)*(m.lon[1]-m.lon[0]),lo1=m.lon[0]+((x+1)/EW)*(m.lon[1]-m.lon[0]);
        for(let a=0;a<4;a++)for(let b=0;b<4;b++){s+=at(la0+(la1-la0)*(a+.5)/4,lo0+(lo1-lo0)*(b+.5)/4);n++;}const v=s/n;out[y*EW+x]=v>=0?Math.min(255,128+Math.round(v/50)):Math.max(0,127-Math.round(-v/50));}
      elev[k]={W:EW,H:EH,d:out.toString('base64')};}}
  const meta=Object.fromEntries(Object.entries(MAPS).map(([k,m])=>[k,{W:m.W,H:m.H,lat:m.lat,lon:m.lon}]));
  fs.writeFileSync(path.join(__dirname,'../src/realmaps.js'),`// ── SIJAL · real-world maps: land masks (runs of sea/land, base 36) built by tools/realmaps.js from Natural Earth (public domain) ──\nconst REAL_MAPS=${JSON.stringify(meta)};\nconst REAL_RLE=${JSON.stringify(out)};\n// real heights (NOAA ETOPO5, public domain), coarse grid, base64 bytes\nconst REAL_ELEV=${JSON.stringify(elev)};\nfunction realElev(k){const e=REAL_ELEV[k];if(!e)return null;const s=atob(e.d),a=new Uint8Array(s.length);for(let i=0;i<s.length;i++)a[i]=s.charCodeAt(i);return{W:e.W,H:e.H,a};}\n// sea/land grid for a real map\nfunction realMask(k){const m=REAL_MAPS[k],R=REAL_RLE[k].split(','),a=new Uint8Array(m.W*m.H);let i=0,v=0;for(const s of R){const n=parseInt(s,36);if(v)a.fill(1,i,i+n);i+=n;v^=1;}return a;}\n`);
  console.log('\nwrote src/realmaps.js',fs.statSync(path.join(__dirname,'../src/realmaps.js')).size);
})();
