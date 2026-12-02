# Routes

## Router

Next.js 15 **App Router** under `apps/web/app/`. No `middleware.ts` or custom router config (`next.config.ts` only sets `reactStrictMode: true`).

## Pages

| URL | File | Layout | Summary |
| --- | --- | --- | --- |
| `/` | `apps/web/app/page.tsx` | Root layout | Customer pizza shop: title, `CustomerScreen` (menu, cart, checkout, order timeline, past orders), link to ops |
| `/ops` | `apps/web/app/ops/page.tsx` | Root layout | Operations: `OpsScreen` — company vs driver mode, driver availability, order actions, event log |

## API routes (non-UI)

| Path | File |
| --- | --- |
| `POST/GET /api/orders` | `apps/web/app/api/orders/route.ts` |
| `POST /api/orders/[id]/events` | `apps/web/app/api/orders/[id]/events/route.ts` |
| `POST /api/orders/[id]/retry` | `apps/web/app/api/orders/[id]/retry/route.ts` |
| `POST/GET /api/drivers` | `apps/web/app/api/drivers/route.ts` |
| `POST /api/fredi/callback` | `apps/web/app/api/fredi/callback/route.ts` |

## `next.config.ts`

```ts
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
};

export default nextConfig;
```