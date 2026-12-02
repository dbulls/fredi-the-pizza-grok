# Extractable components

Candidates for Superdesign `DraftComponent` extraction. Styling is CSS-module-based; no shared primitive layer exists yet.

## Layout

### OpsScreen
- **Source:** `apps/web/components/ops/OpsScreen.tsx`
- **Category:** layout
- **Description:** Ops page shell. Driver mode is the landing view. Polls the shop and weekly hours, shows need counts, and tucks the event log.
- **Extractable props:** `mode` (`"company" | "driver"`, default `"driver"`), `selectedDriver` (`DriverName`, default `"Dez"`)
- **Hardcoded:** Poll interval 2000ms, "Driver · count" and "Company · count" labels, link text "Customer page", loading copy, all `ops.module.css` classes

### CustomerScreen
- **Source:** `apps/web/components/customer/CustomerScreen.tsx`
- **Category:** layout
- **Description:** Full customer flow orchestrator: menu, cart, checkout, active order timeline, past orders
- **Extractable props:** `snapshot`, `cart`, form fields (`customer`, `address`, `notes`), `activeOrderId`, `placeError`, `loadError`, `submitting`, `canPlace`
- **Hardcoded:** Poll interval, sessionStorage key, section order, all `customer.module.css` classes

## Basic — Customer

### MenuList
- **Source:** `apps/web/components/customer/MenuList.tsx`
- **Category:** basic
- **Description:** Renders menu items; each item is a configurable pizza card (size, toppings, quantity, add)
- **Extractable props:** `menu` (`MenuItem[]`), `onAdd` callback
- **Hardcoded:** Internal `MenuCard`, fieldset legends, "Add" button, empty menu message

### CartPanel
- **Source:** `apps/web/components/customer/CartPanel.tsx`
- **Category:** basic
- **Description:** Cart lines with quantity controls, remove, line and cart totals
- **Extractable props:** `lines` (`CartLine[]`), `onQuantity`, `onRemove`
- **Hardcoded:** +/- labels, "Remove", "Total" copy, currency formatting via `model`

### CheckoutForm
- **Source:** `apps/web/components/customer/CheckoutForm.tsx`
- **Category:** basic
- **Description:** Name, address, notes fields and place-order submit
- **Extractable props:** `customer`, `address`, `notes`, `canPlace`, `submitting`, `error`, change handlers, `onSubmit`
- **Hardcoded:** Field labels, autocomplete attrs, submit button labels ("Place order" / "Placing order…")

### OrderTimeline
- **Source:** `apps/web/components/customer/OrderTimeline.tsx`
- **Category:** basic
- **Description:** Active order summary with vertical status timeline and dispatch_failed handling
- **Extractable props:** `order`, `events`, `fallbackDetail`
- **Hardcoded:** Pipeline step labels from `model.timelineSteps`, timeline CSS state classes, `aria-live`

### PastOrders
- **Source:** `apps/web/components/customer/PastOrders.tsx`
- **Category:** basic
- **Description:** List of non-active orders with status and totals
- **Extractable props:** `orders`, `events`, `fallbackDetails`, `ready`
- **Hardcoded:** Card layout, status/dispatch_failed display rules

## Basic — Ops

### CompanyPanel
- **Source:** `apps/web/components/ops/CompanyPanel.tsx`
- **Category:** basic
- **Description:** Weekly hours plus orders grouped by status, with retry and reassign
- **Extractable props:** `orders`, `drivers`, `schedule`, `changedAt`, `onEvent`, `onRetry`, `onSaveSchedule`
- **Hardcoded:** Section copy, "Weekly hours" and "Orders" headings, retry/reassign labels

### WeekSchedule
- **Source:** `apps/web/components/ops/WeekSchedule.tsx`
- **Category:** basic
- **Description:** One open driver at a time, seven days set to Off, All day, or Hours
- **Extractable props:** `drivers`, `schedule`, `busyDriver`, `onSave`
- **Hardcoded:** Day labels, 11:00–23:00 default hours, Save and Discard labels

### DriverPanel
- **Source:** `apps/web/components/ops/DriverPanel.tsx`
- **Category:** basic
- **Description:** Six name buttons and that driver's grouped orders, with Accept, Picked up, and Delivered
- **Extractable props:** `selectedDriver`, `onSelect`, `schedule`, `changedAt`, `onEvent`
- **Hardcoded:** `DRIVER_NAMES`, delivery button labels and ready-status tooltips

### OrderGroups
- **Source:** `apps/web/components/ops/OrderGroups.tsx`
- **Category:** basic
- **Description:** Status groups, hidden delivered orders, and the guidance line on each card
- **Extractable props:** `orders`, `view` (`"company" | "driver"`), `emptyLabel`, `changedAt`, `actions`
- **Hardcoded:** Group titles, "Show delivered" / "Hide delivered"

### OrderCard
- **Source:** `apps/web/components/ops/OrderCard.tsx`
- **Category:** basic
- **Description:** Customer, address, driver, and notes visible. Items, total, and order id inside a disclosure.
- **Extractable props:** `order`, `guidance`, `changed`, `note`, `children`
- **Hardcoded:** "Updated", "Items and total", status badge

### EventLog
- **Source:** `apps/web/components/ops/EventLog.tsx`
- **Category:** basic
- **Description:** Closed disclosure of wakes and callbacks
- **Extractable props:** `events` (`EventLogEntry[]`)
- **Hardcoded:** Summary "Event log", Wake vs callback labels, Ok/Failed text

### OpsModeSwitch (inline in OpsScreen)
- **Source:** `apps/web/components/ops/OpsScreen.tsx`
- **Category:** basic
- **Description:** Driver and Company buttons with the count of orders that need a person in that job
- **Extractable props:** `mode`, driver need count, company need count
- **Hardcoded:** `styles.switch`, `switchButton`, `switchOn`, aria-pressed pattern