# GitHub Issues

Use `gh` for issues and specs. Before creating the first issue in a session,
verify that `gh repo view --json nameWithOwner` returns `liljaTobias/deffy`.

- Publish with `gh issue create`. Fetch with `gh issue view <number> --comments`.
- Use GitHub sub-issues and dependencies for related work and blockers.
- Apply labels with `gh issue edit <number> --add-label <label>`.
- Comment with the reason before closing an issue.

**PRs as a request surface: no.**
