const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const els=new Map(),store=new Map(),nativeCalls=[];
const make=()=>({innerHTML:'',textContent:'',className:'',style:{},classList:{add(){},remove(){},toggle(){}},querySelector(){return null},insertAdjacentHTML(_,h){this.innerHTML+=h},setAttribute(){},prepend(el){els.set('#'+el.id,el)},showModal(){this.open=true},close(){this.open=false}});
const doc={querySelector(sel){if(!els.has(sel))els.set(sel,make());return els.get(sel)},getElementById(id){return this.querySelector('#'+id)},createElement:make,body:make()};
const media={matches:true,addEventListener(){}};
const window={scrollTo(){},addEventListener(){},FrostAndroid:{configure(){},speak(...args){nativeCalls.push(['speak',...args])},stopSpeech(){nativeCalls.push(['stop'])},listen(token){nativeCalls.push(['listen',token])}}};
const ctx=vm.createContext({console,crypto,document:doc,localStorage:{getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v)},window,matchMedia:()=>media,setTimeout:()=>1,clearTimeout(){},setInterval:()=>1,clearInterval(){},URL});
for(const f of ['data.js','app.js','daily.js','mobile-experience.js','course-data.js','academy.js'])vm.runInContext(fs.readFileSync('dist/'+f,'utf8'),ctx,{filename:f});
const run=s=>vm.runInContext(s,ctx),body=()=>doc.querySelector('#content').innerHTML;
assert.equal(run('Object.keys(academyCourses).length'),23);
assert.equal(run('allTopics().length'),23);
assert(run('allTopics().every(t=>{let c=academyCourse(t);return c.cards.length===3&&c.cards.every(x=>x[1].length>100&&x[2].length>80&&x[3].length>=3)&&c.mcq.length===2&&c.match.length===3&&c.blank[1].length>0&&c.voice.length===2})'));
const ids=run('allTopics().map(t=>t.id)');
for(const id of ids){
 run('openLesson('+JSON.stringify(id)+')');assert(body().includes('Visual walkthrough'));assert(body().includes('Listen to explanation'));
 let checks=0;
 while(!run('academySession.finished')){
  const kind=run('academyStep().kind');
  if(kind==='teach'){run('academyNext()');continue}
  if(kind==='choice'){run('academyChoose(academyStep().choices.indexOf(academyStep().correct));academyCheck()');checks++}
  if(kind==='blank'){run('academyText(academyStep().accepted[0]);academyCheck()');checks++}
  if(kind==='match'){run('for(let i=0;i<academyStep().pairs.length;i++){academySelectTerm(i);academySelectMeaning(i)}academyCheck()');checks++}
  if(kind==='voice'){run('academyText("My response, with examples and evidence.");academyCheck()')}
  assert(body().includes('academy-feedback'));run('academyNext()');
 }
 assert.equal(checks,4);assert(body().includes('Lesson mastered!'));assert.equal(run('getTopic('+JSON.stringify(id)+').status'),'Completed');
}
assert.equal(run('state.attempts.length'),23);assert(run('state.attempts.every(a=>a.score===5&&a.source==="Lesson")'));
run('openLesson("topic0-0");academySpeak()');assert(nativeCalls.some(c=>c[0]==='speak'&&c[1].length>100));run('academyStopVoice()');
run('academySession.index=academySession.steps.length-1;render();academyListen()');const voice=nativeCalls.findLast(c=>c[0]==='listen');assert(voice);window.FrostAcademyNativeResult(voice[1],"bounded concurrency","");
assert(body().includes("bounded concurrency"));run('academyCheck()');assert(body().includes("Frost’s model answer"));
run('openLesson("topic0-1")');while(!run('academySession.finished')){
 const kind=run('academyStep().kind');
 if(kind==='teach'){run('academyNext()');continue}
 if(kind==='choice')run('academyChoose(academyStep().choices.findIndex(x=>x!==academyStep().correct));academyCheck()');
 if(kind==='blank')run('academyText("incorrect");academyCheck()');
 if(kind==='match')run('for(let i=0;i<academyStep().pairs.length;i++){academySelectTerm(i);academySelectMeaning((i+1)%academyStep().pairs.length)}academyCheck()');
 if(kind==='voice')run('academyText("I am still learning.");academyCheck()');
 run('academyNext()');
}
assert(body().includes('Good effort!'));assert(run('getTopic("topic0-1").weak'));assert.equal(run('state.attempts.length'),24);assert.equal(run('state.attempts[0].score'),1);
run('academyRetry()');assert(body().includes('Visual walkthrough'));run('openView("practice")');assert.equal(run('academySession'),null);
media.matches=false;run('openLesson("topic2-1")');assert(body().includes('RAG turns generation'));run('openView("dashboard")');assert(body().includes('Your learning dashboard'));
assert.equal(JSON.parse(store.get('genai-career-lab-v1')).attempts.length,24);
run('state.phases[0].topics.push({id:"custom-lesson",title:"Custom",summary:"My goals",lesson:"My explanation",task:"My lab",question:"My question",rubric:"My criteria",status:"Not started",weak:false,notes:""});openLesson("custom-lesson")');assert(body().includes("My explanation"));assert(run('academySession.custom'));
console.log('23 courses, 69 cards, 92 objective checkpoints, all mastery flows, weak review, retry, native speech bridge, custom topics, desktop and persistence passed.');
