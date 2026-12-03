# POLTERGEIST requirements (EARS)
## R1 Detect
- WHEN the user runs `poltergeist scan` THE SYSTEM SHALL run the chosen tests N times (default 30) under random chaos seeds and report each test's failure rate.
## R2 Possess
- WHEN a test fails at least once THE SYSTEM SHALL search the chaos space with fast-check and shrink to a minimal possession seed that fails in at least 29 of 30 runs.
- THE SYSTEM SHALL record possession.json and an autopsy timeline (the perturbation, then the line, then the failed assertion).
## R3 Exorcise
- WHEN the user runs `poltergeist exorcise` THE SYSTEM SHALL invoke the exorcist Kiro agent headless in a git worktree and verify E-1..E-6 before producing a patch or PR.
- IF verification fails THEN THE SYSTEM SHALL return the failing check and seed to the agent (up to 4 revisions), and otherwise report "ghost too strong" with the evidence.
## R4 Report
- THE SYSTEM SHALL generate a static haunted HTML report: the flicker strip, the possession, the exorcism, and before and after rates.
## R5 Safety and access
- THE SYSTEM SHALL never upload code. Kiro runs locally under the user's account.
- Judges can run it on the demo repo with no credits (pre-recorded exorcisms replay), or on their own repo with their own Kiro.
