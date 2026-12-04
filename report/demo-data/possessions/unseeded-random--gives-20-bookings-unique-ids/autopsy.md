# Autopsy: gives 20 bookings unique ids

Test file: `tests/unseeded-random.test.ts`. The possession seed fails 30 of 30 runs.
Replay: `npx poltergeist replay report/demo-data/possessions/unseeded-random--gives-20-bookings-unique-ids/possession.json`

## Timeline

1. **Perturbations active.**
   - test order pinned to the order in the file
   - Math.random seeded with 65580
2. **Assertion failed.** `tests/unseeded-random.test.ts:6` `expect(ids.size).toBe(20); // birthday collision in a 1000-id space`
   - expected 20, actual 19

## Failure message

```
expected 19 to be 20 // Object.is equality
```

## Files involved

- `tests/unseeded-random.test.ts`
