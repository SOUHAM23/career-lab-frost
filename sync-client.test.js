const {readFileSync}=require('fs'),vm=require('vm'),assert=require('node:assert/strict'),{webcrypto}=require('node:crypto');
const uid="12345678-1234-1234-1234-123456789abc";
let cloud=null,conflictCount=0;
const fakeFetch=async(url,opts={})=>{
  // Two independent clients race against shared compare-and-swap storage.
  if(url.includes('/rest/v1/career_lab_progress')){
    const response=cloud?[structuredClone(cloud)]:[];
    await new Promise(r=>setTimeout(r,3));return {ok:true,status:200,text:async()=>JSON.stringify(response)};
  }
  if(url.includes('/rest/v1/rpc/career_lab_write')){
    const body=JSON.parse(opts.body);
    await new Promise(r=>setTimeout(r,4));
    if(body.p_expected!==(cloud?.revision||0)){conflictCount++;return {ok:false,status:409,text:async()=>JSON.stringify({code:'40001',message:'Revision conflict'})}}
    cloud={revision:body.p_expected+1,payload:structuredClone(body.p_payload),updated_at:new Date().toISOString()};
    return {ok:true,status:200,text:async()=>JSON.stringify([cloud])};
  }
  throw Error('Unexpected request: '+url)
}
function makeClient(){
 const nodes={},store=new Map([['frost-cloud-session-v1',JSON.stringify({uid,email:'test@example.invalid',access:'fake-access',refresh:'fake-refresh',expires:Date.now()+3600000})]]);
 const node=id=>nodes[id]??=( {innerHTML:'',textContent:'',value:'',open:false,classList:{add(){},remove(){},toggle(){}},querySelector(){return node('heading')},insertAdjacentHTML(){},insertBefore(){},setAttribute(){},showModal(){this.open=true},close(){this.open=false},addEventListener(){},matches(){return false} });
 const doc={querySelector:node,getElementById:node,createElement:()=>node('created'),body:node('body'),activeElement:node('active'),hidden:false,addEventListener(){}};
 const ctx=vm.createContext({console,crypto:webcrypto,localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)},document:doc,scrollTo(){},addEventListener(){},navigator:{onLine:true},location:{hash:'',pathname:'/',search:''},history:{replaceState(){}},fetch:fakeFetch,AbortController,encodeURIComponent,setTimeout,clearTimeout,setInterval:()=>1,clearInterval(){},confirm:()=>true});
 ctx.window=ctx;
 for(const f of ['data.js','app.js','daily.js','sync-core.js'])vm.runInContext(readFileSync('dist/'+f,'utf8'),ctx);
 vm.runInContext('window.FROST_CLOUD={url:"https://testproject.supabase.co",key:"fake-publishable-key-for-tests"}',ctx);
 vm.runInContext(readFileSync('dist/cloud.js','utf8'),ctx);
 return {ctx,run:s=>vm.runInContext(s,ctx),sync:()=>ctx.FrostCloud.sync(),store};
}
(async()=>{
 const A=makeClient(),B=makeClient();
 await Promise.all([A.sync(),B.sync()]);
 assert(cloud?.revision>=1);
 A.run("toggleDone('topic0-0')");
 B.run("toggleDone('topic0-1')");
 await Promise.all([A.sync(),B.sync()]);
 await Promise.all([A.sync(),B.sync()]);
 const statuses=cloud.payload.phases[0].topics.slice(0,2).map(t=>t.status);
 assert.deepEqual(statuses,['Completed','Completed']);
 assert.equal(A.run("getTopic('topic0-1').status"),'Completed');
 assert.equal(B.run("getTopic('topic0-0').status"),'Completed');
 A.ctx.navigator.onLine=false;
 A.run("toggleDone('topic0-2')");
 await A.sync();
 assert.equal(cloud.payload.phases[0].topics[2].status,'Not started');
 A.ctx.navigator.onLine=true;
 await A.sync();await B.sync();
 assert.equal(B.run("getTopic('topic0-2').status"),'Completed');
 console.log("Two simulated clients: initial sync, concurrent CAS, pull to both devices, offline progress and reconnect all passed. CAS conflicts retried:",conflictCount);
 process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)})
