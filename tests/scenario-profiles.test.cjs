const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM,VirtualConsole}=require('jsdom');
const config=fs.readFileSync('assets/js/scenario-profiles.js','utf8');
const ids=['solo_city_exploration','business_conference','family_vacation','romantic_getaway','friends_group_trip','visit_with_elderly_parents'];
const inline=file=>fs.readFileSync(file,'utf8').replace(/<script src="\.\/([^"?]+)[^"]*"><\/script>/g,(_,path)=>'<script>'+fs.readFileSync(path,'utf8')+'</script>');
const pause=()=>new Promise(r=>setTimeout(r,15));
function fixtures(w){w.scrollTo=()=>{};w.navigator.sendBeacon=()=>true;w.IntersectionObserver=class{observe(){} unobserve(){} disconnect(){}};}
test('all six editable profiles, shared weights, original pretest prompts, independent snapshots',()=>{
 const dom=new JSDOM('',{url:'https://test/?scenario_id=family_vacation',runScripts:'outside-only'});dom.window.eval(config);
 try{const bank=dom.window.HotelScenarioProfiles;assert.deepEqual(Array.from(bank.profiles,p=>p.id),ids);
 const baseline=JSON.stringify(bank.profiles[0].weights);for(const p of bank.profiles)assert.equal(JSON.stringify(p.weights),baseline);
 assert.equal(bank.resolve().id,'family_vacation');assert.equal(bank.profiles.filter(p=>p.profile_is_placeholder).length,5);
 const snapshot=bank.snapshot('family_vacation');bank.get('family_vacation').weights.cleanliness=3;
 assert.equal(bank.resolve({answers:{scenario_assignment:snapshot}}).weights.cleanliness,2);
 assert.equal(bank.rows(bank.get('family_vacation'))[0][1],'3 - most important');
 assert.throws(()=>bank.get('not_a_scenario'),/Unknown scenario/);
 }finally{dom.window.close();}
});
test('research preview filters and opens the actual popup for all scenarios and both arms without network writes',()=>{
 for(const id of ids)for(const condition of ['recall','non_recall']){
  let requests=0;const errors=[];const vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e.message));
  const dom=new JSDOM(inline('profile-preview.html'),{url:`https://test/profile-preview.html?scenario_id=${id}&recall_condition=${condition}&attributes=gym,breakfast,parking`,runScripts:'dangerously',virtualConsole:vc,beforeParse(w){w.fetch=()=>{requests++;throw Error('Unexpected request');};}});
  try{const d=dom.window.document;assert.deepEqual(errors,[]);assert.equal(d.querySelectorAll('.preference-table [role=row]').length,condition==='recall'?2:8);assert.match(d.getElementById('profilePreview').textContent,/parking/);
  d.getElementById('popup').click();assert.equal(d.querySelectorAll('.shopper-profile-row').length,condition==='recall'?2:8);assert.equal(d.querySelector('.shopper-scenario h3').textContent,dom.window.HotelScenarioProfiles.get(id).title);assert.equal(requests,0);
  }finally{dom.window.close();}
 }
});
test('all 24 scenario × treatment handoffs persist the correct profile and Q30',async()=>{
 for(const id of ids)for(const review of ['ai_summary','full_reviews'])for(const condition of ['recall','non_recall']){
  const calls=[],errors=[];let survey;const vc=new VirtualConsole();vc.on('jsdomError',e=>{if(!/navigation/.test(e.message))errors.push(e.message);});
  const bridge={version:2,scenario_id:id,condition,q30:'gym, breakfast, parking',response_id:'R_'+id+'_'+review+'_'+condition,student_id:'123456'};
  const dom=new JSDOM(inline('index.html'),{url:`https://test/?scenario_id=${id}&study_condition=${review}#qualtrics=`+encodeURIComponent(JSON.stringify(bridge)),runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){fixtures(w);w.fetch=async(url,options)=>{const p=JSON.parse(options.body);calls.push(p);
   if(p.action==='resume')survey={participant_id:'00000000-0000-4000-8000-000000000001',condition:review,survey_version:review==='ai_summary'?'3':'2',answers:{student_id:p.answer},current_page:'scenario_attributes_prior'};
   if(p.action==='save')survey={...survey,answers:{...survey.answers,...p.answers},current_page:p.next_page};
   return {ok:true,json:async()=>({ok:true,survey,browsing:[]})};};}});
  await pause();try{assert.deepEqual(errors,[]);assert.equal(calls.length,2);assert.equal(survey.current_page,id);assert.equal(survey.answers.scenario_assignment.id,id);assert.equal(survey.answers.recall_assignment.scenario_id,id);assert.equal(survey.answers.recall_assignment.shown_attribute_ids.length,condition==='recall'?2:8);assert.ok(survey.answers.recall_assignment.matched_categories.includes('parking'));}finally{dom.window.close();}
 }
});
test('saved scenario overrides altered URL on reload; initial profile and popup agree',async()=>{
 for(const id of ids){
  let snapshot;const seed=new JSDOM('',{runScripts:'outside-only'});seed.window.eval(config);snapshot=JSON.parse(JSON.stringify(seed.window.HotelScenarioProfiles.snapshot(id)));seed.window.close();
  const vc=new VirtualConsole(),errors=[];vc.on('jsdomError',e=>{if(!/navigation/.test(e.message))errors.push(e.message);});
  const dom=new JSDOM(inline('index.html'),{url:'https://test/?participant_id=00000000-0000-4000-8000-000000000001&scenario_id=solo_city_exploration&study_condition=ai_summary&study_version=3#q3',runScripts:'dangerously',virtualConsole:vc,beforeParse(w){fixtures(w);w.fetch=async()=>({ok:true,json:async()=>({ok:true,browsing:[],survey:{participant_id:'00000000-0000-4000-8000-000000000001',condition:'ai_summary',survey_version:'3',current_page:id,answers:{scenario_assignment:snapshot,recall_assignment:{condition:'recall',shown_attribute_ids:['fitness_facilities','breakfast_quality']}}}})});}});
  await pause();try{assert.deepEqual(errors,[]);assert.equal(dom.window.document.querySelector('h1').textContent,snapshot.title);assert.equal(dom.window.document.querySelectorAll('.preference-table [role=row]').length,2);dom.window.HOTEL_SHOPPER_PROFILE.open();assert.equal(dom.window.document.querySelector('.shopper-scenario h3').textContent,snapshot.title);}finally{dom.window.close();}
 }
});
test('invalid or inconsistent version-2 scenario handoffs fail before any save',async()=>{
 for(const [query,id] of [['family_vacation','business_conference'],['bad_id','bad_id']]){
 let requests=0;const dom=new JSDOM(inline('index.html'),{url:`https://test/?scenario_id=${query}#qualtrics=`+encodeURIComponent(JSON.stringify({version:2,scenario_id:id,condition:'recall',q30:'gym',response_id:'R_test'})),runScripts:'dangerously',beforeParse(w){fixtures(w);w.fetch=()=>{requests++;throw Error('Unexpected request');};}});
 await pause();try{assert.equal(requests,0);assert.equal(dom.window.document.getElementById('surveySubmit').disabled,true);}finally{dom.window.close();}
 }
});
