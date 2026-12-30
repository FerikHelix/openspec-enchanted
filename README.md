# openspec-enchanted

An [OpenSpec](https://github.com/Fission-AI/OpenSpec) workflow schema that extends the default `spec-driven` schema with risk tiers, orchestrated implementation, and a code review gate.

> Unofficial. Not affiliated with or endorsed by the OpenSpec project.

**Status: early.** Tested with OpenSpec CLI 2.4.2 and Claude Code on one real change: a tier M feature in a new project, from proposal to archive. Two subagents worked in parallel, and the separate reviewer found one serious bug that the tests had missed.

That run was done by the same session that wrote the schema. Agents new to it have been tested on planning and on review, in one or two runs per scenario. They picked the right tier for a small, a medium, and a risky change, found a planted bug that the tests missed, and did not archive a tier L change without approval. Not tested yet with a new agent: implementing a whole change, a review that stays blocked, and agents other than Claude Code. See [tests](tests/README.md). Feedback is welcome.

## Workflow

```
proposal → specs → design → tasks → apply → review → archive
```

| Added to the default | What it does |
|---|---|
| Project context | On the first change, the agent scans the project (or asks, if it is empty), shows you a draft, and saves it to `openspec/config.yaml` once you approve |
| Tiers | The agent rates every change S, M, or L, by risk first and size second, and tells you why. You are not asked to choose, but you can override it |
| Options over typing | Questions come with 2-4 options, the recommended one first. Free text always works |
| Orchestration | Task groups declare their dependencies and files, so groups that do not overlap can go to parallel subagents. Without subagents, work runs in order |
| Evidence | A task is checked off only after its verification has been run, with the result recorded |
| Review gate | Reviewers did not write the code. Serious findings must be fixed, or accepted by you. Older problems they come across are listed separately and do not block the change |

## Tiers

| Tier | When | Design | Review | Passing the gate |
|---|---|---|---|---|
| **S** | Small, local, easy to revert | 2-3 lines | One reviewer | Automatic |
| **M** | New or changed behavior, no high-risk areas | Brief | One reviewer, plus a check against the specs | Automatic, with a summary |
| **L** | Auth, payments, personal data, migrations, breaking changes | Full, with rollback | Three separate reviewers | You approve |

## Install

Requires the OpenSpec CLI.

1. Set up OpenSpec in your project, if you have not already:

   ```bash
   openspec init
   ```

2. From the project root, copy the schema in:

   ```bash
   git clone --depth 1 https://github.com/FerikHelix/openspec-enchanted.git /tmp/openspec-enchanted
   mkdir -p openspec/schemas
   cp -r /tmp/openspec-enchanted/openspec/schemas/spec-enchanted openspec/schemas/
   ```

3. Select it in `openspec/config.yaml`:

   ```yaml
   schema: spec-enchanted
   ```

4. Check it:

   ```bash
   openspec schema validate spec-enchanted
   ```

Then propose a change as usual.

## Good to know

- **The gate is not a hard lock.** The review is the last tracked task, so archiving warns while it is open, but `openspec archive --yes` skips that warning. Everything else relies on the agent following instructions. If you need real enforcement, require pull request approval.
- **After planning, `openspec status` suggests `review` as the next step.** Go to apply instead. The review instructions tell the agent to stop while other tasks are unfinished.
- **Tier L costs more**, because it uses several reviewers.

## License

[MIT](LICENSE). Based on the `spec-driven` schema from OpenSpec, copyright FISSION AI INC.
