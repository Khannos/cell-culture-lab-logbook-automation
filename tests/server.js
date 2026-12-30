// Lab server in a real browser: activation, signed entries, flasks, verification, remarks, and the idle lock with a running timer.
const {chromium}=require('playwright'),fs=require('fs'),os=require('os'),path=require('path'),assert=require('assert/strict'),make=require('../server.cjs');
fs.mkdirSync(path.join(__dirname,'shots'),{recursive:true});
(async()=>{const dir=fs.mkdtempSync(path.join(os.tmpdir(),'logbook-ui-'));fs.copyFileSync(path.join(__dirname,'../operators.example.json'),path.join(dir,'operators.json'));
fs.writeFileSync(path.join(dir,'settings.json'),JSON.stringify({code:'acme/x-',cl:['HeLa'],obj:['Private objective']}));
const port=8791,lab=make(dir,port);await new Promise(r=>lab.server.listen(port,'127.0.0.1',r));
const b=await chromium.launch(),errs=[];const shot=(p,n)=>p.screenshot({path:path.join(__dirname,'shots',n+'.png')});
const open=async(vp)=>{const c=await b.newContext({viewport:vp||{width:1366,height:800}}),p=await c.newPage();p.setDefaultTimeout(8000);p.on('pageerror',e=>errs.push(e.message));p.on('dialog',d=>{errs.push('browser dialog: '+d.message());d.dismiss()});await p.route('https://fonts.googleapis.com/**',r=>r.fulfill({body:''}));return p};
const url='http://127.0.0.1:'+port+'/',A='48215930',B='73920461';
const pin=async(p,v)=>{await p.fill('.accessDialog input',v);await p.click('.accessDialog .btn');await p.waitForSelector('.accessDialog',{state:'detached'});await p.waitForTimeout(250)};
const enroll=async(p,name,code,v)=>{await p.goto(url);await p.selectOption('#loginName',{label:name});await p.fill('#loginCode',code);await p.fill('#loginPin',v);await p.fill('#loginRepeat',v);await p.click('#loginContinue');await p.waitForSelector('#signOut:visible');await p.waitForTimeout(400)};
try{
const p=await open();await p.clock.install();
await enroll(p,'Operator A',fs.readFileSync(path.join(dir,'First-login.txt'),'utf8').trim(),A);await shot(p,'server-dashboard');await p.evaluate(()=>{const s=document.createElement('script');s.textContent='window.__injected=1';document.body.append(s);document.body.insertAdjacentHTML('beforeend','<img src=x onerror="window.__injected=1">')});await p.waitForTimeout(200);assert.equal(await p.evaluate(()=>window.__injected),undefined);console.log('1 administrator activated; injected scripts blocked');
await p.goto(url+'#admin').catch(()=>{});await p.click('[data-invite="Operator B"]');await p.fill('.accessDialog input',A);await p.click('.accessDialog .btn');await p.waitForSelector('[aria-label="Activation code"]');
const code=await p.inputValue('[aria-label="Activation code"]');await p.click('.accessDialog .btn');console.log('2 activation code issued');
await shot(p,'server-admin');
await p.click('.rail a[data-v=record]');await p.click('#lineDirectory summary');await p.click('[data-quick-line="HeLa"]');await p.click('#choiceButtons [data-pick="0"]');await pin(p,A);
assert.match(await p.textContent('#chead'),/ACME\/X-00001/);console.log('3 culture registered');
await p.click('.rail a[data-v=flasks]');await p.click('[data-put="Shelf 1 / 1"]');await pin(p,A);await p.click('[data-put="Shelf 1 / 2"]');await pin(p,A);
assert.equal(await p.$$eval('.positions .occupied',x=>x.length),2);await shot(p,'server-flasks');await p.click('[data-take]');await pin(p,A);
assert.equal(await p.$$eval('.positions .occupied',x=>x.length),1);console.log('4 flasks in and out');
await p.click('.rail a[data-v=dashboard]');await p.click('[data-use="Centrifuge"]');await pin(p,A);await p.clock.fastForward(60000);await p.click('[data-use="Centrifuge"]');await pin(p,A);console.log('5 instrument session');
await p.click('.rail a[data-v=logbook]');assert.equal(await p.$$eval('[data-verify]',x=>x.length),0);await p.click('[data-book-note]');await p.click('#choiceButtons button:has-text("Other remark")');await p.fill('#choiceText','Bulb replaced');await p.click('#choiceButtons [data-pick]');await pin(p,A);
assert.match(await p.textContent('#bookBody'),/Bulb replaced/);console.log('6 typed remark; own entries cannot be verified');
const q=await open();await enroll(q,'Operator B',code,B);await q.click('.rail a[data-v=logbook]');await q.waitForSelector('[data-verify]');const n=await q.$$eval('[data-verify]',x=>x.length);assert.ok(n>0);
await q.click('[data-verify]');await q.click('#choiceButtons .btn');await pin(q,B);assert.equal(await q.$$eval('[data-verify]',x=>x.length),n-1);await shot(q,'server-logbook');console.log('7 verified by a second operator');
await p.click('.rail a[data-v=dashboard]');await p.click('[data-use="Microscope"]');await pin(p,A);await q.waitForFunction(()=>/Microscope/.test(document.querySelector('#bookBody').textContent),null,{timeout:9000});console.log('7b appears on the colleague\'s screen without reloading');
await p.click('#timerDock');await p.click('#timerPopup [data-tp="Incubate|30"]');await p.click('#timerBack');
await p.clock.fastForward(200000);await p.click('.rail a[data-v=record]');await p.waitForTimeout(300);await p.clock.fastForward(200000);assert.equal(await p.locator('#lockTimers').count(),0);console.log('8 activity keeps the session open');
await p.clock.fastForward(310000);await p.clock.runFor(1500);assert.match(await p.textContent('#lockTimers'),/Incubate/);assert.equal(await p.isVisible('.rail'),false);await p.clock.fastForward(1800000);await p.clock.runFor(2000);assert.match(await p.textContent('#lockTimers'),/Done/);await shot(p,'server-locked');console.log('9 locked with the timer still counting');
const m=await open({width:390,height:844});await m.goto(url);await m.selectOption('#loginName',{label:'Operator B'});await m.fill('#loginPin',B);await m.click('#loginContinue');await m.waitForSelector('#signOut:visible');await m.waitForTimeout(400);
for(const v of ['dashboard','record','flasks','logbook']){await m.evaluate(v=>location.hash=v,v);await m.waitForTimeout(250);await shot(m,'server-m-'+v);assert.ok(await m.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),v+' overflows on a phone')}console.log('10 phone layout');
}catch(e){errs.push(e.message);process.exitCode=1}
console.log('errors:',errs);await b.close();lab.server.close();lab.server.closeAllConnections();lab.sql.close();fs.rmSync(dir,{recursive:true,force:true})})();
