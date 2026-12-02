# Shared UI Components

## Framework & styling

| Aspect | Value |
| --- | --- |
| Framework | React 19 |
| Meta-framework | Next.js 15 (App Router) |
| Component library | **None** — no shadcn, Radix, MUI, Ant Design, or Chakra |
| CSS | Global `globals.css` plus CSS Modules (`customer.module.css`, `ops.module.css`) |
| Tailwind | **No** |

## Shared UI primitives

This repository does **not** define a shared `components/ui/` (or equivalent) directory of reusable primitives such as Button, Input, Card, Dialog, or Table.

All interactive UI is implemented as **page-domain components** under:

- `apps/web/components/customer/` — customer ordering flow
- `apps/web/components/ops/` — operations dashboard

Those components use native HTML elements (`button`, `input`, `select`, `fieldset`, etc.) styled via CSS module class names. The same visual patterns (e.g. `.button`, `.card`) are duplicated across `customer.module.css` and `ops.module.css` rather than extracted into shared React components.

**No full source is included here** — per init scope, this file is only for shared primitives. See `extractable-components.md` for page-level pieces that could be extracted later, and `layouts.md` / `theme.md` for layout and styles.