# PulseWatch — Industrial API Health & SLA Telemetry Platform

**PulseWatch** is a full-stack API health monitoring, latency telemetry, and automated SLA incident reconciliation platform built with an industrial dark-room aesthetic:

- **Obsidian Canvas & Surfaces:** `#0A0A0C` deep obsidian canvas, `#111114` elevated cards, and `#222228` structural hairlines.
- **Signal Crimson Accents:** `#E11D2E` telemetry alerts, active incident glow indicators, and primary deployment controls.
- **Floating White Pill Navigation:** High-contrast centered navigation capsule with animated Framer Motion pill transitions and live open-incident count badges.
- **Interactive Spatial Telemetry Core Radar:** Concentric SVG and Framer Motion orbital radar visualizing live monitor health nodes (`UP` emerald, `DEGRADED` amber, `DOWN` Signal Crimson) with hover tooltips and click-to-inspect drilldown.
- **Tabular Precision Telemetry:** `Inter` UI typography paired with `JetBrains Mono` (`font-variant-numeric: tabular-nums`) for latency readouts, SLA percentages, and HTTP status codes.

---

## Live Deployment

- **Live Dashboard (Vercel):** [https://pulse-watch-pi.vercel.app/](https://pulse-watch-pi.vercel.app/)
- **Backend API (Render):** [https://pulsewatch-api-41t1.onrender.com](https://pulsewatch-api-41t1.onrender.com)
- **Health Endpoint:** [https://pulsewatch-api-41t1.onrender.com/api/health](https://pulsewatch-api-41t1.onrender.com/api/health)

---

## Architecture & Engineering Highlights

1. **Defensive `AbortController` Polling Engine (`server/src/services/pollerService.js`)**
   - Every outbound probe uses an explicit `AbortController` with a `5000ms` timeout (`REQUEST_TIMEOUT_MS`) cleared inside a `finally` block so hung or unreachable endpoints never leak timers or block Node's event loop.
   - A cycle-level `isCycleRunning` concurrency lock prevents overlapping background poll runs when interval ticks occur during slow network conditions.
   - Round-trip latency is measured with `performance.now()` (`Math.max(1, Math.round(...))`), and network errors / `AbortError` timeouts are captured into `PingLog.errorMessage`.

2. **MongoDB Atlas Storage & Indexing Optimization (`server/src/models/PingLog.js`)**
   - **7-Day TTL Index:** `{ checkedAt: 1 }` with `{ expireAfterSeconds: 604800 }` automatically prunes historical telemetry logs after 7 days to keep Atlas storage bounded.
   - **Compound Query Index:** `{ monitorId: 1, checkedAt: -1 }` accelerates both 24-hour fleet aggregations and per-monitor 48-check timeline queries.

3. **Server-Side `$percentile` Aggregation & 24-Cell Uptime Matrix (`server/src/services/analyticsService.js`)**
   - Uses MongoDB's native `$percentile` (`p: [0.95], method: "approximate"`) inside 24-hour `PingLog.aggregate` pipelines to compute fleet-wide and per-monitor P95 tail latency, mean latency, and SLA uptime percentages server-side.
   - Builds a chronological 24-slot `matrix` per monitor rendered as interactive Uptime Matrix heatmaps on the frontend.

4. **Automatic State-Machine Incident Reconciliation (`reconcileIncidents`)**
   - Evaluates each check into `UP`, `DEGRADED` (`isSuccess && latencyMs > maxLatencyMs`), or `DOWN`.
   - Automatically opens `DOWNTIME` or `LATENCY_SPIKE` incidents, escalates open `LATENCY_SPIKE` incidents to `DOWNTIME` (resolving the latency spike and opening a downtime incident), and auto-resolves open incidents with computed `durationMs` as soon as the endpoint recovers to `UP`.

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Backend** | Node.js (ES Modules), Express v5, MongoDB Atlas + Mongoose, Zod v4, `dotenv`, `cors`, `nodemon` |
| **Frontend** | React 19, Vite, Tailwind CSS v4 (`@tailwindcss/vite`), Framer Motion, Lucide Icons |

---

## Production Architecture & Deployment

- **Frontend (`client/`):** React + Vite SPA hosted on Vercel with [`client/vercel.json`](./client/vercel.json) SPA rewrites (`/(.*)` → `/index.html`) and `VITE_API_BASE_URL=https://pulsewatch-api-41t1.onrender.com/api`.
- **Backend (`server/`):** Node.js + Express API and 30s background poller hosted on Render (`Root Directory: server`, build command `npm install`, start command `npm start`), configured with multi-origin `CLIENT_URL` CORS allowlisting, `MONGODB_URI=<your-mongodb-atlas-srv-uri>`, `POLL_TICK_MS=30000`, and `NODE_ENV=production`.
- **Database:** MongoDB Atlas cluster storing `Monitor`, `PingLog`, and `Incident` collections, using `$percentile` aggregations for P95 tail latency.
- **Keep-Alive Note:** Render free-tier instances spin down after ~15 minutes of inactivity; cold starts can be avoided by monitoring `/api/health` or pinging it on a schedule with an external cron service.

---

## Local Setup & Running Instructions

### 1. Clone the Repository

```bash
git clone https://github.com/Prajwal-N324/PulseWatch.git
cd PulseWatch
```

### 2. Configure Environment Files

Create `server/.env` from `server/.env.example` and set `MONGODB_URI` to your MongoDB Atlas connection string:

```bash
cp server/.env.example server/.env
```

`server/.env` variables:

```env
PORT=5000
MONGODB_URI=<your-mongodb-atlas-srv-uri>
CLIENT_URL=http://localhost:5173
POLL_TICK_MS=30000
```

Create `client/.env` from `client/.env.example`:

```bash
cp client/.env.example client/.env
```

`client/.env` variables:

```env
VITE_API_BASE_URL=/api
```

### 3. Install Dependencies & Seed MongoDB Atlas

```bash
# Backend
cd server
npm install
npm run seed

# Frontend
cd ../client
npm install
```

### 4. Start Backend & Frontend Dev Servers

In terminal 1 (API server on port `5000`):

```bash
cd server
npm run dev
```

In terminal 2 (Vite dev server on port `5173` with `/api` proxy to `http://localhost:5000`):

```bash
cd client
npm run dev
```

Open `http://localhost:5173` in your browser.

---

## REST API Reference

Base URL: `http://localhost:5000/api` (or `/api` via Vite proxy on port `5173`).

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Service health check returning `{ success, service, timestamp }` |
| `GET` | `/api/monitors/overview` | Fleet 24h KPIs (`$percentile` P95, mean, SLA %) + monitors with 24-check `matrix` |
| `POST` | `/api/monitors` | Validates payload with Zod, creates monitor, and runs immediate baseline ping |
| `GET` | `/api/monitors/:id` | Deep analytics for one monitor (24h min/avg/max/p95, 48-check history, 20 incidents) |
| `POST` | `/api/monitors/:id/ping` | Triggers an immediate on-demand health check and incident reconciliation |
| `PATCH` | `/api/monitors/:id/toggle` | Toggles `isActive` (pause/resume background polling) |
| `DELETE` | `/api/monitors/:id` | Deletes monitor and purges associated `PingLog` and `Incident` documents |
| `GET` | `/api/incidents` | Lists up to 50 recent incidents (optional `?status=OPEN\|RESOLVED` filter) |
| `PATCH` | `/api/incidents/:id/resolve` | Manually resolves an `OPEN` incident and records `resolvedAt` + `durationMs` |

---

## CodeZero (`frigga.code0`) AI Workflow & Graph Verification

PulseWatch was engineered iteratively across two structured phases using **CodeZero (`frigga.code0`)** repository indexing, dependency graph tracing, and phased verification prompts:

- **Phase 1 — Backend & Telemetry Engine:** Scaffolded the ES-module Express server, Mongoose schemas (`Monitor`, `PingLog` with compound & 7-day TTL indexes, `Incident`), defensive `AbortController` poller (`pollerService.js`), MongoDB `$percentile` aggregation pipeline (`analyticsService.js`), Zod validation middleware, and database seeder (`seed.js`), followed by syntax checks (`node --check`) and live MongoDB Atlas endpoint verification.
- **Phase 2 — Obsidian UI & Full-Stack Integration:** Scaffolded React 19 + Vite + Tailwind CSS v4 with `/api` proxying, built modular telemetry components (`Navbar`, `FleetKpiStrip`, `TelemetryCore`, `MonitorCard` 24-cell heatmap, `CreateMonitorModal`, `MonitorInspectorDrawer` SVG latency chart, `IncidentFeed`, and `App.jsx`), traced API payload shapes end-to-end across the client/server boundary, and verified zero lint warnings (`oxlint`), clean production builds (`vite build`), and live full-stack HTTP requests through Vite to Express and MongoDB Atlas.
