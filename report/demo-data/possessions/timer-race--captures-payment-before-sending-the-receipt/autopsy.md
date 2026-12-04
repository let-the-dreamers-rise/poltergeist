# Autopsy: captures payment before sending the receipt

Test file: `tests/timer-race.test.ts`. The possession seed fails 30 of 30 runs.
Replay: `npx poltergeist replay report/demo-data/possessions/timer-race--captures-payment-before-sending-the-receipt/possession.json`

## Timeline

1. **Perturbations active.**
   - test order pinned to the order in the file
   - timers and setImmediate delayed by up to 27 ms (seed 0)
   - Math.random seeded with 0
2. **Assertion failed.** `tests/timer-race.test.ts:6` `expect(events).toEqual(["payment-captured", "receipt-sent"]);`
   - expected [ 'payment-captured', 'receipt-sent' ], actual [ 'receipt-sent', 'payment-captured' ]

## Failure message

```
expected [ 'receipt-sent', 'payment-captured' ] to deeply equal [ 'payment-captured', 'receipt-sent' ]
```

## Files involved

- `tests/timer-race.test.ts`
