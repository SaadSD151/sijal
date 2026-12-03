// Pass 2 of the TikTok clips: edits the raw frames from record.js into the finished vertical clip.
//   node marketing/clips/compose.js <empire|revenge|naval> <rawdir> <outdir>
// Adds the hook, the rewind, captions, flashes, screen shake and the outro; writes <outdir>/f/*.jpg and <outdir>/marks.json (seconds, for the music).
const {chromium}=require('playwright'),fs=require('fs'),path=require('path');
const STORY=process.argv[2],RAW=path.resolve(process.argv[3]),OUT=path.resolve(process.argv[4]),FPS=30;
const M=JSON.parse(fs.readFileSync(path.join(RAW,'marks.json'),'utf8')),X=M.extra.M||{},TOT=M.total;
const LOGO='data:image/png;base64,'+fs.readFileSync(path.join(__dirname,'../sijal-logo.png')).toString('base64');
const m=k=>X[k]!=null?X[k]:M[k];

// ── the edit: which raw frame each output frame shows ──
const frames=[];const seg=(a,b,step,fx)=>{if(step>0)for(let i=a;i<=b;i+=step)frames.push({s:Math.round(i),fx});else for(let i=a;i>=b;i+=step)frames.push({s:Math.round(i),fx});};
let H=0;
if(STORY==='empire'){
  // the payoff first: the finished empire, then a fast rewind to the first city
  seg(TOT-46,TOT-1,1,'hook');H=frames.length/FPS;const r0=frames.length;seg(TOT-1,0,-(TOT/18),'rew');const R=(frames.length-r0)/FPS;H+=R;
}
// payoff-first hooks: open on the key moment, then rewind to the start
if(STORY==='six7'){const a=M.six7;seg(a+28,a+96,1,'hook');H=frames.length/FPS;const r0=frames.length;seg(a,0,-Math.max(1,a/18),'rew');H+=(frames.length-r0)/FPS;}
if(STORY==='mercy'||STORY==='survive'){const a=STORY==='mercy'?M.ask:M.alive;seg(a,a+66,1,'hook');H=frames.length/FPS;const r0=frames.length;seg(a,0,-Math.max(1,a/18),'rew');H+=(frames.length-r0)/FPS;}
// the tribes: a slow look over the crowded map first
if(STORY==='tribes'){seg(0,38,.45,'hook');H=frames.length/FPS;}
if(STORY==='upgrades'){for(let i=0;i<Math.round(2.6*FPS);i++)frames.push({s:0,fx:'hook'});}
// royale: the full map, slowly, before the war starts
if(STORY==='royale'){seg(0,44,.6,'hook');H=frames.length/FPS;}
// rain: the four blasts first, then rewind to the quiet before
if(STORY==='rain'){const a=M.extra.M.b1;seg(a-6,a+42,1,'hook');H=frames.length/FPS;const r0=frames.length;seg(a-6,0,-Math.max(1,a/18),'rew');H+=(frames.length-r0)/FPS;}
const STEP=STORY==='upgrades'?.4:1,START=STORY==='tribes'?39:STORY==='royale'?45:0,main0=frames.length;seg(START,TOT-1,STEP,'main');
if(STORY==='oback')for(let i=0;i<20;i++)frames.push({s:TOT-1,fx:'main'});
const outro=frames.length/FPS;for(let i=0;i<Math.round(2.9*FPS);i++)frames.push({s:TOT-1,fx:'out'});
const LEN=frames.length/FPS,T=raw=>(main0+(raw-START)/STEP)/FPS;

// ── words on screen: [from s, to s, text, style] ──
const C={
  empire:[[0,H-.62,'بديت بمدينة وحدة…','hook'],[.55,H-.62,'وصرت <y>كذا 👑</y>','hook2'],[H-.62,H,'⏪','rew'],
    [T(m('spawn')+2),T(m('expand')),'حطيت عاصمتي هنا 📍'],[T(m('expand')+4),T(m('met')),'وتوسّعت شوي شوي…'],[T(m('met')),T(m('camp')),'لين وصلت <y>حدود جاري</y> 👀'],
    [T(m('camp')),T(m('attack')),'جهّزت <y>الدبابات</y> 🪖'],[T(m('attack')),T(Math.max(m('attack')+40,m('cityFall'))),'هجوم مركّز على <y>عاصمته</y> ⚔️'],[T(Math.max(m('attack')+40,m('cityFall'))),T(m('conquer')+30),'طاحت العاصمة 🔥'],
    [T(m('conquer')+30),T(m('kill')),'وكمّلت على الباقي…'],[T(m('kill')),T(m('end')),'دولته <y>انتهت</y> 💀'],[T(m('end')),outro,'وهذي البداية بس 😏']],
  revenge:[[0,2.1,'جاري <r>هجم علي</r> 😡','hook'],[.7,2.1,'وما يدري وش ينتظره…','hook2'],[2.1,T(m('defend')),'دخل أرضي ويحسب نفسه بطل 😤'],[T(m('defend')),T(m('launch1')),'صدّيت الهجوم <y>ورجّعته</y> 🛡️'],
    [T(m('launch1')),T(m('intercept')||m('launch1')+22),'طيب… خذ هذا الصاروخ 🚀'],[T(m('intercept')||m('launch1')+22),T(m('launch2')),'صدّه <y>بالقبة</y> 😒'],
    [T(m('launch2')),T(m('doom')-2),'بس ما يدري عن <r>هذي</r> ☢️'],[T(m('doom')+16),T(m('end')),'💀💀💀','big'],[T(m('end')),outro,'محد يهجم علي 😎']],
  rush:(()=>{const g=m('grow'),fi=m('final'),pa=m('pass'),dn=m('done'),nk=m('nk');
    return[[0,T(g),'عندي <y>5 دقايق</y> بس… ⏱️','hook'],[.5,T(g),'و<r>14 دولة</r> تبي أرضي 😤','hookB'],
    [T(g),T(g)+2.6,'هنا الجيوش تكبر <y>ضعف السرعة</y> ⚡'],[T(g)+2.6,T(m('rival')),'أكلت كل اللي حولي 🍽️'],
    [T(m('rival')),T(m('hit')),'بس هذا <r>المتصدر</r>… أكبر مني 😤'],[T(m('hit')),T(m('nuke')),'وهجم علي! 😰'],
    [T(m('nuke')),T(nk),'ما عندي وقت… <y>نووي</y> على عاصمته ☢️'],[T(nk)+.15,T(nk)+1.3,'💥💥💥','big'],
    [T(nk)+1.3,T(fi),'الحين <y>دوري</y> ⚔️'],[T(fi),T(pa),'باقي <r>ثواني</r>… وأنا وراه بشوي 😬'],
    [T(pa),T(dn),'تعدّيته!! 🔥','big2'],[T(dn),outro,'خلص الوقت… <y>فزت</y> 🏆','big2']].filter(c=>isFinite(c[0])&&isFinite(c[1])&&c[1]>c[0]);})(),
  oback:(()=>{const NC=M.extra.nc||0,FIN=M.extra.fin||0,ki=m('kill'),en=m('end');
    return[[0,T(m('rival')),`كان عندي <y><bdi dir="ltr">${NC}</bdi> مدينة</y> 👑`,'hook'],[0,T(m('rival')),'وبقت لي <r>وحدة بس</r> 💔','hookB'],
    [T(m('rival')),T(m('launch0')),'وهذا اللاعب قاعد <r>يتمسخر</r> علي 😂'],[T(m('launch0')),T(m('collapse')),'وفجأة… <r>4 نوويات</r> على مدني ☢️'],
    [T(m('collapse')),T(m('collapse'))+2.2,'والكل هجم علي مرة وحدة ⚔️'],[T(m('collapse'))+2.2,T(m('last')),'مدني تطيح وحدة ورا الثانية 💔'],
    [T(m('last')),T(m('silos')),'بقت لي <r>آخر مدينة</r>… 💔'],[T(m('silos')),T(m('launch'))+.4,'بس بنيت فيها <y>منصات صواريخ</y> 🚀'],[T(m('launch'))+.4,T(m('hit')),'والهدف… <r>عاصمته</r> 🎯'],
    [T(m('hit'))+.25,T(m('retake')),'💥💥💥','big'],[T(m('retake')),T(m('retake'))+2.4,'عاصمته <r>طاحت</r>… والحين <y>دوري</y> 😈'],[T(m('retake'))+2.4,T(ki),'أرجّع أرضي… <y>وآخذ أرضه</y> ⚔️'],
    [T(ki),T(en)+.6,'<bdi dir="ltr">Storm_66</bdi> <r>انتهى</r> 💀'],[T(en)+.6,outro,`من مدينة وحدة… إلى <y><bdi dir="ltr">${FIN}%</bdi></y> 👑`]].filter(c=>isFinite(c[0])&&isFinite(c[1])&&c[1]>c[0]);})(),
  naval:[[0,T(m('port')),'ما بيني وبينه حدود…','hook'],[.8,T(m('port')),'بس <y>بيننا بحر</y> 🌊','hook2'],[T(m('port')),T(m('boats')),'بنيت <y>ميناء</y> ⚓'],[T(m('boats')),T(m('land')||m('assault')),'إنزال بحري! 🚢'],
    [T(m('land')||m('assault')),T(m('assault')+25),'نزلوا على ساحله'],[T(m('assault')+25),T(m('capital')||m('end')),'على <y>العاصمة</y> مباشرة ⚔️'],[T(m('capital')||m('end')),T(m('end')),'العاصمة صارت لي 👑'],[T(m('end')),outro,'البحر ما يحميك 😏']],
  swarm:[[0,T(m('hold')),'كلهم <r>ضدي</r> 😨','hook'],[.8,T(m('hold')),'ثلاث دول هجموا علي مرة وحدة…','hook2'],[T(m('hold')),T(m('sweep')),'صدّيتهم كلهم 🛡️'],[T(m('sweep')),T(m('k1')||m('sweep')+40),'الحين <y>دوري</y> 😤'],
    [T(m('k1')),T(m('k2')||m('end')),'واحد 💀'],[T(m('k2')),T(m('k3')||m('end')),'اثنين 💀💀'],[T(m('k3')),T(m('end')),'وثلاثة 💀💀💀'],[T(m('end')),outro,'محد يقدر علي 😎']].filter(c=>isFinite(c[0])&&isFinite(c[1])),
  betray:[[0,T(m('gift')),'وثق فيني… 🤝','hook'],[.9,T(m('gift')),'وهذي كانت <r>غلطته</r> 😈','hook2'],[T(m('gift')),T(m('prep')),'حتى عطيته <y>هدية</y> 🎁'],[T(m('prep')),T(m('stab')),'وأنا أجهّز بصمت… 🤫'],
    [T(m('stab')),T(m('kill')||m('end')),'<r>غدرت فيه</r> 🗡️'],[T(m('kill')),T(m('end')),'دولته راحت بثواني 💀'],[T(m('end')),outro,'لا تثق بأحد في سِجال 😈']].filter(c=>isFinite(c[0])&&isFinite(c[1])),
  speed:[[0,2.4,'كم ثانية أحتاج','hook'],[.6,2.4,'عشان <y>أسيطر على الخريطة</y>؟ ⏱️','hook2'],[2.4,4.6,'من مدينة وحدة…'],
    ...Object.keys(X).filter(k=>/^kill\d+$/.test(k)).map(k=>[T(X[k]),T(X[k])+1.1,'+ دولة 💀','pop']),[T(m('done')),outro,'والخريطة <y>صارت لي</y> 👑']],
  // these two read slowly: every line stays at least two seconds
  // the whole idea on the very first frame (hook and question together), every line at least two seconds
  // a story with pain: the shocking number on the first frame, every line at least two seconds
  ofall:(()=>{const PK=M.extra.pk||0,FIN=M.extra.fin!=null?M.extra.fin:0,br=m('break'),lw=m('low')||m('end'),
      SEC=Math.round(((m('collapse')-br)*1+(lw-m('collapse'))*4)/10);
    return[[0,T(m('ally')),`<y><bdi dir="ltr">${PK}%</bdi></y> من الوطن العربي كان لي 👑`,'hook'],[0,T(m('ally')),`وخسرته في <r>${SEC} ثانية</r> 💔`,'hookB'],
    [T(m('ally')),T(m('stab')),'كان عندي حليف من أول المعركة 🤝'],[T(m('stab')),T(br),'وثقت فيه… وخليت حدودي معه فاضية 😌'],
    [T(br),T(m('collapse')),'فجأة… <r>غدر فيني</r> 🗡️<br>وضرب مدني بالنووي ☢️'],
    [T(m('collapse')),T(m('end')),'وكل الجيران هجموا مرة وحدة ⚔️'],[T(m('end')),outro,`من <y><bdi dir="ltr">${PK}%</bdi></y> إلى <r><bdi dir="ltr">${FIN}%</bdi></r> 💔`]].filter(c=>isFinite(c[0])&&isFinite(c[1])&&c[1]>c[0]);})(),
  oquad:[[0,T(m('stop1')||m('back')),'<r>4 نوويات</r> علي مرة وحدة ☢️','hook'],[0,T(m('stop1')||m('back')),'والقبة <y>مستوى 5</y>… تصدها؟ 🛡️','hookB'],
    [T(m('stop1')||m('back')),T(m('back')),(X.hit?'صدّت '+(4-X.hit)+' من 4 🛡️':'صدّتها <y>كلها</y> 🛡️🔥')],
    [T(m('back')),T(m('nk')),'الحين <y>دوري</y> 😈'],[T(m('nk'))+.25,T(m('end')),'☢️💥','big'],[T(m('end')),outro,'القبة الجديدة تصد <y>4 مع بعض</y> 🔥']],
  onuke:[[0,T(m('attack')),'🌐 معركة <y>أونلاين</y>…','hook'],[1.0,T(m('attack')),'وواحد قاعد <r>يتمسخر</r> علي 😂','hook2'],
    [T(m('attack')),T(m('silos')),'وبعدين <r>هجم علي</r> ⚔️'],[T(m('silos')),T(m('rockets')),'طيب… جهّزت <y>منصات الصواريخ</y> 🚀'],
    [T(m('rockets')),T(m('r2')),'صاروخ على مدينته 🚀'],[T(m('r2')),T(m('nuke')),'وصاروخ ثاني 💥'],
    [T(m('nuke')),T(m('nk')),'والأخير… <r>نووي</r> ☢️'],[T(m('nk'))+.25,T(m('fall')),'💥💥💥','big'],
    [T(m('fall')),T(m('fall')+80),'السيرفر كله <y>انصدم</y> 😱'],[T(m('fall')+80),T(m('end')),'وما عاد يتمسخر 🤐'],[T(m('end')),outro,'لا تتمسخر على أحد في سِجال 😏']],
  oduo:[[0,T(m('incoming')),'لاعبين اثنين <r>تحالفوا ضدي</r> 😨','hook'],[1.0,T(m('incoming')),'صقر نجد و GhostKnight 🤝','hook2'],
    [T(m('incoming')),T(m('stop1')),'ورموا علي <r>نووي</r> ☢️☢️'],[T(m('stop1')),T(m('counter')),'بس <y>القبة</y> صدّتها كلها 🛡️'],
    [T(m('counter')),T(m('nk1')),'الحين <y>دوري</y> 😈'],[T(m('nk1')),T(m('push')),'نوويين… <r>مرة وحدة</r> ☢️☢️'],
    [T(m('push')),T(m('push')+85),'تحالفهم <r>انتهى</r> 💀'],[T(m('push')+85),T(m('end')),'والسيرفر كله يتفرج 👀'],[T(m('end')),outro,'في سِجال… <y>القبة</y> تنقذك 🛡️']],
  online:[[0,T(m('lobby')),'🌍 سِجال صار <y>أونلاين</y>!','hook'],[.8,T(m('lobby')),'فتحنا السيرفرات 🔥','hook2'],
    [T(m('lobby')),T(m('lobby')+60),'معركة جديدة <y>كل دقيقتين</y> ⚔️'],[T(m('lobby')+60),T(m('map')),'ادخل… والسيرفر يتعبّى 👥'],
    [T(m('map')),T(m('emoji')),'<y>خريطة العالم</y> كاملة 🌍'],[T(m('emoji')),T(m('ally')),'سولف معهم بالإيموجي 😂'],
    [T(m('ally')),T(m('war')),'تحالف… 🤝'],[T(m('war')),T(m('kill')),'وهجمنا سوا ⚔️'],[T(m('kill')),T(m('end')),'وطيّحناه 💀'],[T(m('end')),outro,'👑 المعركة الكبرى <y>كل 20 دقيقة</y>']],
  dome5:[[0,T(m('rocket')),'قبة <y>آخر مستوى</y> 🛡️','hook'],[.7,T(m('rocket')),'تصد قنبلة الفناء؟ 💀','hook2'],[T(m('rocket')),T(m('stop0')),'صاروخ؟ 🚀'],[T(m('stop0')),T(m('nuke')),'<y>✅ صدّته</y>','big2'],
    [T(m('nuke')),T(m('stop1')),'نووي؟ ☢️'],[T(m('stop1')),T(m('doom')),'<y>✅ وصدّته بعد</y>','big2'],[T(m('doom')),T(m('stop2'))-.1,'والحين… <r>قنبلة الفناء</r> 😨'],[T(m('stop2')),T(m('end')),'<y>صدّتها!!</y> 🛡️🔥','big2'],[T(m('end')),outro,'القبة المطوّرة ما تنقهر 😎']].filter(c=>isFinite(c[0])&&isFinite(c[1])&&c[1]>c[0]),
  dome:[[0,T(m('rocket')),'القبة الدفاعية 🛡️','hook'],[.7,T(m('rocket')),'تقدر توقف <y>كل شي</y>؟ 🤔','hook2'],[T(m('rocket')),T(m('stop0')||m('nuke')),'صاروخ؟ 🚀'],[T(m('stop0')),T(m('nuke')),'<r>❌ صدّته</r>','big2'],
    [T(m('nuke')),T(m('stop1')||m('doom')),'نووي؟ ☢️'],[T(m('stop1')),T(m('doom')),'<r>❌ وصدّته بعد</r>','big2'],[T(m('doom')),T(m('hit2'))-.15,'طيب… <y>قنبلة الفناء</y>؟ 💀'],[T(m('hit2'))+1.3,T(m('end')),'💀💀💀','big'],[T(m('end')),outro,'ما فيه شي يوقفها 😈']].filter(c=>isFinite(c[0])&&isFinite(c[1])&&c[1]>c[0]),
  comeback:[[0,T(m('silo')),'خسرت كل شي… 😰','hook'],[.8,T(m('silo')),'إلا <y>العاصمة</y>','hook2'],[T(m('silo')),T(m('launch')),'بقت لي ورقة وحدة 🃏'],[T(m('launch')),T(m('doom'))-.15,'على <r>عاصمته</r> مباشرة ☢️'],
    [T(m('fall')),T(m('retake')),'دولته كلها <r>انهارت</r> 💀'],[T(m('retake')),outro,'والأرض <y>رجعت لي</y> 👑']].filter(c=>isFinite(c[0])&&isFinite(c[1])&&c[1]>c[0]),
  six7:[[0,H-.62,'لما تفوز في سِجال… 🏆','hook'],[.8,H-.62,'لازم ترسل <y>67</y> 😎','low'],[H-.62,H,'⏪','rew'],
    [H,T(m('attack')),'جاري قاعد <r>يضحك علي</r> 😂'],[T(m('attack')),T(m('kill')),'طيب… خلنا نشوف ⚔️'],[T(m('kill')),T(m('67')),'انتهى 💀'],
    [T(m('67'))+.3,T(m('67'))+2.1,'والرد؟ <y>67</y> 😎','low'],[T(m('67'))+2.1,outro,'الـ67 حصرية في <y>السيزون صفر</y> 🎖️','low']].filter(c=>isFinite(c[0])&&isFinite(c[1])&&c[1]>c[0]),
  mercy:[[0,H-.62,'طلب مني <y>السلام</y> 🏳️','hook'],[.8,H-.62,'تتوقع وش سويت؟ 👀','hook2'],[H-.62,H,'⏪','rew'],
    [H,H+2.4,'هجمت على جاري ⚔️'],[H+2.4,T(m('ask')),'وجيشه قاعد <r>ينهار</r> 📉'],[T(m('ask')),T(m('no')),'وفجأة… <y>طلب السلام</y> 🏳️'],[T(m('no')),T(m('crush'))+.5,'<r>لا</r> ❌','big'],
    [T(m('crush'))+.5,T(m('kill')||m('end')),'ما فيه رحمة 😈'],[T(m('kill')),T(m('end')),'خلّصت عليه 💀'],[T(m('end')),outro,'السلام؟ بعدين 😏']].filter(c=>isFinite(c[0])&&isFinite(c[1])&&c[1]>c[0]),
  survive:[[0,H-.62,'أخذت <y>كل مدنه</y> 🏙️','hook'],[.8,H-.62,'وما مات! 😳','hook2'],[H-.62,H,'⏪','rew'],
    [H,T(m('cities'))+.6,'جاري عنده <y>'+(M.extra.left&&M.extra.left.find(v=>v!=null)||3)+' مدن</y> 🏙️'],[T(m('cities'))+.6,T(m('zero')),'آخذها وحدة وحدة… ⚔️'],[T(m('zero')),T(m('alive')),'كل مدنه صارت لي ✅'],
    [T(m('alive')),T(m('hunt')),'بس <r>ما مات</r>!? 😳'],[T(m('hunt')),T(m('last')||m('kill')),'لازم آخذ <y>كل شبر</y> من أرضه'],[T(m('last')),T(m('kill')),'آخر شبر… 🔥'],[T(m('kill')),T(m('end')),'الحين <r>انتهى</r> 💀'],[T(m('end')),outro,'ما تنتهي الحرب إلا بآخر شبر 😏']].filter(c=>isFinite(c[0])&&isFinite(c[1])&&c[1]>c[0]),
  tribes:[[0,H,'<y>'+M.extra.nt+' قبيلة</y> في الخريطة 🏕️','hook'],[.9,H,'كم أقدر آكل منها؟ ⏱️','hook2'],[H,H+1.8,'يلا نشوف… 🔥'],
    ...Object.keys(X).filter(k=>/^t\d+$/.test(k)&&+k.slice(1)%20===0).map(k=>[T(X[k]),T(X[k])+1.1,'🏕️ +'+k.slice(1),'pop']),[T(m('done')),outro,'أكلت <y>'+M.extra.eat+' قبيلة</y> 😋']].filter(c=>isFinite(c[0])&&isFinite(c[1])&&c[1]>c[0]),
  royale:[[0,H,'<y>'+((M.extra.ser||[])[0]||[30])[0]+' دولة</y> على خريطة وحدة 🗺️','hook'],[.9,H,'وحدة بس <y>بتبقى</y> 👑','hook2'],[H,T(m('n20')),'بدأت الحرب ⚔️'],
    [T(m('n20')),T(m('n10')),'كل وحدة تطيّح الثانية 💥'],[T(m('n10')),T(m('n3')),'<y>10</y> بس 😳'],[T(m('n3')),T(m('n0')),'آخر <r>3</r> 🔥'],[T(m('n0')),outro,'وبقيت <y>لحالي</y> 👑','big2']].filter(c=>isFinite(c[0])&&isFinite(c[1])&&c[1]>c[0]),
  rain:[[0,H-.62,'<y>'+M.extra.eat+' صواريخ</y> ☢️','hook'],[.8,H-.62,'على '+M.extra.nt+' مدن… بنفس اللحظة','hook2'],[H-.62,H,'⏪','rew'],
    [H,T(m('silos')),'هذا جاري… وعنده <y>'+M.extra.nt+' مدن</y> 🏙️'],[T(m('silos')),T(m('launch')),'وأنا جهّزت <r>'+M.extra.eat+' صواريخ نووية</r> ☢️'],
    [T(m('launch')),T(m('b1')),'إطلاق! 🚀','big2'],[T(m('b1'))+.2,T(m('after')),'💥💥💥💥','big'],
    [T(m('after')),outro,(M.extra.left?'باقي '+M.extra.left+'…':'ولا مدينة <y>بقت</y> 💀')]].filter(c=>isFinite(c[0])&&isFinite(c[1])&&c[1]>c[0]),
  upgrades:[[0,2.6,'نفس الجيش… ⚔️','hook'],[.8,2.6,'بس واحد <y>طوّر</y> 🎖️','hook2'],[2.6,outro,'بدون تطوير','tA'],[2.6,outro,'🎖️ دبابات 5 + طيارات 5','tB'],
    [T(m('killB')),outro,'✅ خلّص','dB'],[T(m('killA')),outro,'✅ خلّص','dA']].filter(c=>isFinite(c[0])&&isFinite(c[1])&&c[1]>c[0])
}[STORY];
const SER=M.extra.ser||null,LEFT=M.extra.left||null,T0hold=STORY==='swarm'?T(m('hold')):STORY==='comeback'?T(m('silo')):0;
const CTA={rush:'تقدر تفوز في 5 دقايق؟ ⏱️ جرّب «معركة 5 دقايق»',oback:'تقدر ترجع من مدينة وحدة؟ 😏 ادخل «أونلاين»',ofall:'صار لك موقف زي كذا؟ 👀 ادخل «أونلاين»',oquad:'تقدر تخترق قبتي؟ 😏 ادخل «أونلاين»',onuke:'تتحداني أونلاين؟ 😏 ادخل «أونلاين»',oduo:'تقدر تصد مثلي؟ 🛡️ ادخل «أونلاين»',online:'تلعب معي؟ 👀 ادخل «أونلاين»',dome5:'وأنت… تطوّر القبة ولا تهاجم على طول؟ 👀',royale:'كم دولة تقدر تطيّح أنت؟ 👀',rain:'لو كنت مكانه… وش بتسوي؟ 👀',empire:'تقدر تسوي أحسن مني؟ 🤔',revenge:'وش كنت بتسوي مكاني؟ 👀',naval:'جرّب تسويها أنت 😏',swarm:'لو كنت مكاني وش بتسوي؟ 🤔',betray:'تثق بحلفائك؟ 👀',speed:'تقدر تكسر رقمي؟ ⏱️',dome:'تتوقع لو طوّرتها تصدها؟ 👀',comeback:'ما تنتهي اللعبة لين تنتهي 😏',upgrades:'وأنت… تطوّر ولا تهجم على طول؟ 🤔',mercy:'لو كنت مكاني… تقبل؟ 🤔',six7:'وأنت وش بترسل لخصمك؟ 👀',survive:'كم شبر تحتاج عشان تخلّص عليه؟ 😏',tribes:'كم قبيلة تقدر تاكل أنت؟ 🏕️'}[STORY];
// big moments: white flash, punch-in and shake
const HITS={rush:[[T(m('hit')),.3,5],[T(m('nk')),1,18],[T(m('pass')),.7,10],[T(m('done')),.6,8]].filter(h=>isFinite(h[0])),oback:[[T(m('launch0')),.4,6],...['b1'].filter(k=>X[k]!=null).map(k=>[T(X[k]),.9,14]),[T(m('launch')),.3,4],[T(m('hit')),1,20],[T(m('kill')),.6,9]].filter(h=>isFinite(h[0])),ofall:[[T(m('break')),.4,6],...['b1','b2','b3'].filter(k=>X[k]!=null).map(k=>[T(X[k]),.9,14])].filter(h=>isFinite(h[0])),oquad:[...['stop1','stop2','stop3','stop4'].filter(k=>X[k]!=null).map(k=>[T(X[k]),.35,4]),...(X.nk!=null?[[T(X.nk),1,18]]:[])],onuke:[[T(m('b1')),.45,6],[T(m('b2')),.45,6],[T(m('nk')),1,18]].filter(h=>isFinite(h[0])),oduo:[[T(m('stop1')),.35,4],[T(m('stop2')),.35,4],[T(m('nk1')),1,18],[T(m('nk2')),.8,12]].filter(h=>isFinite(h[0])),online:[[T(m('kill')),.7,10]],dome5:[[T(m('stop0')),.35,4],[T(m('stop1')),.4,5],[T(m('stop2')),.9,14]],royale:[[T(m('n10')),.35,4],[T(m('n3')),.45,6],[T(m('n0')),1,14]],rain:[...['b1','b2','b3','b4'].filter(k=>X[k]!=null).map(k=>[T(X[k]),.7,12])],empire:[[T(m('cityFall')),.5,6],[T(m('kill')),.7,10]],revenge:[[T(m('intercept')),.35,4],[T(m('doom')),1,22]],naval:[[T(m('land')),.3,4],[T(m('capital')),.6,9]],swarm:[[T(m('turn')),.45,6],[T(m('k1')),.5,8],[T(m('k2')),.5,8],[T(m('k3')),.8,12]],betray:[[T(m('stab')),.7,10],[T(m('kill')),.6,9]],speed:[...Object.keys(X).filter(k=>/^kill\d+$/.test(k)).map(k=>[T(X[k]),.25,3]),[T(m('done')),.5,6]],dome:[[T(m('stop0')),.35,4],[T(m('stop1')),.4,5],[T(m('hit2')),1,22]],comeback:[[T(m('doom')),1,22],[T(m('fall')),.6,8]],upgrades:[[T(m('killB')),.45,6],[T(m('killA')),.3,4]],six7:[[T(m('kill')),.6,9],[T(m('67'))+.3,.5,6]],mercy:[[T(m('no'))+.33,.6,8],[T(m('kill')),.6,9]],survive:[[T(m('zero')),.5,6],[T(m('alive')),.3,3],[T(m('kill')),.7,10]],tribes:[...Object.keys(X).filter(k=>/^t\d+$/.test(k)&&+k.slice(1)%20===0).map(k=>[T(X[k]),.25,3]),[T(m('done')),.5,6]]}[STORY].filter(h=>isFinite(h[0]));

(async()=>{
  fs.rmSync(OUT,{recursive:true,force:true});fs.mkdirSync(path.join(OUT,'f'),{recursive:true});
  const b=await chromium.launch(),pg=await (await b.newContext({viewport:{width:360,height:640},deviceScaleFactor:3})).newPage();
  const page=path.join(OUT,'compose.html');fs.writeFileSync(page,`<!doctype html><html dir="rtl"><head><meta charset="utf-8"><link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@500;700&display=swap" rel="stylesheet"><style>
    html,body{margin:0;width:360px;height:640px;overflow:hidden;background:#000;font-family:'IBM Plex Sans Arabic',sans-serif}
    #bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transform-origin:50% 50%}
    #vig{position:absolute;inset:0;background:radial-gradient(ellipse at center,rgba(0,0,0,0) 50%,rgba(0,0,0,.5) 100%)}
    #red{position:absolute;inset:0;background:radial-gradient(ellipse at center,rgba(255,0,0,0) 40%,rgba(255,20,20,.55) 100%);opacity:0}
    #scan{position:absolute;inset:0;background:repeating-linear-gradient(0deg,rgba(255,255,255,.06) 0 2px,rgba(0,0,0,0) 2px 5px);opacity:0}
    #fl{position:absolute;inset:0;background:#fff;opacity:0}
    .cap{position:absolute;left:5%;right:5%;top:27%;text-align:center;color:#fff;font-weight:700;font-size:31px;line-height:1.35;opacity:0;
      -webkit-text-stroke:5px #000;paint-order:stroke fill;text-shadow:0 4px 14px rgba(0,0,0,.6)}
    .cap y{color:#ffd23f}.cap r{color:#ff4d4d}
    .hook{top:22%;font-size:38px}.big2{font-size:46px;top:30%}.hook2{top:36%;font-size:34px}.big{font-size:64px;top:30%}
    .rew{top:44%;font-size:90px;-webkit-text-stroke:0;text-shadow:0 0 24px rgba(0,0,0,.8)}
    #out{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;opacity:0;background:rgba(4,10,20,.72);backdrop-filter:blur(6px)}
    #out img{width:74%;filter:drop-shadow(0 10px 30px rgba(0,0,0,.7)) drop-shadow(0 0 26px rgba(227,185,90,.4))}
    #out .q{color:#fff;font-weight:700;font-size:27px;-webkit-text-stroke:4px #000;paint-order:stroke fill;text-align:center;padding:0 16px}
    #out .s{color:#d7e6f5;font-weight:500;font-size:16px}
    #out .l{direction:ltr;padding:10px 20px;border-radius:999px;background:linear-gradient(180deg,#f1cf6e,#c9952d);color:#1a1205;font-weight:700;font-size:22px;box-shadow:0 8px 24px rgba(0,0,0,.5)}
    #out .b{color:#ffd23f;font-weight:700;font-size:19px;-webkit-text-stroke:3px #000;paint-order:stroke fill}
    #hud2{position:absolute;left:50%;top:6%;transform:translateX(-50%);display:flex;gap:10px;opacity:0;direction:ltr}#hud2 span{padding:6px 14px;border-radius:14px;background:rgba(6,12,22,.78);border:1.5px solid rgba(241,207,110,.7);color:#ffe7a6;font-weight:700;font-size:24px;font-variant-numeric:tabular-nums;box-shadow:0 6px 18px rgba(0,0,0,.5)}
    .hookB{top:42%;font-size:30px}.pop{top:42%;font-size:30px}.low{top:76%;font-size:28px}
    .tA,.tB{font-size:19px;top:3.5%;left:4%;right:auto;padding:4px 12px;border-radius:12px;background:rgba(6,12,22,.72);-webkit-text-stroke:0;border:1px solid rgba(255,255,255,.2)}.tB{top:53.5%;border-color:#f1cf6e;color:#ffe7a6}
    .dA,.dB{font-size:28px;top:18%;color:#8be39a}.dB{top:68%}
    #split{position:absolute;left:0;right:0;top:50%;height:3px;margin-top:-1.5px;background:linear-gradient(90deg,rgba(241,207,110,0),#f1cf6e,rgba(241,207,110,0));opacity:0}
    #ua,#ub{position:absolute;right:4%;padding:4px 10px;border-radius:12px;background:rgba(6,12,22,.72);color:#fff;font-weight:700;font-size:18px;direction:ltr;font-variant-numeric:tabular-nums;opacity:0}#ua{top:3.5%}#ub{top:53.5%;color:#ffe7a6}
    #brand{position:absolute;left:10px;bottom:12px;width:74px;opacity:.85;filter:drop-shadow(0 2px 6px rgba(0,0,0,.8))}
  </style></head><body><img id="bg"><div id="vig"></div><div id="red"></div><div id="scan"></div>
    ${C.map((c,i)=>`<div class="cap ${c[3]||''}" id="c${i}">${c[2]}</div>`).join('')}<img id="brand" src="${LOGO}">
    <div id="out"><img src="${LOGO}"><div class="q">${CTA}</div><div class="s">العبها مجاناً من المتصفح · بدون تحميل</div><div class="l">sijalwar.com</div><div class="b">🔍 ابحث عن «سجال» وتلقاها</div></div><div id="split"></div><div id="ua"></div><div id="ub"></div><div id="hud2"><span id="tmr">⏱️ 0:00</span><span id="pct">🗺️ 0%</span></div><div id="fl"></div></body></html>`);await pg.goto('file://'+page);
  await pg.waitForTimeout(1500);await pg.evaluate(()=>document.fonts.ready);
  for(let i=0;i<frames.length;i++){
    const F=frames[i],t=i/FPS,src='file://'+path.join(RAW,'f',String(F.s).padStart(5,'0')+'.jpg');
    await pg.evaluate(async([src,t,F,C,HITS,outro,STORY,H,ser,T0hold,UPK,left])=>{
      if(STORY==='upgrades'){const on=t>=2.6&&t<outro;document.getElementById('split').style.opacity=t<outro?1:0;for(const [id,k] of [['ua','killA'],['ub','killB']]){const e=document.getElementById(id),kt=UPK[k];e.style.opacity=on?1:0;const v=Math.max(0,Math.min(kt!=null&&isFinite(kt)?kt:t,t)-2.6);e.textContent='⏱️ '+v.toFixed(1)+'s';}}
      if(STORY==='speed'){const h=document.getElementById('hud2');h.style.opacity=t>=.2&&t<outro?1:0;if(ser){document.getElementById('tmr').textContent='⏱️ '+Math.floor(ser[0]/60)+':'+String(Math.floor(ser[0]%60)).padStart(2,'0');document.getElementById('pct').textContent='🗺️ '+Math.round(ser[1]*100)+'%';}}
      if(STORY==='rush'){const h=document.getElementById('hud2'),tm=document.getElementById('tmr'),pc=document.getElementById('pct');for(const sp of h.children){sp.style.whiteSpace='nowrap';sp.dir='rtl';}
        h.style.opacity=t<outro?1:0;h.style.flexDirection='column';h.style.alignItems='center';h.style.gap='6px';
        if(ser){const s=Math.ceil(ser[0]-1e-6),last=ser[0]<=15;tm.textContent='⏱️ '+Math.floor(s/60)+':'+String(s%60).padStart(2,'0');tm.style.fontSize=last?'40px':'30px';tm.style.color=last?'#ff5a5a':'#ffe7a6';tm.style.borderColor=last?'#ff5a5a':'rgba(241,207,110,.7)';
          const fr=ser[0]-Math.floor(ser[0]);tm.style.transform=last&&ser[0]>0?`scale(${1+.12*fr})`:'none';pc.style.fontSize='18px';
          pc.innerHTML=ser[2]?'🟡 أنا <bdi dir="ltr">'+Math.round(ser[1]*1000)/10+'%</bdi> · 🔵 المتصدر <bdi dir="ltr">'+Math.round(ser[2]*1000)/10+'%</bdi>':'🗺️ أرضي <bdi dir="ltr">'+Math.round(ser[1]*1000)/10+'%</bdi>';pc.style.display=t<.4?'none':'';}}
      if(STORY==='tribes'){const h=document.getElementById('hud2');h.style.opacity=t>=H&&t<outro?1:0;if(ser){if(ser[0]!=null)document.getElementById('tmr').textContent='⏱️ '+Math.floor(ser[0]/60)+':'+String(Math.floor(ser[0]%60)).padStart(2,'0');document.getElementById('pct').textContent='🏕️ '+ser[1];}}
      if(STORY==='ofall'){const h=document.getElementById('hud2');for(const sp of h.children){sp.style.whiteSpace='nowrap';sp.style.fontSize='19px';sp.dir='rtl';}h.style.opacity=t<outro?1:0;document.getElementById('tmr').textContent='🌐 أونلاين';if(ser)document.getElementById('pct').innerHTML='🗺️ أرضي <bdi dir="ltr">'+Math.round(ser[1]*100)+'%</bdi>';}
      if(STORY==='oback'){const h=document.getElementById('hud2');for(const sp of h.children){sp.style.whiteSpace='nowrap';sp.style.fontSize='19px';sp.dir='rtl';}h.style.opacity=t<outro?1:0;if(ser){document.getElementById('tmr').innerHTML='🏙️ مدني <bdi dir="ltr">'+ser[0]+'</bdi>';document.getElementById('pct').innerHTML='🗺️ أرضي <bdi dir="ltr">'+Math.round(ser[1]*100)+'%</bdi>';}}
      if(STORY==='onuke'||STORY==='oduo'||STORY==='oquad'){const h=document.getElementById('hud2');document.getElementById('tmr').style.display='none';h.style.opacity=t<outro?1:0;document.getElementById('pct').textContent='🌐 أونلاين · 50 لاعب';}
      if(STORY==='royale'){const h=document.getElementById('hud2');document.getElementById('tmr').style.display='none';h.style.opacity=t>=H&&t<outro?1:0;if(ser)document.getElementById('pct').textContent='👑 باقي '+ser[0];}
      if(STORY==='survive'){const h=document.getElementById('hud2');document.getElementById('tmr').style.display='none';const lv=left&&left[F.s];h.style.opacity=F.fx==='main'&&lv!=null&&t<outro?1:0;if(lv!=null)document.getElementById('pct').textContent='🏙️ '+lv+' مدن';}
      const bg=document.getElementById('bg');if(bg.dataset.s!==src){bg.src=src;bg.dataset.s=src;await bg.decode().catch(()=>{});}
      // flashes, punch-in and shake on the big moments
      let fl=0,sc=1,sx=0,sy=0;for(const[h,amt,shk]of HITS){const d=t-h;if(d>=0&&d<.45)fl=Math.max(fl,amt*(1-d/.45));if(d>=0&&d<.7){const k=1-d/.7;sc=Math.max(sc,1+.07*k*amt);sx+=Math.sin(t*93)*shk*k;sy+=Math.cos(t*71)*shk*k;}}
      if(F.fx==='rew'){sc=1.04;}
      bg.style.transform=`translate(${sx}px,${sy}px) scale(${sc})`;bg.style.filter=F.fx==='rew'?'saturate(.4) contrast(1.15) blur(.6px)':F.fx==='out'?'blur(3px) saturate(.7)':'none';
      document.getElementById('fl').style.opacity=fl;document.getElementById('scan').style.opacity=F.fx==='rew'?1:0;
      document.getElementById('red').style.opacity=(STORY==='revenge'&&t<2.1)||(STORY==='swarm'&&t<T0hold)||(STORY==='comeback'&&t<T0hold)?.55+.45*Math.sin(t*9):0;
      C.forEach((c,j)=>{const e=document.getElementById('c'+j),on=t>=c[0]&&t<c[1];if(!on){e.style.opacity=0;return;}
        const a=t-c[0],o=c[0]===0?Math.min(1,(c[1]-t)/.12):Math.min(1,a/.12,(c[1]-t)/.12),pop=c[0]===0?1:a<.1?.7+3*a:a<.2?1.08-(a-.1)*.8:1;e.style.opacity=o;e.style.transform=`scale(${pop})`;});
      const ou=Math.max(0,Math.min(1,(t-outro)/.35));const o=document.getElementById('out');o.style.opacity=ou;
      o.querySelectorAll('.q,.s,.l,.b').forEach((e,k)=>{const v=Math.max(0,Math.min(1,(t-outro-.25-k*.22)/.25));e.style.opacity=v;e.style.transform=`translateY(${(1-v)*10}px)`;});
      document.getElementById('brand').style.opacity=t<outro?.85:0;
    },[src,t,F,C,HITS,outro,STORY,H,SER?(SER[F.s]||SER.slice(0,F.s+1).filter(Boolean).pop()||null):null,T0hold,{killA:T(m('killA')),killB:T(m('killB'))},LEFT]);
    await pg.screenshot({path:path.join(OUT,'f',String(i).padStart(5,'0')+'.jpg'),type:'jpeg',quality:92});
    if(i%90===0)process.stdout.write((i/FPS).toFixed(0)+'s ');
  }
  // moments for the music, in seconds of the finished clip
  const mk={story:STORY,len:LEN,hook:H,outro,main:T(0),caps:C.map(c=>c[0]).filter(t=>isFinite(t)&&t>.05&&t<outro)};if(STORY==='rush'&&SER){mk.ticks=[];let p=null;for(let r=m('final');r<=m('done');r++){const v=SER[r]&&Math.ceil(SER[r][0]-1e-6);if(v!=null&&p!=null&&v!==p)mk.ticks.push([T(r),v]);if(v!=null)p=v;}}for(const k of Object.keys(M))if(typeof M[k]==='number'&&k!=='total')mk[k]=T(M[k]);for(const k in X)mk[k]=T(X[k]);
  fs.writeFileSync(path.join(OUT,'marks.json'),JSON.stringify(mk));console.log('\n'+STORY,JSON.stringify(mk));
  await b.close();
})();
