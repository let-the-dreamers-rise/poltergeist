# Planted flakes

Each flake is a real bug in the app or the test setup. Fixes are described, not applied.
Demo config shuffles test and file order on every run (`sequence.shuffle`).

| # | File | Test | Source | Root cause | Correct fix |
|---|------|------|--------|-----------|-------------|
| 1 | `tests/order-dependence.test.ts` | `catalog > prices a vip seat` | test order | The test relies on module state (`prices`) that another test fills via `loadCatalog()`. Fails when it runs first (~50%). | Load the catalog in `beforeEach` (or have `priceOf` load lazily). |
| 2 | `tests/time-of-day.test.ts` | `offers a valid next slot` | Date/clock | `nextSlot` does `getHours() + 1` with no wrap, so at 23:xx it returns `"24:00"`. Fails only in that hour (~4% of the day). | Use `(hour + 1) % 24`, and inject the clock in the test (`nextSlot(new Date(...))`). |
| 3 | `tests/unseeded-random.test.ts` | `gives 20 bookings unique ids` | Math.random | `newBookingId` draws from only 1000 values, so 20 ids collide about 17% of the time. | Use `crypto.randomUUID()` or a counter. |
| 4 | `tests/timer-race.test.ts` | `captures payment before sending the receipt` | timers (+ Math.random for gateway latency) | Receipt fires at a fixed 10ms; payment takes 5-11ms. The code assumes payment finishes first, which fails about 17% of the time. | Sequence explicitly: await capture, then send the receipt. |
| 5 | `tests/shared-state-leak.test.ts` | `shared cart > starts empty` | test order | `sharedCart` is a singleton that no test resets, so "adds a seat" leaks into "starts empty" (~50%). | Reset or recreate the cart in `beforeEach` (or inject a `Cart` instead of using the singleton). |
| 6 | `tests/network-latency.test.ts` | `reads seat availability` | fetch latency (setTimeout + Math.random) | The fake service answers in 0-50ms but the client timeout is 42ms, so about 16% of calls time out. | Raise or configure the client timeout, and make the fake latency deterministic in the test. |

`tests/controls.test.ts` holds 5 stable tests that must never fail. They use fresh `Cart` instances and a fixed `Date`, and do not touch any singleton used by the flakes.
Note: the controls call `loadCatalog()`, but each test file runs in its own module context, so this cannot help flake 1.