# Layouts

## Overview

The app uses a single root layout with no shared navigation shell, sidebar, or footer component. Each page renders its own `<main>` (or page content) and optional cross-links.

## Root layout

**Path:** `apps/web/app/layout.tsx`

Renders the HTML document shell, loads global CSS, and wraps all routes with `{children}`. No header, nav, or footer.

```tsx
import type { ReactNode } from "react";
import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Fredi the Pizza Grok",
  description: "Order pizza and run the shop.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
```

## Page-level chrome (not shared components)

| Route | Chrome |
| --- | --- |
| `/` | `app/page.tsx` wraps content in `<main>` with `<h1>`, `CustomerScreen`, and a link to `/ops` |
| `/ops` | `OpsScreen` renders `<main className={styles.page}>` with title, cross-link to `/`, mode switch, and panels |

These are route-specific; full implementations live in `apps/web/app/page.tsx` and `apps/web/components/ops/OpsScreen.tsx` (see `pages.md` dependency trees).