# A real ghost: opengovsg/isomer, the midnight schedule test

Status at the 00:45 IST time box: **vendored and runnable, possession not confirmed in time, no exorcism.**
This file says exactly what was done and what was not.

## The flake

- Project: [opengovsg/isomer](https://github.com/opengovsg/isomer), the Singapore government's site builder (TypeScript, Vitest). Licence: MIT with a Singapore-law preamble, copied in full to `isomer/LICENSE`.
- Upstream fix: [PR #3634 "test(studio): fix flaky schedule schema test near midnight"](https://github.com/opengovsg/isomer/pull/3634) by adriangohjw, October 2026.
- Test: `apps/studio/src/schemas/__tests__/schedule.test.ts`, "should reject a scheduledAt earlier than the minimum lead time, attaching the error to unpublishTime when the date is today".
- Code under test: `refineScheduleLeadTime` in `apps/studio/src/schemas/schedule.ts`.

Root cause. The test builds `tooSoon = now - 1 min` and expects the error on `unpublishTime`. The schema compares `startOfDay(scheduledAt)` with `startOfDay(now + 2 min)` and puts the error on `unpublishDate` when the days differ. The days differ in two windows:

- 23:58:00 to 23:59:59: `now + 2 min` is already tomorrow, `tooSoon` is today.
- 00:00:00 to 00:00:59: `tooSoon` is yesterday.

That is 3 minutes a day, a natural failure rate of about 0.2% (1 in 480 runs). Upstream CI ran with `TZ=Asia/Singapore`, so the window was 15:58 to 16:01 UTC.

## What is in `isomer/`

| File | Origin |
|---|---|
| `src/schemas/schedule.ts` | Verbatim from upstream `main`. Only change: the `~/components/...` alias is written as a relative import. The PR did not touch this file, so `main` equals the pre-fix code. |
| `src/schemas/page.ts` | Only `basePageSchema`, verbatim. The rest of the upstream file needs the Isomer database. |
| `src/components/Select/TimeSelect.ts` | Only `parseTimeStringToDate`, verbatim. The React component is left out. |
| `src/schemas/__tests__/schedule.test.ts` | The **pre-fix** test: today's upstream file with the PR #3634 diff reversed. |
| `vitest.config.ts` | `globals: true`, `retry: 0`, as in upstream's "node" project. Aliases `date-fns` and `zod` to `vendor/`. |
| `vendor/date-fns.mjs`, `vendor/zod.mjs` | date-fns 4.1.0 and zod 4.1.12 from the npm registry, bundled with esbuild into one file each (MIT). |

Why the bundles: on this machine, plain `npm install` of date-fns stalled for 10 minutes, and importing the extracted packages took 24 to 42 s per Vitest run. One file each brought a full run to about 25 s on a loaded machine. Rebuild them with:

```
echo export { add, addMinutes, format, isBefore, isValid, parse, set, startOfDay, subMinutes } from "date-fns" > e.mjs
npx esbuild e.mjs --bundle --format=esm --platform=neutral --outfile=vendor/date-fns.mjs
echo export { z } from "zod" > z.mjs
npx esbuild z.mjs --bundle --format=esm --platform=neutral --outfile=vendor/zod.mjs
```

Plain run, real clock at 00:33 IST: `Tests 5 passed (5)`. The ghost was not in its window, as expected.

## POLTERGEIST runs

- `scan`: not run on its own. With a 0.2% natural rate, a 30-run scan is expected to show 0/30 unless a run's clock lands in the window. The scan's clock perturbation puts about 1 run in 100 there, so a 30-run scan most likely reports STABLE. That is an honest limit: this ghost hides from a short scan.
- `possess`: run at 00:34 IST with `--max-probes 150` (full output in `isomer/runs/possess.txt`). It ended with: `No failure found ... in 12 probes under chaos. The test may be stable, or raise --max-probes.` The search did not spend its 150-probe budget: `findVector` asks fast-check for only `SPECULATION` (= max(2, POOL_SIZE)) runs per attempt, times 3 attempts, so a ghost that needs about 100 draws to hit cannot be found. That cap works for the six haunted-demo ghosts (rates of 7% to 57%) but not for a 3-minutes-a-day ghost. This is a real POLTERGEIST limitation found by this lane, not fixed here: making `numRuns` follow `--max-probes` is the change to make next, with a self-test.
- A single hand-built run with the clock moved to 23:58 local (`isomer/runs/manual-vector.json`, output to `isomer/runs/manual-2358.txt`) was started at 00:39 IST and had not finished at 00:45.
- `exorcise` and `verify` E-1..E-6: not run, because nothing was possessed.

What should reproduce it, untested here: the vector in `isomer/runs/manual-vector.json` (`seed` 1, `randomSeed` 0, `clockOffsetMs` to 23:58 local), run through `poltergeist replay`. The test has no other source of nondeterminism, so it should fail 30 of 30 runs.

## Our fix compared with upstream's

There is no POLTERGEIST fix to compare yet. Upstream's fix, for the record:

- It wraps the test in a nested `describe` with `vi.useFakeTimers()` and `vi.setSystemTime(new Date("2026-06-15T14:00:00"))`, and restores real timers after.
- It changes only the test. `refineScheduleLeadTime` is unchanged, so the schema still reports "Date can't be in the past" on the date field for a time chosen 1 minute ago at 00:00:30, and for any time today when it is 23:58. That may be the intended product behaviour, but upstream did not decide it; it hid it.
- Under the canon, this fix passes E-4 (no assertion is removed or loosened) and E-5 (only the test file changes). Pinning the clock in the test is what E-6 wants from a regression test.

The exorcist agent would most likely make the same test-side move (inject or pin the clock), since the test, not the schema, asserts a time-of-day-dependent fact.

## Environment problems hit on the way

- Root `node_modules` of this checkout was empty partway through (laneK's too). It was restored by copying laneQ's `node_modules`, whose `package-lock.json` is identical. No source file was changed.
- `npm` installs and process starts were very slow on this machine during the lane, which is what ran out the time box.
