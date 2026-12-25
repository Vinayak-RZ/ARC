# Running helper agents on a repo: what the docs say

These notes come from the official Claude Code docs, read in a single pass. Each link points to the markdown source of the page.

**Options for parallel work**
- **Subagents** ([docs](https://code.claude.com/docs/en/sub-agents)): on by default. A subagent works inside one session and returns a summary, so this is the cheapest option. Concurrency cap is 64 with more than 4 GB RAM, 32 otherwise.
- **Agent teams** ([docs](https://code.claude.com/docs/en/agent-teams)): experimental and off by default. Enable with `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1`. Teammates message each other directly. Limits: one team per session, no nested teams, teammates are not isolated in worktrees, and in-process teammates stop when a session is resumed. Split panes need tmux or iTerm2. The docs say to run them inside WSL on Windows. Token cost is the highest of the options.
- **Dynamic workflows** ([docs](https://code.claude.com/docs/en/workflows)): a JavaScript script that runs many subagents and can be rerun. Up to 16 concurrent agents by default. Needs a paid plan. The UI warns above 25 agents or about 1.5M projected tokens.
- **Agent view** ([docs](https://code.claude.com/docs/en/agent-view)): a research preview, opened with `claude agents`. Each background session is a full conversation with its own edit isolation.

**Custom subagents** ([frontmatter reference](https://code.claude.com/docs/en/sub-agents#frontmatter-reference))
- Only `name` and `description` are required.
- Useful fields: `tools`, `disallowedTools`, `model`, `isolation: worktree`, `skills`, `memory`, `effort`, `maxTurns`, `permissionMode`, `mcpServers`, `hooks`.
- Field names are camelCase. Unknown fields are ignored without an error.

**Worktrees** ([docs](https://code.claude.com/docs/en/worktrees))
- New worktrees branch from the remote default branch unless `worktree.baseRef` is set to `"head"`.
- A clean session worktree is removed on exit. A dirty one prompts the user.
- Gitignored files such as `.env` are not copied. Use a `.worktreeinclude` file with gitignore syntax to copy them in.
- The docs do not say how to handle `node_modules` or `.venv` in a new worktree.

**Quality gates** ([hooks](https://code.claude.com/docs/en/hooks))
- Exit code 2 blocks the action.
- Useful events: `TaskCompleted` (run the tests before a task can be marked done), `SubagentStop`, `TeammateIdle`, and `PreToolUse` (to block pushes to the main branch).
- Hooks in settings also apply inside subagents.
- On Windows, hooks run in Git Bash when it is installed, or you can set `"shell": "powershell"`.

**Instructions and skills** ([memory](https://code.claude.com/docs/en/memory#agents-md), [skills](https://code.claude.com/docs/en/skills#where-skills-live))
- Claude Code reads AGENTS.md only when no CLAUDE.md is in the working directory or above it. Reading AGENTS.md directly needs v2.1.277 or later.
- Adding a CLAUDE.md that imports AGENTS.md is the documented way to share one file with other tools.
- Skills are discovered from `.claude/skills/`, nested `.claude/skills/` directories, `--add-dir` directories and plugins. The docs never mention `.cursor/`, so a directory symlink from `.claude/skills` to `.cursor/skills` is needed. Whether those skill files work unchanged is not documented.

**Built-in review and babysitting**
- `/code-review` runs locally on any plan. It takes a PR number or path. `--comment` posts inline comments and `--fix` applies fixes ([docs](https://code.claude.com/docs/en/code-review-local)).
- `/code-review ultra` is a billed cloud review with a fleet of reviewers. It needs a claude.ai login and is a research preview. Only the user can start it ([docs](https://code.claude.com/docs/en/ultrareview)).
- Code Review on GitHub is a managed service for Team and Enterprise plans, enabled by an admin ([docs](https://code.claude.com/docs/en/code-review)).
- `/steward` watches a PR until it is merged or closed, for up to 7 days. It handles conflicts, CI failures and review comments. `/ship` commits, pushes, opens a PR and watches it. Both are typed by the user only.

**Suggested setup**
- Keep AGENTS.md as the source of project instructions. Add a CLAUDE.md that imports it.
- Expose the skills directory under `.claude/skills`.
- Define read-only auditor and verifier subagents, and fixer subagents with `isolation: worktree`.
- Run audits as subagents. Give each fix its own worktree session.
- Use agent teams only for cross-area discussion, with files split by area so teammates do not edit the same files.
- Add a `TaskCompleted` hook that runs the test suite, plus a `PreToolUse` guard against pushing to the main branch.
- Add `.worktreeinclude` for environment files, and plan a setup step for the Python environment and UI dependencies in each new worktree.

**Not settled by the docs**
- Agent teams on native Windows. The docs describe in-process mode, and split panes need WSL.
- Agent view on Windows. The only Windows note is about stopping a stuck supervisor process.
- Whether a project's existing skill files load unchanged from `.cursor/skills`.
- Dependency setup for each worktree.
- Numeric token costs. The docs describe relative cost only.
