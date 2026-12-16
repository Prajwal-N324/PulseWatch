import Monitor from "../models/Monitor.js";
import PingLog from "../models/PingLog.js";
import Incident from "../models/Incident.js";
import { decryptSecret, redactSensitiveText } from "../utils/cryptoVault.js";
import { probeHttpTarget, probeTcpSocket } from "./networkProbeService.js";

const REQUEST_TIMEOUT_MS = 5000;
const TCP_TIMEOUT_MS = 3000;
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

  const safeReason = redactSensitiveText(errorMessage) || "Endpoint unreachable";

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
        reason: safeReason,
        startedAt: now,
      });
    } else if (!openIncident) {
      await Incident.create({
        monitorId: monitor._id,
        monitorName: monitor.name,
        type: "DOWNTIME",
        status: "OPEN",
        reason: safeReason,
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
 * Executes a single health check (HTTP, API key, or DB TCP socket), decrypting
 * any stored credential only in memory for the duration of the probe.
 * @param {import("mongoose").Document} monitor
 * @returns {Promise<{ monitor: import("mongoose").Document, pingLog: import("mongoose").Document }>}
 */
export async function executePing(monitor) {
  let decryptedSecret = null;
  let probeResult;

  try {
    let encryptedBlob = monitor.encryptedCredential;

    // If caller fetched the monitor without "+encryptedCredential", load it internally
    if (!encryptedBlob && monitor.maskedCredential && monitor._id) {
      const secretDoc = await Monitor.findById(monitor._id)
        .select("+encryptedCredential")
        .lean();
      encryptedBlob = secretDoc?.encryptedCredential || null;
    }

    if (encryptedBlob) {
      decryptedSecret = decryptSecret(encryptedBlob);
    }

    if (monitor.checkMode === "db_tcp") {
      probeResult = await probeTcpSocket(
        decryptedSecret || monitor.url,
        TCP_TIMEOUT_MS
      );
    } else {
      probeResult = await probeHttpTarget({
        url: monitor.url,
        method: monitor.method || "GET",
        expectedStatus: monitor.expectedStatus,
        authType: monitor.authType || "none",
        headerName: monitor.headerName || null,
        secret: decryptedSecret,
        timeoutMs: REQUEST_TIMEOUT_MS,
      });
    }
  } catch (err) {
    probeResult = {
      isSuccess: false,
      statusCode: null,
      latencyMs: 1,
      errorMessage: redactSensitiveText(err?.message || "Health probe failed"),
    };
  } finally {
    // Discard decrypted secret from memory immediately after check execution
    decryptedSecret = null;
  }

  const { isSuccess, statusCode, latencyMs } = probeResult;
  const errorMessage = redactSensitiveText(probeResult.errorMessage);
  const isDegraded = isSuccess && latencyMs > monitor.maxLatencyMs;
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
    const activeMonitors = await Monitor.find({ isActive: true }).select(
      "+encryptedCredential"
    );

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
