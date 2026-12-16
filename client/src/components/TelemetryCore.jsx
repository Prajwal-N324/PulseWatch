import { useState } from "react";
import { motion } from "framer-motion";
import { Radio } from "lucide-react";

const STATUS_FILTERS = ["ALL", "UP", "DEGRADED", "DOWN"];

const NODE_COLORS = {
  UP: {
    fill: "#10B981",
    ring: "rgba(16, 185, 129, 0.35)",
    textClass: "text-emerald-400",
  },
  DEGRADED: {
    fill: "#F59E0B",
    ring: "rgba(245, 158, 11, 0.35)",
    textClass: "text-amber-400",
  },
  DOWN: {
    fill: "#E11D2E",
    ring: "rgba(225, 29, 46, 0.45)",
    textClass: "text-[#E11D2E]",
  },
  PENDING: {
    fill: "#71717A",
    ring: "rgba(113, 113, 122, 0.35)",
    textClass: "text-zinc-400",
  },
};

export default function TelemetryCore({
  fleet = {},
  monitors = [],
  statusFilter = "ALL",
  onFilterStatus,
  onInspectMonitor,
}) {
  const [hoveredMonitor, setHoveredMonitor] = useState(null);

  const downCount = fleet?.downCount ?? 0;
  const degradedCount = fleet?.degradedCount ?? 0;
  const upCount = fleet?.upCount ?? 0;
  const openIncidents = fleet?.openIncidents ?? 0;
  const totalMonitors = fleet?.totalMonitors ?? monitors.length;

  let postureHeadline = "ALL SYSTEMS NOMINAL";
  let postureColor = "text-emerald-400";
  let postureDesc = `All ${totalMonitors} monitored endpoints are meeting response and latency SLAs.`;

  if (downCount > 0) {
    postureHeadline = "CRITICAL ENDPOINT OUTAGE";
    postureColor = "text-[#E11D2E]";
    postureDesc = `${downCount} endpoint${downCount > 1 ? "s" : ""} failing SLA health probes. ${openIncidents} active incident${openIncidents === 1 ? "" : "s"} require attention.`;
  } else if (degradedCount > 0) {
    postureHeadline = "LATENCY DEGRADATION DETECTED";
    postureColor = "text-amber-400";
    postureDesc = `${degradedCount} endpoint${degradedCount > 1 ? "s" : ""} exceeding configured latency thresholds while remaining reachable.`;
  }

  const hasIncidents = openIncidents > 0 || downCount > 0;
  const coreGlowColor = hasIncidents
    ? "rgba(225, 29, 46, 0.22)"
    : "rgba(16, 185, 129, 0.18)";
  const coreAccentHex = hasIncidents ? "#E11D2E" : "#10B981";

  const size = 240;
  const center = size / 2;
  const orbitRadius = 86;

  return (
    <section
      aria-label="Live Fleet Telemetry Core"
      className="obsidian-card rounded-2xl p-6 relative overflow-hidden"
    >
      {/* Subtle ambient background glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-16 -top-16 w-80 h-80 rounded-full blur-3xl opacity-60"
        style={{ background: coreGlowColor }}
      />

      <div className="relative z-10 flex flex-col lg:flex-row items-center justify-between gap-8">
        {/* Left column */}
        <div className="flex-1 space-y-4 w-full">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.04] border border-[#222228]">
            <Radio
              className={`w-3.5 h-3.5 ${hasIncidents ? "text-[#E11D2E]" : "text-emerald-400"}`}
            />
            <span className="text-[11px] font-mono-tech uppercase tracking-widest text-zinc-300">
              LIVE FLEET TELEMETRY CORE
            </span>
          </div>

          <div className="space-y-2">
            <h1
              className={`text-2xl sm:text-3xl font-bold tracking-tight font-mono-tech ${postureColor}`}
            >
              {postureHeadline}
            </h1>
            <p className="text-sm text-zinc-400 max-w-xl leading-relaxed">
              {postureDesc}
            </p>
          </div>

          {/* Interactive status filter pills */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {STATUS_FILTERS.map((status) => {
              const active = statusFilter === status;
              const count =
                status === "ALL"
                  ? totalMonitors
                  : status === "UP"
                    ? upCount
                    : status === "DEGRADED"
                      ? degradedCount
                      : downCount;

              return (
                <button
                  key={status}
                  type="button"
                  onClick={() => onFilterStatus?.(status)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-mono-tech font-medium border transition-all cursor-pointer flex items-center gap-2 ${
                    active
                      ? "bg-white text-[#0A0A0C] border-white shadow-sm"
                      : "bg-[#0A0A0C]/80 text-zinc-400 border-[#222228] hover:text-white hover:border-zinc-600"
                  }`}
                >
                  <span>{status}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                      active
                        ? "bg-[#0A0A0C] text-white"
                        : "bg-white/[0.06] text-zinc-300"
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right column: 240x240 Orbital Radar Core */}
        <div className="relative w-[240px] h-[240px] shrink-0 flex items-center justify-center">
          {/* Radial sweep glow */}
          <div
            aria-hidden="true"
            className="absolute inset-4 rounded-full blur-xl transition-colors duration-500"
            style={{ background: coreGlowColor }}
          />

          <svg
            width={size}
            height={size}
            viewBox={`0 0 ${size} ${size}`}
            className="relative z-10 overflow-visible"
          >
            {/* Outer static track */}
            <circle
              cx={center}
              cy={center}
              r={108}
              fill="none"
              stroke="#222228"
              strokeWidth="1"
            />

            {/* Rotating outer dashed telemetry ring */}
            <motion.circle
              cx={center}
              cy={center}
              r={orbitRadius}
              fill="none"
              stroke="#33333D"
              strokeWidth="1.25"
              strokeDasharray="6 6"
              style={{ transformOrigin: `${center}px ${center}px` }}
              animate={{ rotate: 360 }}
              transition={{ duration: 36, repeat: Infinity, ease: "linear" }}
            />

            {/* Counter-rotating inner dashed telemetry ring */}
            <motion.circle
              cx={center}
              cy={center}
              r={54}
              fill="none"
              stroke={coreAccentHex}
              strokeOpacity="0.35"
              strokeWidth="1.25"
              strokeDasharray="3 5"
              style={{ transformOrigin: `${center}px ${center}px` }}
              animate={{ rotate: -360 }}
              transition={{ duration: 24, repeat: Infinity, ease: "linear" }}
            />

            {/* Radial spokes & clickable monitor orbital nodes */}
            {monitors.map((monitor, idx) => {
              const angle =
                (idx / Math.max(monitors.length, 1)) * Math.PI * 2 -
                Math.PI / 2;
              const nx = center + Math.cos(angle) * orbitRadius;
              const ny = center + Math.sin(angle) * orbitRadius;
              const palette =
                NODE_COLORS[monitor.status] || NODE_COLORS.PENDING;
              const isHovered = hoveredMonitor?._id === monitor._id;

              return (
                <g
                  key={monitor._id}
                  onMouseEnter={() =>
                    setHoveredMonitor({ ...monitor, x: nx, y: ny })
                  }
                  onMouseLeave={() => setHoveredMonitor(null)}
                  onClick={() => onInspectMonitor?.(monitor._id)}
                  className="cursor-pointer"
                >
                  <line
                    x1={center}
                    y1={center}
                    x2={nx}
                    y2={ny}
                    stroke={palette.fill}
                    strokeOpacity={isHovered ? 0.55 : 0.18}
                    strokeWidth={isHovered ? 1.5 : 1}
                  />
                  {/* Halo */}
                  <circle
                    cx={nx}
                    cy={ny}
                    r={isHovered ? 14 : 11}
                    fill={palette.ring}
                  />
                  {/* Node core */}
                  <circle
                    cx={nx}
                    cy={ny}
                    r={isHovered ? 7 : 5.5}
                    fill={palette.fill}
                    stroke="#0A0A0C"
                    strokeWidth="2"
                  />
                </g>
              );
            })}
          </svg>

          {/* Center core readout */}
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center z-10">
            <span className="text-[10px] font-mono-tech uppercase tracking-widest text-zinc-500">
              NODES
            </span>
            <span className="text-xl font-bold font-mono-tech text-[#F4F4F6]">
              {monitors.length}
            </span>
          </div>

          {/* Hover tooltip */}
          {hoveredMonitor && (
            <div
              className="pointer-events-none absolute z-30 px-2.5 py-1.5 rounded-lg bg-[#0A0A0C]/95 border border-[#222228] shadow-xl whitespace-nowrap"
              style={{
                left: `${hoveredMonitor.x}px`,
                top: `${hoveredMonitor.y - 16}px`,
                transform: "translate(-50%, -100%)",
              }}
            >
              <div className="text-[11px] font-medium text-[#F4F4F6]">
                {hoveredMonitor.name}
              </div>
              <div className="text-[10px] font-mono-tech flex items-center gap-2 mt-0.5">
                <span
                  className={
                    (
                      NODE_COLORS[hoveredMonitor.status] ||
                      NODE_COLORS.PENDING
                    ).textClass
                  }
                >
                  {hoveredMonitor.status}
                </span>
                <span className="text-zinc-400">
                  {hoveredMonitor.lastLatencyMs != null
                    ? `${hoveredMonitor.lastLatencyMs}ms`
                    : "—"}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
