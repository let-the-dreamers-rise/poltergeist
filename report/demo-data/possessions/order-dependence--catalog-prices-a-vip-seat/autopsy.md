# Autopsy: catalog prices a vip seat

Test file: `tests/order-dependence.test.ts`. The possession seed fails 30 of 30 runs.
Replay: `npx poltergeist replay report/demo-data/possessions/order-dependence--catalog-prices-a-vip-seat/possession.json`

## Timeline

1. **Perturbations active.**
   - test order shuffled with seed 0
   - Math.random seeded with 0
2. **Code reached.** `src/catalog.ts:9` `if (!prices) throw new Error("catalog not loaded");`
3. **Test threw.** `tests/order-dependence.test.ts:12` `expect(priceOf("vip")).toBe(120);`
   - catalog not loaded

## Failure message

```
catalog not loaded
```

## Files involved

- `src/catalog.ts`
- `tests/order-dependence.test.ts`
