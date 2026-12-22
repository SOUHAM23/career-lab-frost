/* Dedicated mobile presentation. Shares the same saved state, scoring and sync functions. */
"use strict";
const phoneMedia=matchMedia("(max-width:850px)");
const phoneMode=()=>phoneMedia.matches;
const frostAsset="frost.png?v=1.2.2";
const uiIcons={
 path:'<path d="M5 19c0-5 14-3 14-9s-9-4-9-7"/><circle cx="5" cy="19" r="2"/><circle cx="10" cy="3" r="2"/>',
 book:'<path d="M12 5v15m0-15C8 2 4 3 3 4v14c3-1 6 0 9 2 3-2 6-3 9-2V4c-3-1-6-1-9 1Z"/>',
 code:'<path d="m8 6-6 6 6 6m8-12 6 6-6 6M14 4l-4 16"/>',
 build:'<rect x="3" y="6" width="18" height="15" rx="3"/><path d="M8 6V3h8v3M3 12h18m-11 0v3h4v-3"/>',
 chart:'<path d="M4 19V9m8 10V4m8 15v-7"/>',
 person:'<circle cx="12" cy="8" r="4"/><path d="M3 21v-2a9 9 0 0 1 18 0v2"/>',
 check:'<path d="m5 12 5 5 9-10"/>',
 spark:'<path d="m12 2 2.6 7.4L22 12l-7.4 2.6L12 22l-2.6-7.4L2 12l7.4-2.6Z"/>',
 bolt:'<path d="m13 2-9 12h7l-1 8 10-12h-7l1-8Z"/>',
 chevron:'<path d="m9 5 7 7-7 7"/>',
 down:'<path d="m5 9 7 7 7-7"/>',
 target:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
 gear:'<path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M19 5l-2 2M7 17l-2 2"/><circle cx="12" cy="12" r="5"/>',
 chat:'<path d="M3 4h18v13H9l-6 4Z"/><path d="M7 9h10m-10 4h6"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6v7l4 2"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',
 fire:'<path d="M12 3c2 5-1 6 2 9 1-1 2-3 3-4 5 6 4 13-5 13-6 0-9-4-7-9 1-3 3-4 3-7 1 2 2 3 4 5 2-2 1-5 0-7Z"/>'
};
function fi(n){return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(uiIcons[n]||uiIcons.book)+'</svg>'}
const nextTopic=()=>allTopics().find(t=>t.status==="In progress")||allTopics().find(t=>!done(t));
let phonePhase=null,phoneManage=false,lessonPane="learn",openProjects=new Set(),phoneConfig=false;
function phoneTitle(title,sub="",action=""){return '<div class="phone-title"><div><h1>'+esc(title)+'</h1>'+(sub?'<p>'+esc(sub)+'</p>':'')+'</div>'+action+'</div>'}
function phoneButton(label,handler,cls=""){return '<button class="'+cls+'" onclick="'+handler+'">'+esc(label)+'</button>'}
function phoneLink(label,desc,ic,handler){return '<button class="phone-link" onclick="'+handler+'"><span class="phone-link-icon">'+fi(ic)+'</span><span><strong>'+esc(label)+'</strong>'+(desc?'<small>'+esc(desc)+'</small>':'')+'</span>'+fi("chevron")+'</button>'}
function phaseSelect(id){phonePhase=id;phoneManage=false;render();window.scrollTo({top:0,behavior:"instant"})}
function togglePhoneManage(){phoneManage=!phoneManage;render();window.scrollTo({top:0})}
function phonePath(){
 const ts=allTopics(),next=nextTopic(),phase=getPhase(phonePhase)||getPhase(next?.phaseId)||state.phases[0],r=todayRecord(),d=daily(),count=Math.min(r.actions.length,d.target);
 if(phoneManage)return phoneTitle("Manage your roadmap","Add, edit, reorder or flag topics.",phoneButton("Done","togglePhoneManage()","primary"))+roadmap();
 const phaseIndex=phase?state.phases.indexOf(phase):0;
 const phaseOptions=state.phases.map((p,i)=>option(p.id,(i+1)+". "+p.name,phase?.id)).join("");
 let out='<div class="path-top"><div class="path-daily"><div class="path-daily-text"><span class="path-kicker">TODAY’S GOAL</span><h1>'+ (r.complete?"Goal complete!":"Let’s learn!")+'</h1><p>'+count+' / '+d.target+' actions '+(r.complete?"· Nice work":"completed")+'</p><div class="path-meter" role="progressbar" aria-label="Daily goal" aria-valuenow="'+count+'" aria-valuemin="0" aria-valuemax="'+d.target+'">'+Array.from({length:d.target},(_,i)=>'<span class="'+(i<count||r.complete?"hit":"")+'"></span>').join("")+'</div></div><img src="'+frostAsset+'" alt="Frost, your white tiger learning companion"></div><div class="path-week">'+weekStrip()+'<button class="small-round" aria-label="Daily goal and reminders" onclick="dailySettings()">'+fi("gear")+'</button></div></div>';
 if(!phase)return out+'<div class="card">'+empty("No learning phases","Add a phase and start your custom path.")+phoneButton("Add phase","editPhase()","primary")+'</div>';
 out+='<div class="phase-banner"><div class="phase-banner-top"><span class="path-kicker">PHASE '+(phaseIndex+1)+' OF '+state.phases.length+'</span><span class="phase-count">'+phase.topics.filter(done).length+'/'+phase.topics.length+'</span></div><h2>'+esc(phase.name)+'</h2><p>'+esc(phase.desc)+'</p><div class="phase-select-row"><select aria-label="Choose learning phase" onchange="phaseSelect(this.value)">'+phaseOptions+'</select><button aria-label="Customize roadmap" onclick="togglePhoneManage()">'+fi("gear")+'</button></div></div>';
 out+='<div class="learning-trail" aria-label="Learning path">';
 if(!phase.topics.length)out+=empty("No topics yet","Customize the roadmap to add your first topic.");
 const offsets=[0,1,1,0,-1,-1];
 phase.topics.forEach((t,i)=>{
   const complete=done(t),current=t.id===next?.id,flag=weakIds().has(t.id),offset=offsets[i%offsets.length],type=complete?"check":current?"book":i%3===2?"code":"book";
   out+='<div class="trail-step '+(current?"current ":"")+(complete?"finished ":"")+(offset<0?"left":offset>0?"right":"center")+'" style="--step:'+offset+'"><button class="trail-node" aria-label="'+esc(t.title)+', '+(complete?"completed":current?"next lesson":"available")+'" onclick="openLesson(\''+t.id+'\')">'+fi(type)+'</button><button class="trail-caption" onclick="openLesson(\''+t.id+'\')"><span class="trail-status">'+(current?"UP NEXT":complete?"COMPLETED":flag?"REVIEW":"LESSON "+(i+1))+'</span><strong>'+esc(t.title)+'</strong>'+(current?'<span class="trail-start">'+(t.status==="In progress"?"Continue":"Start lesson")+' '+fi("chevron")+'</span>':"")+'</button></div>';
 });
 out+='</div><div class="trail-next">'+(state.phases[phaseIndex+1]?phoneButton("Next phase →","phaseSelect(\'"+state.phases[phaseIndex+1].id+"\')","primary"):phoneButton("Practice your skills","openView(\'practice\')","primary"))+'</div>';
 return out;
}
function phoneLesson(){
 const t=getTopic(lessonId);if(!t)return phonePath();
 const p=state.phases.find(p=>p.topics.some(x=>x.id===t.id));
 const sections={learn:'<h2>Core concept</h2><p>'+esc(t.lesson||"Add a lesson explanation in Edit topic.")+'</p>',build:'<h2>Implementation lab</h2><p>'+esc(t.task||"Define a concrete implementation with acceptance tests.")+'</p><div class="note-panel"><strong>Evidence to collect</strong><p>Working code · test cases · measured results · failure analysis · design decisions</p></div>',check:'<h2>Interview checkpoint</h2><p>'+esc(t.question||"Explain this topic and a real-world trade-off.")+'</p><details><summary>Answer criteria</summary><p>'+esc(t.rubric||"Explain the concept, trade-offs, evidence and failure modes.")+'</p></details>'+phoneButton("Practice this topic","startPractice(\'"+t.id+"\')","primary")};
 return '<div class="phone-lesson"><button class="phone-back" onclick="openView(\'dashboard\')">‹ Back to path</button><div class="lesson-hero"><span class="path-kicker">'+esc(p?.name||"Lesson")+'</span><h1>'+esc(t.title)+'</h1><p>'+esc(t.summary)+'</p>'+chip(t.status,done(t)?"green":"purple")+'</div><div class="lesson-tabs" role="group" aria-label="Lesson sections">'+[["learn","Learn","book"],["build","Build","code"],["check","Interview","chat"]].map(([v,l,i])=>'<button class="'+(lessonPane===v?"active":"")+'" aria-pressed="'+(lessonPane===v)+'" onclick="lessonPane=\''+v+'\';render()">'+fi(i)+esc(l)+'</button>').join("")+'</div><article class="card lesson-body">'+sections[lessonPane]+'</article><div class="lesson-continue">'+(lessonPane==="learn"?phoneButton("Continue to implementation","lessonPane=\'build\';render();window.scrollTo(0,0)","primary"):lessonPane==="build"?phoneButton("Continue to interview","lessonPane=\'check\';render();window.scrollTo(0,0)","primary"):phoneButton(done(t)?"Reopen lesson":"Mark lesson complete","toggleDone(\'"+t.id+"\');"+(done(t)?"":"openView(\'dashboard\')"),"primary"))+'</div><details class="phone-details"><summary>Notes & lesson options</summary><div class="field"><label for="phoneNotes">Personal notes</label><textarea id="phoneNotes" onchange="getTopic(\''+t.id+'\').notes=this.value;save(\'Notes saved\')">'+esc(t.notes)+'</textarea></div><div class="phone-option-row">'+phoneButton("Save notes","save(\'Notes saved\')")+phoneButton(t.weak?"Unflag review":"Flag review","toggleWeak(\'"+t.id+"\')")+phoneButton("Edit topic","editTopic(\'"+t.id+"\')")+'</div><label for="phoneStatus">Status</label><select id="phoneStatus" onchange="setStatus(\''+t.id+'\',this.value)">'+["Not started","In progress","Completed"].map(s=>option(s,s,t.status)).join("")+'</select></details></div>';
}
function phoneQuick(kind){practiceConfig.type=kind;practiceConfig.topic=nextTopic()?.id||"all";practiceConfig.focus="";question=practiceQuestion();phoneConfig=false;render();window.scrollTo(0,0)}
function phonePractice(){
 const ts=allTopics();if(practiceConfig.topic!=="all"&&practiceConfig.topic!=="weak"&&!getTopic(practiceConfig.topic))practiceConfig.topic="all";
 const config='<details class="phone-details" '+(phoneConfig?"open":"")+' ontoggle="phoneConfig=this.open"><summary>Customize questions</summary>'+configField("Topic","practiceTopic",[["all","All topics"],["weak","Weak areas"],...ts.map(t=>[t.id,t.title])],practiceConfig.topic,"topic")+configField("Question type","practiceType",["Coding","System design","Conceptual","Behavioral"].map(x=>[x,x]),practiceConfig.type,"type")+configField("Difficulty","practiceLevel",["Foundation","Intermediate","Advanced"].map(x=>[x,x]),practiceConfig.level,"level")+'<div class="field"><label for="focus">Additional goal (optional)</label><textarea id="focus" oninput="practiceConfig.focus=this.value" placeholder="E.g. RAG evaluation">'+esc(practiceConfig.focus)+'</textarea></div>'+phoneButton("Generate question","generateQuestion();phoneConfig=false;render()","primary")+'<p class="tiny">Scenario-based question templates; self-assessed grading.</p></details>';
 return phoneTitle("Practice","Build interview-ready skills.")+(question?'<div class="phone-question-top">'+phoneButton("‹ Practice modes","question=null;render()","ghost")+phoneButton("Mock rounds","openView(\'interviews\')")+'</div><section class="card question-card">'+renderQuestion(question,false)+'</section>'+config: '<div class="practice-choices">'+[["Coding","Implement & debug","code"],["System design","Architect real systems","build"],["Conceptual","Explain key ideas","book"],["Behavioral","Discuss your decisions","chat"]].map(([kind,desc,ic])=>phoneLink(kind,desc,ic,"phoneQuick(\'"+kind+"\')")).join("")+'</div><div class="interview-feature">'+fi("chat")+'<div><h2>Mock interview</h2><p>Practice a complete interview round.</p></div>'+phoneButton("Start","openView(\'interviews\')","primary")+'</div>'+config)+'<details class="phone-details"><summary>Recent practice · '+state.attempts.length+'</summary>'+historyList(state.attempts.slice(0,6))+'</details>';
}
function togglePhoneProject(id){openProjects.has(id)?openProjects.delete(id):openProjects.add(id);render()}
function phoneProjects(){return phoneTitle("Build","Your job-ready project portfolio.",phoneButton("+ Project","editProject()","primary"))+(state.projects.length?state.projects.map(p=>{
 const n=p.milestones.filter(m=>m.done).length,open=openProjects.has(p.id);
 return '<article class="card phone-project"><button class="project-summary" aria-expanded="'+open+'" onclick="togglePhoneProject(\''+p.id+'\')"><span class="phone-link-icon">'+fi("build")+'</span><span><small>'+esc(p.type)+'</small><strong>'+esc(p.title)+'</strong><span class="project-progress">'+n+' / '+p.milestones.length+' milestones</span>'+bar(pct(n,p.milestones.length))+'</span>'+fi(open?"down":"chevron")+'</button>'+(open?'<div class="project-expanded"><p>'+esc(p.description)+'</p><h3>Milestones</h3><div class="checklist">'+p.milestones.map(m=>'<label class="'+(m.done?"done":"")+'"><input type="checkbox" '+(m.done?"checked":"")+' onchange="checkMilestone(\''+p.id+'\',\''+m.id+'\',this.checked)">'+esc(m.text)+'</label>').join("")+'</div><div class="phone-option-row">'+phoneButton("+ Milestone","addMilestone(\'"+p.id+"\')")+phoneButton("Edit project","editProject(\'"+p.id+"\')")+'</div><details class="phone-details"><summary>Resume & evidence</summary><div class="resume-box">'+esc(p.resume||"Add a resume bullet in Edit project.")+'</div><p class="tiny">Replace placeholders with measured results.</p>'+phoneButton("Copy resume bullet","copyResume(\'"+p.id+"\')")+'<div class="project-links">'+(validUrl(p.repo)?'<a href="'+esc(validUrl(p.repo))+'">Repository</a>':'')+(validUrl(p.demo)?'<a href="'+esc(validUrl(p.demo))+'">Live demo</a>':'')+esc(p.notes||"")+'</div></details></div>':'')+'</article>';
 }).join(""):empty("No projects yet","Add a professional project to start tracking milestones."))}
function phoneProfile(){const name=document.getElementById("profileName")?.textContent||"Guest";return phoneTitle("You","Your learning workspace.")+'<div class="phone-profile"><img src="'+frostAsset+'" alt="Frost"><div><h2>'+esc(name)+'</h2><p>'+esc(state.profile.goal)+'</p></div></div><div class="practice-choices">'+phoneLink("Account & sync","Sign in, sync and manage your account","person","window.FrostCloud.open()")+phoneLink("Username","Manage your profile","person","window.FrostCloud.profile()")+phoneLink("Daily goal & reminders","Set your daily target and reminder hours","clock","dailySettings()")+phoneLink("Learning goal & backup",state.profile.hours+" hours / week · data export & import","gear","settings()")+phoneLink("Customize roadmap","Add, edit or reorder your topics","path","phoneManage=true;openView(\'dashboard\')")+'</div>'}
const mobileBaseRender=render, mobileBaseOpenLesson=openLesson, mobileBaseOpenView=openView;
openLesson=function(id){lessonPane="learn";const t=allTopics().find(t=>t.id===id);if(t)phonePhase=t.phaseId;mobileBaseOpenLesson(id)};
openView=function(v){if(v==="dashboard"||v==="roadmap"){if(view!=="phoneProfile")phoneManage=false;}mobileBaseOpenView(v)};
function renderPhone(){
 if(!phoneMode()){document.body.classList.remove("phone-ui");return}
 document.body.classList.add("phone-ui");
 const active=view==="lesson"||view==="roadmap"?"dashboard":view==="interviews"?"practice":view;
 const title=view==="dashboard"||view==="roadmap"?"Frost":view==="lesson"?"Lesson":view==="interviews"?"Mock interview":view==="practice"?"Practice":view==="projects"?"Build":view==="review"?"Progress":"Frost";
 $("#breadcrumb").innerHTML='<img src="app-icon.png?v=1.3.0" alt=""><span>'+esc(title)+'</span>';
 const streakEl=document.getElementById("phoneStreak");if(streakEl)streakEl.innerHTML=fi("fire")+'<strong>'+streak()+'</strong>';
 const content=$("#content");content.className="phone-content";
 if(view==="dashboard"||view==="roadmap")content.innerHTML=phonePath();
 else if(view==="lesson")content.innerHTML=phoneLesson();
 else if(view==="practice")content.innerHTML=phonePractice();
 else if(view==="projects")content.innerHTML=phoneProjects();
 else if(view==="phoneProfile")content.innerHTML=phoneProfile();
 else if(view==="interviews")content.insertAdjacentHTML("afterbegin",'<button class="phone-back" onclick="openView(\'practice\')">‹ Practice</button>');
 const items=[["dashboard","Path","path"],["practice","Practice","code"],["projects","Build","build"],["review","Progress","chart"],["phoneProfile","You","person"]];
 document.querySelector(".mobile-bottom").innerHTML=items.map(([v,l,i])=>'<button class="'+(active===v?"active":"")+'" '+(active===v?'aria-current="page"':'')+' onclick="openView(\''+v+'\')">'+fi(i)+'<span>'+esc(l)+'</span></button>').join("");
}
render=function(){mobileBaseRender();renderPhone()};
const streakButton=document.createElement("button");streakButton.id="phoneStreak";streakButton.className="phone-streak";streakButton.setAttribute("aria-label","Daily streak and reminders");streakButton.onclick=dailySettings;document.querySelector(".header-actions").prepend(streakButton);
phoneMedia.addEventListener("change",()=>{if(!phoneMode()&&view==="phoneProfile")view="dashboard";render()});
render();
