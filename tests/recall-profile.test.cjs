const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {JSDOM,VirtualConsole}=require('jsdom');
const mapping=fs.readFileSync('assets/js/recall-mapping.js','utf8');
const scope={};vm.runInNewContext(mapping,scope);const m=scope.HotelRecallMapping;
const plain=x=>JSON.parse(JSON.stringify(x));
test('14 categories retained; only supported eight shown; exact narrow projection',()=>{
 const a=plain(m.assignment('clean, breakfast, gym, parking, safe','recall'));
 assert.deepEqual(a.matched_attribute_ids,['cleanliness','fitness_facilities','breakfast_quality']);
 assert.ok(a.matched_categories.includes('parking'));assert.ok(a.matched_categories.includes('safety'));
 assert.equal(a.fallback_used,false);
 const b=plain(m.assignment('bar, restaurant, pool','recall'));
 assert.deepEqual(b.matched_categories,['food_drink','recreational_amenities']);
 assert.deepEqual(b.matched_attribute_ids,[]);assert.equal(b.fallback_used,true);assert.equal(b.shown_attribute_ids.length,8);
 assert.ok(m.match('fitness facilities').categories.includes('recreational_amenities'));
});
test('negation, multi-label items, no match and constant control',()=>{
 assert.deepEqual(plain(m.match("I don't need gyms but breakfast is important").attribute_ids),['breakfast_quality']);
 assert.deepEqual(plain(m.match('housekeeping').attribute_ids),['cleanliness','service_quality']);
 assert.deepEqual(plain(m.match('no balcony, quiet, free wi-fi').attribute_ids),['room_comfort','wifi_reliability','noise_level']);
 assert.equal(m.assignment('any location','recall').fallback_used,true);
 assert.equal(m.assignment('parking','recall').fallback_used,true);
 assert.equal(m.assignment('','recall').fallback_used,true);
 assert.equal(m.assignment('gym','non_recall').shown_attribute_ids.length,8);
 assert.equal(m.assignment('','non_recall').fallback_used,false);
});
test('profile initial table and reopen popup share saved filtering and unchanged scores',()=>{
 const dom=new JSDOM('<body><button id="trigger">Profile</button></body>',{url:'https://test/?participant_id=p',runScripts:'outside-only'});
 dom.window.eval(fs.readFileSync('assets/js/scenario-profiles.js','utf8'));
 dom.window.eval(fs.readFileSync('assets/js/shopper-profile.js','utf8'));
 const api=dom.window.HOTEL_SHOPPER_PROFILE;
 api.setSurvey({answers:{recall_assignment:plain(m.assignment('gym, breakfast','recall'))}});
 api.open(dom.window.document.getElementById('trigger'));
 const rows=[...dom.window.document.querySelectorAll('.shopper-profile-row')];
 assert.equal(rows.length,2);assert.match(rows[0].textContent,/Fitness facilities[\s\S]*3 - most important/);
 assert.match(rows[1].textContent,/High-quality breakfast[\s\S]*1 - least important/);
 api.close();api.setSurvey({answers:{recall_assignment:plain(m.assignment('parking','recall'))}});api.open();
 assert.equal(dom.window.document.querySelectorAll('.shopper-profile-row').length,8);
 dom.window.close();
});
async function handoffCheck(condition,text){
 const calls=[],errors=[];let survey=null;
 const handoff={version:1,condition,q30:text,response_id:'R_test_'+condition,student_id:'123456',prolific_id:'P1'};
 const html=fs.readFileSync('index.html','utf8').replace(/<script src="\.\/([^"?]+)[^"]*"><\/script>/g,(_,file)=>'<script>'+fs.readFileSync(file,'utf8')+'</script>');
 const vc=new VirtualConsole();vc.on('jsdomError',e=>{if(!/navigation/.test(e.message))errors.push(e.message);});
 const dom=new JSDOM(html,{url:'https://test/?study_condition=ai_summary#qualtrics='+encodeURIComponent(JSON.stringify(handoff)),runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){
 w.scrollTo=()=>{};w.navigator.sendBeacon=()=>true;w.IntersectionObserver=class{observe(){} unobserve(){} disconnect(){}};
 w.fetch=async(url,options)=>{const p=JSON.parse(options.body);calls.push(p);
 if(p.action==='resume')survey={participant_id:'00000000-0000-4000-8000-000000000001',condition:'ai_summary',survey_version:'3',assigned_attributes:['location_convenience','fitness_facilities','cleanliness','service_quality'],answers:{student_id:p.answer},current_page:'scenario_attributes_prior'};
 if(p.action==='save')survey={...survey,answers:{...survey.answers,...p.answers},current_page:p.next_page};
 return {ok:true,json:async()=>({ok:true,survey,browsing:[]})};};
 }});
 await new Promise(r=>setTimeout(r,60));
 try{
 assert.deepEqual(errors,[]);assert.equal(calls.length,2);assert.equal(calls[0].student_id,'QX_'+handoff.response_id);
 assert.equal(calls[1].answers.scenario_attributes_prior.value,text);
 const a=calls[1].answers.recall_assignment;assert.equal(a.condition,condition);
 assert.deepEqual(a.shown_attribute_ids,plain(m.assignment(text,condition)).shown_attribute_ids);
 assert.equal(survey.current_page,'solo_city_exploration');assert.ok(!dom.window.location.hash.includes('qualtrics='));
 }finally{dom.window.close();}
}
test('Q30 handoff saves text and assignment once, skips duplicate ID and elicitation',async()=>{
 await handoffCheck('recall','gym, breakfast, parking');await handoffCheck('non_recall','gym');await handoffCheck('recall','safe, parking');
});
test('saved profile survives participant reload and filters the initial preference table',async()=>{
 for(const [condition,text,count] of [['recall','gym, breakfast',2],['non_recall','gym',8],['recall','parking',8]]){
  const html=fs.readFileSync('index.html','utf8').replace(/<script src="\.\/([^"?]+)[^"]*"><\/script>/g,(_,file)=>'<script>'+fs.readFileSync(file,'utf8')+'</script>');
  const assignment=plain(m.assignment(text,condition));
  const dom=new JSDOM(html,{url:'https://test/?participant_id=00000000-0000-4000-8000-000000000001&study_condition=ai_summary&study_version=3#q3',runScripts:'dangerously',pretendToBeVisual:true,beforeParse(w){
   w.scrollTo=()=>{};w.navigator.sendBeacon=()=>true;w.IntersectionObserver=class{observe(){} unobserve(){} disconnect(){}};
   w.fetch=async()=>({ok:true,json:async()=>({ok:true,browsing:[],survey:{participant_id:'00000000-0000-4000-8000-000000000001',condition:'ai_summary',survey_version:'3',current_page:'solo_city_exploration',assigned_attributes:['location_convenience','fitness_facilities','cleanliness','service_quality'],answers:{recall_assignment:assignment,scenario_attributes_prior:{value:text}}}})});
  }});
  await new Promise(r=>setTimeout(r,30));
  try{assert.equal(dom.window.document.querySelectorAll('.preference-table [role="row"]').length,count);}
  finally{dom.window.close();}
 }
});
