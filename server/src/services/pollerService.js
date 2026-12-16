import { performance } from "node:perf_hooks";
import Monitor from "../models/Monitor.js";
import PingLog from "../models/PingLog.js";
import Incident from "../models/Incident.js";

const REQUEST_TIMEOUT_MS = 5000;
let isCycleRunning = false;

/**
 * Reconciles open incidents for a monitor based on the latest ping status.
 * @param {import("mongoose").Document} monitor
 * @param {"UP" | "DEGRADED" | "DOWN"} nextStatus
 * @param {number} latencyMs
 * @param {string | null} errorMessage
 * @param {Date} now
 */
async function reconcileIncidents(monitor, nextStatus, latencyMs, errorMessage, now) {
  const openIncident = await Incident.findOne({
    monitorId: monitor._id,
    status: "OPEN",
  }).sort({ startedAt: -1 });

  if (nextStatus === "DOWN") {
    if (openIncident && openIncident.type === "LATENCY_SPIKE") {
      openIncident.status = "RESOLVED";
      openIncident.resolvedAt = now;
      openIncident.durationMs = Math.max(1000, now - openIncident.startedAt);
      await openIncident.save();

      await Incident.create({
        monitorId: monitor._id,
        monitorName: monitor.name,
        type: "DOWNTIME",
        status: "OPEN",
        reason: errorMessage || "Endpoint unreachable",
        startedAt: now,
      });
    } else if (!openIncident) {
      await Incident.create({
        monitorId: monitor._id,
        monitorName: monitor.name,
        type: "DOWNTIME",
        status: "OPEN",
        reason: errorMessage || "Endpoint unreachable",
        startedAt: now,
      });
    }
    return;
  }

  if (nextStatus === "DEGRADED") {
    if (!openIncident) {
      await Incident.create({
        monitorId: monitor._id,
        monitorName: monitor.name,
        type: "LATENCY_SPIKE",
        status: "OPEN",
        reason: `Latency ${latencyMs}ms exceeded max threshold of ${monitor.maxLatencyMs}ms`,
        startedAt: now,
      });
    }
    return;
  }

  if (nextStatus === "UP" && openIncident) {
    openIncident.status = "RESOLVED";
    openIncident.resolvedAt = now;
    openIncident.durationMs = Math.max(1000, now - openIncident.startedAt);
    await openIncident.save();
  }
}

/**
 * Executes a single HTTP health check against a monitor, logs the ping,
 * reconciles incidents, and updates the monitor's latest status.
 * @param {import("mongoose").Document} monitor
 * @returns {Promise<{ monitor: import("mongoose").Document, pingLog: import("mongoose").Document }>}
 */
export async function executePing(monitor) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const startTime = performance.now();

  let statusCode = null;
  let isSuccess = false;
  let isDegraded = false;
  let errorMessage = null;
  let latencyMs = 1;

  try {
    const response = await fetch(monitor.url, {
      method: monitor.method || "GET",
      signal: controller.signal,
      headers: {
        "User-Agent": "PulseWatch-SLA-Monitor/1.0",
        Accept: "application/json, text/plain, */*",
      },
    });

    latencyMs = Math.max(1, Math.round(performance.now() - startTime));
    statusCode = response.status;
    isSuccess = statusCode === monitor.expectedStatus;
    isDegraded = isSuccess && latencyMs > monitor.maxLatencyMs;

    if (!isSuccess) {
      errorMessage = `Expected HTTP ${monitor.expectedStatus}, got ${statusCode}`;
    }
  } catch (err) {
    latencyMs = Math.max(1, Math.round(performance.now() - startTime));
    isSuccess = false;
    isDegraded = false;

    if (err?.name === "AbortError") {
      errorMessage = `Request timed out after ${REQUEST_TIMEOUT_MS}ms`;
    } else {
      const code = err?.cause?.code || err?.code;
      const message = err?.message || "Network error";
      errorMessage = code ? `${code}: ${message}` : message;
    }
  } finally {
    clearTimeout(timeoutId);
  }

  const nextStatus = !isSuccess ? "DOWN" : isDegraded ? "DEGRADED" : "UP";
  const now = new Date();

  const pingLog = await PingLog.create({
    monitorId: monitor._id,
    statusCode,
    latencyMs,
    isSuccess,
    isDegraded,
    errorMessage,
    checkedAt: now,
  });

  await reconcileIncidents(monitor, nextStatus, latencyMs, errorMessage, now);

  monitor.status = nextStatus;
  monitor.lastLatencyMs = latencyMs;
  monitor.lastStatusCode = statusCode;
  monitor.lastCheckedAt = now;
  await monitor.save();

  return { monitor, pingLog };
}

/**
 * Finds all active monitors due for polling and executes checks concurrently.
 * Guarded by `isCycleRunning` to prevent overlapping cycles.
 */
export async function runDuePollCycle() {
  if (isCycleRunning) {
    return [];
  }

  isCycleRunning = true;
  try {
    const nowMs = Date.now();
    const activeMonitors = await Monitor.find({ isActive: true });

    const dueMonitors = activeMonitors.filter((m) => {
      if (!m.lastCheckedAt) {
        return true;
      }
      const elapsedSeconds = (nowMs - new Date(m.lastCheckedAt).getTime()) / 1000;
      return elapsedSeconds >= m.intervalSeconds;
    });

    if (dueMonitors.length === 0) {
      return [];
    }

    return await Promise.allSettled(dueMonitors.map((m) => executePing(m)));
  } finally {
    isCycleRunning = false;
  }
}

/**
 * Starts the background interval scheduler for polling due monitors.
 * @returns {NodeJS.Timeout}
 */
export function startPollerScheduler() {
  const tickMs = Number(process.env.POLL_TICK_MS) || 30000;
  const tickSec = Math.round(tickMs / 1000);

  console.log(`[Poller] Background scheduler active (tick every ${tickSec}s)`);

  return setInterval(runDuePollCycle, tickMs);
}
