const {chromium}=require('playwright');
const seed={"config/lab":{ops:["Operator A","Operator B","Operator C","Operator D"],pj:["EOBP02"],cl:["Sw620","MCF827","H441","NK"],
 eq:["Biosafety cabinet 1","Biosafety cabinet 2","CO₂ incubator A","CO₂ incubator B","Cell counter","Centrifuge","Microscope","Flow cytometer"],
 ac:["Hood use – start","Passage / split","Media change","Thaw","Freeze / cryostock","Cell count","Transfection","Incubator check","Cleaning / UV","Mycoplasma test","Other"],
 obj:["Cell culture maintenance","NK batch expansion","Transduction","Cryopreservation / banking","QC / assay","Other"]},
 "log/u_old":{joined:"2026-12-01T00:00:00Z"}};
const now=new Date(),ago=(d,h)=>{const t=new Date(now);t.setDate(t.getDate()-d);t.setHours(h,0,0,0);return t.toISOString()};
const ymL=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');
seed['log/u_old/m/'+ymL(now)]={e:[
 {id:'a1',t:ago(0,8),a:'Hood use – start',op:'Operator A',q:'Biosafety cabinet 1',pj:'EOBP02'},
 {id:'a2',t:ago(0,8),a:'Media change',op:'Operator A',q:'Biosafety cabinet 1',pj:'EOBP02',c:'Sw620'},
 {id:'a3',t:ago(5,10),a:'Cell count',op:'Operator B',obj:'NK batch expansion',b:'EOB/EXP/00012',day:0,vc:5e5,via:95,vol:20},
 {id:'a4',t:ago(2,10),a:'Cell count',op:'Operator B',obj:'NK batch expansion',b:'EOB/EXP/00012',day:3,vc:1.1e6,via:93,vol:40},
]};
const stub=`(()=>{const data=JSON.parse(localStorage.getItem('__db')||'null')||${JSON.stringify(seed)},subs=[];
const persist=()=>localStorage.setItem('__db',JSON.stringify(data));persist();
const snap=p=>({id:p.split('/').pop(),exists:p in data,data:()=>data[p],metadata:{fromCache:false}});
const fire=()=>subs.forEach(f=>f());
const doc=p=>({path:p,id:p.split('/').pop(),get:async()=>snap(p),set:async v=>{data[p]=JSON.parse(JSON.stringify(v));persist();setTimeout(fire)},update:async v=>{if(!(p in data))throw {code:'not_found'};Object.assign(data[p],v);persist();setTimeout(fire)},delete:async()=>{delete data[p];persist();setTimeout(fire)},onSnapshot(n){const f=()=>n(snap(p));subs.push(f);setTimeout(f);return()=>{}}});
const q=(p,filters=[])=>{const run=()=>Object.keys(data).filter(k=>k.startsWith(p+'/')&&k.split('/').length===p.split('/').length+1).map(snap).filter(s=>filters.every(([f,op,v])=>{const x=s.data()[f];return op==='=='?x===v:op==='>='?x>=v:true}));
 return {where:(f,op,v)=>q(p,[...filters,[f,op,v]]),orderBy:()=>q(p,filters),limit:()=>q(p,filters),get:async()=>{const docs=run();return{docs,size:docs.length,empty:!docs.length,metadata:{fromCache:false}}},
 onSnapshot(n){const f=()=>n({docs:run(),metadata:{fromCache:false}});subs.push(f);setTimeout(f);return()=>{}},doc:id=>doc(p+'/'+(id||Math.random().toString(36).slice(2))),add:async v=>{const d=doc(p+'/'+Math.random().toString(36).slice(2,10));await d.set(v);return d}}};
const db={doc,collection:p=>q(p)};
const user={id:async()=>'u1',can:async()=>true,canEdit:async()=>true,profiles:async ids=>Object.fromEntries(ids.map(i=>[i,{name:'Lab Tablet'}]))};
const mcp={callTool:async(...a)=>{window.__mcp=a;return{payload:{}}}};
const dict={active:()=>false,start:async()=>{},stop:async()=>{},onPartial(){},onFinal(h){window.__df=h},onState(){}};
window.claude={use:async n=>({db,user,mcp,dictation:dict,downloads:{save:async o=>{window.__dl=o}}})[n]||null};})();`;
module.exports={stub};
