# Autopsy: shared cart starts empty

Test file: `tests/shared-state-leak.test.ts`. The possession seed fails 30 of 30 runs.
Replay: `npx poltergeist replay report/demo-data/possessions/shared-state-leak--shared-cart-starts-empty/possession.json`

## Timeline

1. **Perturbations active.**
   - test order pinned to the order in the file
   - Math.random seeded with 0
2. **Assertion failed.** `tests/shared-state-leak.test.ts:12` `expect(sharedCart.count()).toBe(0);`
   - expected +0, actual 2

## Failure message

```
expected 2 to be +0 // Object.is equality
```

## Files involved

- `tests/shared-state-leak.test.ts`
