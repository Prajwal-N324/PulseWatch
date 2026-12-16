import "dotenv/config";
import mongoose from "mongoose";
import { connectDB } from "./config/db.js";
import Monitor from "./models/Monitor.js";
import PingLog from "./models/PingLog.js";
import Incident from "./models/Incident.js";

const CHECK_INTERVAL_MS = 45 * 60 * 1000;
const CHECKS_PER_MONITOR = 24;

async function seed() {
  try {
    await connectDB();

    await Promise.all([
      Monitor.deleteMany({}),
      PingLog.deleteMany({}),
      Incident.deleteMany({}),
    ]);

    const now = Date.now();

    const monitors = await Monitor.insertMany([
      {
        name: "Core Auth & Token Gateway",
        url: "https://jsonplaceholder.typicode.com/posts/1",
        expectedStatus: 200,
        maxLatencyMs: 600,
        intervalSeconds: 60,
        status: "UP",
        lastLatencyMs: 142,
        lastStatusCode: 200,
        lastCheckedAt: new Date(now),
      },
      {
        name: "Billing & Webhook Relay",
        url: "https://httpbin.org/delay/1",
        expectedStatus: 200,
        maxLatencyMs: 700,
        intervalSeconds: 90,
        status: "DEGRADED",
        lastLatencyMs: 1180,
        lastStatusCode: 200,
        lastCheckedAt: new Date(now),
      },
      {
        name: "Legacy Inventory Sync Worker",
        url: "https://httpbin.org/status/500",
        expectedStatus: 200,
        maxLatencyMs: 800,
        intervalSeconds: 60,
        status: "DOWN",
        lastLatencyMs: 310,
        lastStatusCode: 500,
        lastCheckedAt: new Date(now),
      },
      {
        name: "Edge Catalog Read Replica",
        url: "https://jsonplaceholder.typicode.com/users",
        expectedStatus: 200,
        maxLatencyMs: 500,
        intervalSeconds: 60,
        status: "UP",
        lastLatencyMs: 98,
        lastStatusCode: 200,
        lastCheckedAt: new Date(now),
      },
    ]);

    const [authMonitor, billingMonitor, legacyMonitor, catalogMonitor] = monitors;

    const pingLogs = [];

    for (let i = 0; i < CHECKS_PER_MONITOR; i += 1) {
      const checkedAt = new Date(
        now - (CHECKS_PER_MONITOR - 1 - i) * CHECK_INTERVAL_MS
      );
      const isLast = i === CHECKS_PER_MONITOR - 1;

      // 1. Core Auth & Token Gateway: steady low latency
      pingLogs.push({
        monitorId: authMonitor._id,
        statusCode: 200,
        latencyMs: isLast ? 142 : 120 + (i % 5) * 14,
        isSuccess: true,
        isDegraded: false,
        errorMessage: null,
        checkedAt,
      });

      // 2. Billing & Webhook Relay: periodic latency spikes (> 700ms)
      const billingSpike = i >= 20 || i % 6 === 3;
      const billingLatency = isLast
        ? 1180
        : billingSpike
          ? 880 + (i % 4) * 90
          : 360 + (i % 5) * 45;
      pingLogs.push({
        monitorId: billingMonitor._id,
        statusCode: 200,
        latencyMs: billingLatency,
        isSuccess: true,
        isDegraded: billingLatency > billingMonitor.maxLatencyMs,
        errorMessage: null,
        checkedAt,
      });

      // 3. Legacy Inventory Sync Worker: HTTP 500 failures for the last 4 checks
      const legacyDown = i >= 20;
      pingLogs.push({
        monitorId: legacyMonitor._id,
        statusCode: legacyDown ? 500 : 200,
        latencyMs: isLast
          ? 310
          : legacyDown
            ? 275 + (i % 3) * 20
            : 230 + (i % 5) * 25,
        isSuccess: !legacyDown,
        isDegraded: false,
        errorMessage: legacyDown ? "Expected HTTP 200, received 500" : null,
        checkedAt,
      });

      // 4. Edge Catalog Read Replica: steady low latency
      pingLogs.push({
        monitorId: catalogMonitor._id,
        statusCode: 200,
        latencyMs: isLast ? 98 : 84 + (i % 4) * 11,
        isSuccess: true,
        isDegraded: false,
        errorMessage: null,
        checkedAt,
      });
    }

    await PingLog.insertMany(pingLogs);

    const incidents = await Incident.insertMany([
      {
        monitorId: legacyMonitor._id,
        monitorName: legacyMonitor.name,
        type: "DOWNTIME",
        status: "OPEN",
        reason: "Expected HTTP 200, received 500",
        startedAt: new Date(now - 3 * CHECK_INTERVAL_MS),
      },
      {
        monitorId: billingMonitor._id,
        monitorName: billingMonitor.name,
        type: "LATENCY_SPIKE",
        status: "OPEN",
        reason: "Latency 1180ms exceeded SLA threshold (700ms)",
        startedAt: new Date(now - 3 * CHECK_INTERVAL_MS),
      },
      {
        monitorId: authMonitor._id,
        monitorName: authMonitor.name,
        type: "LATENCY_SPIKE",
        status: "RESOLVED",
        reason: "Latency 890ms exceeded SLA threshold (600ms)",
        startedAt: new Date(now - 10 * 60 * 60 * 1000 - 1080000),
        resolvedAt: new Date(now - 10 * 60 * 60 * 1000),
        durationMs: 1080000,
      },
    ]);

    console.log(
      `[Seed] Seeded ${monitors.length} monitors, ${pingLogs.length} ping logs, and ${incidents.length} incidents.`
    );
  } finally {
    await mongoose.disconnect();
  }
}

await seed();
