## Agent skills

### Git workflow

Before editing for a direct request, GitHub issue, or PR follow-up, follow `docs/agents/git-workflow.md`. Work in a task worktree, run senior QA for app changes, get independent review before each push, and open or update a PR to `main` for the user to merge.

### Coding defaults

- Use `ponytail:ponytail` in full mode for all coding tasks, including reviews.
- When writing, refactoring, or reviewing React code, also use `vercel-react-best-practices`.
- When writing or reviewing code, follow `docs/agents/code-style.md`.

### Routing

The parent handles explanations and mechanical edits such as typos directly. For the following tasks, only the parent spawns specialists by intent before implementation, even when the user names no agent.

- `senior-frontend` handles UX/UI advice, design, review and client changes, including features and fixes that change a screen or flow. This includes “Make logging a meal easier.” It owns `src/client/` and its tests.
- `senior-backend` handles server and database work, Docker and CI/CD. It owns `src/server/`, server tests and deployment configuration.

Pass each specialist the request, active worktree, acceptance criteria and files they own. For full-stack work, agree on the API and assign one owner for `src/shared/` before running independent tasks in parallel. Delegated specialists handle their assignment directly, respect concurrent edits and return changes, checks and gaps to the parent. The parent integrates, commits, coordinates QA and review, and publishes.

Every UI implementer, including a delegated agent, follows `docs/agents/ui-quality.md`. Pass the UX recommendation and its acceptance criteria with the task. Verify them in the running app before senior QA.

### Issue tracker

Use GitHub Issues in `liljaTobias/deffy`. See `docs/agents/issue-tracker.md`.

### Triage labels

Use the five default labels in `docs/agents/triage-labels.md`.

### Domain docs

Deffy has one domain glossary and one set of architecture decisions. See `docs/agents/domain.md`.
