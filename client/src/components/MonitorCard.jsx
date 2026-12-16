import { useState } from "react";
import { motion } from "framer-motion";
import { Activity, BarChart3, Pause, Play, Trash2 } from "lucide-react";

const STATUS_BADGE_MAP = {
  UP: "bg-emerald-500/15 text-emerald-400 border-emerald-500/35",
  DEGRADED: "bg-amber-400/15 text-amber-400 border-amber-400/35",
  DOWN: "bg-[#E11D2E]/15 text-[#E11D2E] border-[#E11D2E]/40",
  PENDING: "bg-zinc-500/15 text-zinc-400 border-zinc-500/35",
};

const CELL_COLOR_MAP = {
  UP: "bg-emerald-500 hover:bg-emerald-400",
  DEGRADED: "bg-amber-400 hover:bg-amber-300",
  DOWN: "bg-[#E11D2E] hover:bg-[#f43f5e]",
  EMPTY: "bg-[#1C1C22]",
};

function buildPaddedMatrix(rawMatrix = []) {
  const recent = Array.isArray(rawMatrix) ? rawMatrix.slice(-24) : [];
  const padCount = Math.max(0, 24 - recent.length);
  const padding = Array.from({ length: padCount }, () => ({ state: "EMPTY" }));
  return [...padding, ...recent];
}

export default function MonitorCard({
  monitor,
  isPinging = false,
  onPingNow,
  onInspect,
  onToggleActive,
  onDelete,
}) {
  const [hoveredSlot, setHoveredSlot] = useState(null);

  const isDown = monitor.status === "DOWN";
  const isActive = monitor.isActive !== false;
  const badgeClass =
    STATUS_BADGE_MAP[monitor.status] || STATUS_BADGE_MAP.PENDING;

  const uptimePct = monitor.metrics?.uptimePct ?? monitor.uptimePct ?? 100;
  const p95LatencyMs =
    monitor.metrics?.p95LatencyMs ?? monitor.p95LatencyMs ?? 0;

  const slots = buildPaddedMatrix(monitor.matrix);

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: isActive ? 1 : 0.6, y: 0 }}
      transition={{ duration: 0.22 }}
      className={`obsidian-card rounded-2xl p-5 flex flex-col justify-between gap-4 transition-colors ${
        isDown ? "!border-[#E11D2E]/50" : "hover:border-zinc-700"
      }`}
    >
      {/* Header row */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono-tech font-semibold border ${badgeClass}`}
            >
              {monitor.status}
            </span>
            {!isActive && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono-tech font-medium bg-zinc-800 text-zinc-400 border border-zinc-700">
                PAUSED
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {monitor.checkMode === "api_key" ? (
              <span className="px-2 py-0.5 rounded-md text-[10px] font-mono-tech font-semibold bg-amber-400/10 text-amber-300 border border-amber-400/30">
                API KEY
              </span>
            ) : monitor.checkMode === "db_tcp" ? (
              <span className="px-2 py-0.5 rounded-md text-[10px] font-mono-tech font-semibold bg-sky-400/10 text-sky-300 border border-sky-400/30">
                DB TCP
              </span>
            ) : (
              <span className="px-2 py-0.5 rounded-md text-[10px] font-mono-tech font-semibold bg-emerald-500/10 text-emerald-300 border border-emerald-500/30">
                HTTP
              </span>
            )}
            <span className="px-2 py-0.5 rounded-md text-[11px] font-mono-tech font-semibold bg-[#0A0A0C] text-zinc-300 border border-[#222228]">
              {monitor.checkMode === "db_tcp" ? "TCP" : monitor.method || "GET"}
            </span>
          </div>
        </div>

        <div>
          <h3 className="text-base font-semibold text-[#F4F4F6] truncate">
            {monitor.name}
          </h3>
          <p className="text-xs font-mono-tech text-zinc-400 truncate mt-0.5">
            {monitor.url}
          </p>
          {monitor.maskedCredential && (
            <p className="text-[11px] font-mono-tech text-zinc-500 truncate mt-0.5">
              Credential: {monitor.maskedCredential}
            </p>
          )}
        </div>
      </div>

      {/* 24-Cell Uptime Matrix Heatmap */}
      <div className="space-y-1.5 relative">
        <div className="flex items-center justify-between text-[10px] font-mono-tech uppercase tracking-wider text-zinc-500">
          <span>24-Check Uptime Matrix</span>
          <span>Older → Latest</span>
        </div>

        <div className="relative flex items-center gap-1">
          {slots.map((slot, index) => {
            const isEmpty = slot.state === "EMPTY";
            const cellClass =
              CELL_COLOR_MAP[slot.state] || CELL_COLOR_MAP.EMPTY;

            return (
              <div
                key={`${monitor._id}-slot-${index}`}
                onMouseEnter={() => {
                  if (!isEmpty) {
                    setHoveredSlot({ ...slot, index });
                  }
                }}
                onMouseLeave={() => setHoveredSlot(null)}
                className={`flex-1 h-7 rounded-sm transition-transform ${cellClass} ${
                  !isEmpty ? "cursor-crosshair hover:scale-y-110" : ""
                }`}
              />
            );
          })}

          {hoveredSlot && (
            <div
              className="pointer-events-none absolute -top-2 z-30 px-2.5 py-1.5 rounded-lg bg-[#0A0A0C]/95 border border-[#222228] shadow-xl whitespace-nowrap"
              style={{
                left: `${((hoveredSlot.index + 0.5) / 24) * 100}%`,
                transform: "translate(-50%, -100%)",
              }}
            >
              <div className="text-[11px] font-mono-tech text-[#F4F4F6] flex items-center gap-2">
                <span
                  className={
                    hoveredSlot.state === "DOWN"
                      ? "text-[#E11D2E]"
                      : hoveredSlot.state === "DEGRADED"
                        ? "text-amber-400"
                        : "text-emerald-400"
                  }
                >
                  {hoveredSlot.statusCode ??
                    (hoveredSlot.state === "DOWN" ? "ERR" : "TCP OK")}
                </span>
                <span>{hoveredSlot.latencyMs}ms</span>
              </div>
              <div className="text-[10px] font-mono-tech text-zinc-400">
                {hoveredSlot.checkedAt
                  ? new Date(hoveredSlot.checkedAt).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                      second: "2-digit",
                    })
                  : ""}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Telemetry metrics row */}
      <div className="grid grid-cols-4 gap-2 pt-3 border-t border-[#222228] font-mono-tech">
        <div>
          <div className="text-[10px] text-zinc-500 uppercase">LAST</div>
          <div className="text-xs font-semibold text-[#F4F4F6] mt-0.5">
            {monitor.lastLatencyMs != null ? `${monitor.lastLatencyMs}ms` : "—"}
          </div>
        </div>
        <div>
          <div className="text-[10px] text-zinc-500 uppercase">24H SLA</div>
          <div className="text-xs font-semibold text-[#F4F4F6] mt-0.5">
            {uptimePct}%
          </div>
        </div>
        <div>
          <div className="text-[10px] text-zinc-500 uppercase">P95</div>
          <div className="text-xs font-semibold text-[#F4F4F6] mt-0.5">
            {p95LatencyMs}ms
          </div>
        </div>
        <div>
          <div className="text-[10px] text-zinc-500 uppercase">THRESHOLD</div>
          <div className="text-xs font-semibold text-zinc-300 mt-0.5">
            &lt; {monitor.maxLatencyMs}ms
          </div>
        </div>
      </div>

      {/* Action footer */}
      <div className="flex items-center justify-between gap-2 pt-1">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={isPinging}
            onClick={() => onPingNow?.(monitor._id)}
            className="px-3 py-1.5 rounded-lg bg-white text-[#0A0A0C] hover:bg-zinc-200 disabled:opacity-60 text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Activity
              className={`w-3.5 h-3.5 ${isPinging ? "animate-spin text-[#E11D2E]" : ""}`}
            />
            <span>{isPinging ? "Pinging..." : "Ping Now"}</span>
          </button>

          <button
            type="button"
            onClick={() => onInspect?.(monitor._id)}
            className="px-3 py-1.5 rounded-lg bg-[#0A0A0C] text-zinc-300 hover:text-white border border-[#222228] hover:border-zinc-600 text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Inspect</span>
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onToggleActive?.(monitor._id)}
            title={isActive ? "Pause monitor" : "Resume monitor"}
            aria-label={isActive ? "Pause monitor" : "Resume monitor"}
            className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            {isActive ? (
              <Pause className="w-4 h-4" />
            ) : (
              <Play className="w-4 h-4 text-emerald-400" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onDelete?.(monitor._id)}
            title="Delete monitor"
            aria-label="Delete monitor"
            className="p-2 rounded-lg text-zinc-400 hover:text-[#E11D2E] hover:bg-[#E11D2E]/10 transition-colors cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    </motion.article>
  );
}
