const {stub}=require('./stub.js');const {chromium}=require('playwright');
const fs=require('fs');fs.mkdirSync('shots',{recursive:true});
const URL='http://localhost:8765/index.html';
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1366,height:800}});const p=await ctx.newPage();
const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
await p.addInitScript(stub);await p.route('https://fonts.googleapis.com/**',r=>r.fulfill({body:''}));
const T=async(l,f)=>{try{console.log(l,await f())}catch(e){console.log(l,'FAIL',e.message.split('\n')[0])}};
const W=ms=>p.waitForTimeout(ms||350),ok=async()=>{await p.click('#shF button[value=ok]');await W(450)};
await p.goto(URL+'#record');await W(700);
await T('lab feed:',()=>p.$$eval('#feed tr',r=>r.map(x=>x.innerText.replace(/\s+/g,' '))));
await p.click('.tile[data-a="Media change"]');await W(200);await T('no op:',async()=>await p.textContent('#toastP')+' | dlg '+await p.$eval('#opD',d=>d.open));
await p.click('#opDl [data-v="Operator B"]');await W(200);
await p.click('.tile[data-a="Media change"]');await W(200);await T('no culture:',()=>p.textContent('#toastP'));
// new culture
await p.click('#cuNew');await W(200);await p.selectOption('#nPj','EOB/EXP/07');await p.fill('#nB','12');await p.selectOption('#nCl','NK');await p.selectOption('#nObj','NK batch expansion');await p.fill('#nDay','5');await p.fill('#nSrc','Donor 0412 PBMC');
await p.click('#cuOk');await W(600);
await T('head:',()=>p.$eval('#chead',e=>e.innerText.replace(/\s+/g,' ')));
await T('cu feed:',()=>p.$$eval('#feed tr',r=>r.map(x=>x.innerText.replace(/\s+/g,' '))));
// count
await p.click('.tile[data-a="Cell count"]');await W(200);await p.fill('[data-f=vc]','2.4M');await p.fill('[data-f=via]','92');await p.fill('[data-f=vol]','60');await W(100);
await T('count out:',()=>p.textContent('#shOut'));await T('ctx:',()=>p.textContent('#shCtx'));await p.screenshot({path:'shots/v5sheet.png'});await ok();
await T('toast:',()=>p.textContent('#toastP'));
// hemocytometer mode quick check then cancel
await p.click('.tile[data-a="Cell count"]');await W(200);await p.click('#shBody input[value=Hemocytometer]+span');await p.fill('[data-f=hl]','52 48 55 50');await p.fill('[data-f=hd]','10');await p.fill('[data-f=vol]','10');await W(100);
await T('hemo out:',()=>p.textContent('#shOut'));await p.click('#shF button[value=cancel]');await W(200);
// passage
await p.click('.tile[data-a="Passage / split"]');await W(200);await T('passage prefill p/sc:',async()=>await p.inputValue('[data-f=p]')+' / '+await p.inputValue('[data-f=sc]'));
await p.fill('[data-f=p]','3');await p.selectOption('[data-f=ves]','T75 flask');await p.fill('[data-f=dens]','2e4');await p.fill('[data-f=nv]','3');await p.fill('[data-f=rr]','15');await W(100);
await T('passage out:',async()=>await p.textContent('#shOut')+' | rpm '+await p.textContent('[data-o=rpm]'));await p.screenshot({path:'shots/v5pass.png'});await ok();
await T('passage tile now:',()=>p.textContent('.tile[data-a="Passage / split"]'));
// media
await p.click('.tile[data-a="Media change"]');await W(200);await p.fill('[data-f=lot]','L2231');await p.fill('[data-f=vol]','20');await p.fill('[data-f=sup]','IL-2');await p.fill('[data-f=sf]','100');await p.fill('[data-f=ss]','1e5');await W(100);
await T('media out:',()=>p.textContent('#shOut'));await ok();
// transfection = transd
await p.click('.tile[data-a="Transfection"]');await W(200);await T('transd prefill:',()=>p.inputValue('[data-f=tn]'));await p.fill('[data-f=moi]','5');await p.fill('[data-f=tit]','1e8');await W(100);await T('transd out:',()=>p.textContent('#shOut'));await ok();
// freeze
await p.click('.tile[data-a="Freeze / cryostock"]');await W(200);await p.fill('[data-f=cpv]','5e6');await W(100);await T('freeze out:',()=>p.textContent('#shOut'));await p.fill('[data-f=vials]','6');await p.fill('[data-f=loc]','Dewar 1 · Rack B · Box 3');await ok();
// cryo -> thaw
await p.goto(URL+'#cryo');await W(500);await T('cryo:',()=>p.$$eval('#cRows tr',r=>r.map(x=>x.innerText.replace(/\s+/g,' '))));
await p.click('[data-thaw]');await W(400);await T('thaw sheet:',async()=>await p.$eval('#sh',d=>d.open)+' stock='+(await p.inputValue('[data-f=stock]')).length);
await p.check('[data-f=newc]');await W(100);await T('thaw prefill:',async()=>await p.inputValue('[data-f=npj]')+' '+await p.inputValue('[data-f=ncl]')+' '+await p.inputValue('[data-f=nb]'));
await p.fill('[data-f=nb]','345');await p.selectOption('[data-f=nobj]','Cell culture maintenance');await ok();await W(300);
await T('after thaw head:',()=>p.$eval('#chead .ttl',e=>e.innerText));
await T('cultures list:',()=>p.$$eval('#culist .cu',r=>r.map(x=>x.innerText.replace(/\s+/g,' '))));
// incubator out of range
await p.click('#sDue [data-inc]');await W(200);await p.fill('[data-f=temp]','38.0');await p.fill('[data-f=co2]','5.0');await W(100);await T('inc out:',()=>p.textContent('#shOut'));await ok();
// hood
await p.click('.tile.hot');await W(200);await T('cabinet choice:',()=>p.$$eval('#choiceButtons button',r=>r.map(x=>x.textContent)));await p.click('#choiceButtons [data-pick]');await W(400);await T('run tile:',()=>p.textContent('.tile.run'));await p.click('.tile.run');await W(400);
// phrases + remark
await p.click('[data-ph="Floating cells observed"]');await p.click('[data-ph="Suspected contamination"]');await T('phr:',async()=>await p.inputValue('#nt')+' | '+await p.isChecked('#dev'));
// close culture 00345 contaminated
await p.click('[data-closecu]');await W(200);await p.click('#clF input[value=Contaminated]+span');await p.click('#clF button[value=ok]');await W(600);
await T('closed head:',()=>p.$eval('#chead .ttl',e=>e.innerText));
await p.screenshot({path:'shots/v5rec.png'});
await p.check('input[name=ff][value=today]');await W(200);await T('today n:',()=>p.$$eval('#feed tr',r=>r.length));
// projects
await p.click('.rail a[data-v=projects]');await W(300);await p.click('#pjList [data-pj="EOB/EXP/07"]');await W(300);
await T('pj kpis:',()=>p.$$eval('#pjK .kpi',k=>k.map(x=>x.innerText.replace(/\s+/g,' '))));
await T('pj cultures:',()=>p.$$eval('#pjCu tr',r=>r.map(x=>x.innerText.replace(/\s+/g,' '))));
await T('pj tl:',()=>p.$$eval('#pjTl tr',r=>r.slice(0,6).map(x=>x.innerText.replace(/\s+/g,' '))));
await T('pj list legacy:',()=>p.$$eval('#pjList button',r=>r.filter(x=>!x.classList.contains('idle')).map(x=>x.innerText.replace(/\s+/g,' '))));
await p.screenshot({path:'shots/v5pj.png'});
await p.selectOption('#pjFa','Cell count');await W(100);await T('tl counts:',()=>p.$$eval('#pjTl tr:not(.dh)',r=>r.length));await p.selectOption('#pjFa','');
await p.click('#pjCu tr');await W(400);await T('growth:',()=>p.textContent('#bdS'));await p.screenshot({path:'shots/v5growth.png'});await p.click('#bdX');
await p.click('#pjCsv');await W(200);await T('pj csv lines:',async()=>(await p.evaluate(()=>window.__dl?.filename+' '+window.__dl?.data.split('\n').length)));
// overview
await p.click('.rail a[data-v=overview]');await W(300);await T('kpis:',()=>p.$$eval('#kpis .kpi',k=>k.map(x=>x.innerText.replace(/\s+/g,' '))));
await T('ov cu:',()=>p.$$eval('#ovCu tr',r=>r.map(x=>x.innerText.replace(/\s+/g,' '))));await p.screenshot({path:'shots/v5ov.png',fullPage:true});
await p.click('#ovCu tr');await W(300);await T('ov->record:',async()=>location=await p.evaluate(()=>location.hash+' '+document.querySelector('#chead .ttl').innerText));
// booking
await p.click('.rail a[data-v=booking]');await W(200);await T('booking pj default:',()=>p.inputValue('#bPj'));
await p.selectOption('#bInst','Flow cytometer');await p.fill('#bS','10:00');await p.click('[data-dur="120"]');await p.fill('#bWhy','NK phenotyping');await p.click('#bGo');await W(500);await T('booked:',()=>p.textContent('#bOkP'));
await p.click('#bCal [data-g]');await W(300);await T('mcp:',async()=>JSON.stringify(await p.evaluate(()=>window.__mcp)));
await p.fill('#bS','11:00');await p.fill('#bE','12:30');await p.click('#bGo');await W(500);await T('clash:',()=>p.textContent('#bMsg'));await p.screenshot({path:'shots/v5book.png'});
// tools
await p.click('.rail a[data-v=tools]');await p.fill('#hLive','52 48 55 50');await p.fill('#hDead','10');await p.fill('#hVol','10');await T('hemo:',()=>p.textContent('#hOut'));
await p.fill('#rR','15');await p.fill('#rG','300');await T('rcf:',()=>p.textContent('#rOut'));await p.screenshot({path:'shots/v5tools.png',fullPage:true});
// records
await p.click('.rail a[data-v=records]');await W(300);await T('records n:',()=>p.$$eval('#rows tr',r=>r.length));
await p.check('#fdev');await T('dev:',()=>p.$$eval('#rows tr',r=>r.map(x=>x.innerText.replace(/\s+/g,' ').slice(0,140))));await p.uncheck('#fdev');
await p.click('[data-cor]');await W(200);await p.fill('#corWhat','Volume was 50 mL');await p.click('#corF button[value=ok]');await W(500);await T('void rows:',()=>p.$$eval('#rows tr.void',r=>r.length));
await p.click('#exp');await W(200);await T('csv head:',async()=>(await p.evaluate(()=>window.__dl?.data||'')).split('\n').slice(0,2).join(' // ').slice(0,400));
await p.screenshot({path:'shots/v5audit.png'});
await T('db keys:',async()=>Object.keys(JSON.parse(await p.evaluate(()=>localStorage.getItem('__db')))).join(', '));
// mobile
const m=await b.newPage({viewport:{width:390,height:844}});await m.addInitScript(stub);await m.route('https://fonts.googleapis.com/**',r=>r.fulfill({body:''}));
m.on('pageerror',e=>errs.push('M:'+e.message));
await m.goto(URL+'#record');await m.waitForTimeout(600);await m.evaluate(()=>{localStorage.setItem('ccl.sel2',JSON.stringify({op:'Operator B'}));localStorage.setItem('ccl.opAt',Date.now())});
await m.reload();await m.waitForTimeout(600);await m.screenshot({path:'shots/v5mob.png'});await m.screenshot({path:'shots/v5mobfull.png',fullPage:true});
await m.goto(URL+'#projects');await m.waitForTimeout(500);await m.screenshot({path:'shots/v5mobpj.png',fullPage:true});
console.log('errors:',errs);await b.close()})();
