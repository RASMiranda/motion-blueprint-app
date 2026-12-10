# Changelog

## v1.8.7 (2026-12-10)

### Changed
- ✅ **Leg Press (heavy)** — removed the DB Bulgarian Split Squat alternative. The exercise now offers Leg Press and Single-leg Leg Press.

## v1.8.6 (2026-12-10)

### Fixed
- ✅ **Leg Press demo** — the Leg Press (heavy) and Single-leg Leg Press tabs now show a horizontal/seated leg press demo instead of the 45-degree leg press video.

## v1.8.5 (2026-12-10)

### Changed
- ✅ **Seated Leg Press** — the Day A finisher in Jump, Tendon & Hyrox is now "Leg Press (heavy)" for a normal seated leg press: feet low-to-mid, shoulder-width, full controlled depth, 3-second lowering, no lockout, lower back on the pad. Sets, reps and RPE are unchanged. New alternatives: Single-leg Leg Press and DB Bulgarian Split Squat. Past sessions logged under the old name still pre-fill.

## v1.8.4 (2026-12-04)

### Fixed
- ✅ **Exercise tab names** — the tab above the demo for exercises without alternatives (e.g. "1/2 Kneeling Single Arm Overhead Press") showed just "1" because the name was cut at the "/". It now shows the full exercise name, truncated cleanly on small screens so "Custom" stays visible.

### Improved
- ✅ **Recommended RPE on every exercise** — 34 exercises that had no RPE target now show one (power 5-6, main lifts 6-7, single-leg and carries 7-8, finishers 7-8), in the exercise details and as the RPE field hint. Your logged RPE values are never changed.

## v1.8.3 (2026-11-30)

### Fixed
- ✅ **Day A stability ball tuck-up demo** — the Jump, Tendon & Hyrox C2 exercise was linked to a floor tuck-up video; it now shows a stability ball knee tuck demo.

## v1.8.2 (2026-11-30)

### Improved
- ✅ **Jump, Tendon & Hyrox — Day A updated** — the calf exercise (B2) is now a single-leg DB calf raise (straight knee, alternate with seated bent knee) for 3×8 each, and the hamstring partner to the RDL (C2) is now the stability ball tuck-up (3×10) for core and lower belly, with no overlap with the RDL. Rest is 60-75 s between the exercises of each pair. Day B is unchanged.

## v1.8.1 (2026-11-29)

### Improved
- ✅ **Paths listed in order** — the home screen now shows the 2-day path first, then the 3-day and 4-day plans.

## v1.8.0 (2026-11-29)

### New
- ✅ **New 2-day path: Jump, Tendon & Hyrox** — Day A (lower body: pogo hops, countermovement jumps, squat, slow heavy calf raises, Hyrox leg press + farmer carry finisher) and Day B (upper body and trunk: plyo pushups, bench, row, carries and a Hyrox circuit). Pick it from the home screen alongside the 3-day and 4-day plans. Existing exercises and demo videos are reused; new exercises come with a demo link.

## v1.7.3 (2026-10-26)

### Fixed
- ✅ **Old session data no longer leaks into a new workout** — starting a day again after backing out of it, or after starting a different day, now begins clean instead of showing the earlier attempt's ticked sets, weights and exercise choices. Tapping the day that's already in progress picks it up where you left off.
- ✅ **"In progress" banner stays correct** — just opening another plan's day list no longer changes which workout the banner points to.
- ✅ **Timer survives leaving the workout screen** — going back with the arrow pauses the timer instead of resetting it, and it resumes when you return.
- ✅ **Exercise options carry over between sessions** — a new session pre-selects the option you used last time with its numbers pre-filled, and switching option swaps in that exercise's last numbers instead of leaving the previous exercise's weights behind. Anything you typed or ticked is never overwritten.

## v1.7.2 (2026-10-11)

### Improved
- ✅ **Tidier workout header** — the back button, timer and Cancel button are now spread across the top of the workout screen, with the day and block counter on its own line below, instead of being squished together.

## v1.7.1 (2026-10-11)

### Improved
- ✅ **Roomier workout screen** — more breathing room between the block label, exercise title, option toggle, demo row and set rows, so the workout card is easier to read and tap.

## v1.7.0 (2026-10-11)

### New
- ✅ **Swipe animations** — workout blocks now follow your finger while you swipe, slide in from the side when you change blocks (swipe or Next/Back), and spring back if the swipe was too short. Respects your device's reduced-motion setting.

## v1.6.0 (2026-10-11)

### New
- ✅ **Swipe to change blocks** — during a session, swipe left for the next block and swipe right to go back, alongside the Next/Back buttons. Swiping never finishes the workout; "Finish Session" stays an explicit tap.

## v1.5.0 (2026-10-11)

### New
- ✅ **Cancel an in-progress workout** — a Cancel button in the workout top bar lets you abandon a session you don't want to finish. After a Discard/Keep confirmation, the day's logged sets and choices are thrown away, the "In progress" resume banner disappears, and nothing is saved to your history.

## v1.4.0 (2026-09-25)

### New
- ✅ **Custom exercise option on every exercise card** — alongside any official alternatives, every exercise now has a "Custom" toggle that reveals a text field for typing in whatever's actually being done instead. Applies even to exercises with no documented alternative at all. The typed name is looked up against the demo video library on the chance it matches, is what gets logged in session history, and is matched by name for weight/reps/RPE pre-fill on a future visit to the same day.

## v1.3.1 (2026-08-26)

### Content accuracy
- ✅ **Barbell Row alternative for DB 3-Point Row** — Day 2 · Bench Press Focus (3-Day Total Body) and Day 2 · Upper Body (4-Day Upper/Lower) now offer Barbell Row as a swap option (8 reps @ 7 RPE), with its own demo video.

## v1.3.0 (2026-08-26)

### New
- ✅ **Starting a workout pre-fills last time's numbers** — weight, reps, and RPE for each set are pre-filled from the most recent logged session of that same day, matched per exercise (so switching to an alternative exercise doesn't pull mismatched numbers). Fully editable, and the "done" checkmark always starts unchecked. Resuming an in-progress session is unaffected — only a genuinely fresh start pre-fills. [#32](https://github.com/RASMiranda/motion-blueprint-app/issues/32)

## v1.2.0 (2026-08-26)

### New
- ✅ **Workout session timer** — compact chip in the workout topbar counts elapsed time from the moment you start. Pulsing green dot while running, amber when paused. Tap to pause/resume. Timer survives a page refresh. Total workout time shown on the completion screen, in Progress session cards, and in the expanded session log editor. Tab title shows elapsed time when the app is backgrounded (visible in Android Recents)

### Full-screen app
- ✅ **Native Add-to-Home-Screen prompt** on Android Chrome — the Install banner now triggers the system dialog for a one-tap path to standalone/address-bar-free mode. Falls back to the APK link on other browsers

### Content accuracy
- ✅ **Exercise alternatives explain why** — each alternative shows the source program's reason for choosing it
- ✅ **Warm-up video previews** — every warm-up step has a demo video thumbnail, matching the exercise cards
- ✅ **Prehab + Core superset grouping** on the warm-up detail screen, matching the source program
- ✅ **Finisher circuits corrected** — three finisher blocks split into two properly separated exercise cards, each with its own video, correct rest placement (once, after the second exercise), and terse house-style notes
- ✅ **Day 4 warm-up Prehab description fixed** — was copy-pasted from Day 1's calf raise step; corrected to describe Seated Wall Slide
- ✅ **Day 4 Thruster video fixed** — compound exercise names (`/`-separated) were being truncated before the video lookup, causing the wrong video to show

### Bug fixes
- ✅ **Resume workout self-heals** — "In progress" banner on Home no longer silently fails when the saved workout pre-dates a content update
- ✅ **Day-select cards consistent width** — short day titles no longer render a narrower card than long ones
- ✅ **About screen** links to the GitHub repository

## v1.1.0 (2026-08-21)
- ✅ Export logged sessions to a JSON file, Import them back in — built for moving from the browser version to the installed app, with no server involved
- ✅ Re-importing the same file is a no-op (deduped by session id), so it's safe to import more than once by accident
- ✅ Export confirmation names the exact file saved and where it went, instead of a vague message
- ✅ Migration guidance directly on the Progress screen explaining the browser → app move
- ✅ Automated test suite (unit + end-to-end) and a CI quality gate: every change now has to pass before it can reach the live site

## v1.0.0 (2026-08-20)
- ✅ Full workout persistence across reloads (localStorage)
- ✅ Real static manifest and icons for PWABuilder
- ✅ Service worker precaches all assets for true offline
- ✅ Resume-in-progress workout banner on Home screen
- ✅ Progress tracking with per-exercise detail logging
- ✅ Both training plans (3-Day Total Body, 4-Day Upper/Lower)
- ✅ Guided warm-ups, RPE dial, rest timer

## v0.9.0 (2026-08-19)
- Fixed service worker cache-busting (updateViaCache: 'none')
- Removed notes field from session editor
- Read-only "Sets done" display (derived from logged checkmarks)

## v0.8.0 (2026-08-16)
- Initial stable release
