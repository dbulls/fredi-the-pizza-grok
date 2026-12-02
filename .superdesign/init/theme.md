# Theme & design tokens

## Part 1 — Compact token summary

### Colors (literal values in CSS)

| Token / usage | Value |
| --- | --- |
| Text primary | `#1a1a1a` |
| Text muted / meta | `#444444`, `#555555` |
| Background | `#ffffff` |
| Link | `#0b3d91` |
| Border default | `#cccccc`, `#888888` (inputs), `#1a1a1a` (buttons) |
| Border light | `#dddddd`, `#e5e5e5`, `#bbbbbb` (disabled button) |
| Error / failed | `#8a1f1f` (ops), `#8a1f11` (customer) |
| Disabled text | `#777777` |
| Inverted button (submit / switch on) | bg `#1a1a1a`, text `#ffffff` |
| Timeline current accent | `#0b3d91` |
| Timeline done | border `#1a1a1a` |
| Timeline upcoming | border `#dddddd`, text `#555555` |

No `:root` CSS variables, no `.dark` theme, no `[data-theme]`.

### Typography

| Token | Value |
| --- | --- |
| Font stack | `"Segoe UI", Helvetica, Arial, sans-serif` |
| Body size | `16px` |
| Line height | `1.5` |
| Page `h1` | `1.75rem`, weight `600` |
| Section headings (`.heading`, `.sectionTitle`) | `1.25rem`, weight `600` |
| Card titles | `1.05rem`–`1.1rem`, weight `600` |
| Meta copy | `0.92rem` (ops), muted class elsewhere |
| Status badge | `0.85rem` |

### Spacing & layout

| Token | Value |
| --- | --- |
| Customer `main` max-width | `36rem`, padding `2rem 1rem`, centered |
| Ops page max-width | `72rem` (`.page`) |
| Section top margin | `1.75rem` (customer `.section`) |
| Card padding | `0.75rem`–`1rem` |
| Flex gaps | `0.35rem`–`0.8rem` common |
| Control min-height | `2.75rem` (ops buttons, selects, time inputs) |
| Week grid | one column, `repeat(7, minmax(0, 1fr))` from `900px` |

### Border radius & shadows

No explicit `border-radius` or `box-shadow` tokens — UI is flat bordered boxes.

### Breakpoints

Ops week grid: `min-width: 900px` switches days to seven columns. No other breakpoints.

---

## Part 2 — Raw source

### `apps/web/app/globals.css`

```css
* {
  box-sizing: border-box;
}

body {
  margin: 0;
  font-family: "Segoe UI", Helvetica, Arial, sans-serif;
  font-size: 16px;
  line-height: 1.5;
  color: #1a1a1a;
  background: #ffffff;
}

main {
  max-width: 36rem;
  margin: 0 auto;
  padding: 2rem 1rem;
}

h1 {
  margin: 0 0 0.75rem;
  font-size: 1.75rem;
  font-weight: 600;
}

p {
  margin: 0.5rem 0;
}

a {
  color: #0b3d91;
}
```

### `apps/web/components/customer/customer.module.css`

```css
.section {
  margin-top: 1.75rem;
}

.heading {
  margin: 0 0 0.75rem;
  font-size: 1.25rem;
  font-weight: 600;
}

.card {
  margin: 0 0 0.75rem;
  padding: 0.75rem;
  border: 1px solid #cccccc;
}

.cardTitle {
  margin: 0 0 0.35rem;
  font-size: 1.05rem;
  font-weight: 600;
}

.fieldset {
  margin: 0.75rem 0;
  padding: 0.5rem 0.75rem;
  border: 1px solid #cccccc;
}

.choice {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  margin: 0.25rem 0;
}

.row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  margin-bottom: 0.75rem;
}

.input,
.textarea,
.quantityInput {
  font: inherit;
  padding: 0.4rem 0.5rem;
  border: 1px solid #888888;
  background: #ffffff;
  color: inherit;
}

.input,
.textarea {
  width: 100%;
}

.quantityInput {
  width: 4.5rem;
}

.button {
  font: inherit;
  padding: 0.35rem 0.75rem;
  border: 1px solid #1a1a1a;
  background: #ffffff;
  color: inherit;
  cursor: pointer;
}

.button:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.submit {
  background: #1a1a1a;
  color: #ffffff;
}

.timeline {
  list-style: none;
  margin: 0.5rem 0 0;
  padding: 0;
}

.step {
  margin: 0.4rem 0;
  padding: 0.15rem 0 0.15rem 0.7rem;
  border-left: 3px solid #cccccc;
}

.done {
  border-left-color: #1a1a1a;
}

.current {
  border-left-color: #0b3d91;
  font-weight: 600;
}

.upcoming {
  border-left-color: #dddddd;
  color: #555555;
}

.muted {
  color: #444444;
}

.total {
  font-weight: 600;
}

.failed,
.error {
  color: #8a1f11;
  font-weight: 600;
}

.orderId {
  overflow-wrap: anywhere;
}
```

### `apps/web/components/ops/ops.module.css`

```css
.page {
  max-width: 72rem;
}

.switch {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin: 1rem 0;
}

.switchButton {
  font: inherit;
  min-height: 2.75rem;
  padding: 0.45rem 1rem;
  border: 1px solid #1a1a1a;
  background: #ffffff;
  color: #1a1a1a;
  cursor: pointer;
}

.switchOn {
  background: #1a1a1a;
  color: #ffffff;
}

.sectionTitle {
  margin: 1.25rem 0 0.4rem;
  font-size: 1.25rem;
  font-weight: 600;
}

.meta {
  margin: 0.25rem 0;
  color: #444444;
  font-size: 0.92rem;
}

.error {
  margin: 0.75rem 0;
  color: #8a1f1f;
}

.note {
  margin: 0.75rem 0 0;
  font-style: italic;
}

.drivers {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr));
  gap: 0.5rem;
  margin: 0.75rem 0 0.25rem;
  padding: 0;
  border: 0;
}

.drivers legend {
  padding: 0;
  font-weight: 600;
}

.driver {
  border: 1px solid #cccccc;
  padding: 0.55rem 0.7rem;
}

.driver label {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  font-weight: 600;
}

.driverPick {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  margin: 0.5rem 0 0.25rem;
  font-weight: 600;
}

.select {
  font: inherit;
  width: 100%;
  min-height: 2.75rem;
  padding: 0.35rem 0.5rem;
  border: 1px solid #1a1a1a;
  background: #ffffff;
  color: #1a1a1a;
}

.card {
  border: 1px solid #cccccc;
  padding: 0.8rem 1rem;
  margin: 0.75rem 0;
}

.cardHeader {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 0.75rem;
}

.cardTitle {
  margin: 0;
  font-size: 1.1rem;
  font-weight: 600;
}

.status {
  border: 1px solid #cccccc;
  padding: 0.05rem 0.45rem;
  font-size: 0.85rem;
  white-space: nowrap;
}

.items {
  margin: 0.5rem 0;
  padding-left: 1.15rem;
}

.items li {
  display: flex;
  justify-content: space-between;
  gap: 1rem;
  margin: 0.2rem 0;
}

.price {
  white-space: nowrap;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-top: 0.75rem;
}

.button {
  font: inherit;
  min-height: 2.75rem;
  padding: 0.4rem 0.75rem;
  border: 1px solid #1a1a1a;
  background: #ffffff;
  color: #1a1a1a;
  cursor: pointer;
}

.button:disabled {
  border-color: #bbbbbb;
  color: #777777;
  cursor: not-allowed;
}

.idLine {
  overflow-wrap: anywhere;
}

.log {
  list-style: none;
  margin: 0.5rem 0 0;
  padding: 0;
}

.logItem,
.logFailed {
  border-top: 1px solid #e5e5e5;
  padding: 0.65rem 0;
}

.logFailed {
  color: #8a1f1f;
}

.logTop {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem 0.8rem;
  font-weight: 600;
}

.cardChanged {
  border-color: #1a1a1a;
  border-left-width: 4px;
}

.guide {
  margin: 0.6rem 0 0;
}

.groupTitle {
  margin: 1rem 0 0.25rem;
  font-size: 1rem;
  font-weight: 600;
}

.details {
  margin-top: 0.6rem;
}

.details summary,
.tuck summary {
  cursor: pointer;
}

.tuck {
  margin-top: 1.5rem;
}

.weekDriver {
  margin: 0.5rem 0;
}

.driverHead,
.driverHeadOpen {
  width: 100%;
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem 0.8rem;
  justify-content: space-between;
  text-align: left;
  font: inherit;
  min-height: 2.75rem;
  padding: 0.55rem 0.7rem;
  border: 1px solid #1a1a1a;
  cursor: pointer;
}

.driverHead {
  background: #ffffff;
  color: #1a1a1a;
}

.driverHeadOpen {
  background: #1a1a1a;
  color: #ffffff;
}

.editor {
  border: 1px solid #cccccc;
  border-top: 0;
  padding: 0.7rem;
}

.days {
  display: grid;
  gap: 0.5rem;
}

.day,
.dayToday {
  border: 1px solid #cccccc;
  padding: 0.55rem;
}

.dayToday {
  border-color: #1a1a1a;
}

.dayName {
  display: block;
  font-weight: 600;
  margin-bottom: 0.35rem;
}

.timeLabel {
  display: block;
  margin-top: 0.45rem;
  font-size: 0.92rem;
}

.time {
  font: inherit;
  display: block;
  width: 100%;
  min-height: 2.75rem;
  margin-top: 0.2rem;
  padding: 0.35rem 0.5rem;
  border: 1px solid #1a1a1a;
  background: #ffffff;
  color: #1a1a1a;
}

.saveRow {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-top: 0.75rem;
}

@media (min-width: 900px) {
  .days {
    grid-template-columns: repeat(7, minmax(0, 1fr));
  }
}
```
