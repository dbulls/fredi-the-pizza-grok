# Fredi the Pizza Grok

## Product

A pizza shop with two screens. Customers order at `/`. Ops at `/ops` is for the six drivers (Dez, Devin, Payne, Rod, Jalen, Lateef) and for setting weekly hours. Fredi, an outside dispatcher, assigns drivers and confirms status. The shop never assigns a driver and never advances a status by itself.

Ops has two modes on one page:

- Driver, the landing mode. The person picks their name and sees only orders assigned to them.
- Company. Weekly hours, plus orders Fredi could not place (retry) or that already have a driver (reassign).

## Visual system (do not restyle)

This is the existing shop, not a new look.

- Font: "Segoe UI", Helvetica, Arial, sans-serif. 16px body, 1.5 line height.
- Page background: #ffffff. Text: #1a1a1a. Secondary text: #444444.
- Links: #0b3d91.
- Errors: #8a1f1f.
- Borders: #1a1a1a for controls, #cccccc for cards and days, #e5e5e5 for log dividers.
- Selected control: background #1a1a1a, text #ffffff. Unselected: background #ffffff, text #1a1a1a.
- No gradients, shadows, serif fonts, or extra colors.
- Cards: 1px solid #cccccc, padding 0.8rem 1rem. An updated card uses a 4px #1a1a1a left border and the word "Updated".
- Buttons and selects: min-height 2.75rem, 1px solid #1a1a1a, inherit font.
- Ops page max width 72rem, centered, 2rem 1rem page padding from the global main rule (global main max-width is overridden by the ops page class).

## Ops flow to reproduce

Driver mode:

- Title "Ops".
- One sentence: drivers work orders Fredi assigned; company sets weekly hours and retries a wake Fredi did not finish.
- Link "Customer page".
- Switch: "Driver · {count}" pressed, "Company · {count}" not pressed. Counts are orders that need a person in that job.
- "N orders need a person."
- "Last snapshot" with a timestamp.
- Heading Driver. Short line that status changes when Fredi confirms.
- "Your name" as six buttons: Dez, Devin, Payne, Rod, Jalen, Lateef. The selected name is filled black.
- A line such as "Dez is available. Today: All day."
- Active order count, then "1 needs you." or "Nothing needs you right now."
- Orders grouped by status. Empty groups hidden. Delivered hidden behind "Show delivered (n)".
- Each card: customer, status, address, driver, notes if any, placed and updated times. Items and total inside a closed disclosure. A plain sentence says who moves next. Then Accept, Picked up, and Delivered. Only the next legal button is enabled.
- Event log is a closed disclosure at the bottom.

Company mode, same chrome and colors:

- Heading Company. Copy says accept, picked up, and delivered stay on the Driver view.
- "N orders need a retry."
- Weekly hours. Shop clock named. Saving does not call Fredi. Each driver is a row: name, "On now" or "Off now", today's hours. One row open. Inside: seven days (Sun–Sat), today marked "Today", each day Off / All day / Hours. Save and Discard.
- Orders grouped the same way. Received says Fredi assigns the driver. Assigned, accepted, and picked up explain that the driver acts from the Driver view. Retry and "Ask Fredi to reassign" are the only company actions.
