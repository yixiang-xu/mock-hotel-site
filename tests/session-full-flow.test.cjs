const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM,VirtualConsole}=require('jsdom');
const FakeTimers=require('@sinonjs/fake-timers');
const base='https://newsworthiness-test.pages.dev/';
const inline=file=>fs.readFileSync(file,'utf8').replace(/<script src="\.\/([^"?]+)[^"]*"><\/script>/g,(_,p)=>'<script>'+fs.readFileSync(p,'utf8')+'</script>').replaceAll('location.replace(', 'window.__navigate(');
function harness(){
 const store=new Map(),errors=[],navigations=[];let requests=0,page,now=1800000000000;
 async function open(url){
  if(page){now=page.clock.now;page.clock.uninstall();page.dom.window.close();}
  const target=new URL(url,base),file=target.pathname==='/'?'index.html':target.pathname.slice(1);
  const vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e.message));let clock;
  const dom=new JSDOM(inline(file),{url:target.href,runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){
   w.__navigate=path=>navigations.push(new URL(path,w.location.href).href);
   Object.defineProperty(w,'sessionStorage',{value:{getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)}});
   w.scrollTo=()=>{};w.navigator.sendBeacon=()=>{requests++;throw Error('Unexpected server upload');};
   w.fetch=async()=>{requests++;throw Error('Unexpected API request');};
   w.IntersectionObserver=class{observe(){} unobserve(){} disconnect(){}};
   clock=FakeTimers.withGlobal(w).install({now,toFake:['Date','setTimeout','clearTimeout','setInterval','clearInterval']});
  }});
  page={dom,clock};await clock.tickAsync(1);return page;
 }
 async function follow(){assert.ok(navigations.length,'navigation requested');let result;for(let i=0;navigations.length;i++){assert.ok(i<5,'no redirect loop');const next=navigations.pop();navigations.length=0;result=await open(next);}return result;}
 async function submit(){const d=page.dom.window.document;const form=d.getElementById('surveyForm');
  const names=new Set();form.querySelectorAll('input[required]').forEach(input=>{
   if(input.type==='radio'){if(!names.has(input.name)){input.click();names.add(input.name);}}
   else if(input.type==='checkbox')input.checked=true;
  });
  assert.equal(form.checkValidity(),true,'required fields completed');d.getElementById('surveySubmit').click();await page.clock.tickAsync(1);
 }
 async function browse(){const d=page.dom.window.document;
  assert.equal(d.querySelector('#studyFlowCta button').disabled,true);
  for(const id of ['arlo-chicago','nobu-hotel-chicago']){
   d.querySelector(`.hotel-title__link[data-open="${id}"]`).click();
   const close=d.querySelector('#modalRoot button[data-close]');assert.ok(close.disabled);
   await page.clock.tickAsync(10001);assert.equal(close.disabled,false);close.click();await page.clock.tickAsync(1);
  }
  assert.equal(d.querySelector('#studyFlowCta button').disabled,false);d.querySelector('#studyFlowCta button').click();await page.clock.tickAsync(1);await follow();
 }
 function close(){if(page){page.clock.uninstall();page.dom.window.close();}}
 return {open,follow,submit,browse,close,store,errors,get page(){return page;},get requests(){return requests;}};
}
const cases=[
 ['solo_city_exploration','ai_summary','recall','gym, breakfast, parking',2],
 ['business_conference','full_reviews','recall','clean, quiet, wifi',3],
 ['family_vacation','ai_summary','non_recall','gym',8],
 ['romantic_getaway','full_reviews','non_recall','breakfast',8],
 ['friends_group_trip','ai_summary','recall','parking, safety',8],
 ['visit_with_elderly_parents','full_reviews','recall','',8]
];
for(const [scenario,review,condition,text,rows] of cases)test(`full flow without Supabase: ${scenario}, ${review}, ${condition}`,async()=>{
 const h=harness();const bridge={version:2,scenario_id:scenario,condition,q30:text,response_id:'R_'+scenario,student_id:'123456'};
 try{
  await h.open(`${base}?storage_mode=session&scenario_id=${scenario}&study_condition=${review}#qualtrics=`+encodeURIComponent(JSON.stringify(bridge)));
  await h.follow();let d=h.page.dom.window.document;
  assert.equal(d.querySelectorAll('.preference-table [role=row]').length,rows);
  assert.equal(d.querySelector('[data-demo]'),null);
  const url=h.page.dom.window.location.href;await h.open(url); // refresh retains the actual profile
  assert.equal(h.page.dom.window.document.querySelectorAll('.preference-table [role=row]').length,rows);
  await h.submit(); // profile acknowledgement -> browsing introduction
  await h.submit();await h.follow(); // full hotel browsing, no reviews
  assert.equal(h.page.dom.window.document.body.dataset.reviewVersion,'without');
  h.page.dom.window.HOTEL_SHOPPER_PROFILE.open();assert.equal(h.page.dom.window.document.querySelectorAll('.shopper-profile-row').length,rows);h.page.dom.window.HOTEL_SHOPPER_PROFILE.close();
  await h.browse(); // ratings without reviews
  assert.equal(h.page.dom.window.document.querySelectorAll('.survey-hotel-matrix').length,2,JSON.stringify({url:h.page.dom.window.location.href,text:h.page.dom.window.document.body.textContent.slice(0,400),errors:h.errors,session:[...h.store.values()].map(JSON.parse)}));
  await h.submit();await h.follow(); // review stage, correct AI treatment
  assert.equal(h.page.dom.window.document.body.dataset.reviewVersion,review==='ai_summary'?'with-ai-summary':'with');
  await h.browse(); // post-review ratings
  for(let i=0;i<7;i++)await h.submit();
  d=h.page.dom.window.document;assert.equal(d.querySelector('.survey-complete h1').textContent,'Website task complete');
  assert.match(d.getElementById('surveyStorageStatus').textContent,/return to Qualtrics/i);
  assert.doesNotMatch(d.getElementById('surveyStorageStatus').textContent,/saved successfully/i);
  const result=await h.page.dom.window.HotelSurveyStorage.load();assert.equal(result.survey.completion_status,'complete');assert.equal(result.survey.answers.scenario_attributes_prior.value,text);assert.equal(result.survey.answers.recall_assignment.condition,condition);assert.equal(result.browsing.length,4);
  assert.equal(h.requests,0);assert.deepEqual(h.errors,[]);
 }finally{h.close();}
});
test('session adapter is explicitly opt-in and a lost tab session does not contact the server',async()=>{
 const source=fs.readFileSync('assets/js/session-survey-storage.js','utf8');
 const ordinary=new JSDOM('',{url:base,runScripts:'outside-only'});ordinary.window.eval(source);assert.equal(ordinary.window.HotelSessionSurveyStorage,undefined);ordinary.window.close();
 const h=harness();try{await h.open(base+'?storage_mode=session&participant_id=session-missing#q3');assert.equal(h.requests,0);assert.match(h.page.dom.window.document.getElementById('surveySaveStatus').textContent,/session has ended/);}finally{h.close();}
});
