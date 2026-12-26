/* COAUTHOR EDIT POINT: Change weights within the scenario below (1, 2 or 3).
 * All six currently share the solo pilot scores. Five are provisional.
 * After editing: update profile_version, profile_is_placeholder and profile_source.
 * Saved participant snapshots will not change when this file is edited.
 */
(function(root){
  "use strict";
  const profiles = [
  {
    "id": "solo_city_exploration",
    "title": "Trip Scenario: Solo City Exploration",
    "description": "You are booking for yourself as a solo leisure traveler. Duration: 3 nights. Budget: up to $150/night. You will be out most of the day.",
    "nights": 3,
    "adults": 1,
    "children": 0,
    "profile_version": "placeholder-v1",
    "profile_is_placeholder": false,
    "profile_source": "solo_pilot_design",
    "weights": {
      "cleanliness": 2,
      "service_quality": 2,
      "room_comfort": 2,
      "wifi_reliability": 2,
      "noise_level": 2,
      "location_convenience": 3,
      "fitness_facilities": 3,
      "breakfast_quality": 1
    }
  },
  {
    "id": "business_conference",
    "title": "Trip Scenario: Business Conference",
    "description": "You are booking for yourself as a business traveler attending a multi-day conference. Duration: 3 nights. Budget: up to $200/night.",
    "nights": 3,
    "adults": 1,
    "children": 0,
    "profile_version": "placeholder-v1",
    "profile_is_placeholder": true,
    "profile_source": "copied_solo_profile_pending_coauthor_review",
    "weights": {
      "cleanliness": 2,
      "service_quality": 2,
      "room_comfort": 2,
      "wifi_reliability": 2,
      "noise_level": 2,
      "location_convenience": 3,
      "fitness_facilities": 3,
      "breakfast_quality": 1
    }
  },
  {
    "id": "family_vacation",
    "title": "Trip Scenario: Family Vacation",
    "description": "You are booking for yourself, your spouse, and two young children (ages 5 and 8). Duration: 4 nights. Budget: up to $180/night.",
    "nights": 4,
    "adults": 2,
    "children": 2,
    "profile_version": "placeholder-v1",
    "profile_is_placeholder": true,
    "profile_source": "copied_solo_profile_pending_coauthor_review",
    "weights": {
      "cleanliness": 2,
      "service_quality": 2,
      "room_comfort": 2,
      "wifi_reliability": 2,
      "noise_level": 2,
      "location_convenience": 3,
      "fitness_facilities": 3,
      "breakfast_quality": 1
    }
  },
  {
    "id": "romantic_getaway",
    "title": "Trip Scenario: Romantic Getaway",
    "description": "You are booking for yourself and your partner for a romantic weekend trip. Duration: 2 nights. Budget: up to $220/night.",
    "nights": 2,
    "adults": 2,
    "children": 0,
    "profile_version": "placeholder-v1",
    "profile_is_placeholder": true,
    "profile_source": "copied_solo_profile_pending_coauthor_review",
    "weights": {
      "cleanliness": 2,
      "service_quality": 2,
      "room_comfort": 2,
      "wifi_reliability": 2,
      "noise_level": 2,
      "location_convenience": 3,
      "fitness_facilities": 3,
      "breakfast_quality": 1
    }
  },
  {
    "id": "friends_group_trip",
    "title": "Trip Scenario: Friends Group Trip",
    "description": "You are booking for yourself and three close friends for a social weekend. Duration: 3 nights. Budget: up to $160/night.",
    "nights": 3,
    "adults": 4,
    "children": 0,
    "profile_version": "placeholder-v1",
    "profile_is_placeholder": true,
    "profile_source": "copied_solo_profile_pending_coauthor_review",
    "weights": {
      "cleanliness": 2,
      "service_quality": 2,
      "room_comfort": 2,
      "wifi_reliability": 2,
      "noise_level": 2,
      "location_convenience": 3,
      "fitness_facilities": 3,
      "breakfast_quality": 1
    }
  },
  {
    "id": "visit_with_elderly_parents",
    "title": "Trip Scenario: Visit with Elderly Parents",
    "description": "You are booking for your elderly parents (both in their 70s, with limited mobility). Duration: 4 nights. Budget: up to $190/night.",
    "nights": 4,
    "adults": 2,
    "children": 0,
    "profile_version": "placeholder-v1",
    "profile_is_placeholder": true,
    "profile_source": "copied_solo_profile_pending_coauthor_review",
    "weights": {
      "cleanliness": 2,
      "service_quality": 2,
      "room_comfort": 2,
      "wifi_reliability": 2,
      "noise_level": 2,
      "location_convenience": 3,
      "fitness_facilities": 3,
      "breakfast_quality": 1
    }
  }
];
  const attributes = [
  {
    "id": "cleanliness",
    "label": "Cleanliness"
  },
  {
    "id": "service_quality",
    "label": "Service quality"
  },
  {
    "id": "room_comfort",
    "label": "Comfortable room"
  },
  {
    "id": "wifi_reliability",
    "label": "Wi-Fi reliability"
  },
  {
    "id": "noise_level",
    "label": "Low Noise level (quietness)"
  },
  {
    "id": "location_convenience",
    "label": "Convenient location"
  },
  {
    "id": "fitness_facilities",
    "label": "Fitness facilities"
  },
  {
    "id": "breakfast_quality",
    "label": "High-quality breakfast"
  }
];
  const attributeIds = attributes.map(item=>item.id);
  const levels = {1:'least important',2:'moderately important',3:'most important'};
  function validate(profile){
    if(!profile || !profiles.some(s=>s.id===profile.id) || typeof profile.title!=='string' || typeof profile.description!=='string' || !Number.isInteger(profile.nights) || profile.nights<1 || !profile.weights || attributeIds.some(id=>![1,2,3].includes(profile.weights[id])))throw new Error('Invalid scenario preference profile.');
    return profile;
  }
  profiles.forEach(validate);
  function get(id){const p=profiles.find(p=>p.id===id);if(!p)throw new Error('Unknown scenario: '+id);return p;}
  function snapshot(id){return JSON.parse(JSON.stringify(get(id)));}
  function resolve(survey){
    const saved=survey && survey.answers && survey.answers.scenario_assignment;
    if(saved)return validate(saved);
    const id=new URLSearchParams(root.location && root.location.search || '').get('scenario_id') || 'solo_city_exploration';
    return get(id);
  }
  function rows(profile){return attributes.map(a=>[a.label,profile.weights[a.id]+' - '+levels[profile.weights[a.id]],profile.weights[a.id]===3]);}
  root.HotelScenarioProfiles={profiles,attributes,attributeIds,get,snapshot,resolve,rows,validate};
})(typeof window!=='undefined'?window:globalThis);
