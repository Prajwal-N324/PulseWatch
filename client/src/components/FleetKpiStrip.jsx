import { motion } from "framer-motion";
import { Activity, AlertTriangle, Gauge, ShieldCheck } from "lucide-react";

export default function FleetKpiStrip({ fleet }) {
  const safeFleet = {
    uptimePct: fleet?.uptimePct ?? 100,
    avgLatencyMs: fleet?.avgLatencyMs ?? 0,
    p95LatencyMs: fleet?.p95LatencyMs ?? 0,
    openIncidents: fleet?.openIncidents ?? 0,
    totalMonitors: fleet?.totalMonitors ?? 0,
    upCount: fleet?.upCount ?? 0,
    degradedCount: fleet?.degradedCount ?? 0,
    downCount: fleet?.downCount ?? 0,
    totalChecks24h: fleet?.totalChecks24h ?? 0,
  };

  const hasOpenIncidents = safeFleet.openIncidents > 0;
  const p95ToneClass =
    safeFleet.p95LatencyMs > 1000
      ? "text-[#E11D2E]"
      : safeFleet.p95LatencyMs > 800
        ? "text-amber-400"
        : "text-[#F4F4F6]";

  const cards = [
    {
      key: "uptime",
      label: "24H Fleet SLA Uptime",
      value: `${safeFleet.uptimePct}%`,
      valueClass:
        safeFleet.uptimePct < 95
          ? "text-[#E11D2E]"
          : safeFleet.uptimePct < 99.5
            ? "text-amber-400"
            : "text-emerald-400",
      subtitle: `${safeFleet.upCount} UP · ${safeFleet.degradedCount} DEG · ${safeFleet.downCount} DOWN`,
      icon: ShieldCheck,
      iconClass: "text-emerald-400",
      highlight: false,
    },
    {
      key: "mean-latency",
      label: "Mean Response Latency",
      value: `${safeFleet.avgLatencyMs}ms`,
      valueClass: "text-[#F4F4F6]",
      subtitle: `Across ${safeFleet.totalChecks24h} checks (24h)`,
      icon: Activity,
      iconClass: "text-zinc-400",
      highlight: false,
    },
    {
      key: "p95-latency",
      label: "P95 Tail Latency",
      value: `${safeFleet.p95LatencyMs}ms`,
      valueClass: p95ToneClass,
      subtitle: "MongoDB $percentile window",
      icon: Gauge,
      iconClass:
        safeFleet.p95LatencyMs > 800 ? "text-amber-400" : "text-zinc-400",
      highlight: false,
    },
    {
      key: "incidents",
      label: "Active Incidents",
      value: `${safeFleet.openIncidents}`,
      valueClass: hasOpenIncidents ? "text-[#E11D2E]" : "text-emerald-400",
      subtitle: "Auto-reconciled SLA alerts",
      icon: AlertTriangle,
      iconClass: hasOpenIncidents ? "text-[#E11D2E]" : "text-zinc-500",
      highlight: hasOpenIncidents,
    },
  ];

  return (
    <section
      aria-label="Fleet Key Performance Indicators"
      className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
    >
      {cards.map((card, index) => {
        const Icon = card.icon;
        return (
          <motion.div
            key={card.key}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: index * 0.06 }}
            className={`obsidian-card rounded-2xl p-5 flex flex-col justify-between gap-3 ${
              card.highlight ? "crimson-glow !border-[#E11D2E]/50" : ""
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-mono-tech uppercase tracking-wider text-zinc-400">
                {card.label}
              </span>
              <Icon className={`w-4 h-4 ${card.iconClass}`} />
            </div>

            <div
              className={`text-3xl font-bold font-mono-tech tracking-tight ${card.valueClass}`}
            >
              {card.value}
            </div>

            <div className="text-xs font-mono-tech text-zinc-400 truncate">
              {card.subtitle}
            </div>
          </motion.div>
        );
      })}
    </section>
  );
}
