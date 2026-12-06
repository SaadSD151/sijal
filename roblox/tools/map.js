// Builds roblox/src/shared/MapData.lua from the Arab world land mask in src/realmaps.js (Natural Earth, public domain).
//   node roblox/tools/map.js
// The mask is shrunk by 2 (380x205) and stored as runs of sea/land in base 36, sea first.
const fs=require('fs'),path=require('path');
const src=fs.readFileSync(path.join(__dirname,'../../src/realmaps.js'),'utf8');
const REAL_MAPS=JSON.parse(src.match(/const REAL_MAPS=(\{.*?\});/)[1]),REAL_RLE=JSON.parse(src.match(/const REAL_RLE=(\{.*?\});/s)[1]);
const m=REAL_MAPS.arab,R=REAL_RLE.arab.split(','),a=new Uint8Array(m.W*m.H);let i=0,v=0;for(const s of R){const n=parseInt(s,36);if(v)a.fill(1,i,i+n);i+=n;v^=1;}
const S=2,W=Math.floor(m.W/S),H=Math.floor(m.H/S),b=new Uint8Array(W*H);
for(let y=0;y<H;y++)for(let x=0;x<W;x++){let c=0;for(let dy=0;dy<S;dy++)for(let dx=0;dx<S;dx++)c+=a[(y*S+dy)*m.W+x*S+dx];b[y*W+x]=c*2>=S*S?1:0;}
const runs=[];let cur=0,n=0;for(let k=0;k<b.length;k++){if(b[k]===cur)n++;else{runs.push(n.toString(36));cur=b[k];n=1;}}runs.push(n.toString(36));
const land=b.reduce((s,x)=>s+x,0);
fs.writeFileSync(path.join(__dirname,'../src/shared/MapData.lua'),`-- The Arab world, ${W}x${H} tiles (${land} land). Made by roblox/tools/map.js from Natural Earth (public domain).\n-- Runs of sea/land in base 36, sea first.\nreturn {name="arab",W=${W},H=${H},rle="${runs.join(',')}"}\n`);
console.log(W,H,land,runs.length);
