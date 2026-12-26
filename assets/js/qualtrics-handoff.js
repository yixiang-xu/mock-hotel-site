// Consume Qualtrics handoff before any tracking script reads the URL.
(function () {
  if (!location.hash.startsWith('#qualtrics=')) return;
  try {
    var data=JSON.parse(decodeURIComponent(location.hash.slice(11)));
    if(![1,2].includes(data.version) || !['recall','non_recall'].includes(data.condition) || typeof data.q30!=='string' || !data.response_id)throw new Error('Invalid Qualtrics handoff');
    if(data.version===2 && (!data.scenario_id || data.scenario_id!==new URLSearchParams(location.search).get('scenario_id')))throw new Error('Missing or inconsistent scenario assignment');
    if(data.scenario_id)window.HotelScenarioProfiles.get(data.scenario_id);
    window.HOTEL_QUALTRICS_HANDOFF=data;
  } catch(error) { window.HOTEL_QUALTRICS_HANDOFF_ERROR=error.message; }
  history.replaceState(null,'',location.pathname+location.search+'#q1');
})();
