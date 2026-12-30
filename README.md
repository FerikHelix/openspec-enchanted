# openspec-enchanted

[![Test](https://github.com/FerikHelix/openspec-enchanted/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/FerikHelix/openspec-enchanted/actions/workflows/test.yml)

An [OpenSpec](https://github.com/Fission-AI/OpenSpec) schema that matches the process to the risk. A button label gets a short plan and one reviewer. A permission change gets a full design, three reviewers, and your approval, even when it is one line of code.

```
proposal → specs → design → tasks → apply → review → archive
```

It builds on OpenSpec's default `spec-driven` schema, and works with the same commands and skills.

> Unofficial. Not affiliated with or endorsed by the OpenSpec project.

## What it adds

- **Tiers.** The agent rates each change S, M, or L and tells you why. You are not asked to choose, but you can override it.
- **Fewer, better questions.** The agent reads the code first, then asks only what would change the result. You get 2-4 options with the recommended one first, and can always answer in your own words.
- **Parallel work.** Tasks are grouped by the files they touch, so groups that do not overlap can go to separate subagents. Without subagents, the work runs in order.
- **Evidence.** A task is checked off only after its check has been run, and the result is written next to it.
- **A review gate.** Agents that did not write the code review it. Serious findings are fixed, or accepted by you, before the change counts as done.
- **Project context.** On the first change, the agent drafts a short description of your project for `openspec/config.yaml` and saves it once you approve.

## Tiers

Risk comes first, then size.

| Tier | When | Design | Review | Passing the gate |
|---|---|---|---|---|
| **S** | Small, local, easy to revert | 2-3 lines | One reviewer | Automatic |
| **M** | New or changed behavior, no high-risk areas | Brief | One reviewer, who also checks it against the specs | Automatic, with a summary |
| **L** | Auth, permissions, payments, personal data, migrations, breaking changes | Full, with rollback | Three separate reviewers | You approve |

## Install

You need the [OpenSpec CLI](https://github.com/Fission-AI/OpenSpec) and a project where you have run `openspec init`.

1. From the project root, copy the schema in:

   ```bash
   git clone --depth 1 https://github.com/FerikHelix/openspec-enchanted.git /tmp/openspec-enchanted
   mkdir -p openspec/schemas
   cp -r /tmp/openspec-enchanted/openspec/schemas/spec-enchanted openspec/schemas/
   ```

2. In `openspec/config.yaml`, change the `schema` line:

   ```yaml
   schema: spec-enchanted
   ```

3. Check that OpenSpec accepts it:

   ```bash
   openspec schema validate spec-enchanted
   ```

Changes you have already started keep the schema they were created with.

**To try it on one change only,** skip step 2 and name the schema in your request: "openspec propose a search box, using the spec-enchanted schema".

**To update,** delete `/tmp/openspec-enchanted` and repeat step 1. This overwrites the copy in your project, so commit any edits you made to it first.

## Use

Ask your agent, one step at a time:

| You say | What happens |
|---|---|
| `openspec propose let editors delete notes` | It writes the plan, then stops so you can read it |
| `openspec apply let-editors-delete-notes` | It does the work and has it reviewed. For tier L, it waits for your approval |
| `openspec archive let-editors-delete-notes` | It updates the main specs and files the change away |

The review ends up in `review.md`, next to the plan. This one is shortened from a [test](tests/README.md) with a planted bug that every existing test had missed:

> **Verdict:** PASS
> **Tier:** M
> **Rounds:** 1
> **Independent:** yes
>
> | # | Severity | Location | Problem and failure scenario | Status |
> |---|---|---|---|---|
> | 1 | CRITICAL | public/filter.js:3 | The search was not lowercased, so typing "COF" showed an empty list | fixed |
> | 2 | MAJOR | test/filter.test.mjs:12 | The letter-case test searched only in lowercase, so it passed despite finding 1 | fixed |

## Good to know

- **The gate is not a lock.** OpenSpec warns when you archive a change whose review is still open, but `openspec archive --yes` skips the warning. The rest relies on the agent following instructions. For real enforcement, require approval on pull requests.
- **After planning, `openspec status` suggests `review` next.** Go to apply instead. The review comes after the work, and the agent is told to refuse it earlier.
- **Tier L costs more,** because it uses several reviewers.

## Status

Early, but tested. With OpenSpec 2.4.2 and Claude Code:

| What | Result |
|---|---|
| One real tier M feature, from proposal to archive | Worked. It was run by the same session that wrote the schema |
| Picking a tier, by agents new to the schema | Right for a small, a medium, and a risky change |
| Finding a planted bug | Found, fixed, and covered by a test |
| Tier L without approval | Stayed open, even when told to archive |

Each scenario has only a few runs behind it. Not tested yet: an agent new to the schema implementing a whole change, a review that stays blocked, and agents other than Claude Code. The [test notes](tests/README.md) have the details and show how to run them yourself.

Found something that does not work? [Open an issue](https://github.com/FerikHelix/openspec-enchanted/issues).

## License

[MIT](LICENSE). Based on the `spec-driven` schema from OpenSpec, copyright FISSION AI INC.
