---
name: Deffy
description: A warm, mobile-first food journal.
colors:
  paper: "#faf8f0"
  ink: "#292a21"
  muted: "#706c61"
  line: "#e3dfd2"
  clay: "#bc4e2c"
  olive: "#737e48"
  carbs: "#cf9137"
  fat: "#bc684e"
  white: "#ffffff"
typography:
  display:
    fontFamily: "'Fraunces Variable', Georgia, serif"
    fontWeight: 520
    lineHeight: 1.1
    letterSpacing: "-.04em"
  title:
    fontFamily: "'Fraunces Variable', Georgia, serif"
    fontWeight: 550
    fontSize: "32px"
    lineHeight: 1.3
    letterSpacing: "-.03em"
  body:
    fontFamily: "'Figtree Variable', sans-serif"
    fontSize: "16px"
rounded:
  field: "8px"
  sheet: "20px"
  save: "24px"
  composer: "32px"
spacing:
  row: "16px"
  sheet: "24px"
  composer: "32px"
components:
  save:
    backgroundColor: "{colors.clay}"
    textColor: "{colors.white}"
    rounded: "{rounded.save}"
  field:
    backgroundColor: "{colors.white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.field}"
    padding: "10px"
  date:
    textColor: "{colors.ink}"
    rounded: "12px"
  submit:
    backgroundColor: "{colors.clay}"
    textColor: "{colors.white}"
    size: "44px"
    rounded: "50%"
  gauge:
    textColor: "{colors.ink}"
    typography: "{typography.display}"
---

# Design System: Deffy

## Overview

**Creative North Star: "Printed nutrition journal"**

The calorie balance leads the page. A semicircle of tick marks frames the number, with the day's meals arranged like entries on ruled paper.

Warm ivory and dark ink keep the page quiet. Terracotta links progress to the action of adding a meal.

**Key Characteristics**
- Oversized serif numerals
- Compact, labeled macro bars
- Fine rules and generous margins

## Colors

Terracotta marks consumed energy, primary actions and focus. Olive, ochre and rust distinguish protein, carbohydrates and fat. Muted ink carries timestamps and supporting labels.

## Typography

Fraunces sets the balance, section titles and italic wordmark. Size the balance to fit the gauge, shrinking four-digit and longer values. Use Figtree for controls and rows, with tabular figures for times, energy and macros.

## Layout

Stack progress above the log in a centered column up to 540px wide. Keep entry within thumb reach at the bottom, reserving scroll space and the device safe area. At 600px and below, arrange macros in three columns and reduce titles to 26px.

Above 940px, split the page 46% / 54% between progress and log within 90% of the viewport, capped at 1080px. Place entry below the last meal.

## Elevation & Depth

Use a flat paper surface with 1px rules. A translucent backdrop separates the dialog, which docks to the bottom on phones.

## Shapes

Use circles for food icons and arrow buttons. Round the entry bar fully and keep dialog fields gently rounded.

## Components

- **Gauge** marks every fifth tick with a longer stroke across a 61-tick scale. Label the balance as remaining or over goal.
- **Day navigation** centers the date between arrows. Selecting the date returns to today.
- **Meal rows** pair a tinted icon with a name and time. Align energy at the right and rotate the chevron when the macro breakdown opens.
- **Entry** highlights its border on focus. Darken primary buttons on hover and outline keyboard focus in clay.

## Do's and Don'ts

### Do
- **Do** keep button targets at least 44px square.
- **Do** pair each macro bar with its amount and goal in grams.

### Don't
- **Don't** wrap each meal in a raised card.
- **Don't** use decorative gradients or game rewards.
