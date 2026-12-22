/* Pure, three-way reconciliation of versioned learning snapshots. */
(function(root){
"use strict";
const copy = x => x === undefined ? undefined : JSON.parse(JSON.stringify(x));
const stable = x => {
  if(x === undefined)return "undefined";
  if(x === null || typeof x !== "object")return JSON.stringify(x);
  if(Array.isArray(x))return "["+x.map(stable).join(",")+"]";
  return "{"+Object.keys(x).sort().map(k=>JSON.stringify(k)+":"+stable(x[k])).join(",")+"}";
};
const equal=(a,b)=>stable(a)===stable(b);
const obj=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
const safeKey=k=>!["__proto__","constructor","prototype"].includes(k);
const safeId=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
function listKey(path,value){
 const k=path[path.length-1];
 if(k==="mockHistory"&&obj(value))return value.id||"mock:"+String(value.date)+":"+((value.questions||[]).map(q=>q.id).join(","));
 if(obj(value)&&safeId(value.id))return value.id;
 return null;
}
function reconcile(base,local,remote){
 let conflicts=[];
 function merge(b,l,r,path){
  if(equal(l,r))return copy(l);
  if(equal(l,b))return copy(r);
  if(equal(r,b))return copy(l);
  if(obj(l)&&obj(r)&&(obj(b)||b===undefined)){
   let out={};
   for(const k of new Set([...Object.keys(b||{}),...Object.keys(l),...Object.keys(r)])){
    if(!safeKey(k))continue;
    const val=merge(b?.[k],l[k],r[k],path.concat(k));if(val!==undefined)out[k]=val;
   }
   return out;
  }
  if(Array.isArray(l)&&Array.isArray(r)&&(Array.isArray(b)||b===undefined)){
   const k=path[path.length-1]; b=b||[];
   if(k==="activity"||k==="actions"){
    let values=[...new Set([...l,...r])];
    return k==="activity"?values.sort((a,c)=>a-c):values;
   }
   const key=x=>listKey(path,x);
   if([...b,...l,...r].every(x=>key(x)!==null)){
    const bm=new Map(b.map(v=>[key(v),v])),lm=new Map(l.map(v=>[key(v),v])),rm=new Map(r.map(v=>[key(v),v]));
    const bo=b.map(key),lo=l.map(key),ro=r.map(key);
    // Honor the locally edited order, otherwise the latest cloud order.
    const order=equal(lo,bo)?[...ro,...lo]:[...lo,...ro];
    const out=[];
    for(const id of new Set(order)){
     const val=merge(bm.get(id),lm.get(id),rm.get(id),path.concat(id));
     if(val!==undefined)out.push(val);
    }
    if(k==="attempts"||k==="mockHistory")out.sort((a,c)=>(c.date||0)-(a.date||0));
    return out;
   }
  }
  // Goal completion is monotonic during a day, even with offline changes.
  if(path[path.length-1]==="complete"&&typeof l==="boolean"&&typeof r==="boolean")return l||r;
  conflicts.push(path.join("."));
  // Simultaneous edits of the same field: preserve the local unsynced edit;
  // the client stores both versions in a recovery backup for the account.
  return copy(l);
 }
 const value=merge(base,local,remote,[]);
 // A moved topic should exist in at most one roadmap phase after an offline merge.
 const seen=new Set();
 if(Array.isArray(value?.phases))for(const p of value.phases)if(Array.isArray(p.topics))p.topics=p.topics.filter(t=>{if(seen.has(t.id))return false;seen.add(t.id);return true});
 // Recalculate daily completion after unioning distinct learning actions.
 if(value?.daily?.days)for(const record of Object.values(value.daily.days))if(record&&Array.isArray(record.actions)&&record.actions.length>=(value.daily.target||3))record.complete=true;
 return {value,conflicts};
}
function valid(s){
 return obj(s)&&s.version===1&&obj(s.profile)&&typeof s.profile.goal==="string"&&Number.isFinite(s.profile.hours)
 &&Array.isArray(s.phases)&&s.phases.every(p=>obj(p)&&safeId(p.id)&&typeof p.name==="string"&&Array.isArray(p.topics)&&p.topics.every(t=>obj(t)&&safeId(t.id)&&typeof t.title==="string"&&["Not started","In progress","Completed"].includes(t.status)))
 &&Array.isArray(s.projects)&&s.projects.every(p=>obj(p)&&safeId(p.id)&&typeof p.title==="string"&&Array.isArray(p.milestones)&&p.milestones.every(m=>obj(m)&&safeId(m.id)&&typeof m.text==="string"&&typeof m.done==="boolean"))
 &&Array.isArray(s.attempts)&&s.attempts.every(a=>obj(a)&&safeId(a.id)&&safeId(a.topicId)&&typeof a.title==="string"&&Number.isFinite(a.date)&&Number.isInteger(a.score)&&a.score>=1&&a.score<=5)
 &&Array.isArray(s.mockHistory)&&s.mockHistory.every(m=>obj(m)&&typeof m.name==="string"&&Array.isArray(m.questions)&&Number.isFinite(m.date)&&Number.isFinite(m.score))
 &&Array.isArray(s.activity)&&s.activity.every(Number.isFinite)
 &&(s.daily===undefined||(obj(s.daily)&&obj(s.daily.days)&&Object.keys(s.daily.days).every(k=>/^\d{4}-\d{2}-\d{2}$/.test(k)&&obj(s.daily.days[k])&&Array.isArray(s.daily.days[k].actions)&&s.daily.days[k].actions.every(a=>typeof a==="string")&&typeof s.daily.days[k].complete==="boolean")));
}
root.FrostMerge={copy,equal,reconcile,valid};
})(typeof module!=="undefined"?module.exports:window);
