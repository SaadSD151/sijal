// Builds roblox/sijal.rbxlx (open it in Roblox Studio) from the scripts in roblox/src.
//   node roblox/tools/build.js
// Also checks every script parses as Lua first (luaparse, if installed: npm i -g luaparse or NODE_PATH).
const fs=require('fs'),path=require('path');
const S=path.join(__dirname,'../src'),OUT=path.join(__dirname,'../sijal.rbxlx');
const rd=f=>fs.readFileSync(path.join(S,f),'utf8');
let parse=null;try{parse=require('luaparse');}catch(e){}
const files={'shared/Sim.lua':0,'shared/MapData.lua':0,'shared/Strings.lua':0,'shared/Config.lua':0,'shared/Profile.lua':0,'shared/SfxMap.lua':0,'server/SijalServer.server.lua':0,'client/SijalClient.client.lua':0};
for(const f in files){const src=rd(f);if(src.includes(']]>'))throw new Error(f+' has ]]>');if(parse){try{parse.parse(src,{luaVersion:'5.3'});}catch(e){console.error('PARSE',f,e.message);process.exit(1);}}}
let ref=0;const R=()=>'RBX'+(++ref).toString(16).toUpperCase().padStart(8,'0');
const esc=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;');
const item=(cls,name,kids='',props='')=>`<Item class="${cls}" referent="${R()}"><Properties><string name="Name">${esc(name)}</string>${props}</Properties>${kids}</Item>`;
const script=(cls,name,f)=>item(cls,name,'',`<ProtectedString name="Source"><![CDATA[${rd(f)}]]></ProtectedString>`);
const xml=`<roblox xmlns:xmime="http://www.w3.org/2005/05/xmlmime" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:noNamespaceSchemaLocation="http://www.roblox.com/roblox.xsd" version="4">
${item('ReplicatedStorage','ReplicatedStorage',item('Folder','Sijal',script('ModuleScript','Sim','shared/Sim.lua')+script('ModuleScript','MapData','shared/MapData.lua')+script('ModuleScript','Strings','shared/Strings.lua')+script('ModuleScript','Config','shared/Config.lua')+script('ModuleScript','Profile','shared/Profile.lua')+script('ModuleScript','SfxMap','shared/SfxMap.lua')))}
${item('ServerScriptService','ServerScriptService',script('Script','SijalServer','server/SijalServer.server.lua'))}
${item('StarterPlayer','StarterPlayer',item('StarterPlayerScripts','StarterPlayerScripts',script('LocalScript','SijalClient','client/SijalClient.client.lua')))}
</roblox>`;
fs.writeFileSync(OUT,xml);console.log('wrote',OUT,(xml.length/1024).toFixed(0)+'KB',parse?'(parsed ok)':'(luaparse not found: not checked)');
