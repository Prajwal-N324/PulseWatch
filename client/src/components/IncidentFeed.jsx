import { useEffect, useState } from "react";
import { CheckCircle2, Clock, Loader2, ShieldAlert } from "lucide-react";

const INCIDENT_FILTERS = ["ALL", "OPEN", "RESOLVED"];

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

export default function IncidentFeed({
  incidents = [],
  statusFilter = "ALL",
  onChangeStatusFilter,
  resolvingId = null,
  onResolveIncident,
}) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 5000);
    return () => clearInterval(timer);
  }, []);

  const filteredIncidents = incidents.filter((inc) => {
    if (statusFilter === "ALL") return true;
    return inc.status === statusFilter;
  });

  return (
    <section aria-label="Incident Triage Feed" className="space-y-4">
      {/* Filter pills */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {INCIDENT_FILTERS.map((filter) => {
            const active = statusFilter === filter;
            const count =
              filter === "ALL"
                ? incidents.length
                : incidents.filter((i) => i.status === filter).length;

            return (
              <button
                key={filter}
                type="button"
                onClick={() => onChangeStatusFilter?.(filter)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-mono-tech font-medium border transition-all cursor-pointer flex items-center gap-2 ${
                  active
                    ? "bg-white text-[#0A0A0C] border-white"
                    : "bg-[#111114] text-zinc-400 border-[#222228] hover:text-white hover:border-zinc-600"
                }`}
              >
                <span>{filter}</span>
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

      {/* Incident cards list */}
      {filteredIncidents.length === 0 ? (
        <div className="obsidian-card rounded-2xl p-8 text-center space-y-2">
          <CheckCircle2 className="w-6 h-6 text-emerald-400 mx-auto" />
          <p className="text-sm font-medium text-[#F4F4F6]">
            No {statusFilter === "ALL" ? "" : statusFilter.toLowerCase()}{" "}
            incidents found
          </p>
          <p className="text-xs font-mono-tech text-zinc-500">
            All monitored endpoints are clear under this filter.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredIncidents.map((incident) => {
            const isOpen = incident.status === "OPEN";
            const isResolving = resolvingId === incident._id;
            const durationMs = isOpen
              ? Math.max(1000, nowMs - new Date(incident.startedAt).getTime())
              : incident.durationMs;

            return (
              <article
                key={incident._id}
                className={`obsidian-card rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                  isOpen ? "!border-[#E11D2E]/45" : ""
                }`}
              >
                <div className="space-y-2 min-w-0">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    {isOpen ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-mono-tech font-semibold bg-[#E11D2E]/15 text-[#E11D2E] border border-[#E11D2E]/40">
                        <span className="h-1.5 w-1.5 rounded-full bg-[#E11D2E] animate-pulse" />
                        OPEN
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-mono-tech font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/35">
                        RESOLVED
                      </span>
                    )}

                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-mono-tech font-semibold border ${
                        incident.type === "DOWNTIME"
                          ? "bg-[#E11D2E]/10 text-[#E11D2E] border-[#E11D2E]/30"
                          : "bg-amber-400/10 text-amber-400 border-amber-400/30"
                      }`}
                    >
                      {incident.type}
                    </span>

                    <h3 className="text-sm sm:text-base font-semibold text-[#F4F4F6] truncate">
                      {incident.monitorName}
                    </h3>
                  </div>

                  <p className="text-xs font-mono-tech text-zinc-300 break-words">
                    {incident.reason}
                  </p>

                  <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[11px] font-mono-tech text-zinc-500">
                    <span>Started: {formatTimestamp(incident.startedAt)}</span>
                    {incident.resolvedAt && (
                      <span>
                        Resolved: {formatTimestamp(incident.resolvedAt)}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 text-zinc-300">
                      <Clock className="w-3 h-3 text-zinc-400" />
                      Duration: {formatDuration(durationMs)}
                    </span>
                  </div>
                </div>

                {isOpen && (
                  <div className="shrink-0">
                    <button
                      type="button"
                      disabled={isResolving}
                      onClick={() => onResolveIncident?.(incident._id)}
                      className="px-4 py-2 rounded-xl bg-white text-[#0A0A0C] hover:bg-zinc-200 disabled:opacity-60 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      {isResolving ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E11D2E]" />
                      ) : (
                        <ShieldAlert className="w-3.5 h-3.5 text-[#E11D2E]" />
                      )}
                      <span>
                        {isResolving ? "Resolving..." : "Resolve Incident"}
                      </span>
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
