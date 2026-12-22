/* Frost cloud sync: Supabase Auth + private per-user progress + offline merge. */
(function(){
"use strict";
const M=window.FrostMerge,C=window.FROST_CLOUD||{};
const ready=/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(C.url||"")&&typeof C.key==="string"&&C.key.length>20;
const STATE="genai-career-lab-v1", AUTH="frost-cloud-session-v1", GUEST="frost-cloud-guest-v1", PREFIX="frost-cloud-account:";
const prefix=uid=>PREFIX+uid;
function read(key,fallback=null){try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}}
function write(key,value){localStorage.setItem(key,JSON.stringify(value))}
function cleanSession(v){return v&&typeof v.uid==="string"&&/^[a-f0-9-]{36}$/i.test(v.uid)&&typeof v.access==="string"&&typeof v.refresh==="string"&&Number.isFinite(v.expires)?v:null}
let session=ready?cleanSession(read(AUTH)):null, baseline=null,revision=0,busy=null,timer=null,pendingRender=false,status="Saved locally",conflicts=0,lastSync=null;
function pristine(){return {...fresh(),daily:{target:3,enabled:false,start:8,end:23,days:{}}}}
function current(){return M.copy(state)}
function accountData(){return session?read(prefix(session.uid),{}):{}}
function persist(){
 try{
  write(STATE,state);
  if(session)write(prefix(session.uid),{local:state,base:baseline,revision,lastSync,conflicts});
 }catch{toast("Local storage is full. Export a backup before continuing.");}
}
function restore(){
 if(!session)return;
 const data=accountData();
 if(M.valid(data.local))state=M.copy(data.local);
 else if(M.valid(state))state=M.copy(state);
 else state=pristine();
 baseline=M.valid(data.base)?M.copy(data.base):null;revision=Number.isSafeInteger(data.revision)?data.revision:0;
 lastSync=data.lastSync||null;conflicts=Number(data.conflicts)||0;
}
function statusText(s){status=s;const x=document.querySelector(".save-status");if(x)x.innerHTML='<i style="background:'+((s==="Synced")?"#16a181":s.includes("Offline")||s.includes("Error")?"#dc8c24":"#8b85ef")+'"></i> '+esc(s);
 const button=document.getElementById("cloudAccountButton");if(button){button.textContent=session?"☁ Sync":"☁ Sign in";button.title=status;button.setAttribute("aria-label",session?"Cloud sync: "+status:"Sign in to sync progress");}}
function renderSafe(){const active=document.activeElement;const dialog=document.getElementById("modal");if(dialog?.open||active?.matches?.("input,textarea,select")){pendingRender=true;return}pendingRender=false;render()}
function authRecord(answer){
 if(!answer?.access_token||!answer?.refresh_token||!answer?.user?.id)throw Error("Invalid sign-in response");
 return {uid:answer.user.id,email:answer.user.email||"",access:answer.access_token,refresh:answer.refresh_token,expires:Date.now()+1000*(Number(answer.expires_in)||3600)};
}
function authError(message,code,statusCode){let e=Error(message);e.code=code;e.status=statusCode;return e}
async function raw(path,opts={},token){
 if(!ready)throw authError("Cloud configuration needs to be completed","not_configured");
 const controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),15000);
 try{
  const headers={apikey:C.key,"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{}),...(opts.headers||{})};
  const resp=await fetch(C.url+path,{...opts,headers,signal:controller.signal});
  let data=null;const text=await resp.text();try{data=text?JSON.parse(text):null}catch{}
  if(!resp.ok)throw authError(data?.msg||data?.message||data?.error_description||("Request failed ("+resp.status+")"),data?.code||data?.error_code,resp.status);
  return data;
 }finally{clearTimeout(timeout)}
}
async function refreshSession(){
 if(!session)throw authError("Sign in required","auth");
 const previous=session.uid;
 const newData=await raw("/auth/v1/token?grant_type=refresh_token",{method:"POST",body:JSON.stringify({refresh_token:session.refresh})});
 if(!session||session.uid!==previous)throw authError("Account changed","auth");
 session=authRecord(newData);write(AUTH,session);return session.access;
}
async function access(){
 if(!session)throw authError("Sign in required","auth");
 if(session.expires-Date.now()<60000)return refreshSession();
 return session.access;
}
async function request(path,opts={}){
 let token=await access();
 try{return await raw(path,opts,token)}catch(e){
  if(e.status===401){token=await refreshSession();return raw(path,opts,token)}
  throw e;
 }
}
function guestHasChanges(s){let t=M.copy(s);if(t.daily?.days)for(const d of Object.keys(t.daily.days)){const r=t.daily.days[d];if(!r.actions?.length&&!r.complete)delete t.daily.days[d]}return !M.equal(t,pristine())}
function attach(record){
 const before=current();const old=read(prefix(record.uid),{});
 // A guest workspace is retained separately so a second account cannot inherit a signed-out user's progress.
 if(!session)write(GUEST,before);
 session=record;write(AUTH,record);
 if(M.valid(old.local))state=M.copy(old.local);
 else if(guestHasChanges(before)&&!confirm("Merge this device's existing local learning progress into your signed-in account? Choose Cancel to start with the cloud copy while retaining this guest workspace."))state=pristine();
 else state=before;
 baseline=M.valid(old.base)?M.copy(old.base):null;revision=old.revision||0;lastSync=old.lastSync||null;conflicts=Number(old.conflicts)||0;
 persist();closeModal();question=null;mock=null;view="dashboard";lessonId=null;render();statusText("Connecting…");sync();
}
function schedule(delay=1000){clearTimeout(timer);if(session&&ready)timer=setTimeout(()=>sync(),delay)}
async function syncOne(){
 if(!session||!ready)return;
 const owner=session.uid;
 if(navigator.onLine===false){statusText("Offline · saved locally");return}
 statusText("Syncing…");
 for(let attempt=0;attempt<4;attempt++){
  if(session?.uid!==owner)return;
  const rows=await request("/rest/v1/career_lab_progress?select=revision,payload,updated_at&user_id=eq."+encodeURIComponent(owner));
  const row=Array.isArray(rows)?rows[0]:null;
  if(row&&!M.valid(row.payload))throw Error("Cloud progress failed validation. Local data kept.");
  const local=current(),remote=row?row.payload:(baseline||pristine());
  if(!M.valid(local))throw Error("Local progress needs to be repaired. Export a backup.");
  const base=baseline||pristine();
  const result=M.reconcile(base,local,remote);
  if(!M.valid(result.value))throw Error("Merged progress failed validation. Local data kept.");
  let server=row;
  if(!row||!M.equal(result.value,row.payload)){
   try{
    const saved=await request("/rest/v1/rpc/career_lab_write",{method:"POST",body:JSON.stringify({p_expected:row?row.revision:0,p_payload:result.value})});
    server=Array.isArray(saved)?saved[0]:saved;
    if(!server||!M.valid(server.payload))throw Error("Cloud did not return a valid saved snapshot");
   }catch(e){if(e.code==="40001"||e.status===409)continue;throw e}
  }
  if(session?.uid!==owner)return;
  // Preserve edits made during the network round trip.
  const latest=current();
  const during=M.equal(latest,local)?{value:server.payload,conflicts:[]}:M.reconcile(local,latest,server.payload);
  if(result.conflicts.length||during.conflicts.length){
   conflicts=result.conflicts.length+during.conflicts.length;
   // Recoverable pre-merge cloud copy, if simultaneous edits conflict.
   try{write(prefix(owner)+":recovery",remote)}catch{}
  }
  baseline=M.copy(server.payload);revision=Number(server.revision);lastSync=Date.now();
  const changed=!M.equal(latest,during.value);
  state=M.copy(during.value);persist();
  statusText(M.equal(state,baseline)?"Synced":"Saved locally · syncing");
  if(changed)renderSafe();
  if(typeof nativeSync==="function")nativeSync();
  if(!M.equal(state,baseline))schedule(500);
  return;
 }
 throw Error("The cloud copy changed repeatedly. Your progress is saved locally; retry in a moment.");
}
function sync(){
 if(busy)return busy;
 if(!session||!ready)return Promise.resolve();
 busy=syncOne().catch(e=>{
  if(e.code==="auth"||e.status===401||e.status===400&&/refresh|token|session/i.test(e.message))statusText("Sign-in expired · local copy safe");
  else if(e.name==="AbortError"||navigator.onLine===false||e instanceof TypeError)statusText("Offline · saved locally");
  else statusText("Sync error · local copy safe");
  console.warn("Career Lab sync:",e.code||e.name||"sync error");
 }).finally(()=>{busy=null;});
 return busy;
}
function cloudModal(){
 if(!ready){modal("Cloud sync",'<p class="muted">Cloud sync is not configured yet. Your data remains on this device.</p>');return;}
 if(session){
  modal("Your cloud account",'<div class="note-panel"><strong>'+esc(session.email||"Signed-in account")+'</strong><p class="subtle">'+esc(status)+'</p><p class="tiny">'+(lastSync?"Last successful sync: "+esc(new Date(lastSync).toLocaleString()):"Waiting for the first successful sync.")+'</p></div><p class="subtle" style="margin-top:12px">Your learning state is private to this account. Progress syncs while the app is open; offline edits queue until you reconnect. Use the same account on your phone and PC.</p>'+(conflicts?'<p class="note-panel">Simultaneous edits of the same field were resolved in favor of your current device. A prior cloud copy is available for recovery.</p><button onclick="FrostCloud.recover()">Export prior cloud copy</button>':"")+'<div class="modal-actions"><button onclick="FrostCloud.signOut()">Sign out</button><button class="primary" onclick="FrostCloud.manual()">Sync now</button></div>');return;
 }
 modal("Sign in to sync",
 '<p class="subtle">One private learning account for your PC and Android app. New accounts may require email confirmation.</p><form id="frostAuthForm"><div class="field"><label for="frostEmail">Email address</label><input id="frostEmail" type="email" autocomplete="email" placeholder="you@example.com" required></div><div class="field"><label for="frostPassword">Password</label><input id="frostPassword" type="password" autocomplete="current-password" minlength="8" required placeholder="At least 8 characters"></div><p id="frostAuthMessage" class="subtle" role="status"></p><div class="row wrap"><button type="submit" class="primary" id="frostLogin">Sign in</button><button type="button" id="frostSignup" onclick="FrostCloud.authenticate(true)">Create account</button></div></form>');
 document.getElementById("frostAuthForm").addEventListener("submit",event=>{event.preventDefault();authenticate(false)});
}
async function authenticate(signup){
 const email=document.getElementById("frostEmail").value.trim(),p=document.getElementById("frostPassword"),password=p.value,msg=document.getElementById("frostAuthMessage"),login=document.getElementById("frostLogin"),create=document.getElementById("frostSignup");
 if(!email||!email.includes("@")||password.length<8){msg.textContent="Enter a valid email and a password of at least 8 characters.";return}
 login.disabled=create.disabled=true;msg.textContent=signup?"Creating your private account…":"Signing in…";
 try{
  const path=signup?"/auth/v1/signup?redirect_to="+encodeURIComponent("https://career-lab-frost.vercel.app/"):"/auth/v1/token?grant_type=password";
  const data=await raw(path,{method:"POST",body:JSON.stringify({email,password})});p.value="";
  if(data?.access_token)attach(authRecord(data));
  else if(signup){msg.textContent="Check your email for the confirmation link, then return here and sign in."}
  else throw Error("Sign-in did not return an account.");
 }catch(e){msg.textContent=e.message||"Sign-in failed. Check your internet connection."}
 finally{login.disabled=create.disabled=false}
}
async function signOut(){
 if(!session)return;
 await sync();
 if(!M.equal(state,baseline)&&!confirm("Some changes might not have reached the cloud. Sign out and keep this account’s offline copy on this device?"))return;
 const previous=session;persist();clearTimeout(timer);
 session=null;baseline=null;revision=0;lastSync=null;conflicts=0;try{localStorage.removeItem(AUTH)}catch{}
 const guest=read(GUEST);state=M.valid(guest)?guest:pristine();persist();question=null;mock=null;view="dashboard";lessonId=null;closeModal();render();statusText("Saved locally");
 // Don't wait for an online logout to protect the local session; global token invalidation is deliberately not requested.
 try{await raw("/auth/v1/logout?scope=local",{method:"POST"},previous.access)}catch{}
}
function recover(){
 if(!session)return;const prior=read(prefix(session.uid)+":recovery");if(!M.valid(prior))return toast("No recovery copy available");
 if(window.FrostAndroid?.exportBackup){window.FrostAndroid.exportBackup(JSON.stringify(prior,null,2));return}
 const url=URL.createObjectURL(new Blob([JSON.stringify(prior,null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=url;a.download="career-lab-cloud-recovery.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function manual(){sync().then(()=>{if(document.getElementById("modal")?.open){closeModal();cloudModal()}toast(status)})}
const oldSave=save;save=function(message,activity=false){oldSave(message,activity);if(session){persist();statusText("Saved locally · syncing");schedule()}};
const headers=document.querySelector(".header-actions");if(headers){const b=document.createElement("button");b.id="cloudAccountButton";b.className="cloud-button";b.type="button";b.onclick=cloudModal;headers.insertBefore(b,document.getElementById("settingsButton"));} 
restore();if(session){persist();render();statusText("Connecting…");sync()}else statusText("Saved locally");
function importLocal(){if(window.FrostAndroid?.importBackup){window.FrostAndroid.importBackup();return}document.getElementById("importFile").click()}
function receiveBackup(json){try{importData(new File([json],"career-lab-backup.json",{type:"application/json"}))}catch{toast("Invalid backup file")}}
window.FrostCloud={sync,manual,authenticate,signOut,recover,open:cloudModal,importLocal,receiveBackup};
window.addEventListener("online",()=>sync());
window.addEventListener("focus",()=>sync());
document.addEventListener("visibilitychange",()=>{if(!document.hidden)sync()});
document.addEventListener("focusout",()=>{if(pendingRender)setTimeout(renderSafe,150)});
window.addEventListener("storage",e=>{if(e.key===AUTH){const other=cleanSession(read(AUTH));if(other&&session&&other.uid===session.uid)session=other;}});
setInterval(()=>{if(session&&!document.hidden)sync()},15000);
// Ignore auth redirect fragments after the confirmation link; the app uses explicit email/password sign-in.
if(location.hash.includes("access_token=")||location.hash.includes("error_description="))history.replaceState(null,"",location.pathname+location.search);
})();
