# Git workflow

Use one worktree, branch, and pull request per change. Questions and read-only reviews need no worktree or PR.

1. **Start from the request.** Use the user's request as the spec. For an issue, read it and its comments per `docs/agents/issue-tracker.md`. When choosing work from the queue, pick an unblocked `ready-for-agent` issue.
2. **Isolate the work.** Check `git worktree list` and open PRs first. Reuse the task's worktree and branch for follow-ups. For new work, run `git fetch origin main` then `git worktree add --no-track -b <branch> <path> origin/main`. Choose a separate directory and a short branch name such as `issue-12-meal-history` or `fix-date-navigation`.
3. **Implement and verify.** Work only in the task worktree. Run `npm ci` there when dependencies are needed. Leave the user's checkout, local database, and secrets alone. For code changes, pass `npm run format:check`, `npm run lint`, `npm test`, and `npm run build`. Commit only task files.
4. **Review before every push.** Run `mattpocock-skills:code-review` against `origin/main` in the task worktree. Give its independent reviewers the original request or issue and any follow-up feedback. Fix substantive findings, commit fixes, rerun affected checks, and have the changes reviewed again. If checks fail or review is blocked, report the blocker and keep the work local.
5. **Publish for human review.** Push only the reviewed task branch. Use `mattpocock-skills:pr` and `gh pr create --base main --head <branch>` for a new PR. Include `Closes #<number>` for an issue the PR resolves. Update the same PR for follow-ups. Return the PR URL, checks, and remaining risks. Leave merging to the user.
6. **Clean up after merge.** On the next visit, confirm the PR merged, the task worktree is clean, and its HEAD matches the merged PR's head commit. From another checkout, run `git worktree remove <path>` and `git branch -d <branch>`. Leave anything Git refuses to remove in place.
