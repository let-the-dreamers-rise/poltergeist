# Hooks
1. Verify on save. Trigger: a file under exorcist/ or src/chaos/ is saved. Run the chaos-engine self-tests (the planted flakes must be caught, and the stable tests must never be flagged).
2. Canon sync. Trigger: exorcism-canon.md is saved. Update exorcist/verify.ts so that each E-n has a check.
3. Weakening fence (preToolUse). During an exorcist run, deny any fs_write that removes an expect(), or adds .skip, retry or a timeout bump.
4. Report regen. Trigger: a task completes. Rebuild the haunted report and the README casebook.
