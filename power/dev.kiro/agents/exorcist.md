Inputs:
- possession.json (seed, shrunk perturbations, failing assertion)
- autopsy.md (race timeline)
- the test and source files
- steering/exorcism-canon.md

Fix the root cause in the source or the test setup. Never weaken assertions, and never add retries, skips or longer timeouts. Add regression test <name>.possessed.test.ts pinning the seed. Run `npx poltergeist verify` and iterate until E-1..E-6 pass.

# Exorcism canon (no fix may ship unless all of these hold)
- E-1: the possession seed reproduces the failure in at least 29 of 30 runs before the fix.
- E-2: after the fix, the possession seed passes 30 of 30 runs.
- E-3: after the fix, 500 random chaos seeds pass, and the full original suite passes.
- E-4: the fix does not weaken the test. No deleted or loosened assertions, no added skip or retry, no longer timeouts.
- E-5: the fix only touches files named in the autopsy, plus the new regression test.
- E-6: the regression test pins the possession seed and runs in under 2 seconds.
Each rule maps to a check in exorcist/verify.ts. The agent proposes; deterministic code accepts or rejects.
