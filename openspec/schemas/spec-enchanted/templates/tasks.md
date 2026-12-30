# Tasks

**Baseline:** not started

## 1. <!-- Task Group Name -->

> depends: none | files: <!-- paths this group writes --> | parallel: <!-- yes or no -->

- [ ] 1.1 <!-- Task description and how to verify it -->
- [ ] 1.2 <!-- Task description and how to verify it -->

## 2. <!-- Task Group Name -->

> depends: 1 | files: <!-- paths this group writes --> | parallel: <!-- yes or no -->

- [ ] 2.1 <!-- Task description and how to verify it -->

## 3. Review gate

> depends: all | files: review.md | parallel: no

- [ ] 3.1 Review the change following `openspec instructions review --change "<name>" --json` and verify review.md has verdict PASS or PASS WITH ACCEPTED RISK, plus recorded user approval for tier L
