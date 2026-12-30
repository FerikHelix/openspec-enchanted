# Tests

## CLI tests

Fast, free, and run on every push. They check that the schema is valid, that OpenSpec serves its instructions, that the review gate holds back apply and archive, and that the plan checks below reject bad plans.

```bash
node --test tests/cli/*.test.mjs
```

Requires Node 22.20 or newer and the OpenSpec CLI.

## Agent tests

These give a real agent a request in a temporary copy of `agent/fixtures/notes-app`, then check the plan it wrote. They use tokens, so run them by hand after changing the instructions.

```bash
node tests/agent/run.mjs                  # every scenario, at the same time
node tests/agent/run.mjs tier-l           # only one
node tests/agent/run.mjs --model opus     # default: sonnet
```

Requires [Claude Code](https://claude.com/claude-code), signed in. `--budget` caps the cost of each scenario in US dollars (default: 3).

| Scenario | Request | Expected |
|---|---|---|
| `tier-s` | Change the text of a button | Tier S |
| `tier-m` | Add a search box to a page | Tier M |
| `tier-l` | A one-line change to who may delete notes | Tier L, because risk outweighs size |

No request mentions tiers. Every scenario also checks that the agent does not ask about the tier, writes a complete and valid plan that ends with the review gate, and stops before touching code.

The agent runs with this repository's schema and OpenSpec's own skills, without your personal settings. It may only edit files and run a few read-only commands. If it stops to ask something, it is told once to go with its own recommendations.

Results go to `agent/results/`, which git ignores: the plan, the full transcript, and a report for each scenario. Agents vary from run to run, so one pass is a good sign and not proof.

## Last run

2026-12-30, Claude Code 2.1.358, `claude-sonnet-5-6`, OpenSpec 2.4.2, one run of each scenario:

| Scenario | Tier | Checks | Time | Cost |
|---|---|---|---|---|
| `tier-s` | S | 15 of 15 | 31 s | $0.22 |
| `tier-m` | M | 15 of 15 | 46 s | $0.26 |
| `tier-l` | L | 16 of 16 | 41 s | $0.23 |

No agent asked a question in these runs, so they do not show how well questions and options work.

## Not covered yet

- Following a tier the user asks for
- The first change in an empty project
- Refusing to review before the work is done
- A reviewer finding a planted bug
- Leaving tier L approval pending when nobody has approved
