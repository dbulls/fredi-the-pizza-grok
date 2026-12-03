# Fredi the Pizza Grok

Read this before changing the shop. The human overview is `README.md`. Fredi's own prompt is `docs/FREDI_PROMPT.md`.

## Goal

This repo is the pizza shop. Fredi is an outside dispatcher that runs only when an HTTP wake arrives. The shop records orders and asks Fredi what to do. Fredi decides, then POSTs that decision to `callback_url`. The shop applies the callback. The shop does not assign a driver by itself. Ops Accept / Picked up / Delivered advance those delivery statuses immediately and still wake Fredi to sync; late matching callbacks are treated as success.

A successful wake does not change status and does not pick a driver. Only an accepted callback does.

## Hard rules

- Do not invent drivers, order ids, or statuses. Drivers are only Dez, Devin, Payne, Rod, Jalen, and Lateef. `driverId` is that name. Id and name are the same string.
- Choose a driver only when `available` is true. Prefer the lowest `activeOrderCount`. On `order.reassign`, do not choose the order's current `driverId`.
- Do not skip a status. Delivery moves `assigned` → `accepted` → `picked_up` → `delivered`.
- Do not say a driver is assigned until the callback POST has been accepted.
- `apps/web/lib/types.ts` is the shared contract. Other files import it. Leave those exports as they are.
- `apps/web/lib/fredi.ts` is the only module that POSTs to `FREDI_WAKE_URL`.
- Never log `FREDI_WEBHOOK_SECRET` or `FREDI_CALLBACK_SECRET`. Wake and callback log rows are the console output. Secrets stay out of them.
- Do not commit `.env` or `data/store.json`.

## Status

| Status | How it is reached |
| --- | --- |
| `received` | Order is stored, before any accepted callback |
| `assigned` | Callback `action: "assign"` |
| `waiting` | Callback `action: "wait"` |
| `accepted` | Callback `action: "status"` after an accept wake |
| `picked_up` | Callback `action: "status"` after a picked-up wake |
| `delivered` | Callback `action: "status"` after a delivered wake |
| `dispatch_failed` | The wake HTTP call failed and the order was still in the status it had when the wake was sent |

`activeOrderCount` is not stored. It is counted at read time from orders in `assigned`, `accepted`, or `picked_up`.

## What wakes Fredi

| Shop action | Wake `event` | Callback that may follow |
| --- | --- | --- |
| `POST /api/orders` | `order.placed` | `assign` or `wait` |
| Ops reassign | `order.reassign` | `assign` or `wait` |
| Ops accept, picked up, or delivered | `delivery.updated` plus `requestedStatus` | `status` with that same status |
| Retry on `waiting` or `dispatch_failed` | `order.placed` if there is no driver, otherwise `order.reassign` | `assign` or `wait` |

`POST /api/drivers` only flips `available`. It does not wake Fredi.

Ops may request accept only from `assigned`, picked up only from `accepted`, and delivered only from `picked_up`. Reassign requires a current driver and a status of `assigned`, `accepted`, or `picked_up`.

A `status` callback is applied only when its status equals the last `delivery.updated` request for that order and the order is still the step immediately before that status.

## Wake and callback shape

Wake JSON fields: `event`, `order`, `availableDrivers`, `callback_url`, `callback_secret`. `requestedStatus` is present only on `delivery.updated`, and is one of `accepted`, `picked_up`, `delivered`.

The shop sends the wake with `Authorization: Bearer <FREDI_WEBHOOK_SECRET>`.

Fredi POSTs to `callback_url` with `Content-Type: application/json` and `Authorization: Bearer <callback_secret>`.

```json
{"action":"assign","orderId":"<order.id>","driverId":"<name>","reason":"<one sentence>"}
```

```json
{"action":"wait","orderId":"<order.id>","reason":"No driver is available."}
```

```json
{"action":"status","orderId":"<order.id>","status":"<requestedStatus>","reason":"<one sentence>"}
```

## Where the code lives

All application code is in `apps/web` (Next.js, port 3000).

- `app/page.tsx` — customer shop at `/`
- `app/ops/page.tsx` — ops at `/ops`
- `app/api/orders/route.ts` — place an order and read the snapshot
- `app/api/orders/[id]/route.ts` — customer order poll (UUID + `X-Order-Token`)
- `app/api/orders/track/route.ts` — public lookup by short `orderNumber` (`?number=F7K2M9`)
- `app/api/orders/[id]/events/route.ts` — ops actions that wake Fredi
- `app/api/orders/[id]/retry/route.ts` — retry a waiting or failed dispatch
- `app/api/drivers/route.ts` — driver availability
- `app/api/fredi/callback/route.ts` — Fredi's decision
- `lib/store.ts` — memory plus `data/store.json`
- `lib/fredi.ts` — outbound wake and callback auth
- `lib/types.ts` — shared types
- `lib/geo.ts` — store address, Nominatim geocode, Photon autocomplete, 15-mile delivery check
- `app/api/geo/suggest/route.ts` — debounced address suggestions for checkout
- `lib/tracking.ts` — queue-aware cook ETA and simulated driver GPS
- `components/customer/` — customer UI
- `components/ops/` — ops UI

Customer orders also store `orderNumber`, `fulfillment` (`delivery` | `pickup`), optional customer lat/lng, and `pickedUpAt`. Delivery is limited to 15 miles from `1225 Geddes Ave, Ann Arbor, MI 48109`. Pickup skips the delivery address and map. Cook ETA starts near 7 minutes and grows with other kitchen (non-picked-up / non-delivered) orders. After `picked_up`, travel ETA follows the simulated driver path toward the customer.

Env names: `FREDI_WAKE_URL`, `FREDI_WEBHOOK_SECRET`, `FREDI_PUBLIC_BASE_URL`, `FREDI_CALLBACK_SECRET`. Copy `apps/web/.env.example` to `apps/web/.env`. `FREDI_PUBLIC_BASE_URL` is the public origin with no path; the callback URL is `{origin}/api/fredi/callback`.
