'use strict';
window.labAccess=(()=>{
 let token='',expiry,touched=0,locked=false,started=false,notify=()=>{};
 const el=id=>document.getElementById(id);
 const state={users:[],user:null,docs:{},subscribe:f=>notify=f};
 const field=(label,id,kind='pin')=>{
  const l=document.createElement('label');l.textContent=label;
  const input=document.createElement('input');input.id=id;input.type='password';input.required=true;
  input.autocomplete='off';input.spellcheck=false;
  if(kind==='pin'){input.inputMode='numeric';input.pattern='[0-9]{6,12}';input.maxLength=12}
  l.append(input);return l
 };
 async function request(action,data={}){
  const response=await fetch('/api/'+action,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(data)});
  const result=await response.json();
  if(!response.ok){
   if(result.error?.startsWith('Session expired'))lock();
   throw Object.assign(Error(result.error),{access:true})
  }
  if(result.token)token=result.token;
  if(result.users)state.users=result.users;
  if(result.user)state.user=result.user;
  if(result.docs){state.docs=result.docs;notify(result.docs)}
  if(result.rev!=null)state.rev=result.rev;
  if(token&&action!=='poll'){clearTimeout(expiry);touched=Date.now();expiry=setTimeout(lock,300000)}
  return result
 }
 // Lock after five idle minutes. Reloading would silence running lab timers, so while any exist the page stays loaded behind a cover.
 function lock(){
  if(locked)return;locked=true;token='';clearTimeout(expiry);
  let timers=[];try{timers=JSON.parse(localStorage.getItem('ccl.timers'))||[]}catch{}
  if(!timers.length)return location.reload();
  const root=document.createElement('div');root.id='loginRoot';
  root.innerHTML='<div id="loginForm"><h1>Locked</h1><p>Lab timers are still running and will sound here.</p><div id="lockTimers"></div><button class="btn">Sign in</button></div>';
  root.querySelector('button').onclick=()=>location.reload();
  document.body.append(root);document.documentElement.classList.add('locked');
  const show=()=>{el('lockTimers').textContent=[...document.querySelectorAll('#tmini a')].map(a=>a.textContent).join(' · ')};
  show();setInterval(show,1000);root.querySelector('button').focus()
 }
 // Working in the page counts as activity, not only saving.
 for(const type of ['pointerdown','keydown'])window.addEventListener(type,()=>{if(token&&Date.now()-touched>30000){touched=Date.now();request('touch').catch(()=>{})}},true);
 function promptPin(title,detail,fields,submit,confirm='Continue'){
  return new Promise((resolve,reject)=>{
   const dialog=document.createElement('dialog');dialog.className='accessDialog';
   dialog.innerHTML='<form><h2></h2><p></p><div></div><p role="alert"></p><div class="act"><button class="btn"></button><button type="button" class="ghost">Cancel</button></div></form>';
   const form=dialog.firstChild,b=form.querySelector('.btn'),err=form.querySelector('[role=alert]');
   form.querySelector('h2').textContent=title;form.querySelector('p').textContent=detail;b.textContent=confirm;
   const nodes=fields.map(([label,id])=>field(label,id));
   form.querySelector('div').append(...nodes);document.body.append(dialog);
   let pending=false;
   const cancel=()=>{if(!pending){dialog.close();dialog.remove();reject(Object.assign(Error('Cancelled. No signature recorded.'),{access:true}))}};
   dialog.oncancel=e=>{e.preventDefault();cancel()};form.querySelector('.ghost').onclick=cancel;
   form.onsubmit=async ev=>{
    ev.preventDefault();if(pending)return;
    const inputs=Object.fromEntries(nodes.map(l=>[l.lastChild.id,l.lastChild.value]));
    pending=true;b.disabled=true;form.reset();
    try{
     if(inputs.repeat&&inputs.pin!==inputs.repeat)throw Error('PINs do not match.');
     const result=await submit(inputs);dialog.close();dialog.remove();resolve(result)
    }catch(e){err.textContent=e.message;pending=false;b.disabled=false;nodes[0].lastChild.focus()}
   };
   dialog.showModal();nodes[0].lastChild.focus()
  })
 }
 const pinField=[['Your PIN','pin']];
 const newFields=[['New PIN · 6–12 digits','pin'],['Repeat new PIN','repeat']];
 async function start(){
  const root=el('loginRoot');root.hidden=false;
  await request('roster');
  const select=el('loginName');
  for(const u of state.users)select.add(new Option(u.name,u.id));
  const admin=state.users.find(u=>u.admin);
  select.value=admin.ready?'':admin.id;
  function update(){
   const u=state.users.find(x=>x.id===select.value);
   const box=el('loginFields');box.replaceChildren();el('loginError').textContent='';
   el('loginContinue').disabled=!u;
   el('loginContinue').textContent=u&&!u.ready?'Activate and sign in':'Sign in';
   el('loginHint').textContent=!u?'Select your name to continue.':u.ready?'Use your personal PIN.':u.admin?'First sign-in for '+u.name+'. On the lab computer, open First-login.txt in the logbook data folder and paste the one-time code below.':'Ask '+admin.name+' for your personal activation code, then choose your own PIN.';
   if(u&&!u.ready)box.append(field('One-time activation code','loginCode','code'));
   if(u)box.append(field(u.ready?'PIN':'Choose a PIN · 6–12 digits','loginPin'));
   if(u&&!u.ready)box.append(field('Repeat PIN','loginRepeat'));
  }
  select.onchange=update;update();
  return new Promise(resolve=>{
   el('loginForm').onsubmit=async ev=>{
    ev.preventDefault();if(started)return;
    const id=select.value,pin=el('loginPin').value,code=el('loginCode')?.value.trim(),repeat=el('loginRepeat')?.value;
    update();select.disabled=true;el('loginContinue').disabled=true;started=true;
    try{
     if(repeat!==undefined&&pin!==repeat)throw Error('PINs do not match.');
     await request(code?'enroll':'login',{id,pin,code});
     root.remove();document.documentElement.classList.remove('locked');
     el('signOut').hidden=false;el('signOut').onclick=async()=>{try{await request('logout')}finally{location.reload()}};
     resolve()
    }catch(e){started=false;el('loginError').textContent=e.message;el('loginContinue').disabled=false;select.disabled=false}
   }
  })
 }
 state.ready=start().catch(e=>{el('loginError').textContent='Login service unavailable. Check that the logbook is running on the lab computer.';throw e});
 state.change=()=>promptPin('Change your PIN',state.user.name,[['Current PIN','old'],...newFields],v=>request('change',v),'Change PIN').then(()=>location.reload()).catch(()=>{});
 state.sign=async (entry,mutation)=>{
  const verify=entry.bookAction==='verify';
  const details=[state.user.name,entry.a,entry.q,entry.flask,entry.slot,entry.c,entry.b,entry.r,entry.reason,entry.n].filter(Boolean).join(' · ');
  return (await promptPin(verify?'Verify entry':'Sign entry',details,pinField,({pin})=>request('sign',{pin,entry,mutation}),verify?'Verify':'Sign and save')).entry
 };
 state.write=(key,value)=>key==='config/lab'?promptPin('Authorize directory change',state.user.name,pinField,({pin})=>request('write',{key,value,pin}),'Save changes'):request('write',{key,value});
 state.invite=async name=>{
  const u=state.users.find(x=>x.name===name);if(!u||u.admin)return;
  try{
   const {code}=await promptPin(u.ready?'Reset PIN':'Issue activation code',name+(u.ready?' · The old PIN stops working now. To block someone who has left, do not pass on the new code.':' · Replaces any unused code.'),pinField,({pin})=>request('invite',{id:u.id,pin}),'Issue code');
   const d=document.createElement('dialog');d.className='accessDialog';
   d.innerHTML='<h2></h2><p>Give this one-time code privately to the named operator. It expires in 24 hours.</p><input readonly aria-label="Activation code"><button class="btn">Done</button>';
   d.querySelector('h2').textContent=name;d.querySelector('input').value=code;
   d.querySelector('button').onclick=()=>d.close();d.onclose=()=>d.remove();document.body.append(d);d.showModal();d.querySelector('input').select()
  }catch{}
 };
 state.refresh=()=>request('sync');
 window.addEventListener('focus',()=>{if(token&&!document.querySelector('dialog[open]'))state.refresh().catch(()=>{})});
 // Colleagues' entries appear within a few seconds; the dot in the header turns off when the lab computer cannot be reached.
 setInterval(()=>{if(token&&!locked&&!document.hidden&&!document.querySelector('dialog[open]'))request('poll',{rev:state.rev}).then(()=>el('conn').classList.remove('off'),e=>{if(!e.access)el('conn').classList.add('off')})},4000);
 window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
 return state
})();
