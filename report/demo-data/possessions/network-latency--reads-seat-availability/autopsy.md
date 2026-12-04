# Autopsy: reads seat availability

Test file: `tests/network-latency.test.ts`. The possession seed fails 30 of 30 runs.
Replay: `npx poltergeist replay report/demo-data/possessions/network-latency--reads-seat-availability/possession.json`

## Timeline

1. **Perturbations active.**
   - test order pinned to the order in the file
   - Math.random seeded with 29368
2. **Test threw.** `tests/network-latency.test.ts:10` `await expect(fetchAvailability("http://fake/seats")).resolves.toEqual({ seats: 12 });`
   - promise rejected "Error: timeout" instead of resolving

## Failure message

```
promise rejected "Error: timeout" instead of resolving
```

## Files involved

- `tests/network-latency.test.ts`
