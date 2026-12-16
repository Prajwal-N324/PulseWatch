import { motion } from "framer-motion";
import { Plus, RefreshCw } from "lucide-react";

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "monitors", label: "Monitors" },
  { id: "incidents", label: "Incidents" },
];

export default function Navbar({
  activeTab = "overview",
  onSelectTab,
  openIncidents = 0,
  isRefreshing = false,
  onRefresh,
  onOpenCreateModal,
}) {
  const normalizedActive = String(activeTab).toLowerCase();

  return (
    <header className="sticky top-4 z-40 px-4">
      <nav
        aria-label="Primary Navigation"
        className="bg-white text-[#0A0A0C] rounded-full shadow-[0_12px_40px_rgba(0,0,0,0.65)] max-w-4xl mx-auto px-3 py-2 flex items-center justify-between gap-2 border border-black/10"
      >
        {/* Brand mark */}
        <div className="flex items-center gap-2.5 pl-2 shrink-0">
          <span className="relative flex h-2.5 w-2.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#E11D2E] opacity-75" />
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#E11D2E]" />
          </span>
          <span className="font-bold text-sm sm:text-base tracking-tight text-[#0A0A0C]">
            PULSEWATCH
          </span>
        </div>

        {/* Center tabs */}
        <div className="flex items-center gap-1 bg-zinc-100 rounded-full p-1">
          {TABS.map((tab) => {
            const isActive = normalizedActive === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab?.(tab.id)}
                className={`relative px-3 sm:px-4 py-1.5 text-xs sm:text-sm font-medium rounded-full transition-colors cursor-pointer flex items-center gap-1.5 ${
                  isActive
                    ? "text-white"
                    : "text-zinc-600 hover:text-[#0A0A0C]"
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="activeNavPill"
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                    className="absolute inset-0 bg-[#0A0A0C] rounded-full"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
                {tab.id === "incidents" && openIncidents > 0 && (
                  <span className="relative z-10 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[10px] font-mono-tech font-semibold rounded-full bg-[#E11D2E] text-white leading-none">
                    {openIncidents}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Right controls */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-zinc-100 text-zinc-700">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-[11px] font-mono-tech font-semibold tracking-wider">
              15s AUTO
            </span>
          </div>

          <button
            type="button"
            onClick={() => onRefresh?.()}
            aria-label="Refresh telemetry"
            title="Refresh telemetry"
            className="p-2 rounded-full text-zinc-700 hover:text-[#0A0A0C] hover:bg-zinc-100 transition-colors cursor-pointer"
          >
            <RefreshCw
              className={`w-4 h-4 ${isRefreshing ? "animate-spin text-[#E11D2E]" : ""}`}
            />
          </button>

          <button
            type="button"
            onClick={() => onOpenCreateModal?.()}
            className="bg-[#E11D2E] hover:bg-[#c81726] text-white rounded-full font-medium text-xs sm:text-sm px-3.5 py-1.5 flex items-center gap-1 transition-colors cursor-pointer shadow-sm"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Endpoint</span>
          </button>
        </div>
      </nav>
    </header>
  );
}
