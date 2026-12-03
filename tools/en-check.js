// Opens the English copy of the game, visits every screen and a battle, and lists any Arabic text a player could see.
//   node tools/en-check.js <url of a local server of dist/crazygames or dist/site>
const {chromium}=require('playwright');const URL0=process.argv[2]||'http://localhost:8771/';
// with --cg: also list any mention of what the CrazyGames copy removed (accounts, purchases, contact form, links to the website)
const BAN=process.argv.includes('--cg')?/contact us|paypal|password|sign in(?! with crazygames)|log in|sijalwar|purchase|support the|season pass|\bgems?\b|\bstore\b|\binstall/i:null,banned=new Map();
const AR=/[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]+/;
(async()=>{const b=await chromium.launch(),c=await b.newContext({locale:'en-US',viewport:{width:1280,height:720}}),p=await c.newPage(),errs=[];p.on('pageerror',e=>errs.push(e.message));
  await c.addInitScript(()=>{const AR=/[\u0600-\u06FF]|sijalwar/i,P=CanvasRenderingContext2D.prototype;window.__cvAr=new Set();for(const f of['fillText','strokeText']){const o=P[f];P[f]=function(t,...a){if(window.__cvOn&&AR.test(String(t)))window.__cvAr.add(String(t).slice(0,80));return o.call(this,t,...a);};}});
  await p.goto(URL0);await p.evaluate(()=>localStorage.setItem('sijal.v1',JSON.stringify({lang:'en',seen:'0',tutDone:1})));await p.reload();await p.waitForTimeout(2500);await p.evaluate(()=>{window.__cvOn=1;window.__cvAr.clear();});
  const found=new Map();
  const scan=async where=>{const r=await p.evaluate(src=>{const AR=new RegExp(src),out=[];
      const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);let n;while(n=w.nextNode()){const el=n.parentElement;if(!el||el.closest('script,style'))continue;const cs=getComputedStyle(el),svg=el instanceof SVGElement;if(cs.display==='none'||cs.visibility==='hidden'||(svg?!el.getBoundingClientRect().width:!el.offsetParent&&cs.position!=='fixed'))continue;const t=n.textContent.trim();if(AR.test(t))out.push(t.slice(0,80));}
      for(const el of document.querySelectorAll('[aria-label],[title],[placeholder]'))for(const a of['aria-label','title','placeholder']){const v=el.getAttribute(a);if(v&&AR.test(v)&&el.offsetParent)out.push('['+a+'] '+v.slice(0,80));}
      return out;},AR.source);
    const cv=await p.evaluate(()=>{const a=[...window.__cvAr];window.__cvAr.clear();return a;});for(const t of cv){if(AR.test(t))r.push('[drawn] '+t);if(BAN&&BAN.test(t)&&!banned.has('[drawn] '+t))banned.set('[drawn] '+t,where);}
    for(const t of r)if(t!=='العربية'){if(!found.has(t))found.set(t,where);}
    if(BAN){const txt=await p.evaluate(()=>document.body.innerText);for(const line of txt.split('\n'))if(BAN.test(line)&&!banned.has(line.trim()))banned.set(line.trim().slice(0,110),where);}};
  const go=async(a,where,wait=600)=>{await p.evaluate(a=>{try{__sijal.act(a);}catch(e){}},a);await p.waitForTimeout(wait);await scan(where||a);};
  await scan('menu');
  for(const a of['news','online','daily','custom','quick','rush','tw','lbS:rk','more','moreX','setTab:gfx','setTab:game','setTab:acc','setTab:snd','settings','how','board','legal:terms','legal:privacy','hist','ranks','account','accTab:prog','accTab:look','accTab:cg','accTab:login','myCard','install','insTab:ios','insTab:and','menu','toMenu'])await go(a);
  // a battle: spawn, play a little, open menus and a realm card, pause, then finish it
  await p.evaluate(()=>__sijal.act('goQ'));await p.waitForFunction(()=>__sijal.G&&!__sijal.G.o.demo&&__sijal.UI.phase==='spawn',null,{timeout:90000});await scan('spawn');
  await p.evaluate(()=>{const S=__sijal,g=S.G;let sp=-1;for(let i=g.W*30;i<g.N&&sp<0;i+=13)if(S.canSpawn(i)&&g.M.ter[i]===2)sp=i;S.tap(sp,0,0);});await p.waitForTimeout(4000);await scan('battle');
  await p.evaluate(()=>{const S=__sijal,g=S.G;S.run(1500);});await p.waitForTimeout(1500);await scan('battle later');
  for(const a of['army','era','pause','resume'])await go(a,'battle: '+a);
  await p.evaluate(()=>{const S=__sijal,g=S.G,o=g.nations.find(n=>n&&n.alive&&!n.minor&&!n.human);if(o&&S.UI)try{S.act('card:'+o.id);}catch(e){}});await p.waitForTimeout(500);await scan('realm card');
  await p.evaluate(()=>{const g=__sijal.G;const w=g.nations.find(n=>n&&n.alive&&!n.human&&!n.minor);g.nations[g.human].alive=false;g.over={w:w?w.id:0,why:'dead'};g.ev.push({t:'over',tick:g.tick,w:g.over.w,why:'dead'});});await p.waitForTimeout(4500);await scan('end');
  await p.evaluate(()=>{try{__sijal.lobbyShow();}catch(e){}});await p.waitForTimeout(500);await scan('lobby');
  if(BAN)console.log(banned.size?'REMOVED THINGS MENTIONED:\n'+[...banned].map(([t,w])=>'  ['+w+'] '+t).join('\n'):'no mention of removed things');
  console.log(found.size?'ARABIC FOUND:\n'+[...found].map(([t,w])=>'  ['+w+'] '+t).join('\n'):'no Arabic text in the English game');console.log(errs.length?'page errors: '+errs.join(' | '):'no page errors');await b.close();process.exit(found.size||banned.size?1:0);})();
