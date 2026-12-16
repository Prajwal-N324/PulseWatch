# PulseWatch — Full-Stack API Health, Encrypted Credential Vault & SLA Telemetry Platform (MERN Stack)

**PulseWatch** solves a practical DevOps and full-stack observability gap: developers deploying modern applications across cloud providers need unified uptime and latency monitoring not only for public HTTP endpoints, but also for **authenticated third-party/AI API keys**, **database TCP socket reachability**, and **GitHub repository deployments**—all without storing plaintext credentials in MongoDB or exposing secrets in logs or UI responses.

Built on the **MERN stack** with an industrial dark-room telemetry interface (`#0A0A0C` Obsidian canvas, `#111114` elevated surfaces, `#222228` hairline borders, `#E11D2E` Signal Crimson alerts, floating white pill navigation, and `JetBrains Mono` tabular readouts), PulseWatch combines an AES-256-GCM credential vault with automated SLA tracking and incident reconciliation.

---

## Live Links & Repository

- **Live Frontend (Vercel):** [https://pulse-watch-pi.vercel.app](https://pulse-watch-pi.vercel.app)
- **Live Backend API (Render):** [https://pulsewatch-api-41t1.onrender.com](https://pulsewatch-api-41t1.onrender.com)
- **Health Endpoint:** [https://pulsewatch-api-41t1.onrender.com/api/health](https://pulsewatch-api-41t1.onrender.com/api/health)
- **GitHub Repository:** [https://github.com/Prajwal-N324/PulseWatch](https://github.com/Prajwal-N324/PulseWatch)

---

## Core Features & User Workflows

1. **Smart Target Inspector (`POST /api/endpoints/inspect` & `POST /api/endpoints/batch`)**
   - **Live HTTP/HTTPS URLs:** Automatically probes `/api/health`, `/health`, `/actuator/health`, or the exact path provided.
   - **GitHub Repository URLs (`https://github.com/{owner}/{repo}`):** Resolves live deployments via GitHub's REST API (`homepage`, `deployments` / `statuses_url`, and `README.md`), supporting `GITHUB_TOKEN` authentication and falling back to `raw.githubusercontent.com` (`main` / `master`) when shared cloud IPs hit HTTP `403`/`429` rate limits.
   - **Standalone API Keys & `.env` Batch Imports:** Paste a single API key or an entire multi-line `.env` block to auto-detect and batch-provision monitors for Gemini (`AIza...`, `AQ....`, `GEMINI_API_KEY`, `AI_API_KEY`, `GOOGLE_API_KEY`), Groq (`gsk_...`, `GROQ_API_KEY`), OpenAI (`sk-...`, `OPENAI_API_KEY`), GitHub (`ghp_...`, `github_pat_...`, `GITHUB_TOKEN`), custom protected endpoints (`Bearer`, custom header, or query parameter), and database URIs (`DATABASE_URL`, `SPRING_DATASOURCE_URL`, `MONGODB_URI`, `REDIS_URL`).

2. **AES-256-GCM Credential Vault (`server/src/utils/cryptoVault.js`)**
   - Encrypts API keys and database connection strings at rest using `node:crypto` (`aes-256-gcm`) with a 32-byte `ENCRYPTION_KEY` (64-character hex or 32-byte base64), a fresh 12-byte random IV per encryption, and a 16-byte GCM authentication tag (`iv:authTag:ciphertext`).
   - Strips plaintext `credential` fields before MongoDB persistence, marks `encryptedCredential` as `select: false` with `toJSON`/`toObject` deletion transforms so encrypted blobs never appear in API responses, generates safe `maskedCredential` previews (`AIza••••••HcvSUg`, `postgres://••••@ep-summer...`), and redacts `Authorization`, `x-api-key`, `x-goog-api-key`, `?key=`, and URI credentials from error logs.

3. **Multi-Protocol Health Probing (`server/src/services/networkProbeService.js`)**
   - **HTTP & API Key Checks (`http` / `api_key`):** Uses `AbortController` (`5000ms` timeout) and `performance.now()` latency timing while decrypting credentials strictly in memory for request injection (e.g. `x-goog-api-key` for Gemini, `Authorization: Bearer` for Groq/OpenAI/GitHub) and clearing them immediately afterward.
   - **Database Reachability Checks (`db_tcp`):** Performs non-intrusive DNS/SRV resolution and `node:net` TCP socket connection checks (`3000ms` timeout) to verify `host:port` availability without executing authenticated queries.

4. **SLA Telemetry, Uptime Matrix & Incident Reconciliation**
   - Background polling scheduler (`server/src/services/pollerService.js`) with an `isCycleRunning` concurrency guard, plus on-demand **Ping Now** triggers and Pause/Resume toggles.
   - 24-check visual Uptime Matrix heatmaps (`UP`, `DEGRADED`, `DOWN`), 24-hour fleet and per-monitor SLA availability %, server-side P95 tail latency (`$percentile` aggregation in `server/src/services/analyticsService.js`), 7-day MongoDB TTL auto-pruning on `PingLog` (`expireAfterSeconds: 604800`), and automated `DOWNTIME` / `LATENCY_SPIKE` incident lifecycle management.

---

## Technologies Used (MERN Stack)

| Stack Layer | Technologies |
| --- | --- |
| **MongoDB** | MongoDB Atlas, Mongoose v9 ODM, compound `{ monitorId: 1, checkedAt: -1 }` & 7-day TTL indexes, `$percentile` aggregation pipelines |
| **Express.js** | Express v5 REST API, Zod v4 request validation, multi-origin `cors` allowlisting, centralized error handling & secret redaction |
| **React.js** | React 19, Vite, Tailwind CSS v4 (`@tailwindcss/vite`), Framer Motion (orbital telemetry core, animated pill nav, inspector drawer), Lucide Icons |
| **Node.js** | Node.js 20+ (ES Modules), built-in `node:crypto` (AES-256-GCM), `node:net` (TCP probes), `node:dns`, native `node --test` runner, `oxlint` |

---

## Application Architecture

### System Overview

```text
+-------------------------------------------------------------------------+
|                        React 19 + Vite UI (Vercel)                      |
|  Navbar · FleetKpiStrip · TelemetryCore · MonitorCard · SmartModal      |
|  MonitorInspectorDrawer (SVG Latency Chart) · IncidentFeed              |
+------------------------------------+------------------------------------+
                                     | HTTPS / JSON (VITE_API_BASE_URL)
                                     v
+-------------------------------------------------------------------------+
|                Express v5 API & Background Poller (Render)              |
|  Zod v4 Validation · /api/monitors & /api/endpoints · /api/incidents    |
|  targetInspectorService  <-->  cryptoVault (AES-256-GCM In-Memory Key)  |
|  pollerService (30s tick) -->  networkProbeService (HTTP / TCP Probes)  |
+-------------------+--------------------------------+--------------------+
                    |                                |
        Encrypted Vault & Telemetry         Outreach Health Probes
                    v                                v
+------------------------------------+   +--------------------------------+
|           MongoDB Atlas            |   |       External Targets         |
|  - Monitor (encryptedCredential    |   | - Public HTTP / Health URLs    |
|    select: false + masked preview) |   | - Gemini / Groq / OpenAI / GH  |
|  - PingLog (7-day TTL + P95 agg)   |   | - GitHub REST + raw README     |
|  - Incident (OPEN / RESOLVED SLA)  |   | - Postgres / Mongo / Redis TCP |
+------------------------------------+   +--------------------------------+
```

### Repository Structure

```text
PulseWatch/
├── README.md
├── .gitignore
├── docs/
│   └── screenshots/
│       └── .gitkeep
├── client/
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js
│   ├── vercel.json
│   ├── .env.example
│   └── src/
│       ├── App.jsx
│       ├── index.css
│       ├── main.jsx
│       ├── api/
│       │   └── pulseApi.js
│       └── components/
│           ├── CreateMonitorModal.jsx
│           ├── FleetKpiStrip.jsx
│           ├── IncidentFeed.jsx
│           ├── MonitorCard.jsx
│           ├── MonitorInspectorDrawer.jsx
│           ├── Navbar.jsx
│           └── TelemetryCore.jsx
└── server/
    ├── package.json
    ├── .env.example
    ├── tests/
    │   └── cryptoVault.test.js
    └── src/
        ├── app.js
        ├── server.js
        ├── seed.js
        ├── config/
        │   └── db.js
        ├── controllers/
        │   ├── incidentController.js
        │   └── monitorController.js
        ├── middleware/
        │   ├── errorHandler.js
        │   └── validate.js
        ├── models/
        │   ├── Incident.js
        │   ├── Monitor.js
        │   └── PingLog.js
        ├── routes/
        │   ├── incidentRoutes.js
        │   └── monitorRoutes.js
        ├── services/
        │   ├── analyticsService.js
        │   ├── networkProbeService.js
        │   ├── pollerService.js
        │   └── targetInspectorService.js
        └── utils/
            └── cryptoVault.js
```

### REST API Reference

Monitor routes are mounted under both `/api/monitors` and `/api/endpoints`.

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Service health check returning `{ success, service, timestamp }` |
| `GET` | `/api/monitors/overview` | Fleet 24h KPIs (`$percentile` P95, mean, SLA %) and per-monitor 24-cell matrices |
| `POST` | `/api/endpoints/inspect` | Auto-detects & probes URLs, GitHub repos, API keys, or `.env` blocks (no DB write) |
| `POST` | `/api/endpoints` | Validates payload, encrypts `credential` via AES-256-GCM, saves monitor, and runs baseline ping |
| `POST` | `/api/endpoints/batch` | Batch-encrypts and deploys multiple monitors parsed from a `.env` block |
| `GET` | `/api/monitors/:id` | Deep analytics for one monitor (24h min/avg/max/p95, 48-check history, 20 incidents) |
| `POST` | `/api/monitors/:id/ping` | Triggers an immediate on-demand HTTP or TCP probe (decrypts secret in memory only) |
| `PATCH` | `/api/monitors/:id/toggle` | Pauses or resumes background polling (`isActive`) |
| `DELETE` | `/api/monitors/:id` | Deletes monitor and purges related `PingLog` and `Incident` documents |
| `GET` | `/api/incidents` | Lists up to 50 recent incidents (optional `?status=OPEN\|RESOLVED`) |
| `PATCH` | `/api/incidents/:id/resolve` | Manually resolves an `OPEN` incident and records `resolvedAt` + `durationMs` |

---

## Setup, Installation & Run Instructions

### Prerequisites

- **Node.js** `20+` and `npm`
- **MongoDB Atlas** cluster URI (or local MongoDB 7.0+ for `$percentile` support)

### 1. Clone & Install Dependencies

```bash
git clone https://github.com/Prajwal-N324/PulseWatch.git
cd PulseWatch

# Backend dependencies
cd server
npm install

# Frontend dependencies
cd ../client
npm install
```

### 2. Generate `ENCRYPTION_KEY` & Configure Environment Files

Generate a 64-character hex AES-256-GCM encryption key:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Create `server/.env` from `server/.env.example`:

```bash
cp server/.env.example server/.env
```

```env
PORT=5000
MONGODB_URI=<your-mongodb-atlas-srv-uri>
CLIENT_URL=http://localhost:5173
POLL_TICK_MS=30000
ENCRYPTION_KEY=<64-char-hex-key-from-above>
GITHUB_TOKEN=<optional-github-pat-for-5000-req-hr-and-private-repos>
```

Create `client/.env` from `client/.env.example`:

```bash
cp client/.env.example client/.env
```

```env
VITE_API_BASE_URL=/api
```

### 3. Seed Sample Data (Optional) & Start Development Servers

```bash
# Optional: seed 4 demo monitors, 96 ping logs, and 3 incidents
cd server
npm run seed

# Terminal 1: Start Express API + background poller on port 5000
npm run dev
```

```bash
# Terminal 2: Start React + Vite dev server on port 5173 (proxies /api -> localhost:5000)
cd client
npm run dev
```

Open [http://localhost:5173](http://localhost:5173) in your browser.

### 4. Run Tests, Linting & Production Build

```bash
# Backend unit tests (node --test)
cd server
npm test

# Frontend linter & Vite production bundle
cd ../client
npm run lint
npm run build
```

---

## Testing, Debugging & Known Limitations

### Automated Verification Summary

- **Backend Unit Tests (`server/tests/cryptoVault.test.js` via `npm test`):** 10 passing tests verifying:
  - AES-256-GCM round-trip encryption/decryption with both 64-character hex and 32-byte base64 keys plus unique 12-byte random IVs.
  - GCM authentication tag rejection when ciphertext, IV, or auth tag is tampered with.
  - Startup `validateEncryptionKey()` rejection when `ENCRYPTION_KEY` is missing or malformed.
  - `maskSecret()` and `redactSensitiveText()` sanitization for API keys, DB URIs, `Authorization`, `x-api-key`, `x-goog-api-key`, and `?key=` query strings.
  - Mongoose `Monitor` schema isolation (`select: false` on `encryptedCredential`, `toJSON` stripping, zero plaintext credentials in serialized documents, and `db_tcp` `tcp://host:port` URL sanitization).
  - Multi-line `.env` parsing and auto-classification (`AI_API_KEY`, `GROQ_API_KEY`, `OPENAI_API_KEY`, `GITHUB_TOKEN`, `DATABASE_URL`).
  - Live `probeTcpSocket()` reachability against an active TCP listener and closed-port error handling.
  - Mocked `inspectGithubRepo()` tests verifying `GITHUB_TOKEN` header injection and `raw.githubusercontent.com` (`main`/`master`) fallback on GitHub HTTP `403`/`429`.
- **Frontend Verification (`client/`):** `oxlint` reports `0` warnings and `0` errors across all 11 source files, and `npm run build` compiles the Vite + Tailwind CSS v4 bundle cleanly.

### Known Limitations

1. **Render Free-Tier Cold Starts:** Free-tier Render backend instances spin down after ~15 minutes of inactivity, introducing a ~50–60 second wake-up delay on the first request that can cause initial baseline probes to appear elevated until the service warms up.
2. **Unauthenticated GitHub Rate Limits:** Without `GITHUB_TOKEN` configured in `server/.env`, `api.github.com` requests share Render's outbound IP pool (60 req/hr) and can return HTTP `403`, falling back to `raw.githubusercontent.com` `README.md` scanning (which requires deployment links to be present in the README).
3. **TCP-Level Database Checks:** `db_tcp` monitors verify DNS/SRV resolution and TCP port reachability (`node:net` socket connect) rather than executing authenticated SQL or MongoDB queries.
4. **Single-Workspace Access Model:** The current release is a single-workspace observability dashboard without multi-tenant user accounts or role-based access control (RBAC).

---

## Screenshots & Demo Walkthrough

Drop screenshots into `docs/screenshots/` using the filenames below to render them directly in this README:

- **Fleet Overview & Spatial Telemetry Core**
  ![PulseWatch Dashboard Overview](docs/screenshots/dashboard-overview.png)
  *Obsidian dashboard showing the floating white pill navbar, 24h KPI strip, interactive orbital Telemetry Core, and 24-cell Uptime Matrix cards.*

- **Smart Target Inspector & `.env` Batch Provisioning**
  ![Smart Target Inspector Modal](docs/screenshots/smart-inspector.png)
  *Multi-mode provisioning modal resolving live HTTP URLs, GitHub repositories, standalone API keys, and `.env` blocks before encrypted deployment.*

- **Encrypted Credential Badges & Deep-Dive Inspector**
  ![Encrypted Credential Badges](docs/screenshots/encrypted-badges.png)
  *Monitor cards displaying `HTTP`, `API KEY`, and `DB TCP` badges alongside masked credential previews (`AIza••••••HcvSUg`) and the SVG latency drawer.*

---

## AI Development Experience — Code0 VS Code Extension

PulseWatch was developed with the **Code0 VS Code Extension** ([Visual Studio Marketplace (`frigga.code0`)](https://marketplace.visualstudio.com/items?itemName=frigga.code0)).

### Overall Experience

Code0 significantly accelerated cross-stack iteration between the Node/Express/Mongoose backend and the React 19/Tailwind v4 frontend—helping map routes, generate Zod validation boilerplate, and refactor UI components rapidly. At the same time, AI-generated code required disciplined human verification around cryptographic boundaries (ensuring `encryptedCredential` never leaked in `toJSON()` or `.select()` queries), Windows Node DNS SRV fallback behavior, strict `AbortController` / socket cleanup, and production rate-limit edge cases on Render.

### Specific Development Activities

#### 1. Implementing AES-256-GCM Secret Encryption & Mongoose Vault Isolation
- **Files:** `server/src/utils/cryptoVault.js`, `server/src/models/Monitor.js`
- **How Code0 Helped:** Generated the initial `node:crypto` AES-256-GCM encrypt/decrypt scaffolding, `maskSecret()` formatting patterns, and Mongoose schema field additions.
- **What Was Independently Verified:** Audited key-length validation (64-char hex vs. 32-byte base64), verified fresh 12-byte random IV generation per call, added `toJSON` / `toObject` transforms in `Monitor.js` after spotting that `Monitor.create()` returns in-memory fields even with `select: false`, and wrote GCM tamper-tag rejection tests.
- **Final Outcome:** Zero plaintext credentials are saved to MongoDB or returned in API payloads, and any tampering with IV, ciphertext, or auth tag fails authentication cleanly.

#### 2. Building the Multi-Target Smart Inspector & `.env` Batch Parser
- **Files:** `server/src/services/targetInspectorService.js`, `server/src/middleware/validate.js`
- **How Code0 Helped:** Drafted the multi-line `.env` parser regexes, provider detection rules (Gemini, Groq, OpenAI, GitHub, and DB URIs), and matching Zod v4 validation schemas (`inspectTargetSchema`, `batchCreateMonitorSchema`).
- **What Was Independently Verified:** Tested edge cases where single-line `https://example.com?foo=bar` URLs could be misread as `KEY=VALUE` `.env` lines, verified Gemini `AQ.` and `AIza` keys use the `x-goog-api-key` header instead of URL query strings, and confirmed invalid custom URLs fail Zod validation with structured field errors.
- **Final Outcome:** Operators can paste a single URL, GitHub repo, API key, or entire `.env` file and deploy validated monitors in one batch flow.

#### 3. Debugging Shared-IP GitHub HTTP 403 Rate Limits & Adding `raw.githubusercontent.com` Fallback
- **Files:** `server/src/services/targetInspectorService.js`
- **How Code0 Helped:** Helped trace the `inspectGithubRepo` control flow and refactor markdown URL extraction into shared helpers (`extractHostedUrlsFromMarkdown`, `fetchRawReadmeUrls`).
- **What Was Independently Verified:** Identified that `repoMeta.name` would throw when `repoRes` returned HTTP `403` on Render's shared outbound IPs, verified `GITHUB_TOKEN` bearer injection on all `api.github.com` calls, and tested fallback sequencing from `main/README.md` to `master/README.md` on `404` using mocked `fetch` unit tests.
- **Final Outcome:** GitHub repository inspection works reliably both with `GITHUB_TOKEN` (5,000 req/hr) and under unauthenticated shared-IP rate limits via raw README fallback.

#### 4. Adding Non-Intrusive TCP Socket Reachability Probing & Unit Test Suite
- **Files:** `server/src/services/networkProbeService.js`, `server/tests/cryptoVault.test.js`
- **How Code0 Helped:** Scaffolded `parseDbTarget()`, `probeTcpSocket()`, and the initial `node:test` test cases for encrypted monitors and TCP probing.
- **What Was Independently Verified:** Verified `jdbc:` prefix handling, `mongodb+srv` SRV lookup fallback when Node's resolver defaults to `127.0.0.1` on Windows, strict `3000ms` socket timeout destruction so no open sockets leak, credential redaction in socket error messages, and live TCP server test execution.
- **Final Outcome:** PostgreSQL, MongoDB, MySQL, and Redis URIs are safely encrypted and probed at the TCP socket layer with 10/10 backend tests passing.

#### 5. Designing the Multi-Mode React Provisioning Modal & Masked Credential Cards
- **Files:** `client/src/components/CreateMonitorModal.jsx`, `client/src/components/MonitorCard.jsx`
- **How Code0 Helped:** Built the Smart Target Inspector mode selector (`Live Endpoint URL`, `GitHub Repo Link`, `API Key / .env Variables`), resolved target preview list, and `HTTP` / `API KEY` / `DB TCP` card badges.
- **What Was Independently Verified:** Audited React state lifecycles to ensure `rawInput` and `credential` fields are cleared immediately upon submission or modal close, resolved `oxlint` React Compiler hook-ordering warnings (`resetAll` declaration order), and verified the production build with `npm run build`.
- **Final Outcome:** Clean React 19 UI with zero `oxlint` warnings/errors, clear check-type badges, masked previews, and safe in-browser credential handling.
