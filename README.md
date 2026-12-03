# Fredi the Pizza Grok

A small pizza shop with two jobs. Customers place orders. An outside dispatcher named Fredi assigns drivers and confirms each delivery step. The shop stores the order and shows what happened. Fredi makes the decisions.

## Goal

Keep the shop and the dispatcher separate.

- The customer screen and the ops screen ask for work. They do not pick a driver and they do not advance an order on their own.
- Placing an order, retrying a stuck order, reassigning a driver, or marking accept / picked up / delivered sends a wake to Fredi.
- Fredi answers with one callback. That callback is the only thing that assigns a driver or moves the status forward.
- A failed wake leaves the order in `dispatch_failed`. A successful wake, by itself, changes nothing about the driver or the next status.

The six drivers are Dez, Devin, Payne, Rod, Jalen, and Lateef. A driver's id and name are that same string.

## What you run

The app is a Next.js shop in `apps/web`.

| Screen | Path | What it does |
| --- | --- | --- |
| Customer | `/` | Menu, cart, checkout (delivery ≤15 mi or pickup), sticky order tracker with cook/travel ETA, map, and order-number lookup |
| Ops | `/ops` | Driver availability, order actions, and the wake / callback log |

Orders, drivers, the menu, and the event log live in memory and are written to `apps/web/data/store.json`. That file is created on first use and is not committed.

## How a decision moves

1. Someone acts in the shop (place an order, or an ops action).
2. The shop POSTs a wake to `FREDI_WAKE_URL`. The body includes the order, the drivers, a `callback_url`, and a `callback_secret`.
3. Fredi chooses and POSTs that choice to `/api/fredi/callback` with `Authorization: Bearer <callback_secret>`.
4. The shop checks the secret and applies the decision, or rejects it and logs why.

Fredi's own instructions are in [docs/FREDI_PROMPT.md](docs/FREDI_PROMPT.md). Fredi is not code in this repo. Fredi is the automation that receives the wake.

Status moves in one direction, and only through a callback:

`received` → `assigned` → `accepted` → `picked_up` → `delivered`

`waiting` means Fredi found no available driver. `dispatch_failed` means the wake HTTP call failed. Retry is only for those two. Reassign is only for an order that already has a driver and is `assigned`, `accepted`, or `picked_up`. Turning a driver on or off does not wake Fredi.

## Run it

From `apps/web`:

```bash
npm install
cp .env.example .env
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Ops is [http://localhost:3000/ops](http://localhost:3000/ops).

Fill these in `.env`. Leave them empty in `.env.example`.

| Name | Role |
| --- | --- |
| `FREDI_WAKE_URL` | Where the shop POSTs a wake |
| `FREDI_WEBHOOK_SECRET` | Bearer token on that wake |
| `FREDI_PUBLIC_BASE_URL` | Public origin of this app, with no trailing path. Fredi calls `{origin}/api/fredi/callback` |
| `FREDI_CALLBACK_SECRET` | Bearer token Fredi must send on the callback |

`FREDI_PUBLIC_BASE_URL` has to be reachable from Fredi's automation. On a laptop that usually means a tunnel to port 3000.

## For the next person, and for their coding agent

[AGENTS.md](AGENTS.md) is the briefing coding agents load when they open this repo. Read it before changing the shop. The shared types in `apps/web/lib/types.ts` are the contract between the customer screen, the ops screen, and the server. Leave those exports as they are.
