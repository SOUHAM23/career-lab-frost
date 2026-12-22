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
let session=ready?cleanSession(read(AUTH)):null, baseline=null,revision=0,busy=null,timer=null,pendingRender=false,status="Saved locally",conflicts=0,lastSync=null,username=null,profileGeneration=0,claimAttempted=false;
const canonicalUsername=v=>String(v||"").trim().replace(/^@/,"").toLowerCase();
const validUsername=v=>typeof v==="string"&&/^[a-z0-9][a-z0-9_]{2,23}$/.test(v);
function pristine(){return {...fresh(),daily:{target:3,enabled:false,start:8,end:23,days:{}}}}
function current(){return M.copy(state)}
function accountData(){return session?read(prefix(session.uid),{}):{}}
function persist(){
 try{
  write(STATE,state);
  if(session)write(prefix(session.uid),{local:state,base:baseline,revision,lastSync,conflicts,username});
 }catch{toast("Local storage is full. Export a backup before continuing.");}
}
function restore(){
 if(!session)return;
 const data=accountData();
 if(M.valid(data.local))state=M.copy(data.local);
 else if(M.valid(state))state=M.copy(state);
 else state=pristine();
 baseline=M.valid(data.base)?M.copy(data.base):null;revision=Number.isSafeInteger(data.revision)?data.revision:0;
 lastSync=data.lastSync||null;conflicts=Number(data.conflicts)||0;username=validUsername(data.username)?data.username:null;
}
function statusText(s){status=s;const x=document.querySelector(".save-status");if(x)x.innerHTML='<i style="background:'+((s==="Synced")?"#16a181":s.includes("Offline")||s.includes("Error")?"#dc8c24":"#8b85ef")+'"></i> '+esc(s);
 const button=document.getElementById("cloudAccountButton");if(button){button.textContent=session?"☁ Sync":"☁ Sign in";button.title=status;button.setAttribute("aria-label",session?"Cloud sync: "+status:"Sign in to sync progress");}}
function renderSafe(){const active=document.activeElement;const dialog=document.getElementById("modal");if(dialog?.open||active?.matches?.("input,textarea,select")){pendingRender=true;return}pendingRender=false;render()}
function authRecord(answer){
 if(!answer?.access_token||!answer?.refresh_token||!answer?.user?.id)throw Error("Invalid sign-in response");
 return {uid:answer.user.id,email:answer.user.email||"",access:answer.access_token,refresh:answer.refresh_token,expires:Date.now()+1000*(Number(answer.expires_in)||3600),requestedUsername:canonicalUsername(answer.user.user_metadata?.requested_username)};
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
function renderIdentity(){
 const name=document.getElementById("profileName"),hint=document.getElementById("profileHint"),avatar=document.getElementById("profileAvatar"),button=document.getElementById("profileButton");
 const label=session?(username?"@"+username:"Your account"):"Guest";
 if(name)name.textContent=label;
 if(hint)hint.textContent=session?(username?"Edit username":"Choose a username"):"Sign in or create account";
 if(avatar)avatar.textContent=username?username.replace(/_/g,"").slice(0,2).toUpperCase():session?"U":"G";
 if(button){button.title=label;button.setAttribute("aria-label",session?"Edit your account username":"Sign in or create account");}
}
async function updateUsername(value){
 const candidate=canonicalUsername(value);
 if(!validUsername(candidate))throw authError("Use 3–24 letters, numbers or underscores; start with a letter or number.","username_format");
 const owner=session?.uid;
 if(!owner)throw authError("Sign in first.","auth");
 profileGeneration++;
 const saved=await request("/rest/v1/rpc/career_lab_set_username",{method:"POST",body:JSON.stringify({p_username:candidate})});
 if(session?.uid!==owner)return;
 if(saved!==candidate)throw Error("Username was not confirmed by the server.");
 username=saved;persist();renderIdentity();
 return saved;
}
async function refreshProfile(){
 if(!session||!ready)return;
 const owner=session.uid,generation=profileGeneration;
 try{
  const rows=await request("/rest/v1/career_lab_profiles?select=username&user_id=eq."+encodeURIComponent(owner));
  if(session?.uid!==owner||generation!==profileGeneration)return;
  const remote=rows?.[0]?.username;
  username=validUsername(remote)?remote:null;
  persist();renderIdentity();
  const requested=canonicalUsername(session.requestedUsername);
  if(!username&&!claimAttempted&&validUsername(requested)){
   claimAttempted=true;
   try{await updateUsername(requested)}catch(e){if(e.code==="23505"||e.status===409)toast("That username is taken. Choose another in your account profile.");else toast("Choose your username using the account profile.")}
  }
 }catch(e){console.warn("Account profile unavailable:",e.code||e.name||"profile");}
}
function profileModal(){
 if(!session){cloudModal();return;}
 modal(username?"Edit your username":"Choose your unique username",
 '<p class="subtle">Use your username or email address to sign in. Usernames are unique and not case-sensitive; changing it does not change your email or learning progress.</p><form id="frostProfileForm"><div class="field"><label for="frostUsername">Username</label><input id="frostUsername" type="text" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="24" required placeholder="your_username" value="'+esc(username||session.requestedUsername||"")+'"><p class="tiny">3–24 letters, numbers or underscores. Start with a letter or number.</p></div><p id="frostProfileMessage" role="status" class="subtle"></p><div class="modal-actions"><button class="primary" id="frostProfileSave" type="submit">Save username</button></div></form>');
 document.getElementById("frostProfileForm").addEventListener("submit",async event=>{
  event.preventDefault();const b=document.getElementById("frostProfileSave"),msg=document.getElementById("frostProfileMessage");
  b.disabled=true;msg.textContent="Saving username…";
  try{await updateUsername(document.getElementById("frostUsername").value);closeModal();toast("Username saved");}
  catch(e){msg.textContent=(e.code==="23505"||e.status===409)?"That username is already taken. Try another.":e.message||"Could not save. Try again online.";}
  finally{b.disabled=false;}
 });
}
function guestHasChanges(s){let t=M.copy(s);if(t.profile)delete t.profile.name;if(t.daily?.days)for(const d of Object.keys(t.daily.days)){const r=t.daily.days[d];if(!r.actions?.length&&!r.complete)delete t.daily.days[d]}return !M.equal(t,pristine())}
function attach(record){
 const before=current();const old=read(prefix(record.uid),{});
 // A guest workspace is retained separately so a second account cannot inherit a signed-out user's progress.
 if(!session)write(GUEST,before);
 session=record;username=validUsername(old.username)?old.username:null;profileGeneration++;claimAttempted=false;write(AUTH,record);
 if(M.valid(old.local))state=M.copy(old.local);
 else if(guestHasChanges(before)&&!confirm("Merge this device's existing local learning progress into your signed-in account? Choose Cancel to start with the cloud copy while retaining this guest workspace."))state=pristine();
 else state=before;
 baseline=M.valid(old.base)?M.copy(old.base):null;revision=old.revision||0;lastSync=old.lastSync||null;conflicts=Number(old.conflicts)||0;
 persist();closeModal();question=null;mock=null;view="dashboard";lessonId=null;render();statusText("Connecting…");renderIdentity();sync();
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
  await refreshProfile();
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
  modal("Your cloud account",'<div class="note-panel"><strong>'+esc(username?"@"+username:"Your account")+'</strong><p class="subtle">'+esc(session.email||"Signed-in account")+'</p><p class="subtle">'+esc(status)+'</p><p class="tiny">'+(lastSync?"Last successful sync: "+esc(new Date(lastSync).toLocaleString()):"Waiting for the first successful sync.")+'</p></div><div class="row wrap" style="margin-top:12px"><button onclick="FrostCloud.profile()">'+(username?"Edit username":"Choose username")+'</button></div><p class="subtle" style="margin-top:12px">Your learning state is private to this account. Sign in using your username or email on your phone and PC.</p>'+(conflicts?'<p class="note-panel">Simultaneous edits of the same field were resolved in favor of your current device. A prior cloud copy is available for recovery.</p><button onclick="FrostCloud.recover()">Export prior cloud copy</button>':"")+'<div class="modal-actions"><button onclick="FrostCloud.signOut()">Sign out</button><button class="primary" onclick="FrostCloud.manual()">Sync now</button></div>');return;
 }
 authForm(false);
}
function authForm(signup){
 modal(signup?"Create your account":"Sign in to sync",
 '<p class="subtle">'+(signup?"Choose a unique username and confirm your email. Your username is claimed at the first successful email sign-in.":"Sign in with your email address or username and password. Your progress follows your account.")+'</p><form id="frostAuthForm"><div class="field"><label for="frostIdentifier">'+(signup?"Email address":"Email or username")+'</label><input id="frostIdentifier" type="'+(signup?"email":"text")+'" autocomplete="'+(signup?"email":"username")+'" autocapitalize="none" spellcheck="false" placeholder="'+(signup?"you@example.com":"you@example.com or username")+'" required></div>'+(signup?'<div class="field"><label for="frostDesiredUsername">Choose username</label><input id="frostDesiredUsername" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="24" required placeholder="your_username"><p class="tiny">3–24 letters, numbers or underscores.</p></div>':"")+'<div class="field"><label for="frostPassword">Password</label><input id="frostPassword" type="password" autocomplete="'+(signup?"new-password":"current-password")+'" '+(signup?'minlength="8"':'')+' required placeholder="'+(signup?"At least 8 characters":"Your password")+'"></div><p id="frostAuthMessage" class="subtle" role="status"></p><div class="row wrap"><button type="submit" class="primary" id="frostLogin">'+(signup?"Create account":"Sign in")+'</button><button type="button" id="frostSignup" onclick="FrostCloud.authForm('+(!signup)+')">'+(signup?"Back to sign in":"Create account")+'</button></div></form>');
 document.getElementById("frostAuthForm").addEventListener("submit",event=>{event.preventDefault();authenticate(signup)});
}
async function authenticate(signup){
 const identifier=document.getElementById("frostIdentifier").value.trim(),p=document.getElementById("frostPassword"),password=p.value,msg=document.getElementById("frostAuthMessage"),login=document.getElementById("frostLogin"),create=document.getElementById("frostSignup");
 const isEmail=identifier.includes("@")&&!identifier.startsWith("@");
 const candidate=signup?canonicalUsername(document.getElementById("frostDesiredUsername").value):canonicalUsername(identifier);
 if(!identifier||!password||password.length>1024||(signup&&(!isEmail||password.length<8||!validUsername(candidate)))||(!signup&&!isEmail&&!validUsername(candidate))){msg.textContent=signup?"Enter a valid email, unique-style username (3–24 characters), and password of at least 8 characters.":"Enter your email or username and password.";return}
 login.disabled=create.disabled=true;msg.textContent=signup?"Creating your private account…":"Signing in…";
 try{
  let path,body;
  if(signup){path="/auth/v1/signup?redirect_to="+encodeURIComponent("https://career-lab-frost.vercel.app/");body={email:identifier,password,data:{requested_username:candidate}};}
  else if(isEmail){path="/auth/v1/token?grant_type=password";body={email:identifier,password};}
  else {path="/functions/v1/username-login";body={username:candidate,password};}
  const data=await raw(path,{method:"POST",body:JSON.stringify(body)});p.value="";
  if(data?.access_token)attach(authRecord(data));
  else if(signup){msg.textContent="Check your email for the confirmation link. Then sign in with your email once to claim your username.";}
  else throw Error("Sign-in did not return an account.");
 }catch(e){msg.textContent=e.message||"Sign-in failed. Check your internet connection."}
 finally{login.disabled=create.disabled=false}
}
async function signOut(){
 if(!session)return;
 await sync();
 if(!M.equal(state,baseline)&&!confirm("Some changes might not have reached the cloud. Sign out and keep this account’s offline copy on this device?"))return;
 const previous=session;persist();clearTimeout(timer);
 session=null;username=null;profileGeneration++;claimAttempted=false;baseline=null;revision=0;lastSync=null;conflicts=0;try{localStorage.removeItem(AUTH)}catch{}
 const guest=read(GUEST);state=M.valid(guest)?guest:pristine();persist();question=null;mock=null;view="dashboard";lessonId=null;closeModal();render();renderIdentity();statusText("Saved locally");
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
const profileButton=document.getElementById("profileButton");if(profileButton)profileButton.onclick=profileModal;
restore();renderIdentity();if(session){persist();render();statusText("Connecting…");sync()}else statusText("Saved locally");
function importLocal(){if(window.FrostAndroid?.importBackup){window.FrostAndroid.importBackup();return}document.getElementById("importFile").click()}
function receiveBackup(json){try{importData(new File([json],"career-lab-backup.json",{type:"application/json"}))}catch{toast("Invalid backup file")}}
window.FrostCloud={sync,manual,authenticate,authForm,profile:profileModal,signOut,recover,open:cloudModal,importLocal,receiveBackup};
window.addEventListener("online",()=>sync());
window.addEventListener("focus",()=>sync());
document.addEventListener("visibilitychange",()=>{if(!document.hidden)sync()});
document.addEventListener("focusout",()=>{if(pendingRender)setTimeout(renderSafe,150)});
window.addEventListener("storage",e=>{if(e.key===AUTH){const other=cleanSession(read(AUTH));if(other&&session&&other.uid===session.uid)session=other;}});
setInterval(()=>{if(session&&!document.hidden)sync()},15000);
// Ignore auth redirect fragments after the confirmation link; the app uses explicit email/password sign-in.
if(location.hash.includes("access_token=")||location.hash.includes("error_description="))history.replaceState(null,"",location.pathname+location.search);
})();
