# Hooks

The hooks are real Kiro hook files (`.kiro/hooks/*.json`, schema `v1`). This file is the human summary.

| File | Trigger | What it does |
|---|---|---|
| `verify-on-save.json` | `PostFileSave` on `src/chaos/**` and `src/exorcist/**` | Runs the chaos and exorcist self-tests. The planted flakes must be caught, and the stable tests must never be flagged. |
| `canon-sync.json` | `PostFileSave` on `exorcism-canon.md` | Asks the agent to keep `src/exorcist/verify.ts` at one check per E-n, and to copy the canon into the Power. |
| `weakening-fence.json` | `PreToolUse` on write tools | During an exorcist run, denies any write that removes or loosens an `expect()`, or adds `.skip`, a retry or a longer timeout. The check is `poltergeist fence`, which uses the same detector as canon E-4. It does nothing outside an exorcist run (it needs `POLTERGEIST_EXORCISM`, which `poltergeist exorcise` sets). |
| `report-regen.json` | `PostTaskExecution` | Rebuilds `report/index.html`. |

The Power (`power/`) ships the fence and report regeneration. The other two only make sense inside this repository.