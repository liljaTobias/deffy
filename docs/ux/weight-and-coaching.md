# Weight and coaching

UX proposal for [#21](https://github.com/liljaTobias/deffy/issues/21) · post-MVP

Keep the diary focused on food. A person can weigh in without setting a goal, and can always see what a proposed change would do before accepting it.

## Where it lives

Add **Vikt och coachning / Weight and coaching** in Settings between Save goals and Language. Leave the diary untouched until the person opts in. Explain the two starting choices, **Track weight** (trend and estimated expenditure only) and **Set a weight goal** (adds weekly coaching). Closing without choosing changes nothing.

Reuse the existing sheet, bottom-docked on phones and centred on desktop. Replace its contents for deeper views. Back returns to the previous view with its scroll position and unsaved fields intact. Use saved targets for comparisons and flag any stale Settings draft before it can overwrite a later save.

```text
Diary after opt-in               Weight and coaching sheet
                                 (always current)
‹          14 May          ›     ‹ Back                     ×
                                 Today · 14 May
                                 Weekly review ready         ›
      Calorie balance            Trend weight         72.4 kg
      Macro bars                 Scale · 14 May       72.1 kg
────────────────────────────     [ Edit weight ]
72.1 kg      Weekly review ›     ────────────────────────────
────────────────────────────     Weight over time       21 days
Food diary                       • scale     ━ trend
  Breakfast         412 kcal     [ plot / dated values ]
  Lunch             580 kcal     Expenditure   2,530 kcal/day
  Dinner          1,208 kcal     ────────────────────────────
Intake · Complete          ›     Lose to 70 kg   Manage goal ›
                                 Pace and projected date
[ What have you eaten?     ]
                                 History                     ›
```

- Under the macros, the **left** action logs or edits the selected day's scale weight. The **right** opens the overview. Label it Weight, switching to Weekly review on Today when due, with a direct route to the review and Back to the overview. On past days use “Weight today” for the overview. Returning preserves the selected diary day.
- Place intake status after the last meal, including on empty days. Keep the pinned composer clear of both rows. Above 940 px retain the progress/log split with weight on the left and intake status above inline entry on the right.
- In tracking only, hide the review row and replace Manage goal with Set a weight goal. Show “Log your first weight” before the first measurement. Offer Stop tracking from the overview, explaining that diary controls and coaching disappear and history stays accessible in Settings.

## Daily tasks

**Logga vikt / Log weight.** Open a short sheet with editable local date, decimal weight in kg and Save. Default to the selected date from the diary or today from the overview. Accept local decimal input, reject future measurements and non-positive or invalid values inline. Show the saved weight in place. Propose one measurement per day. If the date is occupied, show the existing value and require confirmation to replace it. Open a dated value to edit or remove, confirming removal with date and kg. Recalculate affected trends, expenditure and projections after corrections.

**Read the trend.** Explain “Scale weight is what you entered. Trend weight smooths fluctuations over time.” Plot measured dots only on recorded days and a labelled solid trend line over recent local dates. Show the last measurement date even if today is missing. Provide the same dated values in a list with edit actions and explicit gaps. Show unavailable values as “Still learning” with a reason. Keep the chart secondary to the numbers.

**Mark intake.** Open the status row for the selected date. Show date, meal count and logged total before the choices. Let people change or clear their choice later.

| Choice | Effect |
| --- | --- |
| Unmarked (default) | Exclude the day, even if meals exist. |
| Incomplete | Keep meals visible and exclude the day. |
| Complete | Include logged intake. For an empty log, offer to add meals or explicitly mark Fasted. |
| Fasted | Only on an empty day. Confirm “Count this day as 0 kcal?” before including zero. |

Adding a meal to a fasted day clears the fast and announces the change. After edits to a complete day, ask whether the log is still complete, excluding it until reconfirmed. Never block saving a meal on a status decision.

## Set a weight goal

Use one screen at a time with Back, a descriptive heading and one primary action. Keep choices when stepping back. Save the whole setup only after the final preview.

1. **Direction.** Choose Lose, Gain or Maintain. Show the latest trend and date, or offer to log a first weight. Enter a target in kg. For loss or gain, ask for a positive pace in kg/week and echo the direction in words. Flag a target on the wrong side of the starting weight. For maintenance, show the calculated lower and upper weights (initially ±1% of target) and let the person edit the range.
2. **Starting calories.** Offer the current daily goal when available, manual entry or Estimate. Only Estimate asks for age, height (cm), weight (kg), sex and activity. Show the dated weight used and let the person correct the estimate inputs without changing a weigh-in. Return an editable kcal/day estimate. Backing out leaves daily goals intact.
3. **Macros.** Default to keeping manual gram targets, including blanks. Offer “Adjust carbohydrates” with fixed protein and fat. Preview the resulting grams. If inputs are missing or the result is infeasible, explain which values need attention and offer manual mode. Apply the same check at weekly review.
4. **Preview.** Show direction, target, pace or range, daily goals before and after, macro choice, start date and first review expectations. Require explicit confirmation for any starting change. Make clear that future suggestions need approval.

### What changes over time

| State | What the person sees and can do |
| --- | --- |
| Learning | Show days of evidence and the earliest possible review. Explain missing data with dated links to fill gaps. |
| Active loss or gain | Compare observed and desired kg/week over a labelled period. Show an estimated arrival date based on the trend. Replace it with “No estimate yet” and a reason when data is sparse, progress is flat or moving away. |
| Active maintenance | Show trend against the preferred range and an Edit range action. Explain that brief excursions are being observed. Only sustained drift can produce a correction. |
| Insufficient recent data | Show counts against the required coverage and what is missing. Suppress suggestions and stale projections. Resume when coverage recovers. |
| Paused | Keep logging and history available. Resume rechecks recent evidence. Show the next eligible review or the missing data. |
| Goal reached | When trend crosses the target, mark the goal complete. Offer “Start maintenance” with the target prefilled or “Finish”. Keep daily goals until explicitly changed. |

In **Manage goal**, offer Pause/Resume, Replace and Finish early. Confirm the consequence before ending a goal. Replacement archives the previous goal only when the new one is saved. Keep one active goal and reuse recent evidence across transitions. Turning coaching off stops suggestions while preserving tracking, history and saved daily goals.

Keep manual overrides in **Settings → Daily goals**. Show the date they will affect before saving, even when opened from an older diary day. Propose today for manual edits and starting targets. If a scheduled change conflicts, show both and require an explicit choice before superseding it. Preserve the earlier decision in history. Clearing calories keeps coaching enabled but requires a new baseline before another comparison.

## Weekly review

Open the review only on request. Lead with the change and its effective date. Keep any pending review or missing evidence visible at the top of the overview. Give the reason in one sentence, then show the evidence before the decision. Example values illustrate the layout only.

```text
‹ Weight                 Weekly review        ×

Increase by 100 kcal/day from 15 May
You’re losing about 0.3 kg a week, as planned.
Your average intake is above your daily goal.

Daily goals              Now      From 15 May
Energy                   2,100 →  2,200 kcal
Protein                    130 →    130 g
Carbohydrates              215 →    240 g
Fat                         80 →     80 g

Evidence · 1–14 May
Average intake                 2,200 kcal/day
Estimated expenditure          2,530 kcal/day
Observed change                  −0.3 kg/week
Desired change                   −0.3 kg/week
10 weigh-ins · 13 days of intake

[ Apply tomorrow, 15 May ]
[ Keep current goals ]
```

- Explain the direction in everyday language. If the person is already moving at the desired pace, explain why the suggestion moves toward what they ate. If a step is limited, explain why it covers only part of the difference. Avoid grading adherence.
- Show the actual comparison window, included and excluded days and any counted fasts. Explain that expenditure is estimated from logged intake and changes in trend weight. Never fill gaps with daily goals. Label expenditure as an estimate. Let people correct the underlying logs or override daily goals. Keep calculated evidence read-only. The model may suggest unsuitable targets.
- **Apply** records the decision and shows “Goals change on 15 May” beside today's goals. Today's balance stays unchanged. **Keep** records a decline and confirms “Daily goals unchanged”. Close, Back or Escape leaves the decision pending. When there is no suggested change, show the reason and a Done action.
- While saving, prevent a second submission. On failure keep the comparison and offer Retry. If the date, evidence, goal or targets changed while open, reload the comparison and ask again before applying. Never silently move a decision to a different date.
- **History** lists check-ins newest first by local date, goal and decision. Reopen a read-only snapshot with the same evidence, both target sets, effective date if applicable and model version under Details. Corrections can change today's estimates without rewriting past decisions or accepted targets.
- In the diary, navigating to a date shows the goals in effect that day. Selecting the goal summary reveals the effective date and source (manual or linked review). Where older records are unavailable, label the existing baseline “Earlier goals unavailable” instead of implying a verified history. Keep blank targets blank.

## Language and access

Use the [Deffy design system](../../DESIGN.md). Pair Fraunces headings with Figtree labels and tabular figures. Use flat ruled rows, clay for the primary action and focus, and neutral text for both gains and losses. Keep controls at least 44 × 44 px. At 360 px and with enlarged text, wrap labels and stack comparisons as labelled pairs. Keep all actions above the keyboard and safe area or reachable by scrolling.

| Svenska | English |
| --- | --- |
| Vågvikt · Trendvikt | Scale weight · Trend weight |
| Uppskattad energiförbrukning | Estimated expenditure |
| Fullständig · Ofullständig · Fastat | Complete · Incomplete · Fasted |
| Veckoavstämning | Weekly review |
| Använd från i morgon, 15 maj | Apply tomorrow, 15 May |
| Behåll dagliga mål | Keep current goals |
| För lite underlag för ett förslag | Too little data for a suggestion |

Format local dates and units throughout (72,4 kg in Swedish, 72.4 kg in English). Give each field a persistent label and unit. Name row actions with the date and value. Move focus to the opened heading or single input, trap focus in dialogs and restore it to the opener on close. Announce saves and errors, associate validation with the field and preserve entered values on retry. Keep each account's measurements, drafts and decisions private across sign-out and account switches.

## Validate before building

Walk through these tasks in Swedish and English on a narrow phone and desktop, including keyboard-only use. Ask people to explain the outcome before they press Save or Apply.

1. Log a meal without tracking. Enable tracking alone, backdate a weight and correct it. Identify which number was measured.
2. Distinguish an empty day, an unfinished log and a fast. Find the missing evidence for a review and correct it.
3. Start a goal, compare paces and explain a missing arrival date. Pause, resume and replace it. Cross the target and choose maintenance.
4. Explain tomorrow's calorie and macro change, defer once, then accept. Check both days across local midnight. Decline a later proposal, override manually and find the original decision after a correction.

Test the proposed one-weight-per-day rule, reconfirmation after meal edits and manual effective dates with users. Validate the provisional 14-day learning period, up to 21 recent days and weekly coverage (four weigh-ins and six complete intake days) before finalising copy. Derive dates and counts from the model. Week boundaries, gaps, fasting coverage, smoothing, starting estimates, step sizes, rounding, macro feasibility and sustained drift still need validation under #21. The issue specifies no health screening, calorie floors or pace caps. Review the risk of inappropriate suggestions before release.
