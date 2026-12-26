/* Optional browser-session adapter for the full survey without server recording.
 * Enabled only by storage_mode=session; normal server-backed collection is unchanged.
 * Temporary state lives in this tab and is not uploaded to any API.
 */
(function () {
  "use strict";
  const params = new URLSearchParams(location.search);
  if (params.get("storage_mode") !== "session") return;
  const key = "hotel-survey-session-v1";
  let participantId = params.get("participant_id") || "";
  const hotels = ["arlo-chicago", "nobu-hotel-chicago"];
  const conditions = ["ai_summary", "full_reviews", "ai_summary_min2sec", "full_reviews_min2sec"];
  const clone = value => JSON.parse(JSON.stringify(value));
  function read() {
    try { return JSON.parse(window.sessionStorage.getItem(key) || "null"); }
    catch (_) { throw new Error("Browser session storage is unavailable. Enable it for this site to continue without server saving."); }
  }
  function write(state) {
    try { window.sessionStorage.setItem(key, JSON.stringify(state)); }
    catch (_) { throw new Error("Your browser could not retain the current survey step. Enable session storage to continue."); }
  }
  function current() {
    const state = read();
    if (!state || !participantId || state.survey.participant_id !== participantId) {
      throw new Error("This browser session has ended. Return to Qualtrics and reopen the hotel website.");
    }
    return state;
  }
  function result(state) {
    const minimum = state.survey.condition.endsWith("min2sec") ? 2000 : 10000;
    return clone({ ok: true, survey: state.survey,
      browsing: Object.values(state.browsing).filter(r => r.metrics.total_viewing_ms >= minimum) });
  }
  function assignedAttributes(studentId) {
    // Match the existing server's deterministic assignment for outcome questions.
    const optional = ["cleanliness", "service_quality", "room_comfort", "wifi_reliability", "noise_level", "breakfast_quality"];
    let seed = 2166136261;
    const label = `hotel-attributes-v2:${studentId.trim().toUpperCase()}`;
    for (let i = 0; i < label.length; i++) { seed ^= label.charCodeAt(i); seed = Math.imul(seed, 16777619); }
    for (let i = optional.length - 1; i > 0; i--) {
      seed += 0x6D2B79F5;
      let value = seed; value = Math.imul(value ^ (value >>> 15), value | 1);
      value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
      const index = Math.floor((((value ^ (value >>> 14)) >>> 0) / 4294967296) * (i + 1));
      [optional[i], optional[index]] = [optional[index], optional[i]];
    }
    return ["location_convenience", "fitness_facilities", ...optional.slice(0, 2)];
  }
  window.HotelSessionSurveyStorage = {
    mode: "session",
    load: async () => result(current()),
    resume: async (studentId, condition, answer) => {
      const id = String(studentId || "").trim().toUpperCase();
      if (!id || !conditions.includes(condition)) throw new Error("Invalid participant or survey condition.");
      let state = read();
      if (!state || state.survey.student_id !== id) {
        state = { browsing: {}, survey: {
          participant_id: "session-" + crypto.randomUUID(), student_id: id, condition,
          survey_version: condition.startsWith("ai_summary") ? "3" : "2",
          assigned_attributes: assignedAttributes(id),
          answers: { student_id: { ...(answer || {}), value: id } },
          completed_pages: ["student_id"], current_page: "scenario_attributes_prior",
          completion_status: "in_progress", storage_mode: "session", completed_at: null
        } };
        write(state);
      }
      participantId = state.survey.participant_id;
      return result(state);
    },
    save: async (pageId, answers, nextPage, complete) => {
      const state = current();
      state.survey.answers = { ...state.survey.answers, ...clone(answers) };
      state.survey.completed_pages = [...new Set([...state.survey.completed_pages, pageId])];
      state.survey.current_page = complete ? "complete" : nextPage;
      if (complete) {
        state.survey.completion_status = "complete";
        state.survey.completed_at = new Date().toISOString();
      }
      write(state); return result(state);
    },
    browse: async stage => {
      if (!["information", "reviews"].includes(stage)) throw new Error("Invalid browsing stage.");
      const state = current();
      const events = typeof window.HOTEL_EXPERIMENT_GET_PAYLOAD === "function"
        ? window.HOTEL_EXPERIMENT_GET_PAYLOAD().events || [] : [];
      events.filter(e => e.event_type === "page_timing" && e.value?.context === "hotel_modal" && hotels.includes(e.element_id)).forEach(e => {
        const id = stage + ":" + e.element_id;
        const record = state.browsing[id] || { hotel_id: e.element_id, browsing_stage: stage, visits: {}, metrics: {} };
        record.visits[e.event_id] = Math.max(0, Number(e.value.duration_ms) || 0);
        record.metrics.total_viewing_ms = Object.values(record.visits).reduce((a, b) => a + b, 0);
        state.browsing[id] = record;
      });
      const minimum = state.survey.condition.endsWith("min2sec") ? 2000 : 10000;
      if (!hotels.every(id => Number(state.browsing[stage + ":" + id]?.metrics.total_viewing_ms) >= minimum)) {
        throw new Error("Please view both hotel popups for the required time before continuing.");
      }
      state.survey.current_page = stage === "information" ? "pre_review_hotel_ratings" : "post_review_hotel_ratings";
      write(state); return result(state);
    }
  };
})();
