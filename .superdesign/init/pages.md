# Page dependency trees

Local imports only (`@/` → `apps/web/`). `node_modules` omitted.

## / (Customer home)

**Entry:** `apps/web/app/page.tsx`

**Dependencies:**

- `apps/web/components/customer/CustomerScreen.tsx`
  - `apps/web/lib/types.ts`
  - `apps/web/components/customer/CartPanel.tsx`
    - `apps/web/components/customer/model.ts`
      - `apps/web/lib/types.ts`
    - `apps/web/components/customer/customer.module.css`
  - `apps/web/components/customer/CheckoutForm.tsx`
    - `apps/web/components/customer/customer.module.css`
  - `apps/web/components/customer/MenuList.tsx`
    - `apps/web/lib/types.ts`
    - `apps/web/components/customer/model.ts`
    - `apps/web/components/customer/customer.module.css`
  - `apps/web/components/customer/OrderTimeline.tsx`
    - `apps/web/lib/types.ts`
    - `apps/web/components/customer/model.ts`
    - `apps/web/components/customer/customer.module.css`
  - `apps/web/components/customer/PastOrders.tsx`
    - `apps/web/lib/types.ts`
    - `apps/web/components/customer/model.ts`
    - `apps/web/components/customer/customer.module.css`
  - `apps/web/components/customer/model.ts`
  - `apps/web/components/customer/customer.module.css`

**Also at entry (no further local tree):** `next/link`

**Global styles (via layout):** `apps/web/app/globals.css` ← `apps/web/app/layout.tsx`

---

## /ops

**Entry:** `apps/web/app/ops/page.tsx`

**Dependencies:**

- `apps/web/components/ops/OpsScreen.tsx`
  - `apps/web/lib/types.ts`
  - `apps/web/lib/schedule.ts`
    - `apps/web/lib/types.ts`
  - `apps/web/components/ops/api.ts`
    - `apps/web/lib/schedule.ts`
    - `apps/web/lib/types.ts`
  - `apps/web/components/ops/CompanyPanel.tsx`
    - `apps/web/lib/types.ts`
    - `apps/web/lib/schedule.ts`
    - `apps/web/components/ops/OrderGroups.tsx`
      - `apps/web/components/ops/OrderCard.tsx`
        - `apps/web/lib/types.ts`
        - `apps/web/components/ops/format.ts`
          - `apps/web/lib/schedule.ts`
          - `apps/web/lib/types.ts`
        - `apps/web/components/ops/ops.module.css`
      - `apps/web/components/ops/format.ts`
      - `apps/web/components/ops/ops.module.css`
    - `apps/web/components/ops/WeekSchedule.tsx`
      - `apps/web/lib/schedule.ts`
      - `apps/web/lib/types.ts`
      - `apps/web/components/ops/format.ts`
      - `apps/web/components/ops/ops.module.css`
    - `apps/web/components/ops/format.ts`
    - `apps/web/components/ops/ops.module.css`
  - `apps/web/components/ops/DriverPanel.tsx`
    - `apps/web/lib/types.ts`
    - `apps/web/lib/schedule.ts`
    - `apps/web/components/ops/OrderGroups.tsx`
    - `apps/web/components/ops/format.ts`
    - `apps/web/components/ops/ops.module.css`
  - `apps/web/components/ops/EventLog.tsx`
    - `apps/web/lib/types.ts`
    - `apps/web/components/ops/format.ts`
    - `apps/web/components/ops/ops.module.css`
  - `apps/web/components/ops/format.ts`
  - `apps/web/components/ops/ops.module.css`

**Also in OpsScreen:** `next/link`

**Global styles (via layout):** `apps/web/app/globals.css`