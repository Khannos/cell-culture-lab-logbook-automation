const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),make=require('../server.cjs');
test('PIN enrollment, signatures and independent review',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'logbook-test-'));
 assert.throws(()=>make(dir),/operators\.example\.json/);
 fs.copyFileSync(path.join(__dirname,'../operators.example.json'),path.join(dir,'operators.json'));
 const {api,sql,backup}=make(dir);
 try{
 const users=api('roster').users;
 const admin=users.find(u=>u.admin),intern=users.find(u=>u.role==='Intern'),other=users.find(u=>!u.admin&&u.role==='Employee');
 assert.equal(admin.name,'Operator A');assert.equal(users.length,4);
 const pin=()=>String(require('node:crypto').randomInt(12000000,98000000));
 const p=pin(),q=pin(),r=pin();
 const t=api('enroll',{id:admin.id,code:fs.readFileSync(path.join(dir,'First-login.txt'),'utf8').trim(),pin:p}).token;
 const enroll=(u,a)=>{const {code}=api('invite',{pin:p,id:u.id},t);return api('enroll',{id:u.id,code,pin:a}).token};
 const it=enroll(intern,q),ot=enroll(other,r);
 assert.throws(()=>api('login',{id:admin.id,pin:q}));
 assert.throws(()=>api('invite',{pin:r,id:intern.id},ot));
 const sign=(token,pin,entry)=>api('sign',{pin,entry},token).entry;
 assert.throws(()=>sign(t,r,{a:'Example'}));
 const e=sign(t,p,{a:'Example',op:other.name});
 assert.equal(e.op,admin.name);
 const review={a:'Activity verified',bookAction:'verify',bookRef:e.id};
 assert.throws(()=>sign(t,p,review),/own work/);
 assert.throws(()=>sign(it,q,review),/Interns/);
 assert.equal(sign(ot,r,review).actor,other.id);
 assert.throws(()=>sign(ot,r,review));
 const st=sign(it,q,{a:'Documentation',work:'start'});
 assert.throws(()=>sign(t,p,{...review,bookRef:st.id}),/Finish/);
 const end=sign(it,q,{a:'Documentation – end',sessionId:st.id,work:'end'});
 assert.equal(sign(t,p,{...review,bookRef:st.id,reviewEnd:end.id}).actor,admin.id);
 assert.throws(()=>api('write',{key:'log/test',value:{}},ot));
 const count=()=>sql.prepare('SELECT count(*) AS n FROM entries').get().n;
 const before=count();
 const reg={pin:p,entry:{a:'Culture registered',cu:'example',c:'Demo',pj:'Test',b:'T1'},mutation:{type:'register',data:{cl:'Demo',pj:'Test',b:'T1'}}};
 assert.equal(api('sign',reg,t).docs['cultures/example'].op,admin.name);
 assert.throws(()=>api('sign',reg,t));assert.equal(count(),before+1);
 assert.throws(()=>api('write',{key:'cultures/example',value:{}},ot));
 const config={ops:users.map(x=>x.name),directory:[{name:intern.name,kind:'ops',role:'Intern'}]};
 assert.throws(()=>api('write',{key:'config/lab',value:config,pin:q},it));
 api('write',{key:'config/lab',value:config,pin:p},t);
 assert.equal(api('sync',{},it).user.verify,false);
 api('logout',{},ot);assert.throws(()=>api('sync',{},ot));
 assert.equal(api('login',{id:intern.id,pin:q}).user.verify,false);
 const ot2=api('login',{id:other.id,pin:r}).token;
 assert.deepEqual(api('touch',{},api('login',{id:intern.id,pin:q}).token),{});
 assert.throws(()=>sign(ot2,r,{a:'X',n:{x:1}}),/Invalid entry/);
 api('write',{key:'bookings/k1',value:{inst:'i'}},t);
 assert.throws(()=>api('write',{key:'bookings/k1',value:{inst:'j'}},ot2),/booking/);
 assert.throws(()=>api('write',{key:'bookings/k1',value:null},ot2),/booking/);
 const fresh=api('invite',{pin:p,id:other.id},t).code;
 assert.throws(()=>api('sync',{},ot2));assert.throws(()=>api('login',{id:other.id,pin:r}));
 api('enroll',{id:other.id,code:fresh,pin:q});
 assert.throws(()=>api('invite',{pin:p,id:admin.id},t));
 api('write',{key:'config/lab',value:{ops:users.map(x=>x.name),directory:[{name:intern.name,kind:'ops',role:'research intern'}]},pin:p},t);
 assert.equal(api('login',{id:intern.id,pin:q}).user.verify,false);
// Working together: clashes are refused, and polling shows others' work without keeping a session open.
 const at=api('login',{id:admin.id,pin:p}).token,bt=api('login',{id:other.id,pin:q}).token;
 sign(at,p,{a:'Instrument use – start',q:'Centrifuge'});
 assert.throws(()=>sign(bt,q,{a:'Instrument use – start',q:'Centrifuge'}),/already in use/);
 const own=sign(bt,q,{a:'Instrument use – start',q:'Microscope'});sign(bt,q,{a:'Instrument use – end',q:'Microscope',sessionId:own.id});sign(at,p,{a:'Instrument use – start',q:'Microscope'});
 const slot=(s,e)=>({inst:'Flow',s:'2027-01-05T'+s+':00.000Z',e:'2027-01-05T'+e+':00.000Z'});
 api('write',{key:'bookings/s1',value:slot('10:00','11:00')},at);
 assert.throws(()=>api('write',{key:'bookings/s2',value:slot('10:30','12:00')},bt),/just been booked/);
 api('write',{key:'bookings/s2',value:slot('11:00','12:00')},bt);
 const {rev,docs}=api('poll',{},bt);assert.ok(docs['bookings/s1']);assert.equal(api('poll',{rev},bt).docs,undefined);
 sign(at,p,{a:'Example'});assert.ok(api('poll',{rev},bt).docs);
 const now=Date.now;try{Date.now=()=>now()+200000;api('poll',{rev},bt);Date.now=()=>now()+301000;assert.throws(()=>api('poll',{rev},bt),/expired/)}finally{Date.now=now}
 const enc=backup(),key=path.join(dir,'backup.key'),out=path.join(dir,'restored.sqlite'),srv=path.join(__dirname,'../server.cjs');
 const restore=(box,to)=>require('node:child_process').spawnSync(process.execPath,[srv,'restore',box,key,to]).status;
 assert.ok(!fs.readFileSync(enc).includes('SQLite format')&&!fs.existsSync(path.join(dir,'backup.tmp')));
 const bad=fs.readFileSync(enc);bad[100]^=1;fs.writeFileSync(enc+'.bad',bad);assert.equal(restore(enc+'.bad',out),1);assert.ok(!fs.existsSync(out));
 assert.equal(restore(enc,out),0);assert.equal(restore(enc,out),1);
 const copy=new (require('node:sqlite').DatabaseSync)(out,{readOnly:true});assert.equal(copy.prepare('SELECT count(*) AS n FROM entries').get().n,count());copy.close();
 }finally{sql.close();fs.rmSync(dir,{recursive:true,force:true})}
});
test('Shared mode is encrypted and answers only to its own names',async()=>{
 const https=require('node:https'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'logbook-share-')),port=8793;
 fs.copyFileSync(path.join(__dirname,'../operators.example.json'),path.join(dir,'operators.json'));
 const {server,sql}=make(dir,port,['lab.example']);await new Promise(r=>server.listen(port,'127.0.0.1',r));
 const ca=fs.readFileSync(path.join(dir,'lab-certificate.crt'));
 const ask=(o={},h={})=>new Promise((ok,no)=>{const r=https.request({host:'127.0.0.1',port,ca,servername:'lab.example',path:'/api/roster',method:'POST',agent:false,headers:{Host:'lab.example:'+port,Origin:'https://lab.example:'+port,'Content-Type':'application/json',...h},...o},x=>{x.resume();ok(x.statusCode)});r.on('error',no);r.end('{}')});
 try{
  assert.equal(await ask(),200);
  assert.equal(await ask({},{Host:'evil.example:'+port}),403);assert.equal(await ask({},{Origin:'https://evil.example'}),400);
  await assert.rejects(ask({ca:undefined}));await assert.rejects(ask({servername:'other.example'}));
  assert.throws(()=>require('node:child_process').execFileSync('curl',['-sf','-m','3','--noproxy','*','http://127.0.0.1:'+port],{stdio:'ignore'}));
 }finally{server.closeAllConnections();server.close();sql.close();fs.rmSync(dir,{recursive:true,force:true})}
});
