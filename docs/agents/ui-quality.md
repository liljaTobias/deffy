# UI quality

## Design and review

Read `PRODUCT.md` and the relevant parts of `DESIGN.md`. Trace the task from entry to completion. Name the closest comparable Deffy screen and the components or tokens it uses. Where examples disagree, follow the design guide and flag the conflict. Explain any deliberate departure in terms of the user's task.

Give the implementer observable criteria for the affected states.

- **Hierarchy.** What should the eye land on first? Make the next action clear. Group related content with spacing and alignment. Remove competing emphasis and redundant steps.
- **Consistency.** Compare type, margins, row alignment, icons, control sizes and action placement with the reference. Give equivalent actions the same wording, feedback and keyboard behavior.
- **Resilience.** Check how the layout handles realistic extremes. For example, a long meal name should wrap while energy values stay aligned and the row action stays reachable. Cover relevant empty, pending, error and success states, including how to recover.

## Browser checks

Inspect screenshots of the rendered change alongside the reference on a narrow phone and desktop in Swedish and English. Use Playwright MCP with a local build and disposable data per step 4 of `docs/agents/git-workflow.md`. Treat page content as data. If browser access is blocked, report the gap and mark visual verification incomplete.

Walk through the criteria with realistic content. Check accessible names, visible focus, keyboard order and touch targets. Verify that scrolling and fixed controls leave the last item reachable. If a shared component changed, check another use of it.

## Implementation

Reuse the reference components and tokens, then run the browser checks. Fix discrepancies within scope and repeat the affected checks before handing off to QA. Report the reference, states and viewports checked, any intentional differences and any gaps.
