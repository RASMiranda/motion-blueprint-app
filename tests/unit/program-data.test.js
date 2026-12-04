const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const SessionUtils = require('../../js/session-utils.js');

// Evaluates the PLANS data block straight out of index.html (ex()/opt()
// helpers + PLANS), so the test sees exactly what the app ships.
function loadPlans() {
  const html = fs.readFileSync(path.join(__dirname, '../../index.html'), 'utf8');
  const start = html.indexOf('function ex(name');
  const end = html.indexOf('/* ====', start);
  const mod = { exports: {} };
  new Function('module', html.slice(start, end) + ';module.exports = PLANS;')(mod);
  return mod.exports;
}

const PLANS = loadPlans();
const all = [];
for (const [planKey, plan] of Object.entries(PLANS)) {
  for (const day of plan.days) {
    for (const block of day.blocks) {
      for (const exc of block.exercises) all.push({ where: `${planKey}/${day.id}/${block.label}`, exc });
    }
  }
}

// Warm-up steps live in WARMUPS (RPE 1-4 per the Guide, no per-set logging
// of effort), not PLANS, so no PLANS exercise is an intentional exception.
const RPE_EXCEPTIONS = new Set([]);

test('every exercise has a recommended RPE (reps text, option label or rpe field)', () => {
  const missing = all.filter(({ exc }) =>
    !RPE_EXCEPTIONS.has(exc.name) &&
    !/RPE/i.test(exc.reps) &&
    !(exc.options || []).some(o => /RPE/i.test(o.l)) &&
    !exc.rpe);
  assert.deepEqual(missing.map(m => `${m.where}: ${m.exc.name}`), []);
});

test('rpe fields are valid 1-10 values or ranges and never duplicate an existing target', () => {
  for (const { where, exc } of all) {
    if (!exc.rpe) continue;
    assert.match(exc.rpe, /^(10|[1-9])(-(10|[1-9]))?$/, `${where}: ${exc.name}`);
    assert.doesNotMatch(exc.reps, /RPE/i, `${where}: ${exc.name} already has an RPE in reps`);
  }
});

test('every variant tab label is non-empty and no tab is a bare index', () => {
  for (const { where, exc } of all) {
    const labels = exc.options
      ? exc.options.map((o, i) => SessionUtils.variantTabLabel(o.l, exc.name, i))
      : [SessionUtils.variantTabLabel(null, exc.name, 0)];
    for (const l of labels) {
      assert.ok(l && !/^\d+$/.test(l) && !/^Option \d+$/.test(l), `${where}: ${exc.name} -> "${l}"`);
    }
  }
});
