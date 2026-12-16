import mongoose from "mongoose";
import Monitor from "../models/Monitor.js";
import PingLog from "../models/PingLog.js";
import Incident from "../models/Incident.js";

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Normalizes aggregate latency and uptime fields with safe defaults when empty.
 */
function formatAggregateStats(rawStats) {
  const totalPings = rawStats?.totalPings ?? 0;
  const successfulPings = rawStats?.successfulPings ?? 0;
  const p95Raw = rawStats?.p95Array?.[0];

  return {
    totalPings,
    uptimePct:
      totalPings > 0
        ? Number(((successfulPings / totalPings) * 100).toFixed(2))
        : 100,
    avgLatencyMs:
      totalPings > 0 && rawStats?.avgLatencyMs != null
        ? Math.round(rawStats.avgLatencyMs)
        : 0,
    p95LatencyMs: p95Raw != null ? Math.round(p95Raw) : 0,
  };
}

/**
 * Computes fleet-wide 24-hour SLA metrics and per-monitor stats + 24-cell status matrix.
 */
export async function getFleetOverview() {
  const since = new Date(Date.now() - ONE_DAY_MS);

  const [monitors, openIncidents, fleetAgg, perMonitorAgg] = await Promise.all([
    Monitor.find().sort({ createdAt: -1 }).lean(),
    Incident.countDocuments({ status: "OPEN" }),
    PingLog.aggregate([
      { $match: { checkedAt: { $gte: since } } },
      {
        $group: {
          _id: null,
          totalPings: { $sum: 1 },
          successfulPings: { $sum: { $cond: ["$isSuccess", 1, 0] } },
          avgLatencyMs: { $avg: "$latencyMs" },
          p95Array: {
            $percentile: {
              input: "$latencyMs",
              p: [0.95],
              method: "approximate",
            },
          },
        },
      },
    ]),
    PingLog.aggregate([
      { $match: { checkedAt: { $gte: since } } },
      {
        $group: {
          _id: "$monitorId",
          totalPings: { $sum: 1 },
          successfulPings: { $sum: { $cond: ["$isSuccess", 1, 0] } },
          avgLatencyMs: { $avg: "$latencyMs" },
          p95Array: {
            $percentile: {
              input: "$latencyMs",
              p: [0.95],
              method: "approximate",
            },
          },
        },
      },
    ]),
  ]);

  const perMonitorMap = new Map(
    perMonitorAgg.map((entry) => [String(entry._id), formatAggregateStats(entry)])
  );

  const monitorsWithMetrics = await Promise.all(
    monitors.map(async (monitor) => {
      const recentLogs = await PingLog.find({ monitorId: monitor._id })
        .sort({ checkedAt: -1 })
        .limit(24)
        .lean();

      const matrix = recentLogs.reverse().map((log) => ({
        state: !log.isSuccess ? "DOWN" : log.isDegraded ? "DEGRADED" : "UP",
        latencyMs: log.latencyMs,
        statusCode: log.statusCode,
        checkedAt: log.checkedAt,
      }));

      const stats = perMonitorMap.get(String(monitor._id)) || {
        totalPings: 0,
        uptimePct: 100,
        avgLatencyMs: 0,
        p95LatencyMs: 0,
      };

      return {
        ...monitor,
        uptimePct: stats.uptimePct,
        avgLatencyMs: stats.avgLatencyMs,
        p95LatencyMs: stats.p95LatencyMs,
        totalPings: stats.totalPings,
        matrix,
      };
    })
  );

  const fleetStats = formatAggregateStats(fleetAgg[0]);

  return {
    fleet: {
      totalMonitors: monitors.length,
      upCount: monitors.filter((m) => m.status === "UP").length,
      degradedCount: monitors.filter((m) => m.status === "DEGRADED").length,
      downCount: monitors.filter((m) => m.status === "DOWN").length,
      openIncidents,
      uptimePct: fleetStats.uptimePct,
      avgLatencyMs: fleetStats.avgLatencyMs,
      p95LatencyMs: fleetStats.p95LatencyMs,
      totalChecks24h: fleetStats.totalPings,
    },
    monitors: monitorsWithMetrics,
  };
}

/**
 * Computes 24-hour analytics, 48-point chronological history, and recent incidents for one monitor.
 * @param {string} monitorId
 */
export async function getMonitorDeepAnalytics(monitorId) {
  if (!mongoose.Types.ObjectId.isValid(monitorId)) {
    return null;
  }

  const monitor = await Monitor.findById(monitorId).lean();
  if (!monitor) {
    return null;
  }

  const since = new Date(Date.now() - ONE_DAY_MS);

  const [aggResult, recentLogs, incidents] = await Promise.all([
    PingLog.aggregate([
      {
        $match: {
          monitorId: monitor._id,
          checkedAt: { $gte: since },
        },
      },
      {
        $group: {
          _id: null,
          totalChecks24h: { $sum: 1 },
          successfulPings: { $sum: { $cond: ["$isSuccess", 1, 0] } },
          avgLatencyMs: { $avg: "$latencyMs" },
          minLatencyMs: { $min: "$latencyMs" },
          maxLatencyMs: { $max: "$latencyMs" },
          p95Array: {
            $percentile: {
              input: "$latencyMs",
              p: [0.95],
              method: "approximate",
            },
          },
        },
      },
    ]),
    PingLog.find({ monitorId: monitor._id })
      .sort({ checkedAt: -1 })
      .limit(48)
      .lean(),
    Incident.find({ monitorId: monitor._id })
      .sort({ startedAt: -1 })
      .limit(20)
      .lean(),
  ]);

  const raw = aggResult[0];
  const totalChecks24h = raw?.totalChecks24h ?? 0;
  const successfulPings = raw?.successfulPings ?? 0;
  const p95Raw = raw?.p95Array?.[0];

  return {
    monitor,
    metrics: {
      uptimePct:
        totalChecks24h > 0
          ? Number(((successfulPings / totalChecks24h) * 100).toFixed(2))
          : 100,
      avgLatencyMs:
        totalChecks24h > 0 && raw?.avgLatencyMs != null
          ? Math.round(raw.avgLatencyMs)
          : 0,
      minLatencyMs:
        totalChecks24h > 0 && raw?.minLatencyMs != null
          ? Math.round(raw.minLatencyMs)
          : 0,
      maxLatencyMs:
        totalChecks24h > 0 && raw?.maxLatencyMs != null
          ? Math.round(raw.maxLatencyMs)
          : 0,
      p95LatencyMs: p95Raw != null ? Math.round(p95Raw) : 0,
      totalChecks24h,
    },
    history: recentLogs.reverse(),
    incidents,
  };
}
