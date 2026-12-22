/* Interactive lesson runtime. No external LLM/API required. */
"use strict";
const academyVoiceSupported=()=>typeof window.FrostAndroid?.speak==="function"||("speechSynthesis" in window&&"SpeechSynthesisUtterance" in window);
const academyMicSupported=()=>typeof window.FrostAndroid?.listen==="function"||!!(window.SpeechRecognition||window.webkitSpeechRecognition);
let academySession=null, academyAuto=false, academySpeechEpoch=0, academyRecognition=null, academyMicToken=null, academySpeaking=false, academyMicMessage="";
const academyShuffle=values=>{let a=[...values];for(let i=a.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
function academyNorm(x){return String(x??"").toLowerCase().normalize("NFKC").replace(/[^a-z0-9]+/g," ").trim()}
function academyCourse(t){
 let course=academyCourses[t.id], seedMatch=t.id.match(/^topic(\d+)-(\d+)$/), seed=seedMatch?syllabus[+seedMatch[1]]?.[2]?.[+seedMatch[2]]:null;
 if(!course||!seed||t.title!==seed[0])return {custom:true,cards:[["Your learning material",t.lesson||"Add your own material in Edit topic.",t.summary||"",[]],["Implementation challenge",t.task||"Define an implementation task and measurable acceptance tests.","Use your notes and project evidence to verify what you learned.",[]]],voice:[t.question||"Explain this topic in your own words.",t.rubric||"Define the concept, explain an example, identify a limitation and a test."]};
 let c={...course,cards:[...course.cards],voice:[...course.voice]};
 if(t.lesson&&t.lesson!==seed[2])c.cards.unshift(["Your customized material",t.lesson,t.summary||"",[]]);
 if(t.task&&t.task!==seed[3])c.cards.push(["Your customized lab",t.task,"Write acceptance tests and document measured results.",[]]);
 if(t.question&&t.question!==seed[4])c.voice=[t.question,t.rubric||course.voice[1]];
 return c;
}
function academyMakeSteps(c){
 if(c.custom)return [...c.cards.map(card=>({kind:"teach",card})),{kind:"voice",question:c.voice[0],rubric:c.voice[1]}];
 const q1={kind:"choice",question:c.mcq[0][0],correct:c.mcq[0][1],choices:academyShuffle([c.mcq[0][1],...c.mcq[0][2]]),explanation:c.mcq[0][3]};
 const q2={kind:"choice",question:c.mcq[1][0],correct:c.mcq[1][1],choices:academyShuffle([c.mcq[1][1],...c.mcq[1][2]]),explanation:c.mcq[1][3]};
 const cards=c.cards.map(card=>({kind:"teach",card}));
 return [cards[0],q1,cards[1],{kind:"blank",question:c.blank[0],accepted:c.blank[1],explanation:c.blank[2]},{kind:"match",pairs:c.match,answers:academyShuffle(c.match.map((_,i)=>i))},...cards.slice(2),q2,{kind:"voice",question:c.voice[0],rubric:c.voice[1]}];
}
function academyStart(id){
 let t=getTopic(id);if(!t)return null;
 const course=academyCourse(t);
 academySession={id,runId:uid(),steps:academyMakeSteps(course),index:0,answers:{},finished:false,recorded:false,custom:!!course.custom};
 academyMicMessage="";return academySession;
}
function academyCurrent(){let t=getTopic(lessonId);if(!t)return null;if(!academySession||academySession.id!==t.id)academyStart(t.id);return academySession}
function academyStep(){return academySession?.steps[academySession.index]}
function academyAnswer(){let a=academySession.answers;return a[academySession.index]||(a[academySession.index]={text:"",choice:-1,active:-1,matches:{},submitted:false,correct:false})}
function academyScore(){const s=academySession,indices=s.steps.map((st,i)=>["choice","blank","match"].includes(st.kind)?i:-1).filter(i=>i>=0);return {correct:indices.filter(i=>s.answers[i]?.correct).length,total:indices.length,wrong:indices.filter(i=>s.answers[i]?.submitted&&!s.answers[i]?.correct).length}}
function academyCurrentText(){
 if(!academySession)return "";
 if(academySession.finished){let {correct,total}=academyScore();return total?"Lesson finished. You answered "+correct+" out of "+total+" objective questions correctly.":"Lesson review finished."}
 let st=academyStep();if(!st)return "";
 if(st.kind==="teach")return st.card[0]+". "+st.card[1]+" Worked example. "+st.card[2].replace(/\n/g," ");
 if(st.kind==="choice")return st.question+" Choices. "+st.choices.map((c,i)=>String.fromCharCode(65+i)+". "+c).join(". ");
 if(st.kind==="blank")return st.question.replace("___","blank");
 if(st.kind==="match")return "Match each term with its meaning. Terms: "+st.pairs.map(x=>x[0]).join(", ")+". Meanings: "+st.answers.map(i=>st.pairs[i][1]).join(". ");
 return st.question+" Speak your answer or type it, then compare with the model answer.";
}
function academySetSpeechStatus(message){const el=document.getElementById("academyVoiceStatus");if(el)el.textContent=message}
function academyStopVoice(){
 academySpeechEpoch++;academySpeaking=false;
 try{if(typeof window.FrostAndroid?.stopSpeech==="function")window.FrostAndroid.stopSpeech();else window.speechSynthesis?.cancel()}catch{}
 academySetSpeechStatus("");
}
function academySpeak(text=academyCurrentText()){
 if(!text)return;academyStopVoice();
 if(!academyVoiceSupported()){academySetSpeechStatus("Audio isn't supported here. Read the transcript below.");return}
 const epoch=academySpeechEpoch;academySpeaking=true;academySetSpeechStatus("Frost is speaking…");
 try{
  if(typeof window.FrostAndroid?.speak==="function"){window.FrostAndroid.speak(text.slice(0,3800),String(epoch));return}
  const u=new SpeechSynthesisUtterance(text);u.lang="en-IN";u.rate=.94;
  u.onend=()=>{if(epoch===academySpeechEpoch){academySpeaking=false;academySetSpeechStatus("Audio finished.")}};
  u.onerror=()=>{if(epoch===academySpeechEpoch){academySpeaking=false;academySetSpeechStatus("Audio unavailable. Read the transcript below.")}};
  window.speechSynthesis.speak(u);
 }catch{academySpeaking=false;academySetSpeechStatus("Audio unavailable. Read the transcript below.")}
}
window.FrostAcademyNativeSpeech=function(token,success){if(String(academySpeechEpoch)!==String(token))return;academySpeaking=false;academySetSpeechStatus(success?"Audio finished.":"Voice unavailable. Check your Android text-to-speech settings.")};
function academyToggleAuto(){academyAuto=!academyAuto;render();if(academyAuto)academySpeak();else academyStopVoice()}
function academyStopMic(){
 academyMicToken=null;try{academyRecognition?.abort()}catch{}academyRecognition=null;academyMicMessage="";
}
function academySpeechResult(token,text,error){
 if(token!==academyMicToken)return;
 academyMicToken=null;academyRecognition=null;
 if(view!=="lesson"||!academySession||academyStep()?.kind!=="voice"||academyAnswer().submitted)return;
 if(text){let a=academyAnswer();a.text=(a.text.trim()?a.text.trim()+" ":"")+String(text).trim();academyMicMessage="Transcript added. Edit it before reviewing."}
 else academyMicMessage=error||"No speech recognized. Try again or type your answer.";
 render();
}
window.FrostAcademyNativeResult=academySpeechResult;
function academyListen(){
 if(view!=="lesson"||academyStep()?.kind!=="voice"||academyAnswer().submitted)return;
 if(!academyMicSupported()){academyMicMessage="Microphone recognition is unavailable on this device. Type your answer instead.";render();return}
 if(academyMicToken){academyMicMessage="Recognition is already open.";render();return}
 academyStopVoice();const token=uid(),native=typeof window.FrostAndroid?.listen==="function";academyMicToken=token;academyMicMessage="Listening. Speak clearly, then review the transcript.";render();
 try{
  if(native){window.FrostAndroid.listen(token);return}
  const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition,rec=new Recognition();academyRecognition=rec;rec.lang="en-IN";rec.interimResults=false;rec.maxAlternatives=1;
  rec.onresult=e=>academySpeechResult(token,e.results[0]?.[0]?.transcript||"","");
  rec.onerror=e=>academySpeechResult(token,"","Recognition "+(e.error||"failed")+". Check microphone permission or type instead.");
  rec.onend=()=>{if(academyMicToken===token)academySpeechResult(token,"","No transcript received. Try again or type.")};
  rec.start();
 }catch{academySpeechResult(token,"","Speech recognition is unavailable. Type your answer instead.")}
}
function academyFeedback(st,a){
 if(!a.submitted)return "";
 let message=st.kind==="choice"?(a.correct?"Exactly right. ":"Correct answer: "+st.correct+". ")+st.explanation:
 st.kind==="blank"?(a.correct?"Exactly right. ":"Expected: "+st.accepted[0]+". ")+st.explanation:
 st.kind==="match"?(a.correct?"All matches are correct.":"Review the correct matches: "+st.pairs.map(p=>p.join(" → ")).join("; ")+"."):"Compare your response with this model answer. "+st.rubric;
 const tone=st.kind==="voice"?"review":a.correct?"good":"retry";
 return '<div class="academy-feedback '+tone+'" role="status"><strong>'+ (st.kind==="voice"?"Frost’s model answer":a.correct?"Nice work!":"Let’s review")+'</strong><p>'+esc(message)+'</p><button class="academy-audio" onclick="academySpeakFeedback()">Listen to feedback</button></div>';
}
function academySpeakFeedback(){let st=academyStep(),a=academyAnswer();if(!a.submitted)return;let message=st.kind==="voice"?st.rubric:st.kind==="choice"?"The correct answer is "+st.correct+". "+st.explanation:st.kind==="blank"?"The expected answer is "+st.accepted[0]+". "+st.explanation:st.pairs.map(p=>p.join(" means ")).join(". ");academySpeak(message)}
function academyChoose(i){let a=academyAnswer();if(!a.submitted){a.choice=i;render()}}
function academyText(value){let a=academyAnswer();if(!a.submitted)a.text=String(value).slice(0,10000)}
function academySelectTerm(i){let a=academyAnswer();if(a.submitted)return;a.active=i;render()}
function academySelectMeaning(i){let a=academyAnswer();if(a.submitted)return;if(a.active<0)return toast("Choose a term first.");for(const key of Object.keys(a.matches)){if(a.matches[key]===i)delete a.matches[key]}a.matches[a.active]=i;a.active=-1;render()}
function academyCheck(){
 let st=academyStep(),a=academyAnswer();if(a.submitted)return;
 if(st.kind==="choice"){if(a.choice<0)return toast("Choose one answer.");a.correct=st.choices[a.choice]===st.correct}
 else if(st.kind==="blank"){if(!a.text.trim())return toast("Fill in the missing word.");a.correct=st.accepted.some(v=>academyNorm(v)===academyNorm(a.text))}
 else if(st.kind==="match"){if(Object.keys(a.matches).length!==st.pairs.length)return toast("Match every term.");a.correct=st.pairs.every((_,i)=>a.matches[i]===i)}
 else if(st.kind==="voice"){if(!a.text.trim())return toast("Speak or type your answer first.");a.correct=false}
 else return;
 a.submitted=true;academyStopMic();academyStopVoice();render();if(academyAuto)academySpeakFeedback();
}
function academyNext(){
 let s=academySession,st=academyStep();if(!s||s.finished)return;
 if(st.kind!=="teach"&&!academyAnswer().submitted)return toast("Check your answer before continuing.");
 academyStopVoice();academyStopMic();
 if(s.index+1<s.steps.length){s.index++;render();window.scrollTo({top:0,behavior:"instant"});if(academyAuto)academySpeak();return}
 academyFinish();
}
function academyBack(){let s=academySession;if(!s||s.finished||s.index===0)return;academyStopVoice();academyStopMic();s.index--;render();window.scrollTo({top:0,behavior:"instant"});if(academyAuto)academySpeak()}
function academyFinish(){
 let s=academySession,t=getTopic(s?.id);if(!s||!t||s.recorded||s.index!==s.steps.length-1||!academyAnswer().submitted)return;
 let {correct,total}=academyScore(),pass=total?correct>=Math.ceil(total*.75):true;
 s.finished=true;s.recorded=true;s.pass=pass;
 if(total){
  let summary=s.steps.map((st,i)=>{let a=s.answers[i];if(!a?.submitted||st.kind==="voice")return null;return (a.correct?"Correct":"Needs review")+": "+(st.question||"Matching exercise")}).filter(Boolean).join("\n");
  state.attempts.unshift({id:s.runId,topicId:t.id,title:t.title,type:"Conceptual",level:"Lesson",text:"Interactive "+t.title+" checkpoint",answer:summary,rubric:"Objective score: "+correct+" / "+total+". Spoken response is self-reviewed and excluded from the score.",score:Math.max(1,Math.round(5*correct/total)),date:Date.now(),source:"Lesson",scored:true});
  if(!pass)t.weak=true;
 }
 save("Lesson checkpoint recorded",true);
 if(pass&&t.status!=="Completed"){setStatus(t.id,"Completed")}else{studyAction("academy:"+t.id)}
 render();window.scrollTo({top:0,behavior:"instant"});if(academyAuto)academySpeak();
}
function academyRetry(){let id=academySession?.id;if(!id)return;academyStopVoice();academyStopMic();academyStart(id);render();window.scrollTo({top:0,behavior:"instant"});if(academyAuto)academySpeak()}
function academyDiagram(nodes,id,cardIndex){
 if(!nodes?.length)return "";
 let extra="";
 if(id==="topic0-0"&&cardIndex===2)extra='<div class="academy-workers" aria-label="Six concurrent workers">'+Array.from({length:6},(_,i)=>'<div><b>'+String(i+1)+'</b> active</div>').join("")+'</div>';
 if(id==="topic0-1"&&cardIndex===2)extra='<div class="academy-matrix" role="img" aria-label="Confusion matrix true positive 6, false positive 3, false negative 4, true negative 87"><div>TP<strong>6</strong></div><div>FP<strong>3</strong></div><div>FN<strong>4</strong></div><div>TN<strong>87</strong></div></div>';
 if(id==="topic0-3"&&cardIndex===2)extra='<div class="academy-attention" role="img" aria-label="Causal attention matrix, lower triangle visible and upper triangle masked">'+Array.from({length:16},(_,i)=>'<span class="'+(Math.floor(i/4)>=i%4?"visible":"masked")+'">'+(Math.floor(i/4)>=i%4?"✓":"×")+'</span>').join("")+'</div><p class="academy-caption">Causal attention: each row sees only current and earlier tokens.</p>';
 return '<figure class="academy-diagram"><figcaption>Visual walkthrough</figcaption><div class="academy-flow">'+nodes.map((n,i)=>'<div class="academy-node"><b>'+String(i+1).padStart(2,"0")+'</b><span>'+esc(n)+'</span></div>'+(i<nodes.length-1?'<span class="academy-arrow" aria-hidden="true">↓</span>':'')).join("")+'</div>'+extra+'</figure>';
}
function academyTeaching(st,s){
 const [title,text,example,diagram]=st.card;
 return '<div class="academy-teaching"><div class="academy-guide"><img src="frost.png?v=1.2.2" alt="Frost"><div><span class="academy-tag">Learn with Frost</span><h2>'+esc(title)+'</h2></div></div><p class="academy-explain">'+esc(text)+'</p>'+academyDiagram(diagram,s.id,s.index)+'<div class="academy-example"><div class="academy-tag">Worked example · applied engineering</div><p>'+esc(example)+'</p></div></div>';
}
function academyExercise(st,a){
 let out='<h2>'+esc(st.kind==="match"?"Match the terms to the meanings":st.question)+'</h2>';
 if(st.kind==="choice")out+='<div class="academy-choices">'+st.choices.map((c,i)=>'<button type="button" class="academy-choice '+(a.choice===i?"selected ":"")+(a.submitted&&c===st.correct?"is-correct ":"")+(a.submitted&&a.choice===i&&!a.correct?"is-wrong":"")+'" aria-pressed="'+(a.choice===i)+'" '+(a.submitted?"disabled":"")+' onclick="academyChoose('+i+')"><span>'+String.fromCharCode(65+i)+'</span><strong>'+esc(c)+'</strong></button>').join("")+'</div>';
 if(st.kind==="blank")out+='<div class="academy-field"><label for="academyText">Missing word or phrase</label><input id="academyText" type="text" autocapitalize="off" autocomplete="off" '+(a.submitted?"disabled":"")+' value="'+esc(a.text)+'" oninput="academyText(this.value)" placeholder="Type the missing answer"></div>';
 if(st.kind==="match"){out+='<p class="academy-caption">Tap a term, then its meaning. Matched pairs share a number. Change any pair before checking.</p><div class="academy-match"><div><h3>Terms</h3>'+st.pairs.map((p,i)=>'<button class="academy-term '+(a.active===i?"selected":"")+'" '+(a.submitted?"disabled":"")+' aria-pressed="'+(a.active===i)+'" onclick="academySelectTerm('+i+')"><span>'+(a.matches[i]!==undefined?i+1:"○")+'</span>'+esc(p[0])+'</button>').join("")+'</div><div><h3>Meanings</h3>'+st.answers.map(i=>{let key=Object.keys(a.matches).find(k=>a.matches[k]===i);return '<button class="academy-meaning '+(key!==undefined?"paired":"")+'" '+(a.submitted?"disabled":"")+' onclick="academySelectMeaning('+i+')"><span>'+(key!==undefined?+key+1:"○")+'</span>'+esc(st.pairs[i][1])+'</button>'}).join("")+'</div></div>'}
 if(st.kind==="voice")out+='<div class="academy-voice-box"><p>Answer as if Frost were your interviewer. Say the answer aloud or type it. Review the transcript, then compare it to the model answer. This is self-assessed, not AI grading.</p><button class="academy-mic" '+(a.submitted||academyMicToken||!academyMicSupported()?"disabled":"")+' onclick="academyListen()"><span aria-hidden="true">🎙</span> '+(academyMicToken?"Listening…":"Speak your answer")+'</button><small>Speech uses your Android or browser speech service, which may process audio online. Frost does not record raw audio. You can type instead.</small><div id="academyMicStatus" role="status">'+esc(academyMicMessage)+'</div><label for="academyText">Your answer (editable transcript)</label><textarea id="academyText" rows="5" '+(a.submitted?"disabled":"")+' oninput="academyText(this.value)" placeholder="Explain your reasoning in your own words…">'+esc(a.text)+'</textarea></div>';
 return out+academyFeedback(st,a);
}
function academyView(){
 let s=academyCurrent(),t=getTopic(lessonId);if(!s||!t)return roadmap();
 let {correct,total}=academyScore(),next=allTopics().find(x=>!done(x)&&x.id!==t.id);
 let top='<div class="academy-top"><button class="academy-back" onclick="openView(\'roadmap\')" aria-label="Back to learning path">‹ Path</button><div class="academy-title"><span>FROST ACADEMY</span><strong>'+esc(t.title)+'</strong></div><button class="academy-audio" onclick="academyToggleAuto()" aria-pressed="'+academyAuto+'">'+(academyAuto?"🔊 Auto on":"🔊 Auto off")+'</button></div>';
 if(s.finished)return '<section class="academy-shell">'+top+'<div class="academy-result"><img src="frost.png?v=1.2.2" alt="Frost"><h1>'+ (s.pass?"Lesson mastered!":"Good effort!")+'</h1><p>'+ (total?correct+" of "+total+" objective questions correct.":"Your custom lesson review is complete.")+'</p><p>'+ (s.pass?"Your topic completion and daily action are saved.":"This topic is flagged for review. Retry the lesson to master it.")+'</p><div class="academy-result-score">'+(total?Math.round(correct/total*100)+"%":"✓")+'</div><button class="primary academy-main" onclick="'+(s.pass?"openView(\'dashboard\')":"academyRetry()")+'">'+(s.pass?"Back to learning trail":"Retry lesson")+'</button>'+(s.pass?'<button class="academy-secondary" onclick="academyRetry()">Practice again</button>':'<button class="academy-secondary" onclick="openView(\'review\')">Review weak areas</button>')+'<button class="academy-secondary" onclick="startPractice(\''+t.id+'\')">Try a deeper coding / interview drill</button></div></section>';
 let st=academyStep(),a=academyAnswer(),kinds={teach:"Explore",choice:"Multiple choice",blank:"Fill in the blank",match:"Match pairs",voice:"Speak or type"};
 let status=academySpeaking?"Frost is speaking…":"";
 return '<section class="academy-shell">'+top+'<div class="academy-progress-row"><span>'+ (s.index+1)+' / '+s.steps.length+' · '+kinds[st.kind]+'</span><span>'+correct+' correct</span></div><div class="academy-progress" role="progressbar" aria-valuemin="0" aria-valuemax="'+s.steps.length+'" aria-valuenow="'+(s.index+1)+'"><span style="width:'+((s.index+1)/s.steps.length*100)+'%"></span></div><div class="academy-player"><button class="academy-audio" onclick="academySpeak()">▶ Listen'+(st.kind==="teach"?" to explanation":" to question")+'</button><button class="academy-audio" onclick="academyStopVoice()" aria-label="Stop audio">■ Stop</button><span id="academyVoiceStatus" role="status">'+esc(status)+'</span></div><article class="academy-card">'+(st.kind==="teach"?academyTeaching(st,s):academyExercise(st,a))+'</article><div class="academy-controls"><button class="academy-prev" onclick="academyBack()" '+(s.index===0?"disabled":"")+'>‹ Back</button><button class="primary academy-main" onclick="'+(st.kind==="teach"||a.submitted?"academyNext()":"academyCheck()")+'">'+(st.kind==="teach"||a.submitted?(s.index===s.steps.length-1?"Finish lesson":"Continue"):(st.kind==="voice"?"Review my answer":"Check answer"))+'</button></div><details class="academy-options"><summary>Notes, review & topic settings</summary><label for="academyNotes">Your notes</label><textarea id="academyNotes" onchange="getTopic(\''+t.id+'\').notes=this.value;save(\'Notes saved\')" rows="3">'+esc(t.notes)+'</textarea><div class="row wrap"><button onclick="save(\'Notes saved\')">Save notes</button><button onclick="toggleWeak(\''+t.id+'\')">'+(t.weak?"Remove review flag":"Flag for review")+'</button><button onclick="editTopic(\''+t.id+'\')">Edit topic</button><button onclick="academyRetry()">Restart lesson</button></div><p class="academy-caption">Topic completion is recorded after passing 3 of 4 objective checks. Oral practice is self-reviewed. Previously completed topics stay completed.</p></details></section>';
}
const beforeAcademyLesson=openLesson, beforeAcademyView=openView, beforeAcademyRender=render;
openLesson=function(id){if(!getTopic(id))return;academyStopVoice();academyStopMic();academyStart(id);beforeAcademyLesson(id);if(academyAuto)academySpeak()};
openView=function(v){academyStopVoice();academyStopMic();academySession=null;beforeAcademyView(v)};
lessonPage=academyView;phoneLesson=academyView;
render=function(){if(view!=="lesson"&&academySession){academyStopVoice();academyStopMic();academySession=null}beforeAcademyRender()};
window.addEventListener("pagehide",()=>{academyStopVoice();academyStopMic()});
render();
