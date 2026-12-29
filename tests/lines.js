// Cell line library: catalogue view, matching of lab names, and use in the culture forms.
const {stub}=require('./stub.js');const {chromium}=require('playwright');const fs=require('fs');fs.mkdirSync('shots',{recursive:true});
const URL='http://localhost:8765/index.html';
(async()=>{const b=await chromium.launch();const errs=[];
const T=async(l,f)=>{try{console.log(l,await f())}catch(e){console.log(l,'FAIL',e.message.split('\n')[0])}};
// 1. In "Claude" mode with a lab config (stub): lab names should match library entries
let p=await (await b.newContext({viewport:{width:1366,height:800}})).newPage();p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
await p.addInitScript(stub);await p.route('https://fonts.googleapis.com/**',r=>r.fulfill({body:''}));
await p.goto(URL+'#lines');await p.waitForTimeout(700);
await T('count:',()=>p.textContent('#lnN'));
await p.selectOption('#lnF','lab');await p.waitForTimeout(100);
await T('lab list:',()=>p.$$eval('#lnList button',r=>r.map(x=>x.querySelector('.code').textContent)));
await T('first detail:',()=>p.$eval('#lnDet .ttl',e=>e.innerText));
await p.click('#lnList button:has-text("SW620")');await p.waitForTimeout(150);
await T('SW620:',()=>p.$eval('#lnDet',e=>e.innerText.replace(/\s+/g,' ').slice(0,420)));
await T('atcc link:',()=>p.$eval('#lnDet a[href*="atcc"]',a=>a.href));
await p.screenshot({path:'shots/lines.png'});
await p.selectOption('#lnF','');await p.fill('#lnQ','ovary');await p.waitForTimeout(100);
await T('search ovary:',()=>p.$$eval('#lnList .code',r=>r.map(x=>x.textContent)));
await p.fill('#lnQ','');await p.selectOption('#lnF','S');await T('suspension:',()=>p.$$eval('#lnList .code',r=>r.length));
await p.selectOption('#lnF','');
// add K-562 to lab list, then start a culture of it
await p.click('#opp');await p.click('#opDl [data-v="Operator B"]');await p.waitForTimeout(100);
await p.click('#lnList button:has-text("K-562")');await p.click('[data-lnadd]');await p.waitForTimeout(400);
await T('k562 in lab:',async()=>await p.$eval('#lnDet .ttl',e=>e.innerText)+' | cfg '+JSON.parse(await p.evaluate(()=>localStorage.getItem('__db')))['config/lab'].cl.join(','));
await p.click('[data-lncu]');await p.waitForTimeout(200);
await T('new culture cl + hint:',async()=>await p.inputValue('#nCl')+' | '+await p.textContent('#nClHint'));
await p.selectOption('#nPj','LAB/EXP/04');await p.fill('#nB','77');await p.click('#cuOk');await p.waitForTimeout(600);
await T('culture head:',()=>p.$eval('#chead .meta',e=>e.innerText.replace(/\s+/g,' ')));
await p.click('.tile[data-a="Media change"]');await p.waitForTimeout(200);await T('media hint:',()=>p.$eval('#shBody .note',e=>e.textContent));await p.click('#shF button[value=cancel]');
await p.click('#chead [data-line]');await p.waitForTimeout(300);await T('header link ->',async()=>await p.evaluate(()=>location.hash)+' '+await p.$eval('#lnDet .ttl',e=>e.innerText)+' | '+await p.$eval('#lnDet .kpis',e=>e.innerText.replace(/\s+/g,' ')));
// library options in new-culture select
await p.click('.rail a[data-v=record]');await p.click('#cuNew');await p.waitForTimeout(200);
await T('select groups:',()=>p.$$eval('#nCl optgroup',g=>g.map(x=>x.label+' '+x.children.length)));await p.click('#cuF button[value=cancel]');
// 2. mobile
const m=await b.newPage({viewport:{width:390,height:844}});await m.addInitScript(stub);await m.route('https://fonts.googleapis.com/**',r=>r.fulfill({body:''}));m.on('pageerror',e=>errs.push('M:'+e.message));
await m.goto(URL+'#lines');await m.waitForTimeout(600);await m.screenshot({path:'shots/lines-mobile.png'});
console.log('errors:',errs);await b.close()})();
