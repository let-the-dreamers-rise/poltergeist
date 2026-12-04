# Autopsy: offers a valid next slot

Test file: `tests/time-of-day.test.ts`. The possession seed fails 30 of 30 runs.
Replay: `npx poltergeist replay report/demo-data/possessions/time-of-day--offers-a-valid-next-slot/possession.json`

## Timeline

1. **Perturbations active.**
   - test order pinned to the order in the file
   - clock shifted so the run starts at 23:00 local time
   - Math.random seeded with 0
2. **Assertion failed.** `tests/time-of-day.test.ts:6` `expect(hour).toBeLessThan(24); // breaks at 23:xx, when the label is "24:00"`
   - expected less than 24, actual 24

## Failure message

```
expected 24 to be less than 24
```

## Files involved

- `tests/time-of-day.test.ts`
