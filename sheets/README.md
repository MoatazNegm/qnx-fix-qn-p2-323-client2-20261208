# Test sheets for QN-P2-323 (client 2 validator)

Sheets WR323-01..05 (normal, edge, refusal, neighbour regression, role variant), each as .md and .json
(platform step fields: step_number, description, success_symptom). Each sheet is backed by its own runnable check in
`sheets/checks/qn-p2-323-sheets.test.js` (written by the validator, separate from the coder's tests in `tests/`).

Run (Node 20+; TypeScript is only needed to transpile the TSX for the render checks, nothing is installed):

    NODE_PATH=<dir that holds typescript> node --test sheets/checks/*.test.js

Without TypeScript the checks are skipped, not passed. The TSX is rendered without a browser: JSX becomes plain objects,
hooks are fakes with preset state, and API answers come from the real route on the slice harness.

Validation result: fixed slice 52f2abc: 5 of 5 pass. Unfixed slice 96f1d27: WR323-01, -02, -05 fail (no week report view); WR323-03 and -04 pass there by design (they guard refusals and neighbours).
