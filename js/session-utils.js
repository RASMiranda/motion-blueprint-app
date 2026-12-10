/* ============================================================
   SessionUtils — pure, DOM-free logic for logged workout sessions:
   id generation, and the export/import merge behavior.

   Kept in its own file (instead of inline in index.html) so it can
   be loaded two ways with zero build step and zero dependencies:
     - in the browser, via <script src="./js/session-utils.js">,
       which attaches `window.SessionUtils`
     - in Node, via require('./js/session-utils.js'), used by the
       unit tests under tests/unit/
   ============================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SessionUtils = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {

  const EXPORT_FORMAT_VERSION = 1;

  // Same id shape used throughout the app (finishWorkout, the
  // pre-existing-session id backfill in renderProgress, and import).
  function generateSessionId(now, random) {
    now = now === undefined ? Date.now() : now;
    const rand = random === undefined ? Math.random().toString(36).slice(2, 7) : random;
    return `sess_${now}_${rand}`;
  }

  // Wraps a history array for export. `exportedAt` is injectable for
  // deterministic tests; defaults to "now" for real use.
  function buildExportPayload(history, exportedAt) {
    return {
      app: 'motion-blueprint',
      type: 'session-export',
      version: EXPORT_FORMAT_VERSION,
      exportedAt: exportedAt || new Date().toISOString(),
      sessions: history
    };
  }

  // The exact filename exportSessions() saves as — pulled out here so the
  // UI's "here's exactly what got saved" confirmation message and the
  // actual download always agree, and so the format is unit-testable.
  // `date` is injectable for deterministic tests; defaults to "now".
  function buildExportFilename(date) {
    const d = date || new Date();
    return `motion-blueprint-sessions-${d.toISOString().slice(0, 10)}.json`;
  }

  // Parses raw import file text into an array of session-like objects.
  // Accepts either our own {sessions:[...]} export shape or a bare
  // array, so a manually trimmed/edited file still imports. Throws a
  // short, user-facing message on anything unusable — callers show it
  // directly rather than a raw parser/stack error.
  function parseImportPayload(rawText) {
    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch (e) {
      throw new Error("That file isn't valid JSON");
    }
    const sessions = Array.isArray(parsed) ? parsed : parsed && parsed.sessions;
    if (!Array.isArray(sessions)) {
      throw new Error('Not a recognized Motion Blueprint export');
    }
    return sessions;
  }

  // Merges `incoming` sessions into `existingHistory`, skipping anything
  // malformed (missing date/day) and anything whose id already exists
  // (a duplicate — already logged or already imported once before),
  // so re-importing the same file is a no-op rather than creating
  // duplicate cards. Returns a NEW array (existingHistory is not
  // mutated) sorted newest-first, plus counts for the UI to report.
  function mergeImportedSessions(existingHistory, incoming) {
    const merged = existingHistory.slice();
    const existingIds = new Set(merged.map(h => h.id));
    let added = 0, skipped = 0;

    incoming.forEach(s => {
      if (!s || typeof s !== 'object' || !s.date || !s.day) { skipped++; return; }
      const session = s.id ? s : Object.assign({}, s, { id: generateSessionId() });
      if (existingIds.has(session.id)) { skipped++; return; }
      existingIds.add(session.id);
      merged.push(session);
      added++;
    });

    merged.sort((a, b) => new Date(b.date) - new Date(a.date));
    return { merged, added, skipped };
  }

  // Exercises that were renamed: logged name -> current name. Logged history
  // is never rewritten, so lookups map old names to the current one.
  const RENAMED_EXERCISES = {
    'Heavy Leg Press (sled-push style)': 'Leg Press'
  };
  function canonicalExerciseName(name) {
    return Object.prototype.hasOwnProperty.call(RENAMED_EXERCISES, name) ? RENAMED_EXERCISES[name] : name;
  }

  // Finds the most recent logged session for a given plan + day (history
  // is stored newest-first, so the first match wins). Used to pre-fill a
  // freshly-started workout with last time's numbers. Returns null when
  // this day has never been logged before.
  function findLastSessionForDay(history, planTitle, dayLabel) {
    if (!Array.isArray(history)) return null;
    return history.find(h => h && h.plan === planTitle && h.day === dayLabel) || null;
  }

  // Given a matched prior session (or null) and the flat position + name
  // of an exercise being started fresh, returns the sets logged for that
  // same exercise last time, or null when there's nothing to pre-fill
  // from — no prior session, the exercise didn't exist in it yet, or the
  // name at that position no longer matches (e.g. a different alternative
  // was selected, or the day's exercise list changed since).
  //
  // `flatIndex` mirrors the order finishWorkout() pushes exercises in
  // (iterating day.blocks then block.exercises), so it lines up directly
  // with position in the stored `exercises` array.
  function findPriorSets(lastSession, flatIndex, exerciseName) {
    if (!lastSession || !Array.isArray(lastSession.exercises)) return null;
    const prev = lastSession.exercises[flatIndex];
    if (!prev || canonicalExerciseName(prev.name) !== exerciseName || !Array.isArray(prev.sets)) return null;
    return prev.sets;
  }

  // Works out which option was used last time for an exercise slot, so a
  // fresh start can pre-select it (and its pre-fill numbers line up with
  // what's shown). `prior` is the stored exercise at the same flat position,
  // `optionNames` the slot's option names in order ([default name] when it
  // has no alternatives), `blockLabel` the block the slot sits in now.
  // Returns { choice: <index> } for an official option, { choice: 'custom',
  // name } for a typed-in one, or null when there's nothing safe to carry
  // over. A custom name is only trusted when the block label also matches,
  // so a day whose exercise list changed can't misattribute a different
  // exercise's name to this slot.
  function resolvePriorChoice(prior, optionNames, blockLabel) {
    if (!prior || typeof prior.name !== 'string' || !prior.name) return null;
    const canonical = canonicalExerciseName(prior.name);
    const idx = Array.isArray(optionNames) ? optionNames.indexOf(canonical) : -1;
    if (idx >= 0) return { choice: idx };
    if (prior.blockLabel === blockLabel) return { choice: 'custom', name: prior.name };
    return null;
  }

  // Label for one tab in an exercise's variant selector. Uses the variant's
  // own name (minus any "(...)" detail); when a variant has no name, falls
  // back to the exercise name; only when both are missing uses a numbered
  // "Option N". The name is never split on "/": that turned
  // "1/2 Kneeling Single Arm Overhead Press" into the tab "1".
  function variantTabLabel(variantLabel, exerciseName, index) {
    const clean = (s) => (typeof s === 'string' ? s.split('(')[0].trim() : '');
    return clean(variantLabel) || clean(exerciseName) || `Option ${(index || 0) + 1}`;
  }

  return {
    variantTabLabel,
    canonicalExerciseName,
    RENAMED_EXERCISES,
    EXPORT_FORMAT_VERSION,
    generateSessionId,
    buildExportPayload,
    buildExportFilename,
    parseImportPayload,
    mergeImportedSessions,
    findLastSessionForDay,
    findPriorSets,
    resolvePriorChoice
  };
});
