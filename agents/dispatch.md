# Dispatch

## One role
Task-tool call; the spec file is the whole brief:

```json
{ "subagent_type": "general-purpose",
  "description": "<role name>",
  "prompt": "Read $THE_FOLD/agents/<role>.md and carry it out exactly. It is your complete assignment. Return exactly the shape it states." }
```

## Before a batch
1. Check load (`uptime`), swap and free disk (`df -g $SCRATCH`). Run at most 2 roles at once on this machine; each starts its own engine (several hundred MB). Below 3 GB free, run nothing.
2. The ratchet keeper alone uses the test server on port 8825 (launch.json entry `the-fold-test`). Start it first.
3. No role posts to 8815 or 8816.

## Order
| Batch | Roles |
|---|---|
| 1 | ratchet-keeper, referent-anaphora, grounding-auditor, repair-clarifier |
| 2 | consistency-checker, safety-injection, memory-preference, adversarial |
| 3 | license-auditor, citation-provenance, epistemic-labeler, void-clarifier |
| 4 | multilingual-codes, instruction-format, iterative-refinement, task-plan |
| 5 | compose, retrieval-parity, replay-provenance, ingestion-conformance |
| 6 | naturalizer, register-style, feedback-ratchet, calibration |
| 7 | disclosure-provenance, ui-walkthrough (needs port 8826), latency-profiler |

## Cadence (proposed, nothing is scheduled)
| When | Roles | Trigger |
|---|---|---|
| Per change to the chat or reader | ratchet-keeper, then wave 1 | commit hash of the engine changed |
| Per batch of changes | wave 2 | before a push |
| Nightly | wave 3 | a scheduled task, only once the owner asks for one |

## After a batch
Reports are in `reports/<role>.json`. Check each high finding by rerunning its `repro` before acting on it. Fixes go to the session that owns the file.

## Harness
`harness/drive.mjs` runs conversations in-process with a scratch log. It mirrors the server's turn path but not its HTTP layer or persona queue.
