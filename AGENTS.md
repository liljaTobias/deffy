## Agent skills

### Git workflow

Before editing for a direct request, GitHub issue, or PR follow-up, follow `docs/agents/git-workflow.md`. Work in a task worktree, run senior QA for app changes, get independent review before each push, and open or update a PR to `main` for the user to merge.

### Coding defaults

- Use `ponytail:ponytail` in full mode for all coding tasks, including reviews.
- When writing, refactoring, or reviewing React code, also use `vercel-react-best-practices`.
- When writing or reviewing code, follow `docs/agents/code-style.md`.

### UX and UI

When the user asks for UX or UI advice, review, design or implementation, the parent agent should spawn `senior-ux-ui` even if the user never names it. Route by intent, including requests like “Make logging a meal easier.” Include features and fixes that change a screen or flow. Pass the request and active worktree before implementation. If already acting as `senior-ux-ui`, handle the request directly.

Every UI implementer, including a delegated agent, follows `docs/agents/ui-quality.md`. Pass the UX recommendation and its acceptance criteria with the task. Verify them in the running app before senior QA.

### Issue tracker

Use GitHub Issues in `liljaTobias/deffy`. See `docs/agents/issue-tracker.md`.

### Triage labels

Use the five default labels in `docs/agents/triage-labels.md`.

### Domain docs

Deffy has one domain glossary and one set of architecture decisions. See `docs/agents/domain.md`.
