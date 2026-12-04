// @ts-check
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const os = require('os');
const path = require('path');

const FIXTURE_EXPORT = path.join(__dirname, 'fixtures', 'sample-export.json');

// A fresh service-worker registration makes the app auto-reload itself once
// (see index.html's `controllerchange` handler) — wait for the SW to take
// control and give that reload a moment to happen before interacting, so
// tests don't race it.
async function gotoAndSettle(page, path = '/') {
  await page.goto(path);
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(500);
  await page.waitForLoadState('load').catch(() => {});
}

// Drives one full workout end to end: pick the Total Body plan, open its
// first day, check off one set, click through every block, and finish.
// Returns nothing — caller asserts on wherever the flow lands.
async function logAFullWorkout(page) {
  await page.locator('.plan-card', { hasText: 'Total Body Blueprint' }).click();
  await page.locator('#daylist-items .day-card').first().click();
  await expect(page.locator('#screen-workout')).toBeVisible();

  // Mark the first set of the first exercise as done, so the finished
  // session has a non-zero doneSets count.
  await page.locator('.set-row .check').first().click();

  // Click through every block; on the last one this same button finishes
  // the workout (see nextBlock() in index.html — no separate confirm step).
  for (let i = 0; i < 10; i++) {
    if (await page.locator('#screen-complete').evaluate(el => el.classList.contains('active'))) break;
    await page.locator('#workout-next').click();
  }
  await expect(page.locator('#screen-complete')).toBeVisible();
}

test.describe('Motion Blueprint', () => {
  test('home screen loads with all three training plans', async ({ page }) => {
    await gotoAndSettle(page);
    await expect(page.locator('#screen-home')).toBeVisible();
    await expect(page.locator('.hero h1')).toContainText('Motion');
    await expect(page.locator('.plan-card', { hasText: 'Total Body Blueprint' })).toBeVisible();
    await expect(page.locator('.plan-card', { hasText: 'Upper / Lower Blueprint' })).toBeVisible();
    await expect(page.locator('.plan-card', { hasText: 'Jump, Tendon & Hyrox (2-day)' })).toBeVisible();
  });

  test('2-day Jump, Tendon & Hyrox path: both days open and every exercise has a demo link', async ({ page }) => {
    await gotoAndSettle(page);
    await page.locator('.plan-card', { hasText: 'Jump, Tendon & Hyrox (2-day)' }).click();
    const days = page.locator('#daylist-items .day-card');
    await expect(days).toHaveCount(2);

    for (let d = 0; d < 2; d++) {
      await page.locator('#screen-daylist .back').click().catch(() => {});
      if (!(await days.first().isVisible())) {
        await gotoAndSettle(page);
        await page.locator('.plan-card', { hasText: 'Jump, Tendon & Hyrox (2-day)' }).click();
      }
      await days.nth(d).click();
      await expect(page.locator('#screen-workout')).toBeVisible();
      for (let i = 0; i < 5; i++) {
        const cards = page.locator('.exercise-card');
        const n = await cards.count();
        expect(n).toBeGreaterThan(0);
        for (let c = 0; c < n; c++) {
          const name = await cards.nth(c).locator('.ex-name').innerText();
          // The only exercise without a demo is the cardio choice (treadmill/bike).
          if (name.startsWith('400m Treadmill')) {
            await expect(cards.nth(c).locator('.vt-main')).toContainText('No demo linked');
          } else {
            await expect(cards.nth(c).locator('a.ex-video-btn')).toHaveAttribute('href', /youtube\.com\/watch\?v=/);
          }
        }
        if (i < 4) await page.locator('#workout-next').click();
      }
      await page.locator('.back').filter({ visible: true }).first().click().catch(() => {});
    }
  });

  test('cancelling an in-progress workout discards it without logging', async ({ page }) => {
    await gotoAndSettle(page);
    await page.locator('.plan-card', { hasText: 'Total Body Blueprint' }).click();
    await page.locator('#daylist-items .day-card').first().click();
    await page.locator('.set-row .check').first().click();

    // "Keep" dismisses the confirm and stays in the workout.
    await page.locator('#workout-cancel-btn').click();
    await page.locator('#cancel-workout-no').click();
    await expect(page.locator('#screen-workout')).toBeVisible();

    await page.locator('#workout-cancel-btn').click();
    await page.locator('#cancel-workout-yes').click();
    await expect(page.locator('#screen-home')).toBeVisible();
    await expect(page.locator('.resume-banner')).toHaveCount(0);

    const history = await page.evaluate(() => state.history.length);
    expect(history).toBe(0);
  });

  test('day-select cards stay a consistent width regardless of title length', async ({ page }) => {
    // Regression test: .day-card is a <button> with display:flex but no
    // explicit width, so it used to shrink-wrap to its own title text —
    // "Day 1 — Squat Focus" (short) rendered visibly narrower than
    // "Day 2 — Bench Press Focus" (longer). The 4-Day plan's day list
    // looked fine only by coincidence (its titles are all similar length).
    await gotoAndSettle(page);
    await page.locator('.plan-card', { hasText: 'Total Body Blueprint' }).click();
    await expect(page.locator('#screen-daylist')).toBeVisible();

    const cards = page.locator('#daylist-items .day-card');
    await expect(cards).toHaveCount(3);
    const widths = await cards.evaluateAll(els => els.map(el => el.getBoundingClientRect().width));
    expect(widths[0]).toBeGreaterThan(0);
    expect(widths[1]).toBeCloseTo(widths[0], 0);
    expect(widths[2]).toBeCloseTo(widths[0], 0);
  });

  test('shows an install-the-app banner with a working APK link when run as a browser tab', async ({ page }) => {
    await gotoAndSettle(page);
    const banner = page.locator('#install-banner');
    await expect(banner).toBeVisible();
    // Banner copy now focuses on address-bar hiding as the install benefit
    await expect(banner).toContainText('Hide the address bar');

    // In a desktop test environment beforeinstallprompt never fires,
    // so the link keeps its APK href fallback.
    const link = page.locator('#install-banner-link');
    await expect(link).toHaveAttribute('href', /^https:\/\/github\.com\/RASMiranda\/motion-blueprint-app\/releases\/download\/.+\/Motion\.apk$/);
    await expect(link).toHaveAttribute('target', '_blank');
  });

  test('hides the install banner when already running as the installed app', async ({ page }) => {
    // Stub matchMedia before any page script runs, so isInstalledApp() sees
    // display-mode: standalone as matching — the same signal a real
    // installed/TWA session reports.
    await page.addInitScript(() => {
      const realMatchMedia = window.matchMedia.bind(window);
      window.matchMedia = (query) => {
        if (typeof query === 'string' && query.includes('display-mode: standalone')) {
          return /** @type {MediaQueryList} */ ({
            matches: true, media: query,
            addListener(){}, removeListener(){},
            addEventListener(){}, removeEventListener(){},
            dispatchEvent(){ return true; }
          });
        }
        return realMatchMedia(query);
      };
    });

    await gotoAndSettle(page);
    await expect(page.locator('#install-banner')).not.toHaveClass(/show/);
    await expect(page.locator('#install-banner')).not.toBeVisible();
  });

  test('About screen links to the GitHub repo', async ({ page }) => {
    await gotoAndSettle(page);
    await page.locator('.quick-btn', { hasText: "Coaches' Note" }).click();
    await expect(page.locator('#screen-about')).toBeVisible();

    const link = page.locator('#github-repo-link');
    await expect(link).toBeVisible();
    await expect(link).toContainText('View source on GitHub');
    await expect(link).toHaveAttribute('href', 'https://github.com/RASMiranda/motion-blueprint-app');
    await expect(link).toHaveAttribute('target', '_blank');
  });

  test('exercise alternatives show a "why pick this" hint from the source program', async ({ page }) => {
    await gotoAndSettle(page);
    await page.locator('.plan-card', { hasText: 'Total Body Blueprint' }).click();
    await page.locator('#daylist-items .day-card').first().click();
    await expect(page.locator('#screen-workout')).toBeVisible();

    // Block A (Power Development) has no alternatives with a "why" — only
    // block B (Squat Variations / Rear Delts) does. Advance one block.
    await page.locator('#workout-next').click();

    const squatCard = page.locator('.exercise-card').first();
    await expect(squatCard.locator('.option-toggle button').first()).toContainText('Barbell Back Squat');

    // Default option (Barbell Back Squat) has no stated reason to pick it
    // over the alternative — no hint shown.
    await expect(squatCard.locator('.option-why')).toHaveCount(0);

    // Selecting the alternative (Dumbbell Goblet Squat) reveals why you'd
    // pick it, straight from the source program.
    await squatCard.locator('.option-toggle button', { hasText: 'Dumbbell Goblet Squat' }).click();
    await expect(squatCard.locator('.option-why')).toContainText('No barbell or squat rack');

    // Switching back hides it again.
    await squatCard.locator('.option-toggle button', { hasText: 'Barbell Back Squat' }).click();
    await expect(squatCard.locator('.option-why')).toHaveCount(0);
  });

  test('DB 3-Point Row offers a Barbell Row alternative with its own demo video', async ({ page }) => {
    await gotoAndSettle(page);
    await page.locator('.plan-card', { hasText: 'Total Body Blueprint' }).click();
    // Day 2 (Bench Press Focus): Block C holds the Row exercise.
    await page.locator('#daylist-items .day-card').nth(1).click();
    await expect(page.locator('#screen-workout')).toBeVisible();
    await page.locator('#workout-next').click(); // A -> B
    await page.locator('#workout-next').click(); // B -> C

    const rowCard = page.locator('.exercise-card').nth(1);
    await expect(rowCard.locator('.ex-name')).toContainText('DB 3-Point Row / Barbell Row');
    await expect(rowCard.locator('.option-toggle button').first()).toContainText('DB 3-Point Row');

    // Default option's demo is the existing DB 3-Point Row video.
    await expect(rowCard.locator('.ex-video-btn')).toHaveAttribute('href', /Y4KIH1q-yzI/);

    // Selecting Barbell Row swaps in its own demo video.
    await rowCard.locator('.option-toggle button', { hasText: 'Barbell Row' }).click();
    await expect(rowCard.locator('.ex-video-btn')).toHaveAttribute('href', /CqLKxG-IpHU/);
  });

  test('every exercise offers a Custom option, even ones with no documented alternative', async ({ page }) => {
    await gotoAndSettle(page);
    await page.locator('.plan-card', { hasText: 'Total Body Blueprint' }).click();
    await page.locator('#daylist-items .day-card').first().click();
    await expect(page.locator('#screen-workout')).toBeVisible();

    // Block D1 (Hamstrings) has no options array at all in PLANS.
    for (let i = 0; i < 3; i++) {
      await page.locator('#workout-next').click();
    }
    const hamstringCard = page.locator('.exercise-card').first();
    await expect(hamstringCard.locator('.ex-name')).toContainText('Stability Ball Hamstring Curl Series');
    await expect(hamstringCard.locator('.option-toggle button')).toHaveCount(2);
    await expect(hamstringCard.locator('.custom-exercise-input')).toHaveCount(0);

    await hamstringCard.locator('.option-toggle button', { hasText: 'Custom' }).click();
    const customInput = hamstringCard.locator('.custom-exercise-input input');
    await expect(customInput).toBeVisible();
    await customInput.fill('Lying Leg Curl Machine');
    await customInput.blur(); // onchange (not oninput) is what re-renders the video row

    // No video mapped for a made-up name — falls back gracefully, and
    // reflects exactly what was typed rather than the original exercise's
    // own video (which would misleadingly suggest that's what's logged).
    await expect(hamstringCard.locator('.ex-media')).toContainText('Lying Leg Curl Machine');
    await expect(hamstringCard.locator('.ex-video-btn')).toContainText('No demo linked');
  });

  test('logging a Custom exercise name records it in session history', async ({ page }) => {
    await gotoAndSettle(page);
    await page.locator('.plan-card', { hasText: 'Total Body Blueprint' }).click();
    await page.locator('#daylist-items .day-card').first().click();
    await expect(page.locator('#screen-workout')).toBeVisible();

    const powerCard = page.locator('.exercise-card').first();
    await expect(powerCard.locator('.ex-name')).toContainText('Box Jumps / Squat Jumps');
    await powerCard.locator('.option-toggle button', { hasText: 'Custom' }).click();
    await powerCard.locator('.custom-exercise-input input').fill('Sled Push');

    for (let i = 0; i < 10; i++) {
      if (await page.locator('#screen-complete').evaluate(el => el.classList.contains('active'))) break;
      await page.locator('#workout-next').click();
    }
    await expect(page.locator('#screen-complete')).toBeVisible();
    await page.locator('.btn-primary', { hasText: 'Back to Home' }).click();

    await page.locator('button.tab-btn[data-tab="screen-progress"]').click();
    const firstCard = page.locator('#progress-list .session-card').first();
    await firstCard.locator('.session-toggle').click();
    await expect(page.locator('.session-log-ex-name').first()).toContainText('Sled Push');
  });

  test('warm-up steps show a video preview and demo link', async ({ page }) => {
    await gotoAndSettle(page);
    await page.locator('button.tab-btn[data-tab="screen-warmup-select"]').click();
    await expect(page.locator('#screen-warmup-select')).toBeVisible();

    await page.locator('#warmup-day-list .day-card').first().click();
    await expect(page.locator('#screen-warmup-detail')).toBeVisible();

    const firstStep = page.locator('.warmup-step').first();
    await expect(firstStep.locator('.t')).toContainText('Hooklying Breathing');

    const link = firstStep.locator('.ex-video-btn');
    await expect(link).toContainText('Watch demo');
    await expect(link).toHaveAttribute('href', /^https:\/\/www\.youtube\.com\/watch\?v=[A-Za-z0-9_-]+$/);
    await expect(link).toHaveAttribute('target', '_blank');
  });

  test('warm-up Prehab and Core steps are grouped as a superset', async ({ page }) => {
    await gotoAndSettle(page);
    await page.locator('button.tab-btn[data-tab="screen-warmup-select"]').click();
    await page.locator('#warmup-day-list .day-card').first().click();
    await expect(page.locator('#screen-warmup-detail')).toBeVisible();

    // Steps 1-4 (Breathing, Lower Body, Upper Body, Total Body) are plain,
    // sequential steps — not part of any superset group.
    const steps = page.locator('#warmup-detail-steps > .warmup-step');
    await expect(steps).toHaveCount(4);

    // Steps 5 and 6 (Prehab, Core) are always performed back-to-back — the
    // program pairs them as a superset — and should render inside one
    // labeled group instead of as flat, separate rows. Day 1's pair is
    // Leaning Wall Calf Raises (Prehab) + Bench Reverse Plank Hip Flexor
    // Raises (Core).
    const group = page.locator('#warmup-detail-steps .wstep-superset-group');
    await expect(group).toBeVisible();
    await expect(group.locator('.wstep-superset-label')).toContainText('Superset');
    await expect(group.locator('.warmup-step')).toHaveCount(2);
    await expect(group.locator('.warmup-step').nth(0).locator('.t')).toContainText('Leaning Wall Calf Raises');
    await expect(group.locator('.warmup-step').nth(1).locator('.t')).toContainText('Bench Reverse Plank Hip Flexor Raises');
  });

  test('Day 4 Upper Body finisher shows a video for each circuit exercise', async ({ page }) => {
    // Regression test: exercises without swap options used to have their
    // name truncated at the first "/" before the video lookup (e.g.
    // "2KB/2DB Thruster" -> "2KB"), which partial-matched whichever
    // VIDEO_MAP entry starting with "2KB" happened to come first —
    // "2KB/2DB Farmer Carry" — instead of the Thruster's own video.
    //
    // The finisher is also a circuit of two distinct exercises (Thruster,
    // then Front Plank), each with its own demo video in the source PDF —
    // previously only the first ever got its own card/video; the second
    // was just plain text in the first exercise's note.
    await gotoAndSettle(page);
    await page.locator('.plan-card', { hasText: 'Upper / Lower Blueprint' }).click();
    await page.locator('#daylist-items .day-card').nth(3).click();
    await expect(page.locator('#screen-workout')).toBeVisible();

    // Blocks: A (Power), B1/B2, C1/C2, D1/D2, E (Finisher) — 4 clicks to
    // reach the finisher block.
    for (let i = 0; i < 4; i++) {
      await page.locator('#workout-next').click();
    }

    const cards = page.locator('.exercise-card');
    await expect(cards).toHaveCount(2);

    await expect(cards.nth(0).locator('.ex-name')).toContainText('Thruster');
    await expect(cards.nth(0).locator('.ex-video-btn')).toHaveAttribute('href', 'https://www.youtube.com/watch?v=gr7TjKm0wCw');

    await expect(cards.nth(1).locator('.ex-name')).toContainText('Front Plank');
    await expect(cards.nth(1).locator('.ex-video-btn')).toHaveAttribute('href', 'https://www.youtube.com/watch?v=B4_gxkICr5M');
  });

  test('Day 1 finisher shows a video for each circuit exercise (Farmer Carry + Plank Drag)', async ({ page }) => {
    await gotoAndSettle(page);
    await page.locator('.plan-card', { hasText: 'Total Body Blueprint' }).click();
    await page.locator('#daylist-items .day-card').first().click();
    await expect(page.locator('#screen-workout')).toBeVisible();

    // Blocks: A (Power), B1/B2, C1/C2, D1/D2, E (Finisher) — 4 clicks to
    // reach the finisher block.
    for (let i = 0; i < 4; i++) {
      await page.locator('#workout-next').click();
    }

    const cards = page.locator('.exercise-card');
    await expect(cards).toHaveCount(2);

    await expect(cards.nth(0).locator('.ex-name')).toContainText('Farmer Carry');
    await expect(cards.nth(0).locator('.ex-video-btn')).toHaveAttribute('href', 'https://www.youtube.com/watch?v=zwoxFpyMuig');

    await expect(cards.nth(1).locator('.ex-name')).toContainText('Tall Plank KB/DB Drag');
    await expect(cards.nth(1).locator('.ex-video-btn')).toHaveAttribute('href', 'https://www.youtube.com/watch?v=dzsJUXOhIzo');
  });

  test('Day 1 finisher only shows a rest timer after the second circuit exercise', async ({ page }) => {
    // Regression test: the source PDF lists this finisher as three
    // distinct numbered steps — 01 Farmer Carry, 02 Tall Plank KB/DB
    // Drag, 03 Rest — meaning the *one* rest happens only after both
    // exercises, not after each. The first exercise used to carry its
    // own "Start Rest Timer · 30s" button (and note text saying "then
    // rest 30s") as if a rest also happened right after it, which
    // doesn't match the real circuit and would have you resting twice
    // as long as intended.
    await gotoAndSettle(page);
    await page.locator('.plan-card', { hasText: 'Total Body Blueprint' }).click();
    await page.locator('#daylist-items .day-card').first().click();
    await expect(page.locator('#screen-workout')).toBeVisible();

    for (let i = 0; i < 4; i++) {
      await page.locator('#workout-next').click();
    }

    const cards = page.locator('.exercise-card');
    await expect(cards).toHaveCount(2);

    const farmerCarry = cards.nth(0);
    await expect(farmerCarry.locator('.ex-name')).toContainText('Farmer Carry');
    // Short note in the same terse house style as the app's superset
    // blocks ("Superset with D2.", "Return to D1.") — naming the next
    // move rather than narrating the whole sequence, since rest (or
    // its absence) is already conveyed by the rest-timer button.
    await expect(farmerCarry.locator('.ex-note')).toContainText('Then Tall Plank KB/DB Drag.');
    await expect(farmerCarry.locator('.rest-btn')).toHaveCount(0);

    const plankDrag = cards.nth(1);
    await expect(plankDrag.locator('.ex-name')).toContainText('Tall Plank KB/DB Drag');
    await expect(plankDrag.locator('.rest-btn')).toContainText('Start Rest Timer · 30s');
  });

  test('resuming an in-progress workout self-heals a set log missing for a newer exercise', async ({ page }) => {
    // Regression test: renderBlock() and finishWorkout() used to assume
    // state.setLog already had an entry for every exercise id, which
    // startWorkout() guarantees for a *freshly started* workout. But
    // resumeWorkout() (the Home screen's "in progress" banner, and the
    // state restored on page load) calls renderBlock() directly, skipping
    // that init. A session saved before a PLANS update added a second
    // exercise to a block (as happened when the Day 1 finisher was split
    // into two circuit exercises) would have no log for the new exercise's
    // id — reading it threw, resumeWorkout() never reached showScreen(),
    // and tapping the banner silently did nothing.
    await gotoAndSettle(page);
    await page.locator('.plan-card', { hasText: 'Total Body Blueprint' }).click();
    await page.locator('#daylist-items .day-card').first().click();
    await expect(page.locator('#screen-workout')).toBeVisible();

    // Blocks: A, B1/B2, C1/C2, D1/D2, E (Finisher) — 4 clicks to reach it.
    for (let i = 0; i < 4; i++) {
      await page.locator('#workout-next').click();
    }
    await expect(page.locator('.exercise-card')).toHaveCount(2);

    // Simulate a session saved before this block had a second exercise:
    // delete its set-log entry, as if it never existed. This has to
    // mutate the page's live `state` object (not just localStorage) —
    // the app's pagehide/visibilitychange autosave would otherwise
    // re-persist the untouched in-memory state and undo a plain
    // localStorage edit the instant the reload below navigates away.
    await page.evaluate(() => { delete state.setLog['t1_b4_e1']; });

    // Reload (as if reopening the app later) and resume via the Home banner.
    await gotoAndSettle(page);
    await expect(page.locator('#screen-home')).toBeVisible();
    const resumeBanner = page.locator('.resume-banner');
    await expect(resumeBanner).toContainText('Block 5 of 5');
    await resumeBanner.click();

    // Must actually navigate to the workout screen, with the self-healed
    // log rendering a full set of empty rows for the second exercise.
    await expect(page.locator('#screen-workout')).toBeVisible();
    await expect(page.locator('.exercise-card')).toHaveCount(2);
  });

  test('Day 4 warm-up Prehab step describes its own exercise, not a calf raise', async ({ page }) => {
    // Regression test: the source PDF itself pairs "Seated Wall Slide"
    // (a shoulder-mobility drill) with a description copy-pasted from
    // Day 1's "Leaning Wall Calf Raises" ("Builds calf strength and
    // ankle mobility") — wrong for this exercise even though it's an
    // error in the original material.
    await gotoAndSettle(page);
    await page.locator('button.tab-btn[data-tab="screen-warmup-select"]').click();
    await page.locator('#warmup-day-list .day-card').nth(3).click();
    await expect(page.locator('#screen-warmup-detail')).toBeVisible();

    const group = page.locator('#warmup-detail-steps .wstep-superset-group');
    const prehabStep = group.locator('.warmup-step').first();
    await expect(prehabStep.locator('.t')).toContainText('Seated Wall Slide');
    await expect(prehabStep.locator('.d')).toContainText('shoulder mobility');
    await expect(prehabStep.locator('.d')).not.toContainText('calf');
  });

  test('logging a workout adds it to Progress', async ({ page }) => {
    await gotoAndSettle(page);
    await logAFullWorkout(page);

    await page.locator('button.tab-btn[data-tab="screen-progress"]').click();
    await expect(page.locator('#screen-progress')).toBeVisible();

    const firstCard = page.locator('#progress-list .session-card').first();
    await expect(firstCard).toBeVisible();
    await expect(firstCard.locator('.session-main .info .t')).toContainText('Day 1');
  });

  test('starting a new workout pre-fills weight/reps/RPE from the last logged session of the same day', async ({ page }) => {
    await gotoAndSettle(page);
    await page.locator('.plan-card', { hasText: 'Total Body Blueprint' }).click();
    await page.locator('#daylist-items .day-card').first().click();
    await expect(page.locator('#screen-workout')).toBeVisible();

    // Log specific numbers on the first exercise's first set and finish the session.
    const firstRow = page.locator('.set-row').first();
    await firstRow.locator('input').nth(0).fill('135');
    await firstRow.locator('input').nth(1).fill('8');
    await firstRow.locator('input').nth(2).fill('7');
    await firstRow.locator('.check').click();
    for (let i = 0; i < 10; i++) {
      if (await page.locator('#screen-complete').evaluate(el => el.classList.contains('active'))) break;
      await page.locator('#workout-next').click();
    }
    await expect(page.locator('#screen-complete')).toBeVisible();
    await page.locator('.btn-primary', { hasText: 'Back to Home' }).click();

    // Start the very same day again — a fresh start, not a resume (the
    // just-finished session cleared its in-progress state).
    await page.locator('.plan-card', { hasText: 'Total Body Blueprint' }).click();
    await page.locator('#daylist-items .day-card').first().click();
    await expect(page.locator('#screen-workout')).toBeVisible();

    const newFirstRow = page.locator('.set-row').first();
    await expect(newFirstRow.locator('input').nth(0)).toHaveValue('135');
    await expect(newFirstRow.locator('input').nth(1)).toHaveValue('8');
    await expect(newFirstRow.locator('input').nth(2)).toHaveValue('7');
    // Pre-filled values are just a starting point — "checked" always
    // starts fresh regardless of what was logged last time.
    await expect(newFirstRow.locator('.check')).not.toHaveClass(/checked/);
  });

  test('export downloads a JSON file with the logged session', async ({ page }) => {
    await gotoAndSettle(page);
    await logAFullWorkout(page);
    await page.locator('button.tab-btn[data-tab="screen-progress"]').click();

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('.io-btn', { hasText: 'Export' }).click(),
    ]);

    expect(download.suggestedFilename()).toMatch(/^motion-blueprint-sessions-\d{4}-\d{2}-\d{2}\.json$/);

    // The confirmation toast must name this exact file, so the person
    // knows what to look for afterward instead of guessing.
    await expect(page.locator('#toast')).toContainText(download.suggestedFilename());
    await expect(page.locator('#toast')).toContainText('Downloads');

    const savePath = path.join(os.tmpdir(), `mb-export-test-${Date.now()}.json`);
    await download.saveAs(savePath);
    const payload = JSON.parse(fs.readFileSync(savePath, 'utf8'));
    fs.unlinkSync(savePath);

    expect(payload.app).toBe('motion-blueprint');
    expect(payload.type).toBe('session-export');
    expect(Array.isArray(payload.sessions)).toBe(true);
    expect(payload.sessions.length).toBeGreaterThanOrEqual(1);
    expect(payload.sessions[0]).toHaveProperty('day');
    expect(payload.sessions[0]).toHaveProperty('date');
  });

  test('import merges sessions from a file and skips them on re-import', async ({ page }) => {
    await gotoAndSettle(page);
    await page.locator('button.tab-btn[data-tab="screen-progress"]').click();
    await expect(page.locator('#progress-list')).toContainText('No sessions logged yet');

    await page.locator('#import-file-input').setInputFiles(FIXTURE_EXPORT);
    await expect(page.locator('#toast')).toContainText('Imported 1 session');
    await expect(page.locator('#progress-list .session-card')).toHaveCount(1);
    await expect(page.locator('#progress-list')).toContainText('Imported Fixture Session');

    // Re-importing the exact same file should be recognized as a
    // duplicate (same session id) and not create a second card.
    await page.locator('#import-file-input').setInputFiles(FIXTURE_EXPORT);
    await expect(page.locator('#toast')).toContainText('already here');
    await expect(page.locator('#progress-list .session-card')).toHaveCount(1);
  });

  test('Progress screen shows migration guidance and export is a no-op with nothing logged', async ({ page }) => {
    await gotoAndSettle(page);
    await page.locator('button.tab-btn[data-tab="screen-progress"]').click();

    // The hint that tells webapp users how to bring their history to the APK.
    await expect(page.locator('.io-hint')).toContainText('Export');
    await expect(page.locator('.io-hint')).toContainText('Import');

    // Exporting with zero logged sessions should not trigger a download —
    // just a toast — since there'd be nothing meaningful in the file.
    let downloadFired = false;
    page.once('download', () => { downloadFired = true; });
    await page.locator('.io-btn', { hasText: 'Export' }).click();
    await expect(page.locator('#toast')).toContainText('No sessions to export yet');
    expect(downloadFired).toBe(false);
  });

  test('works offline after the first load (service worker precache)', async ({ page, context }) => {
    await gotoAndSettle(page);
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 10000 });

    await context.setOffline(true);
    await page.reload();

    await expect(page.locator('#screen-home')).toBeVisible();
    await expect(page.locator('.hero h1')).toContainText('Motion');
    await expect(page.locator('.plan-card', { hasText: 'Total Body Blueprint' })).toBeVisible();

    await context.setOffline(false);
  });

  test('workout timer chip appears when a session starts and ticks', async ({ page }) => {
    await gotoAndSettle(page);

    // Start a workout
    await page.locator('.plan-card', { hasText: 'Total Body Blueprint' }).click();
    await page.locator('#daylist-items .day-card').first().click();
    await expect(page.locator('#screen-workout')).toBeVisible();

    // Timer chip must be visible
    const chip = page.locator('#workout-timer-chip');
    await expect(chip).toBeVisible();

    // Chip should have the running class and show a time in M:SS format
    await expect(chip).toHaveClass(/running/);
    await expect(page.locator('#wt-time')).toHaveText(/^\d+:\d{2}$/);

    // Pause button should be visible
    await expect(page.locator('#wt-btn')).toBeVisible();
  });

  test('workout timer pauses and resumes', async ({ page }) => {
    await gotoAndSettle(page);

    await page.locator('.plan-card', { hasText: 'Total Body Blueprint' }).click();
    await page.locator('#daylist-items .day-card').first().click();
    await expect(page.locator('#screen-workout')).toBeVisible();

    const chip = page.locator('#workout-timer-chip');
    await expect(chip).toHaveClass(/running/);

    // Wait a moment then pause
    await page.waitForTimeout(1100);
    await page.locator('#wt-btn').click();

    // Chip should now be paused (amber state)
    await expect(chip).toHaveClass(/paused/);
    await expect(page.locator('#wt-btn')).toHaveText('▷');

    // Capture time while paused — it should not advance
    const frozenTime = await page.locator('#wt-time').textContent();
    await page.waitForTimeout(1500);
    const stillFrozen = await page.locator('#wt-time').textContent();
    expect(frozenTime).toBe(stillFrozen);

    // Resume
    await page.locator('#wt-btn').click();
    await expect(chip).toHaveClass(/running/);
    await expect(page.locator('#wt-btn')).toHaveText('⏸');
  });

  test('workout timer records duration and shows it on complete screen and in history', async ({ page }) => {
    await gotoAndSettle(page);

    await page.locator('.plan-card', { hasText: 'Total Body Blueprint' }).click();
    await page.locator('#daylist-items .day-card').first().click();
    await expect(page.locator('#screen-workout')).toBeVisible();

    // Wait for a couple of seconds so the duration is non-zero
    await page.waitForTimeout(2000);

    // Finish the workout
    await page.locator('.set-row .check').first().click();
    for (let i = 0; i < 10; i++) {
      if (await page.locator('#screen-complete').evaluate(el => el.classList.contains('active'))) break;
      await page.locator('#workout-next').click();
    }
    await expect(page.locator('#screen-complete')).toBeVisible();

    // Completion summary should include a duration (M:SS format)
    const summary = await page.locator('#complete-summary').textContent();
    expect(summary).toMatch(/\d+:\d{2}/);

    // Timer chip should be hidden on complete screen
    await expect(page.locator('#workout-timer-chip')).not.toBeVisible();

    // Navigate to Progress and verify the session card shows duration
    await page.locator('button.tab-btn[data-tab="screen-progress"]').click();
    const statusText = await page.locator('.session-card .status').first().textContent();
    expect(statusText).toMatch(/\d+:\d{2}/);
  });

  test('workout timer chip is hidden after exiting mid-workout', async ({ page }) => {
    await gotoAndSettle(page);

    await page.locator('.plan-card', { hasText: 'Total Body Blueprint' }).click();
    await page.locator('#daylist-items .day-card').first().click();
    await expect(page.locator('#screen-workout')).toBeVisible();
    await expect(page.locator('#workout-timer-chip')).toBeVisible();

    // Exit without finishing (use the workout screen's own back button)
    await page.locator('#screen-workout .topbar .back').click();
    await expect(page.locator('#screen-workout')).not.toBeVisible();

    // When we navigate back, the chip should not be visible (no active timer)
    await page.locator('#daylist-items .day-card').first().click();
    await expect(page.locator('#screen-workout')).toBeVisible();
    // A new workout start should show a fresh chip
    await expect(page.locator('#workout-timer-chip')).toBeVisible();
    await expect(page.locator('#workout-timer-chip')).toHaveClass(/running/);
  });

  test('swiping left/right on the workout screen moves to the next/previous block', async ({ page }) => {
    await gotoAndSettle(page);
    await page.locator('.plan-card', { hasText: 'Total Body Blueprint' }).click();
    await page.locator('#daylist-items .day-card').first().click();
    await expect(page.locator('#screen-workout')).toBeVisible();

    const swipe = (fromX, toX) => page.evaluate(([a, b]) => {
      const el = document.getElementById('screen-workout');
      const mk = x => new Touch({ identifier: 1, target: el, clientX: x, clientY: 300 });
      el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [mk(a)], changedTouches: [mk(a)] }));
      el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [], changedTouches: [mk(b)] }));
    }, [fromX, toX]);
    const idx = () => page.evaluate(() => state.blockIndex);

    expect(await idx()).toBe(0);
    await swipe(300, 100);
    expect(await idx()).toBe(1);
    await swipe(100, 300);
    expect(await idx()).toBe(0);
    await swipe(100, 300); // already at first block: stays put
    expect(await idx()).toBe(0);
    await swipe(200, 180); // too short: ignored
    expect(await idx()).toBe(0);
  });

  test('swiping animates the block change and leaves no stuck transform', async ({ page }) => {
    await gotoAndSettle(page);
    await page.locator('.plan-card', { hasText: 'Total Body Blueprint' }).click();
    await page.locator('#daylist-items .day-card').first().click();
    await expect(page.locator('#screen-workout')).toBeVisible();

    const result = await page.evaluate(async () => {
      const el = document.getElementById('screen-workout');
      const content = document.getElementById('workout-block-content');
      const mk = x => new Touch({ identifier: 1, target: el, clientX: x, clientY: 300 });
      el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [mk(300)], changedTouches: [mk(300)] }));
      el.dispatchEvent(new TouchEvent('touchmove', { bubbles: true, touches: [mk(200)], changedTouches: [mk(200)] }));
      const dragTransform = content.style.transform;
      el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [], changedTouches: [mk(100)] }));
      const animating = content.getAnimations().length > 0;
      await new Promise(r => setTimeout(r, 400));
      return { dragTransform, animating, after: content.style.transform, block: state.blockIndex };
    });
    expect(result.dragTransform).toContain('translateX');
    expect(result.animating).toBe(true);
    expect(result.after).toBe('');
    expect(result.block).toBe(1);
  });

  // --- stale / mismatched in-progress session state -----------------------

  test('browsing another plan does not change the "In progress" banner', async ({ page }) => {
    await gotoAndSettle(page);
    await page.locator('.plan-card', { hasText: 'Total Body Blueprint' }).click();
    await page.locator('#daylist-items .day-card').nth(1).click();
    await page.locator('.set-row .check').first().click();
    await page.locator('#screen-workout .back').click();
    await page.evaluate(() => showScreen('screen-home'));
    await expect(page.locator('#resume-banner-wrap')).toContainText('Bench Press Focus');

    // Only open the other plan's day list — start nothing — then flush saves.
    await page.locator('.plan-card', { hasText: 'Upper / Lower Blueprint' }).click();
    await page.evaluate(() => { saveStateNow(); showScreen('screen-home'); });
    await expect(page.locator('#resume-banner-wrap')).toContainText('Bench Press Focus');
    await expect(page.locator('#resume-banner-wrap')).toContainText('3-Day Total Body');
  });

  test('backing out and re-tapping the same day resumes it with its timer kept', async ({ page }) => {
    await gotoAndSettle(page);
    await page.locator('.plan-card', { hasText: 'Total Body Blueprint' }).click();
    await page.locator('#daylist-items .day-card').first().click();
    await page.locator('.set-row .check').first().click();
    await page.waitForTimeout(1200);
    await page.locator('#screen-workout .back').click();

    const afterExit = await page.evaluate(() => ({ ...state.workoutTimer }));
    expect(afterExit.running).toBe(false);
    expect(afterExit.elapsedMs).toBeGreaterThan(1000);

    await page.locator('#daylist-items .day-card').first().click();
    await expect(page.locator('#screen-workout')).toBeVisible();
    const after = await page.evaluate(() => ({
      checked: state.setLog['t1_b0_e0'][0].checked,
      block: state.blockIndex,
      elapsed: state.workoutTimer.elapsedMs,
    }));
    expect(after.checked).toBe(true);
    expect(after.elapsed).toBeGreaterThanOrEqual(afterExit.elapsedMs);
    await expect(page.locator('#workout-timer-chip')).toHaveClass(/running/);
  });

  test('starting a different day, then returning to an abandoned one, starts it clean', async ({ page }) => {
    await gotoAndSettle(page);
    await page.locator('.plan-card', { hasText: 'Total Body Blueprint' }).click();
    // Day 1: tick a set and pick the alternative, then back out.
    await page.locator('#daylist-items .day-card').first().click();
    await page.locator('.set-row .check').first().click();
    await page.evaluate(() => chooseOption('t1_b0_e0', 1));
    await page.locator('#screen-workout .back').click();
    // Day 2: start it (this replaces the in-progress pointer), back out.
    await page.locator('#daylist-items .day-card').nth(1).click();
    await page.locator('#screen-workout .back').click();
    // Day 1 again: no longer in progress, so it must start from scratch.
    await page.locator('#daylist-items .day-card').first().click();
    const s = await page.evaluate(() => ({
      checked: state.setLog['t1_b0_e0'].map(x => x.checked),
      option: state.optionChoice['t1_b0_e0'],
      block: state.blockIndex,
    }));
    expect(s.checked.every(c => c === false)).toBe(true);
    expect(s.option).toBeUndefined();
    expect(s.block).toBe(0);
  });

  test('next session pre-selects last time\'s option and re-seeds numbers when you switch', async ({ page }) => {
    await gotoAndSettle(page);
    await page.locator('.plan-card', { hasText: 'Total Body Blueprint' }).click();
    await page.locator('#daylist-items .day-card').first().click();
    // Session 1: use the alternative (Squat Jumps) with weight 40, finish.
    await page.evaluate(() => chooseOption('t1_b0_e0', 1));
    await page.locator('.set-row input').first().fill('40');
    await page.locator('.set-row .check').first().click();
    for (let i = 0; i < 10; i++) {
      if (await page.locator('#screen-complete').evaluate(el => el.classList.contains('active'))) break;
      await page.locator('#workout-next').click();
    }
    // Session 2: starts on the alternative with its numbers pre-filled.
    await page.evaluate(() => showScreen('screen-home'));
    await page.locator('.plan-card', { hasText: 'Total Body Blueprint' }).click();
    await page.locator('#daylist-items .day-card').first().click();
    const start = await page.evaluate(() => ({ opt: state.optionChoice['t1_b0_e0'], w: state.setLog['t1_b0_e0'][0].weight }));
    expect(start.opt).toBe(1);
    expect(start.w).toBe('40');
    // Switching to the default (never logged) clears the borrowed number...
    await page.evaluate(() => chooseOption('t1_b0_e0', 0));
    expect(await page.evaluate(() => state.setLog['t1_b0_e0'][0].weight)).toBe('');
    // ...and switching back restores it.
    await page.evaluate(() => chooseOption('t1_b0_e0', 1));
    expect(await page.evaluate(() => state.setLog['t1_b0_e0'][0].weight)).toBe('40');
    // A number the person typed is never overwritten by a switch.
    await page.evaluate(() => { state.setLog['t1_b0_e0'][0].weight = '55'; chooseOption('t1_b0_e0', 0); });
    expect(await page.evaluate(() => state.setLog['t1_b0_e0'][0].weight)).toBe('55');
  });
});

test.describe('variant tabs on a narrow screen', () => {
  test.use({ viewport: { width: 360, height: 740 } });

  test('1/2 Kneeling Single Arm Overhead Press tab shows its name, not "1", and Custom stays visible', async ({ page }) => {
    await gotoAndSettle(page);
    await page.locator('.plan-card', { hasText: 'Jump, Tendon' }).click();
    await page.locator('#daylist-items .day-card').nth(1).click();
    await expect(page.locator('#screen-workout')).toBeVisible();
    await page.locator('#workout-next').click();
    await page.locator('#workout-next').click();
    const card = page.locator('.exercise-card', { hasText: '1/2 Kneeling Single Arm Overhead Press' }).first();
    const tabs = card.locator('.option-toggle button');
    await expect(tabs.first()).toHaveText('1/2 Kneeling Single Arm Overhead Press');
    await expect(tabs.last()).toHaveText('Custom');
    const metrics = await card.evaluate(c => {
      const r = s => { const b = c.querySelector(s).getBoundingClientRect(); return [s, Math.round(b.left), Math.round(b.right)]; };
      return JSON.stringify({ doc: document.documentElement.scrollWidth, card: [c.getBoundingClientRect().left, c.getBoundingClientRect().right],
        items: [r('.option-toggle'), r('.option-toggle button:last-child'), r('.set-row'), r('.ex-media'), r('.set-row .fld:nth-child(4) input')] });
    });
    const box = await tabs.last().boundingBox();
    expect(box.x + box.width, metrics).toBeLessThanOrEqual(360);
    // Recommended RPE is shown next to the existing reps target.
    await expect(card.locator('.ex-meta')).toContainText('@ 7 RPE');
  });
});
