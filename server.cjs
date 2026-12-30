'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http'),https=require('node:https');
const {DatabaseSync}=require('node:sqlite');
const {randomBytes,randomUUID,scryptSync,timingSafeEqual,createHash,createCipheriv,createDecipheriv,generateKeyPairSync,sign:signData,X509Certificate}=require('node:crypto');
const issue=()=>randomBytes(24).toString('base64url');
const digest=s=>createHash('sha256').update(s).digest('hex');
const derive=(pin,salt)=>scryptSync(pin,salt,32,{N:131072,r:8,p:1,maxmem:256*1024*1024});
const isIntern=role=>/\bintern\b/i.test(role);
function requireThat(ok,msg='Access denied.'){if(!ok)throw new Error(msg)}
// Backups may be copied elsewhere, so they are encrypted: iv (12) + tag (16) + AES-256-GCM data.
function seal(key,data){const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',key,iv),body=Buffer.concat([c.update(data),c.final()]);return Buffer.concat([iv,c.getAuthTag(),body])}
function unseal(key,box){const d=createDecipheriv('aes-256-gcm',key,box.subarray(0,12));d.setAuthTag(box.subarray(12,28));return Buffer.concat([d.update(box.subarray(28)),d.final()])}
const readKey=file=>Buffer.from(fs.readFileSync(file,'utf8').trim(),'base64url');
// Shared mode: the names and addresses this computer answers to on the lab network.
const hostNames=extra=>[os.hostname(),...extra,'localhost','127.0.0.1',...Object.values(os.networkInterfaces()).flat().filter(i=>i.family==='IPv4'&&!i.internal).map(i=>i.address)].map(n=>n.toLowerCase());
// A self-signed certificate made on this computer, so the private key never leaves it. It is not a CA: it can only vouch for these names.
function makeCertificate(names){
 const der=(tag,...parts)=>{const b=Buffer.concat(parts),n=b.length;return Buffer.concat([Buffer.from([tag,...(n<128?[n]:n<256?[129,n]:[130,n>>8,n&255])]),b])};
 const hex=s=>Buffer.from(s,'hex'),seq=(...p)=>der(48,...p),oid=s=>der(6,hex(s)),time=ms=>der(23,Buffer.from(new Date(ms).toISOString().replace(/^..|[-:T]|\.\d+/g,'')));
 const {privateKey,publicKey}=generateKeyPairSync('ec',{namedCurve:'P-256'}),alg=seq(oid('2a8648ce3d040302'));
 const who=seq(der(49,seq(oid('550403'),der(12,Buffer.from('Lab logbook '+names[0].slice(0,48))))));
 const san=names.map(n=>/^[\d.]+$/.test(n)?der(0x87,Buffer.from(n.split('.').map(Number))):der(0x82,Buffer.from(n)));
 const ext=(id,critical,value)=>seq(oid(id),...(critical?[hex('0101ff')]:[]),der(4,value));
 const body=seq(der(0xa0,hex('020102')),der(2,Buffer.concat([Buffer.from([1]),randomBytes(15)])),alg,who,seq(time(Date.now()-86400000),time(Date.now()+800*86400000)),who,publicKey.export({type:'spki',format:'der'}),
  der(0xa3,seq(ext('551d13',true,seq()),ext('551d0f',true,hex('03020780')),ext('551d25',false,seq(oid('2b06010505070301'))),ext('551d11',false,seq(...san)))));
 const cert=seq(body,alg,der(3,Buffer.from([0]),signData('sha256',body,privateKey)));
 return {key:privateKey.export({type:'pkcs8',format:'pem'}),cert:new X509Certificate(cert).toString()}
}
function certificate(folder,names){
 const k=path.join(folder,'certificate.key'),c=path.join(folder,'lab-certificate.crt');
 if(fs.existsSync(k)&&fs.existsSync(c)){const cert=fs.readFileSync(c,'utf8'),x=new X509Certificate(cert);if(Date.parse(x.validTo)>Date.now()&&x.checkHost(names[0]))return {key:fs.readFileSync(k,'utf8'),cert}}
 const made=makeCertificate(names);fs.writeFileSync(k,made.key,{mode:0o600});fs.writeFileSync(c,made.cert);return made
}
// share: null = this computer only, over http. An array (extra host names) = the lab network, over https.
function makeService(folder,port=8765,share=null){
 fs.mkdirSync(folder,{recursive:true,mode:0o700});
 const sql=new DatabaseSync(path.join(folder,'lab.sqlite'));
 sql.exec(`CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,name TEXT UNIQUE COLLATE NOCASE,role TEXT,admin INTEGER,salt TEXT,hash BLOB,invite TEXT,expires INTEGER,failures INTEGER DEFAULT 0,locked INTEGER DEFAULT 0);
 CREATE TABLE IF NOT EXISTS entries(seq INTEGER PRIMARY KEY,id TEXT UNIQUE,body TEXT);
 CREATE TABLE IF NOT EXISTS docs(key TEXT PRIMARY KEY,body TEXT);
 CREATE TABLE IF NOT EXISTS audit(at TEXT,actor TEXT,action TEXT,target TEXT);`);
 const get=(q,...args)=>sql.prepare(q).get(...args),run=(q,...args)=>sql.prepare(q).run(...args);
 const audit=(actor,action,target='')=>run('INSERT INTO audit VALUES(?,?,?,?)',new Date().toISOString(),actor,action,target);
 const folderCode=path.join(folder,'First-login.txt');
 const source=()=>fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
 if(!get('SELECT id FROM users LIMIT 1')){
  // First start: accounts come from a private file beside the database, never from the source code.
  const setup=path.join(folder,'operators.json');
  requireThat(fs.existsSync(setup),'First start: copy operators.example.json to '+setup+', enter your operators, then start again.');
  const {administrator,operators}=JSON.parse(fs.readFileSync(setup,'utf8').replace(/^\uFEFF/,''));
  requireThat(Array.isArray(operators)&&operators.every(o=>typeof o.name==='string'&&o.name.trim()),'operators.json: every operator needs a name.');
  requireThat(operators.some(o=>o.name===administrator&&!isIntern(o.role)),'operators.json: the administrator must be a listed operator and not an intern.');
  const code=issue();
  fs.writeFileSync(folderCode,code+'\n',{mode:0o600});
  sql.exec('BEGIN');
  for(const {name,role=''} of operators){
   const admin=+(name===administrator);
   run('INSERT INTO users(id,name,role,admin,invite,expires) VALUES(?,?,?,?,?,?)',randomUUID(),name,role,admin,admin?digest(code):null,admin?Date.now()+86400000:null)
  }
  sql.exec('COMMIT')
 }
 if(get('SELECT id FROM users WHERE admin=1 AND hash IS NULL AND expires<=?',Date.now())){
  const code=issue();fs.writeFileSync(folderCode,code+'\n',{mode:0o600});run('UPDATE users SET invite=?,expires=? WHERE admin=1',digest(code),Date.now()+86400000)
 }
 // One consistent copy per day, refreshed hourly while the server runs; the newest 30 are kept.
 function backup(){
  const dir=path.join(folder,'backups'),n=new Date(),day=[n.getFullYear(),String(n.getMonth()+1).padStart(2,'0'),String(n.getDate()).padStart(2,'0')].join('-');
  fs.mkdirSync(dir,{recursive:true,mode:0o700});
  const file=path.join(dir,'lab-'+day+'.sqlite.enc'),keyFile=path.join(folder,'backup.key');
  if(!fs.existsSync(keyFile))fs.writeFileSync(keyFile,randomBytes(32).toString('base64url')+'\n',{mode:0o600,flag:'wx'});
  const plain=path.join(folder,'backup.tmp');fs.rmSync(plain,{force:true});
  try{run('VACUUM INTO ?',plain);fs.writeFileSync(file+'.tmp',seal(readKey(keyFile),fs.readFileSync(plain)));fs.renameSync(file+'.tmp',file)}finally{fs.rmSync(plain,{force:true})}
  for(const old of fs.readdirSync(dir).filter(f=>/^lab-\d{4}-\d\d-\d\d\.sqlite\.enc$/.test(f)).sort().slice(0,-30))fs.unlinkSync(path.join(dir,old));
  return file
 }
 // Optional private starting settings (code prefix, cell lines, equipment...). Anything saved in the app wins.
 const preset=path.join(folder,'settings.json');
 if(fs.existsSync(preset))run('INSERT OR REPLACE INTO docs VALUES(?,?)','config/lab',JSON.stringify({...JSON.parse(fs.readFileSync(preset,'utf8').replace(/^\uFEFF/,'')),...JSON.parse(get('SELECT body FROM docs WHERE key=?','config/lab')?.body||'{}')}));
 const sessions=new Map();
 const list=()=>sql.prepare('SELECT id,name,role,admin,hash IS NOT NULL AS ready FROM users ORDER BY rowid').all();
 const records=()=>sql.prepare('SELECT body FROM entries ORDER BY seq').all().map(r=>JSON.parse(r.body));
 const byId=id=>get('SELECT * FROM users WHERE id=?',id);
 const profile=u=>({id:u.id,name:u.name,admin:!!u.admin,role:u.role,verify:!isIntern(u.role)});
 function check(u,pass,enroll=false){
  requireThat(u&&u.locked<=Date.now(),'Account unavailable. Wait 15 minutes after five failed attempts.');
  const match=typeof pass==='string'&&pass.length<=128&&(enroll?
   u.invite&&u.expires>Date.now()&&digest(pass.trim())===u.invite:
   u.hash&&timingSafeEqual(derive(pass,u.salt),u.hash));
  if(!match){
   const fail=u.failures+1;
   run('UPDATE users SET failures=?, locked=? WHERE id=?',fail>=5?0:fail,fail>=5?Date.now()+900000:0,u.id);
   audit(u.id,'Failed authentication');
   throw Error(enroll?'Invalid or expired activation code.':'Incorrect PIN or inactive account.')
  }
  run('UPDATE users SET failures=0,locked=0 WHERE id=?',u.id)
 }
 function changePin(u,pin){
  requireThat(typeof pin==='string'&&/^\d{6,12}$/.test(pin)&&! /^(\d)\1+$/.test(pin)&&!('01234567890123456789'.includes(pin)||'98765432109876543210'.includes(pin)),'Choose 6–12 digits without simple sequences or repeated digits.');
  const salt=issue();
  run('UPDATE users SET salt=?,hash=?,invite=NULL,expires=NULL WHERE id=?',salt,derive(pin,salt),u.id);
  for(const [token,s] of sessions)if(s.id===u.id)sessions.delete(token);
  audit(u.id,'PIN set');
  if(u.admin&&fs.existsSync(folderCode))fs.unlinkSync(folderCode)
 }
 function snapshot(){
  const docs=Object.fromEntries(sql.prepare('SELECT * FROM docs').all().map(r=>[r.key,JSON.parse(r.body)]));
  for(const e of records()){
   const d=new Date(e.t),key=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
   docs['log/'+e.actor]={joined:e.t};
   (docs['log/'+e.actor+'/d/'+key]??={m:key.slice(0,7),e:[]}).e.push(e)
  }
  return docs
 }
 function sign(u,input){
  const e={...input};requireThat(typeof e.a==='string'&&e.a.trim().length&&e.a.length<=160);
  requireThat(Object.values(e).every(v=>v==null||['number','boolean'].includes(typeof v)||typeof v==='string'&&v.length<=4000),'Invalid entry.');
  for(const key of ['void','byNo','amNo','no','u','by','verified','verifiedBy','signature','admin','reviewer','actor','t','id','op','employeeId'])delete e[key];
  const all=records(),find=id=>all.find(x=>x.id===id),valid=id=>find(id)&&!all.some(x=>x.am===id);
  const lab=JSON.parse(get('SELECT body FROM docs WHERE key=?','config/lab')?.body||'{}');
  if(!e.am&&['Hood use – start','Instrument use – start'].includes(e.a)){
   const open=all.find(x=>x.q===e.q&&['Hood use – start','Instrument use – start'].includes(x.a)&&valid(x.id)&&!all.some(y=>y.sessionId===x.id&&valid(y.id)));
   requireThat(!open,e.q+' is already in use by '+open?.op+'.')
  }
  e.employeeId=lab.directory?.find(r=>r.kind==='ops'&&r.name===u.name)?.code||'';
  if(e.bookRef||e.bookAction||e.a==='Activity verified'){
   const target=find(e.bookRef);
   requireThat(target&&valid(target.id)&&!target.bookRef&&!e.am,'Select a current entry.');
   requireThat(['verify','note'].includes(e.bookAction));
   const related=all.filter(x=>x.bookRef===target.id);
   const end=all.find(x=>(x.sessionId===target.id&&['Hood use – end','Instrument use – end'].includes(x.a)||x.work==='end'&&x.sessionId===target.id||x.previous===target.id&&['out','discard'].includes(x.move))&&valid(x.id));
   if(e.bookAction==='verify'){
    requireThat(!isIntern(u.role),'Interns cannot verify entries.');
    requireThat(target.actor!==u.id&&end?.actor!==u.id,'You cannot verify your own work.');
    requireThat(!['Hood use – start','Instrument use – start'].includes(target.a)&&target.work!=='start'&&target.move!=='in'||end,'Finish the activity before verification.');
    requireThat((end?.id||'')===(e.reviewEnd||'')&&(related.at(-1)?.id||'')===(e.reviewVersion||''),'The activity changed. Review it again.');
    requireThat(related.at(-1)?.bookAction!=='verify','This entry has already been verified.');
   }else requireThat(typeof e.n==='string'&&e.n.trim());
   const note=e.n,action=e.bookAction;
   for(const key of Object.keys(e))delete e[key];
   Object.assign(e,{bookRef:target.id,bookAction:action,reviewEnd:end?.id,reviewVersion:related.at(-1)?.id,a:action==='verify'?'Activity verified':'Logbook remark',n:action==='note'?note:'',r:'Linked to '+target.id,q:target.q,cu:target.cu,c:target.c,pj:target.pj,b:target.b})
  }else{
   if(e.am)requireThat(valid(e.am)&&find(e.am).actor===u.id&&!find(e.am).bookRef&&!find(e.am).flask&&!find(e.am).work&&e.why?.trim(),'Corrections require your own original entry and a reason.');
   if(e.sessionId){
    const start=find(e.sessionId);
    requireThat(start?.actor===u.id&&valid(start.id)&&!all.some(x=>x.sessionId===start.id),'Invalid or closed session.');
    requireThat(start.work==='start'?e.work==='end':start.q===e.q&&((start.a==='Hood use – start'&&e.a==='Hood use – end')||(start.a==='Instrument use – start'&&e.a==='Instrument use – end')));
    e.durationMs=Date.now()-Date.parse(start.t)
   }
   if(e.move){
    const positions=new Map();
    for(const x of all)if(x.move)positions.set(x.flask,x);
    const old=positions.get(e.flask);
    requireThat(typeof e.flask==='string'&&['in','out','discard'].includes(e.move)&&(!old?e.move==='in'&&!e.previous:old.id===e.previous&&old.cu===e.cu&&old.move!=='discard'&&(e.move==='discard'||old.move!==e.move)),'Flask status changed.');
    if(e.move==='in')requireThat(![...positions.values()].some(x=>x.move==='in'&&x.slot===e.slot&&x.q===e.q),'This position is occupied.')
   }
  }
  Object.assign(e,{id:randomUUID(),t:new Date().toISOString(),op:u.name,actor:u.id});
  run('INSERT INTO entries(id,body) VALUES(?,?)',e.id,JSON.stringify(e));return e
 }
 function applyChange(e,m){
  if(!m)return;
  requireThat(!e.bookRef&&!e.am&&!e.work&&!e.flask);
  const read=key=>JSON.parse(get('SELECT body FROM docs WHERE key=?',key)?.body||'null');
  const put=(key,v)=>run('INSERT OR REPLACE INTO docs VALUES(?,?)',key,JSON.stringify(v));
  if(['register','edit','close'].includes(m.type)){
   requireThat(/^[a-z0-9-]+$/i.test(e.cu));
   const key='cultures/'+e.cu,prior=read(key);
   if(m.type==='close'){
    requireThat(e.a==='Culture closed'&&prior&&prior.st!=='closed');
    put(key,{...prior,st:'closed',why:e.reason,closedAt:e.t,closedBy:e.op});return
   }
   const adding=m.type==='register';
   requireThat(adding?!prior&&e.a==='Culture registered':prior&&prior.st!=='closed'&&e.a==='Culture details changed');
   const fields=Object.fromEntries(['pj','b','cl','obj','p0','src','d0'].map(k=>[k,String(m.data[k]||'')]));
   requireThat(fields.cl===e.c&&fields.pj===e.pj&&fields.b===(e.b||''));
   if(fields.b)requireThat(!sql.prepare("SELECT key,body FROM docs WHERE key LIKE 'cultures/%'").all().some(r=>{const c=JSON.parse(r.body);return r.key!==key&&c.st!=='closed'&&c.b===fields.b}),'Active batch already exists.');
   put(key,{...(prior||{op:e.op,by:e.actor,at:e.t,st:'active'}),...fields});return
  }
  if(m.type==='freeze'){
   if(e.vials>0&&Number.isFinite(e.vials))put('cryo/'+randomUUID(),{cl:e.c||'',p:e.p||'',b:e.b||'',pj:e.pj||'',cu:e.cu||'',vials:e.vials,left:e.vials,cpv:e.cpv||null,loc:e.loc||'',t:e.t,op:e.op,by:e.actor,eid:e.id});
   return
  }
  if(m.type==='thaw'&&!e.ref)return;
  const key='cryo/'+e.ref,prior=read(key);requireThat(prior);
  if(m.type==='thaw'){requireThat(prior.left>0);put(key,{...prior,left:prior.left-1});return}
  requireThat(m.type==='adjust'&&prior.left===m.expected&&Number.isInteger(m.left)&&m.left>=0);
  put(key,{...prior,left:m.left,vials:Math.max(m.left,prior.vials),loc:e.loc||''})
 }
 function api(action,b,token){
  if(action==='roster')return {users:list()};
  if(action==='login'||action==='enroll'){
   const u=byId(b.id);check(u,action==='login'?b.pin:b.code,action==='enroll');
   if(action==='enroll')changePin(u,b.pin);
   const key=issue();sessions.set(key,{id:u.id,at:Date.now()});audit(u.id,'Login');
   return {token:key,user:profile(u),docs:snapshot(),users:list()}
  }
  const s=sessions.get(token);
  requireThat(s&&Date.now()-s.at<300000,'Session expired. Sign in again.');
  const u=byId(s.id);
  // Live updates for other people's work. Polling is not activity, so it must not keep the session open.
  // shortcut: sends every record after a change, page it when the log reaches tens of thousands of entries.
  if(action==='poll'){const rev=get('SELECT total_changes() AS n').n;return rev===b.rev?{rev}:{rev,docs:snapshot(),users:list(),user:profile(u)}}
  s.at=Date.now();
  if(action==='touch')return {};
  if(action==='logout'){sessions.delete(token);audit(u.id,'Logout');return {}}
  if(action==='sync')return {docs:snapshot(),users:list(),user:profile(u)};
  if(action==='sign'){check(u,b.pin);sql.exec('BEGIN IMMEDIATE');let entry;try{entry=sign(u,b.entry);applyChange(entry,b.mutation);sql.exec('COMMIT')}catch(e){sql.exec('ROLLBACK');throw e}return {entry,docs:snapshot()}}
  if(action==='change'){check(u,b.old);changePin(u,b.pin);return {}}
  if(action==='invite'){
   requireThat(u.admin);check(u,b.pin);const target=byId(b.id);
   requireThat(target&&!target.admin,'The administrator account cannot be reset here.');
   // Clearing the PIN and sessions also blocks a leaver: simply do not pass on the code.
   const code=issue();run('UPDATE users SET salt=NULL,hash=NULL,invite=?,expires=?,locked=0,failures=0 WHERE id=?',digest(code),Date.now()+86400000,target.id);
   for(const [k,x] of sessions)if(x.id===target.id)sessions.delete(k);
   audit(u.id,target.hash?'PIN reset':'Activation issued',target.id);return {code}
  }
  if(action==='write'){
   const {key,value}=b;requireThat(typeof key==='string');
   if(key==='config/lab'){
    requireThat(u.admin,'Only the administrator can edit the directory.');check(u,b.pin);
    requireThat(Array.isArray(value.ops)&&Array.isArray(value.directory));
    const remaining=new Set(value.ops);
    const changes=list().map(old=>{
     const rec=value.directory.find(x=>x.kind==='ops'&&(x.name===old.name||x.aliases?.includes(old.name)));
     const name=rec?.name||old.name,role=rec?.role??old.role;
     requireThat(remaining.delete(name)&&(!old.admin||name===old.name&&!isIntern(role)),'Keep existing accounts and the administrator identity.');
     return {old,name,role}
    });
    sql.exec('BEGIN');
    try{
     for(const {old,name,role} of changes){
      if(name===old.name&&role===old.role)continue;
      run('UPDATE users SET name=?,role=? WHERE id=?',name,role,old.id);
      audit(u.id,'Updated '+name+' / '+role,old.id);
      for(const [k,x] of sessions)if(x.id===old.id&&x.id!==u.id)sessions.delete(k)
     }
     for(const name of remaining){
      const role=value.directory.find(x=>x.kind==='ops'&&x.name===name)?.role||'';
      run('INSERT INTO users(id,name,role,admin) VALUES(?,?,?,0)',randomUUID(),name,role);audit(u.id,'Added operator',name)
     }
     run('INSERT OR REPLACE INTO docs VALUES(?,?)',key,JSON.stringify(value));sql.exec('COMMIT')
    }catch(err){sql.exec('ROLLBACK');throw err}
   }else{
    requireThat(/^(bookings|tasks)\/[a-zA-Z0-9_-]+$/.test(key));
    requireThat(value===null||typeof value==='object'&&!Array.isArray(value));
    const by=JSON.parse(get('SELECT body FROM docs WHERE key=?',key)?.body||'{}').by;
    requireThat(key.startsWith('tasks/')||!by||by===u.id||u.admin,'Only the person who booked or the administrator can change this booking.');
    if(value&&key.startsWith('bookings/')){
     const clash=sql.prepare("SELECT key,body FROM docs WHERE key LIKE 'bookings/%'").all().filter(r=>r.key!==key).map(r=>JSON.parse(r.body)).find(x=>x.inst===value.inst&&x.s<value.e&&x.e>value.s);
     requireThat(!clash,value.inst+' has just been booked by '+clash?.op+'. Choose another time.')
    }
    if(value===null){run('DELETE FROM docs WHERE key=?',key)}
    else{
     const old=JSON.parse(get('SELECT body FROM docs WHERE key=?',key)?.body||'{}');
     if('op' in value)value.op=old.op||u.name;
     if('closedBy' in value)value.closedBy=u.name;
     value.by=old.by||u.id;
     run('INSERT OR REPLACE INTO docs VALUES(?,?)',key,JSON.stringify(value))
    }
    audit(u.id,'Document update',key)
   }
   return {docs:snapshot(),users:list()}
  }
  throw Error('Unknown request.')
 }
 const handle=async(req,res)=>{
  const host=String(req.headers.host).toLowerCase(),origin=(share?'https://':'http://')+host;
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Frame-Options','DENY');res.setHeader('X-Content-Type-Options','nosniff');
  if(!(share?hostNames(share):['127.0.0.1']).includes(host.slice(0,-(':'+port).length))||!host.endsWith(':'+port)){res.writeHead(403);return res.end()}
  if(req.method==='GET'&&['/','/index.html','/auth.js'].includes(req.url)){
   const js=req.url==='/auth.js';
   res.setHeader('Content-Type',js?'text/javascript; charset=utf-8':'text/html; charset=utf-8');
   if(js)return res.end(fs.readFileSync(path.join(__dirname,'auth.js')));
   const page=source().replace('<html lang="en">','<html lang="en" class="locked">').replace('<!-- AUTH -->','<script src="/auth.js"></script>');
   // Only the page's own scripts may run, and nothing can be loaded from or sent to another site.
   const own=[...page.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>"'sha256-"+createHash('sha256').update(m[1]).digest('base64')+"'").join(' ');
   res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self' "+own+"; style-src 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'");
   return res.end(page)
  }
  res.setHeader('Content-Type','application/json');
  try{
   requireThat(req.method==='POST'&&req.url.startsWith('/api/')&&req.headers.origin===origin&&req.headers['content-type']==='application/json');
   let text='';req.setEncoding('utf8');for await(const chunk of req){text+=chunk;requireThat(text.length<250000)}
   const out=api(req.url.slice(5),JSON.parse(text),req.headers.authorization?.slice(7));res.end(JSON.stringify(out))
  }catch(err){res.writeHead(400);res.end(JSON.stringify({error:err.code?'Could not save the change.':err.message}))}
 };
 const server=share?https.createServer({...certificate(folder,hostNames(share)),minVersion:'TLSv1.2'},handle):http.createServer(handle);
 return {server,api,sql,backup}
}
if(require.main===module&&process.argv[2]==='restore'){
 // node server.cjs restore <backup.enc> <backup.key> <new.sqlite>   ('wx' never overwrites a database)
 const [box,key,out]=process.argv.slice(3);
 try{fs.writeFileSync(out,unseal(readKey(key),fs.readFileSync(box)),{flag:'wx',mode:0o600});console.log('Restored to '+out)}
 catch(e){console.error('Not restored: '+(e.code==='EEXIST'?out+' already exists.':'wrong key, or the file is damaged or was changed.'));process.exitCode=1}
}else if(require.main===module){
 // node server.cjs                      this computer only
 // node server.cjs share [other names]  everyone on the lab network, encrypted
 const share=process.argv[2]==='share'?process.argv.slice(3):null,port=share?8443:8765;
 try{
  const lab=makeService(process.env.LOGBOOK_DATA||path.join(process.env.LOCALAPPDATA||__dirname,'LabLogbook'),port,share);
  const save=()=>{try{lab.backup()}catch(e){console.error('Backup failed: '+e.message)}};
  lab.server.on('error',e=>{console.error(e.code==='EADDRINUSE'?'The logbook is already running on this computer.':e.message);process.exit(1)});
  lab.server.listen(port,share?'0.0.0.0':'127.0.0.1',()=>{console.log(share?'Lab logbook is running. Colleagues open:\n'+hostNames(share).filter(n=>!['localhost','127.0.0.1'].includes(n)).map(n=>'  https://'+n+':'+port).join('\n'):'Lab logbook listening on http://127.0.0.1:'+port);save();setInterval(save,3600000)})
 }catch(e){console.error(e.message);process.exitCode=1}
}
module.exports=makeService;
