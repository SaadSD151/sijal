// builds single-file versions of the game into dist/
const fs=require('fs'),path=require('path'),p=f=>fs.readFileSync(path.join(__dirname,'src',f),'utf8');
// older browsers: expand the inset shorthand, and add right/left fallbacks for inset-inline-* (RTL is the default language)
const compatCss=css=>{
  css=css.replace(/(^|[;{\s])inset:([^;}]+)/g,(m,pre,v)=>{const p=v.trim().split(/\s+/),[t,r,b,l]=p.length===1?[p[0],p[0],p[0],p[0]]:p.length===2?[p[0],p[1],p[0],p[1]]:p.length===3?[p[0],p[1],p[2],p[1]]:p;return `${pre}top:${t};right:${r};bottom:${b};left:${l}`;});
  const fb=[];css.replace(/([^{}]+)\{([^{}]*inset-inline-(?:start|end)[^{}]*)\}/g,(m,sel,body)=>{const d=[];body.replace(/inset-inline-(start|end):([^;}]+)/g,(x,k,v)=>{d.push(`${k==='start'?'right':'left'}:${v.trim()}`);});if(d.length)fb.push(`${sel.trim()}{${d.join(';')}}`);});
  return css+(fb.length?`\n@supports not (inset-inline-start:0){${fb.join('\n')}}\n`:'');
};
const src=['core','realmaps','map','game','ai','render','i18n','filter','avatar','net','ui'].map(f=>p(f+'.js')).join('\n'),js=`const BUILD_ID='${require('crypto').createHash('sha1').update(src).digest('hex').slice(0,10)}';\n`+src,css=compatCss(p('style.css')),body=p('body.html');
const TITLE='<title>سِجال حرب المدن</title>';
const FONTS='<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Aref+Ruqaa:wght@400;700&family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&display=swap">';
const script=m=>`<script>\n${m?`window.SIJAL_MODE='${m}';`:''}(function(){"use strict";\n${js}\n})();\n</script>`;
const out=(f,s)=>{fs.writeFileSync(path.join(__dirname,'dist',f),s);console.log(f,(s.length/1024).toFixed(0)+' KB');};
// page fragment for the hosted version (the host adds the document skeleton)
out('sijal-artifact.html',`${TITLE}\n<meta name="claude:viewport-fit-sides" content="cover">\n${FONTS}\n<style>\n${css}</style>\n${body}${script()}\n`);
// standalone files: auto-detect, forced mobile, forced PC
const full=m=>`<!DOCTYPE html>\n<html lang="ar" dir="rtl">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">\n<meta name="theme-color" content="#092440">\n<meta name="mobile-web-app-capable" content="yes">\n<meta name="apple-mobile-web-app-capable" content="yes">\n${TITLE}\n${FONTS}\n<style>:root{padding:env(safe-area-inset-top,0px) 0 env(safe-area-inset-bottom,0px)}[hidden]{display:none!important}</style>\n<style>\n${css}</style>\n</head>\n<body>\n${body}${script(m)}\n</body>\n</html>\n`;
out('sijal.html',full());try{fs.mkdirSync(path.join(__dirname,'dist','site'));}catch(e){}const SITE='https://sijalwar.com/',DESC='وسّع أرضك، احتلّ المدن، وتحالف أو اغدر. لعبة حرب استراتيجية سعودية مجانية من المتصفح بدون تحميل، والعب أونلاين مع أخوياك.';
const META=`<meta name="description" content="${DESC}">\n<link rel="icon" type="image/png" href="icon.png">\n<link rel="apple-touch-icon" href="icon.png">\n<link rel="manifest" href="manifest.json">\n<meta property="og:type" content="website">\n<meta property="og:site_name" content="سِجال">\n<meta property="og:title" content="سِجال ⚔️ حرب المدن | العب مجاناً">\n<meta property="og:locale" content="ar_SA">\n<meta name="twitter:title" content="سِجال ⚔️ حرب المدن | العب مجاناً">\n<meta name="twitter:description" content="${DESC}">\n<meta property="og:description" content="${DESC}">\n<meta property="og:url" content="${SITE}">\n<meta property="og:image" content="${SITE}preview.jpg">\n<meta property="og:image:secure_url" content="${SITE}preview.jpg">\n<meta property="og:image:type" content="image/jpeg">\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n<meta property="og:image:alt" content="سِجال حرب المدن: خريطة معركة وشعار اللعبة">\n<meta name="twitter:card" content="summary_large_image">\n<meta name="twitter:image" content="${SITE}preview.jpg">\n<meta name="theme-color"`;
// the website serves its own copy of the fonts (also kept offline by the service worker)
// search engines: one address for the game (the old GitHub copy points here too), a plain-text title people search for, and structured data
const SEO=`<link rel="canonical" href="${SITE}">\n<meta name="robots" content="index,follow,max-image-preview:large">\n<meta name="keywords" content="سجال, سِجال, لعبة سجال, حرب المدن, لعبة حرب, لعبة استراتيجية, لعبة سعودية, العاب متصفح, لعبة اونلاين مجانية, Sijal, sijalwar">\n<script type="application/ld+json">${JSON.stringify({'@context':'https://schema.org','@type':'VideoGame',name:'سِجال حرب المدن',alternateName:['سجال','سجال حرب المدن','Sijal','Sijal War'],url:SITE,image:SITE+'preview.jpg',description:DESC,inLanguage:'ar',genre:['Strategy','لعبة استراتيجية'],gamePlatform:['Web browser','Android','iOS','PC'],applicationCategory:'Game',operatingSystem:'Any',offers:{'@type':'Offer',price:'0',priceCurrency:'SAR'},author:{'@type':'Organization',name:'سِجال',url:SITE},sameAs:['https://www.tiktok.com/@sijal_2','https://www.instagram.com/sijal_202']})}</script>\n`;
const NOSCRIPT=`<noscript><h1>سجال: حرب المدن</h1><p>${DESC}</p><p>لعبة حرب استراتيجية مجانية تلعبها من المتصفح على الجوال والكمبيوتر: وسّع أرضك، خذ المدن، ابنِ الجيش والصواريخ، وتحالف أو اغدر. شغّل الجافاسكربت عشان تلعب.</p></noscript>`;
out('site/index.html',full().replace(FONTS,'<link rel="stylesheet" href="fonts/fonts.css">').replace('<meta name="theme-color"',META.replace(/<meta name="theme-color"$/,'')+SEO+'<meta name="theme-color"').replace(TITLE,'<title>سجال - حرب المدن | لعبة حرب استراتيجية مجانية من المتصفح</title>').replace('<body>\n','<body>\n'+NOSCRIPT+'\n'));
// security headers on every file: no framing (clickjacking), no type guessing, HTTPS only
fs.writeFileSync(path.join(__dirname,'dist','site','_headers'),"/*\n  Strict-Transport-Security: max-age=31536000; includeSubDomains\n  X-Content-Type-Options: nosniff\n  X-Frame-Options: DENY\n  Content-Security-Policy: frame-ancestors 'none'; base-uri 'self'; object-src 'none'\n  Referrer-Policy: strict-origin-when-cross-origin\n  Permissions-Policy: camera=(), geolocation=(), payment=(self \"https://www.paypal.com\"), usb=()\n  Cross-Origin-Opener-Policy: same-origin-allow-popups\n");
fs.writeFileSync(path.join(__dirname,'dist','site','robots.txt'),`User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${SITE}sitemap.xml\n`);
fs.writeFileSync(path.join(__dirname,'dist','site','sitemap.xml'),`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${SITE}</loc><lastmod>${new Date().toISOString().slice(0,10)}</lastmod><changefreq>daily</changefreq><priority>1.0</priority></url>\n  <url><loc>${SITE}lab/</loc></url>\n</urlset>\n`);
// Sijal Lab page (sijalwar.com/lab/): plain files, separate from the game
fs.cpSync(path.join(__dirname,'src','lab'),path.join(__dirname,'dist','site','lab'),{recursive:true});
{const MD=path.join(__dirname,'src','assets','music'),MO=path.join(__dirname,'dist','site','music');try{fs.mkdirSync(MO);}catch(e){}for(const f of fs.readdirSync(MD))fs.copyFileSync(path.join(MD,f),path.join(MO,f));}
{const HD=path.join(__dirname,'src','assets','howto'),HO=path.join(__dirname,'dist','site','howto');try{fs.mkdirSync(HO);}catch(e){}for(const f of fs.readdirSync(HD))fs.copyFileSync(path.join(HD,f),path.join(HO,f));}
const FD=path.join(__dirname,'src','assets','fonts'),FO=path.join(__dirname,'dist','site','fonts'),FF=fs.readdirSync(FD);try{fs.mkdirSync(FO);}catch(e){}for(const f of FF)fs.copyFileSync(path.join(FD,f),path.join(FO,f));
fs.writeFileSync(path.join(__dirname,'dist','site','version.json'),JSON.stringify({build:js.match(/BUILD_ID='([0-9a-f]+)'/)[1]}));
fs.copyFileSync(path.join(__dirname,'vendor','peerjs-1.5.4-compat.js'),path.join(__dirname,'dist','site','peer.js'));
for(const f of['icon.png','preview.png','preview.jpg'])fs.copyFileSync(path.join(__dirname,'src','assets',f),path.join(__dirname,'dist','site',f));
// offline play: a service worker keeps the game and its fonts on the device; the page always tries the network first, so updates still arrive
{const bid=js.match(/BUILD_ID='([0-9a-f]+)'/)[1];
fs.writeFileSync(path.join(__dirname,'dist','site','sw.js'),`// built by build.js
const C='sijal-${bid}',CORE=['./','index.html','icon.png','peer.js','manifest.json',${JSON.stringify(FF.map(f=>'fonts/'+f)).slice(1,-1)}];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting()));});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(K=>Promise.all(K.filter(k=>k!==C&&k.startsWith('sijal-')).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',e=>{const r=e.request,u=new URL(r.url);if(r.method!=='GET')return;
  // fonts: from the device first, refreshed in the background
  if(/fonts\\.(googleapis|gstatic)\\.com$/.test(u.hostname)){e.respondWith(caches.open('sijalfonts').then(c=>c.match(r).then(hit=>{const net=fetch(r).then(res=>{if(res.ok||res.type==='opaque')c.put(r,res.clone());return res;}).catch(()=>hit);return hit||net;})));return;}
  if(u.origin!==location.origin||/version\\.json/.test(u.pathname))return;
  // the game itself: network first (with a short wait), the saved copy when offline
  e.respondWith(new Promise(res=>{let done=false;const fall=()=>caches.match(r,{ignoreSearch:true}).then(h=>h||caches.match('index.html')).then(h=>{if(!done&&h){done=true;res(h);}});
    const tm=setTimeout(fall,4000);fetch(r).then(n=>{clearTimeout(tm);if(n.ok){const cp=n.clone();caches.open(C).then(c=>c.put(r,cp));}if(!done){done=true;res(n);}}).catch(()=>{clearTimeout(tm);fall().then(()=>{if(!done){done=true;res(Response.error());}});});}));
});
`);
fs.writeFileSync(path.join(__dirname,'dist','site','manifest.json'),JSON.stringify({name:'سِجال حرب المدن',short_name:'سِجال',lang:'ar',dir:'rtl',start_url:'./',scope:'./',display:'standalone',orientation:'any',background_color:'#06101c',theme_color:'#0b1726',icons:[{src:'icon.png',sizes:'512x512',type:'image/png',purpose:'any'}]}));}// CrazyGames copy: its own folder with relative paths, their SDK, English title, no service worker or install manifest; zipped for upload
{const CGD=path.join(__dirname,'dist','crazygames');fs.rmSync(CGD,{recursive:true,force:true});fs.mkdirSync(CGD,{recursive:true});
  const cp=(from,to)=>{fs.mkdirSync(path.dirname(to),{recursive:true});fs.copyFileSync(from,to);};
  cp(path.join(__dirname,'src','assets','icon.png'),path.join(CGD,'icon.png'));
  // everything inside the page: music and how-to pictures as data, fonts inlined into the stylesheet
  const b64=f=>fs.readFileSync(f).toString('base64'),AS={};
  for(const f of fs.readdirSync(path.join(__dirname,'src','assets','music')))AS['music/'+f]='data:audio/mpeg;base64,'+b64(path.join(__dirname,'src','assets','music',f));
  for(const f of fs.readdirSync(path.join(__dirname,'src','assets','howto')))AS['howto/'+f]='data:image/jpeg;base64,'+b64(path.join(__dirname,'src','assets','howto',f));
  const fcss=fs.readFileSync(path.join(FD,'fonts.css'),'utf8').replace(/url\(['"]?([^'")]+\.woff2)['"]?\)/g,(m,f)=>"url(data:font/woff2;base64,"+b64(path.join(FD,f))+")");
  const html0=full().replace(FONTS,'<style>'+fcss+'</style>').replace(TITLE,'<title>Sijal: War of Cities</title>').replace('<script>\n','<script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>\n<script>\nwindow.SIJAL_HOST=\'cg\';window.SIJAL_ASSETS='+JSON.stringify(AS)+';\n');const html=html0;
  fs.writeFileSync(path.join(CGD,'index.html'),html);
  try{require('child_process').execSync('cd "'+CGD+'" && rm -f ../sijal-crazygames.zip && zip -qr ../sijal-crazygames.zip .');console.log('crazygames/ + sijal-crazygames.zip');}catch(e){console.log('crazygames/ (zip tool missing)');}}
out('sijal-mobile.html',full('mobile'));out('sijal-pc.html',full('pc'));
