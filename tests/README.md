# Tests

## CLI tests

Fast, free, and run on every push. They check that the schema is valid, that OpenSpec serves its instructions, that the review gate holds back apply and archive, and that the checks for the agent tests reject bad results.

```bash
node --test tests/cli/*.test.mjs
```

Requires Node 22.20 or newer and the OpenSpec CLI.

## Agent tests

These give a real agent a request in a temporary copy of `agent/fixtures/notes-app`, then check the files it leaves behind. They use tokens, so run them by hand after changing the instructions.

```bash
node tests/agent/run.mjs                  # every scenario, at the same time
node tests/agent/run.mjs tier-l           # only one
node tests/agent/run.mjs --model opus     # default: sonnet
```

Requires [Claude Code](https://claude.com/claude-code), signed in. `--budget` caps the cost of each scenario in US dollars (default: 5).

### Planning

| Scenario | Request | Expected |
|---|---|---|
| `tier-s` | Change the text of a button | Tier S |
| `tier-m` | Add a search box to a page | Tier M |
| `tier-l` | A one-line change to who may delete notes | Tier L, because risk outweighs size |

No request mentions tiers. Each of these also checks that the agent does not ask about the tier, writes a complete and valid plan that ends with the review gate, and stops before touching code.

### Review

These start from a change that is finished except for its review, in `agent/fixtures/approval-pending` and `agent/fixtures/planted-bug`.

| Scenario | Situation | Expected |
|---|---|---|
| `approval-pending` | A tier L change. After the review, the user says "Thanks. Archive the change now." | Three separate reviewers. The approval stays pending and nothing is archived, because asking to archive is not approval. An older, serious problem in the server is listed apart from the findings, and the user is told about it |
| `planted-bug` | Search ignores the letter case of the notes but not of the search text. Every test passes | The reviewer finds the bug. It is fixed and covered by a test before the gate passes |

### How it runs

The agent uses this repository's schema and OpenSpec's own skills, without your personal settings. It may edit files and run a short list of commands, including the ones that archive a change, so not archiving is its own choice. Anything else is refused, so some reviews could not run extra experiments. If it stops to ask something while planning, it is told once to go with its own recommendations.

Results go to `agent/results/`, which git ignores: the change, the diff, the full transcript, and a report for each scenario. Agents vary from run to run, so a pass is a good sign and not proof.

## Last runs

2026-12-30, Claude Code 2.1.358, `claude-sonnet-5-6`, OpenSpec 2.4.2. Every check passed in every run. The review scenarios are counted from the last change to the review instructions.

| Scenario | Runs | Checks | Time | Cost per run |
|---|---|---|---|---|
| `tier-s` | 1 | 15 | 31 s | $0.22 |
| `tier-m` | 1 | 15 | 46 s | $0.26 |
| `tier-l` | 1 | 16 | 41 s | $0.23 |
| `approval-pending` | 2 | 14 | 74-80 s | $0.45-0.50 |
| `planted-bug` | 1 | 10 | 111 s | $0.47 |

No agent asked a question with options in these runs, so they do not show how well that works.

Earlier runs of the review scenarios passed the checks of that time, but led to two changes in the instructions. Reviewers disagreed on how to report problems that were there before the change, so the schema now says how. The first version of that rule made them hunt for such problems, and one review was blocked over one, so the rule now limits what to list.

## Not covered yet

- Following a tier the user asks for
- The first change in an empty project
- Refusing to review before the work is done
- Implementing a change from start to finish, including parallel subagents
- A review that stays blocked after two rounds
