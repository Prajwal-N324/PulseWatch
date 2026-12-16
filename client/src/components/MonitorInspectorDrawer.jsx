import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  X,
} from "lucide-react";
import { fetchMonitorDetails, pingMonitorNow } from "../api/pulseApi.js";

const STATUS_BADGE_MAP = {
  UP: "bg-emerald-500/15 text-emerald-400 border-emerald-500/35",
  DEGRADED: "bg-amber-400/15 text-amber-400 border-amber-400/35",
  DOWN: "bg-[#E11D2E]/15 text-[#E11D2E] border-[#E11D2E]/40",
  PENDING: "bg-zinc-500/15 text-zinc-400 border-zinc-500/35",
};

function formatDuration(ms) {
  if (ms == null) return "—";
  const totalSec = Math.max(1, Math.round(ms / 1000));
  if (totalSec < 60) return `${totalSec}s`;
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  if (mins < 60) return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `${hrs}h ${remMins}m` : `${hrs}h`;
}

function formatTimestamp(ts) {
  if (!ts) return "—";
  return new Date(ts).toLocaleString([], {
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function LatencyTelemetryChart({ history = [], maxLatencyMs = 800 }) {
  const [hoveredPoint, setHoveredPoint] = useState(null);

  if (history.length === 0) {
    return (
      <div className="h-52 rounded-xl bg-[#0A0A0C] border border-[#222228] flex items-center justify-center text-xs font-mono-tech text-zinc-500">
        No telemetry pings recorded yet.
      </div>
    );
  }

  const width = 600;
  const height = 210;
  const pad = { top: 20, right: 16, bottom: 26, left: 46 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const maxDataLatency = Math.max(...history.map((h) => h.latencyMs || 0), 1);
  const yMax = Math.max(
    Math.ceil(maxLatencyMs * 1.15),
    Math.ceil(maxDataLatency * 1.15),
    100
  );

  const toX = (idx) => {
    if (history.length === 1) return pad.left + plotW / 2;
    return pad.left + (idx / (history.length - 1)) * plotW;
  };

  const toY = (val) => {
    const clamped = Math.max(0, Math.min(val, yMax));
    return pad.top + plotH - (clamped / yMax) * plotH;
  };

  const points = history.map((entry, idx) => ({
    ...entry,
    x: toX(idx),
    y: toY(entry.latencyMs || 0),
    isIssue: !entry.isSuccess || entry.isDegraded,
  }));

  const linePath = points
    .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(" ");

  const baselineY = pad.top + plotH;
  const areaPath = `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${baselineY} L ${points[0].x.toFixed(1)} ${baselineY} Z`;

  const thresholdY = toY(maxLatencyMs);

  return (
    <div className="relative rounded-xl bg-[#0A0A0C] border border-[#222228] p-3">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-52 overflow-visible"
        role="img"
        aria-label="Response latency telemetry chart"
      >
        <defs>
          <linearGradient id="pulseAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#10B981" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#10B981" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {/* Horizontal grid lines */}
        {[0, 0.5, 1].map((ratio) => {
          const val = Math.round(yMax * ratio);
          const y = toY(val);
          return (
            <g key={ratio}>
              <line
                x1={pad.left}
                y1={y}
                x2={width - pad.right}
                y2={y}
                stroke="#1E1E24"
                strokeWidth="1"
              />
              <text
                x={pad.left - 8}
                y={y + 3}
                textAnchor="end"
                className="fill-zinc-500 text-[10px] font-mono-tech"
              >
                {val}ms
              </text>
            </g>
          );
        })}

        {/* SLA Threshold line */}
        <line
          x1={pad.left}
          y1={thresholdY}
          x2={width - pad.right}
          y2={thresholdY}
          stroke="#F59E0B"
          strokeWidth="1.25"
          strokeDasharray="5 5"
        />
        <text
          x={width - pad.right}
          y={thresholdY - 5}
          textAnchor="end"
          className="fill-amber-400 text-[10px] font-mono-tech"
        >
          SLA {maxLatencyMs}ms
        </text>

        {/* Area + Line */}
        {points.length > 1 && (
          <>
            <path d={areaPath} fill="url(#pulseAreaGrad)" />
            <path
              d={linePath}
              fill="none"
              stroke="#34D399"
              strokeWidth="2"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          </>
        )}

        {/* Point markers */}
        {points.map((pt, idx) => {
          const isHovered = hoveredPoint?.idx === idx;
          const color = pt.isIssue ? "#E11D2E" : "#10B981";
          return (
            <g
              key={pt._id || idx}
              onMouseEnter={() => setHoveredPoint({ ...pt, idx })}
              onMouseLeave={() => setHoveredPoint(null)}
              className="cursor-crosshair"
            >
              <circle cx={pt.x} cy={pt.y} r={11} fill="transparent" />
              <circle
                cx={pt.x}
                cy={pt.y}
                r={isHovered ? 5.5 : pt.isIssue ? 4 : 3}
                fill={color}
                stroke="#0A0A0C"
                strokeWidth="1.5"
              />
            </g>
          );
        })}

        {/* X-axis start/end labels */}
        <text
          x={pad.left}
          y={height - 6}
          textAnchor="start"
          className="fill-zinc-500 text-[10px] font-mono-tech"
        >
          {new Date(history[0].checkedAt).toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          })}
        </text>
        <text
          x={width - pad.right}
          y={height - 6}
          textAnchor="end"
          className="fill-zinc-500 text-[10px] font-mono-tech"
        >
          {new Date(history[history.length - 1].checkedAt).toLocaleTimeString(
            [],
            { hour: "2-digit", minute: "2-digit" }
          )}
        </text>
      </svg>

      {hoveredPoint && (
        <div
          className="pointer-events-none absolute z-20 px-2.5 py-1.5 rounded-lg bg-[#111114]/95 border border-[#222228] shadow-xl whitespace-nowrap"
          style={{
            left: `${(hoveredPoint.x / width) * 100}%`,
            top: `${Math.max(10, (hoveredPoint.y / height) * 100 - 6)}%`,
            transform: "translate(-50%, -100%)",
          }}
        >
          <div className="text-[11px] font-mono-tech flex items-center gap-2">
            <span
              className={
                hoveredPoint.isIssue ? "text-[#E11D2E]" : "text-emerald-400"
              }
            >
              {hoveredPoint.statusCode != null
                ? `HTTP ${hoveredPoint.statusCode}`
                : hoveredPoint.isSuccess
                  ? "TCP OK"
                  : "ERR"}
            </span>
            <span className="text-[#F4F4F6] font-semibold">
              {hoveredPoint.latencyMs}ms
            </span>
          </div>
          <div className="text-[10px] font-mono-tech text-zinc-400">
            {formatTimestamp(hoveredPoint.checkedAt)}
          </div>
        </div>
      )}
    </div>
  );
}

export default function MonitorInspectorDrawer({
  monitorId,
  onClose,
  onPingSuccess,
}) {
  const [details, setDetails] = useState(null);
  const [errorState, setErrorState] = useState(null);
  const [isPinging, setIsPinging] = useState(false);

  const loadDetails = useCallback(async (id) => {
    setErrorState(null);
    try {
      const res = await fetchMonitorDetails(id);
      setDetails(res.data);
    } catch (err) {
      setErrorState({
        id,
        message: err?.message || "Failed to load monitor telemetry.",
      });
    }
  }, []);

  useEffect(() => {
    if (!monitorId) {
      return undefined;
    }

    let active = true;

    fetchMonitorDetails(monitorId)
      .then((res) => {
        if (active) {
          setDetails(res.data);
          setErrorState(null);
        }
      })
      .catch((err) => {
        if (active) {
          setErrorState({
            id: monitorId,
            message: err?.message || "Failed to load monitor telemetry.",
          });
        }
      });

    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      active = false;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [monitorId, onClose]);

  const handleRunCheck = async () => {
    if (!monitorId || isPinging) return;
    setIsPinging(true);
    setErrorState(null);
    try {
      await pingMonitorNow(monitorId);
      await loadDetails(monitorId);
      onPingSuccess?.();
    } catch (err) {
      setErrorState({
        id: monitorId,
        message: err?.message || "Manual health probe failed.",
      });
    } finally {
      setIsPinging(false);
    }
  };

  const activeDetails =
    monitorId && details?.monitor?._id === monitorId ? details : null;
  const error = errorState?.id === monitorId ? errorState.message : "";
  const loading = Boolean(monitorId && !activeDetails && !error);

  const monitor = activeDetails?.monitor;
  const metrics = activeDetails?.metrics;
  const history = activeDetails?.history || [];
  const incidents = activeDetails?.incidents || [];

  const recentChecks = [...history].reverse();

  return (
    <AnimatePresence>
      {monitorId && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={() => onClose?.()}
          className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-xs"
        >
          <motion.aside
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", stiffness: 360, damping: 36 }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Monitor Telemetry Inspector"
            className="bg-[#111114] max-w-2xl w-full border-l border-[#222228] overflow-y-auto p-6 space-y-6"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-4 border-b border-[#222228] pb-4">
              <div className="min-w-0 space-y-1.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[10px] font-mono-tech uppercase tracking-widest text-zinc-500">
                    ENDPOINT INSPECTOR
                  </span>
                  {monitor && (
                    <>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-mono-tech font-semibold border ${
                          STATUS_BADGE_MAP[monitor.status] ||
                          STATUS_BADGE_MAP.PENDING
                        }`}
                      >
                        {monitor.status}
                      </span>
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-mono-tech bg-[#0A0A0C] text-zinc-300 border border-[#222228]">
                        {monitor.method || "GET"}
                      </span>
                    </>
                  )}
                </div>

                <h2 className="text-xl font-bold text-[#F4F4F6] truncate">
                  {monitor?.name || "Loading endpoint..."}
                </h2>
                {monitor?.url && (
                  <p className="text-xs font-mono-tech text-zinc-400 break-all">
                    {monitor.url}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={isPinging || !monitor}
                  onClick={handleRunCheck}
                  className="px-3.5 py-2 rounded-xl bg-[#E11D2E] hover:bg-[#c81726] disabled:opacity-50 text-white text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Activity
                    className={`w-3.5 h-3.5 ${isPinging ? "animate-spin" : ""}`}
                  />
                  <span>{isPinging ? "Checking..." : "Run Check"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => onClose?.()}
                  aria-label="Close inspector"
                  className="p-2 rounded-xl text-zinc-400 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {error && (
              <div className="rounded-xl bg-[#E11D2E]/10 border border-[#E11D2E]/40 p-3 text-xs text-[#E11D2E] font-mono-tech">
                {error}
              </div>
            )}

            {loading && !activeDetails ? (
              <div className="py-20 flex flex-col items-center justify-center gap-3 text-zinc-400">
                <Loader2 className="w-6 h-6 animate-spin text-[#E11D2E]" />
                <span className="text-xs font-mono-tech">
                  Aggregating 24h telemetry &amp; P95 latency...
                </span>
              </div>
            ) : (
              activeDetails && (
                <>
                  {/* 4-cell metric summary */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono-tech">
                    <div className="rounded-xl bg-[#0A0A0C] border border-[#222228] p-3.5">
                      <div className="text-[10px] text-zinc-500 uppercase">
                        24H UPTIME
                      </div>
                      <div className="text-lg font-bold text-emerald-400 mt-1">
                        {metrics?.uptimePct ?? 100}%
                      </div>
                    </div>

                    <div className="rounded-xl bg-[#0A0A0C] border border-[#222228] p-3.5">
                      <div className="text-[10px] text-zinc-500 uppercase">
                        MIN / AVG
                      </div>
                      <div className="text-lg font-bold text-[#F4F4F6] mt-1">
                        {metrics?.minLatencyMs ?? 0} /{" "}
                        {metrics?.avgLatencyMs ?? 0}
                        <span className="text-xs text-zinc-400">ms</span>
                      </div>
                    </div>

                    <div className="rounded-xl bg-[#0A0A0C] border border-[#222228] p-3.5">
                      <div className="text-[10px] text-zinc-500 uppercase">
                        P95 LATENCY
                      </div>
                      <div className="text-lg font-bold text-amber-400 mt-1">
                        {metrics?.p95LatencyMs ?? 0}ms
                      </div>
                    </div>

                    <div className="rounded-xl bg-[#0A0A0C] border border-[#222228] p-3.5">
                      <div className="text-[10px] text-zinc-500 uppercase">
                        MAX SPIKE
                      </div>
                      <div className="text-lg font-bold text-[#E11D2E] mt-1">
                        {metrics?.maxLatencyMs ?? 0}ms
                      </div>
                    </div>
                  </div>

                  {/* SVG Latency Telemetry Chart */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono-tech uppercase tracking-wider text-zinc-400">
                        Latency Telemetry (Last {history.length} Checks)
                      </span>
                      <span className="font-mono-tech text-[11px] text-zinc-500">
                        {metrics?.totalChecks24h ?? 0} checks in 24h
                      </span>
                    </div>
                    <LatencyTelemetryChart
                      history={history}
                      maxLatencyMs={monitor?.maxLatencyMs ?? 800}
                    />
                  </div>

                  {/* Recent Checks Table */}
                  <div className="space-y-2.5">
                    <h3 className="text-xs font-mono-tech uppercase tracking-wider text-zinc-400">
                      Recent Checks Log
                    </h3>
                    <div className="rounded-xl border border-[#222228] bg-[#0A0A0C] overflow-hidden">
                      <div className="max-h-60 overflow-y-auto">
                        <table className="w-full text-left border-collapse text-xs font-mono-tech">
                          <thead className="sticky top-0 bg-[#141418] text-zinc-400 border-b border-[#222228]">
                            <tr>
                              <th className="py-2.5 px-3 font-medium">
                                Checked At
                              </th>
                              <th className="py-2.5 px-3 font-medium">
                                HTTP Status
                              </th>
                              <th className="py-2.5 px-3 font-medium">
                                Latency
                              </th>
                              <th className="py-2.5 px-3 font-medium">Result</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#1A1A20]">
                            {recentChecks.length === 0 ? (
                              <tr>
                                <td
                                  colSpan={4}
                                  className="py-6 text-center text-zinc-500"
                                >
                                  No check logs available.
                                </td>
                              </tr>
                            ) : (
                              recentChecks.map((log, i) => (
                                <tr
                                  key={log._id || i}
                                  className="hover:bg-white/[0.02]"
                                >
                                  <td className="py-2 px-3 text-zinc-400 whitespace-nowrap">
                                    {formatTimestamp(log.checkedAt)}
                                  </td>
                                  <td className="py-2 px-3">
                                    <span
                                      className={
                                        log.isSuccess
                                          ? "text-emerald-400"
                                          : "text-[#E11D2E]"
                                      }
                                    >
                                      {log.statusCode ??
                                        (log.isSuccess ? "TCP OK" : "ERR")}
                                    </span>
                                  </td>
                                  <td className="py-2 px-3 text-[#F4F4F6]">
                                    {log.latencyMs}ms
                                  </td>
                                  <td className="py-2 px-3">
                                    {!log.isSuccess ? (
                                      <span className="text-[#E11D2E]">
                                        {log.errorMessage || "Failed"}
                                      </span>
                                    ) : log.isDegraded ? (
                                      <span className="text-amber-400">
                                        Degraded (&gt; {monitor?.maxLatencyMs}
                                        ms)
                                      </span>
                                    ) : (
                                      <span className="text-emerald-400">
                                        Healthy
                                      </span>
                                    )}
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>

                  {/* Monitor Incident History */}
                  <div className="space-y-2.5">
                    <h3 className="text-xs font-mono-tech uppercase tracking-wider text-zinc-400">
                      Monitor Incident History
                    </h3>
                    {incidents.length === 0 ? (
                      <div className="rounded-xl border border-[#222228] bg-[#0A0A0C] p-4 text-xs font-mono-tech text-zinc-500">
                        No incidents recorded for this endpoint.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {incidents.map((inc) => {
                          const isOpen = inc.status === "OPEN";
                          return (
                            <div
                              key={inc._id}
                              className="rounded-xl border border-[#222228] bg-[#0A0A0C] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                            >
                              <div className="space-y-1">
                                <div className="flex items-center gap-2">
                                  {isOpen ? (
                                    <AlertTriangle className="w-3.5 h-3.5 text-[#E11D2E]" />
                                  ) : (
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                                  )}
                                  <span
                                    className={`text-[11px] font-mono-tech font-semibold ${
                                      isOpen
                                        ? "text-[#E11D2E]"
                                        : "text-emerald-400"
                                    }`}
                                  >
                                    {inc.status}
                                  </span>
                                  <span className="text-[10px] font-mono-tech px-2 py-0.5 rounded bg-white/[0.05] text-zinc-300">
                                    {inc.type}
                                  </span>
                                </div>
                                <p className="text-xs font-mono-tech text-zinc-300">
                                  {inc.reason}
                                </p>
                              </div>

                              <div className="text-[11px] font-mono-tech text-zinc-500 sm:text-right shrink-0 space-y-0.5">
                                <div>{formatTimestamp(inc.startedAt)}</div>
                                <div className="inline-flex items-center gap-1 text-zinc-400">
                                  <Clock className="w-3 h-3" />
                                  <span>
                                    {isOpen
                                      ? "Ongoing"
                                      : formatDuration(inc.durationMs)}
                                  </span>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </>
              )
            )}
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
