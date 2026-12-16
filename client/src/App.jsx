import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, Loader2, Plus, X } from "lucide-react";
import {
  deleteMonitor,
  fetchIncidents,
  fetchOverview,
  pingMonitorNow,
  resolveIncident,
  toggleMonitor,
} from "./api/pulseApi.js";
import Navbar from "./components/Navbar.jsx";
import FleetKpiStrip from "./components/FleetKpiStrip.jsx";
import TelemetryCore from "./components/TelemetryCore.jsx";
import MonitorCard from "./components/MonitorCard.jsx";
import CreateMonitorModal from "./components/CreateMonitorModal.jsx";
import MonitorInspectorDrawer from "./components/MonitorInspectorDrawer.jsx";
import IncidentFeed from "./components/IncidentFeed.jsx";

const STATUS_FILTERS = ["ALL", "UP", "DEGRADED", "DOWN"];
const POLL_INTERVAL_MS = 15000;

export default function App() {
  const [activeTab, setActiveTab] = useState("Overview");
  const [fleet, setFleet] = useState(null);
  const [monitors, setMonitors] = useState([]);
  const [incidents, setIncidents] = useState([]);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [incidentFilter, setIncidentFilter] = useState("ALL");
  const [pingingId, setPingingId] = useState(null);
  const [resolvingId, setResolvingId] = useState(null);
  const [inspectedMonitorId, setInspectedMonitorId] = useState(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorBanner, setErrorBanner] = useState("");

  const loadTelemetry = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setIsRefreshing(true);
    }

    try {
      const [overviewRes, incidentsRes] = await Promise.all([
        fetchOverview(),
        fetchIncidents(),
      ]);
      setFleet(overviewRes.data?.fleet || null);
      setMonitors(overviewRes.data?.monitors || []);
      setIncidents(incidentsRes.data || []);
      setErrorBanner("");
    } catch (err) {
      setErrorBanner(
        err?.message || "Unable to reach PulseWatch telemetry API."
      );
    } finally {
      setLoading(false);
      if (!silent) {
        setIsRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    let active = true;

    const initialFetch = async () => {
      try {
        const [overviewRes, incidentsRes] = await Promise.all([
          fetchOverview(),
          fetchIncidents(),
        ]);
        if (!active) return;
        setFleet(overviewRes.data?.fleet || null);
        setMonitors(overviewRes.data?.monitors || []);
        setIncidents(incidentsRes.data || []);
        setErrorBanner("");
      } catch (err) {
        if (!active) return;
        setErrorBanner(
          err?.message || "Unable to reach PulseWatch telemetry API."
        );
      } finally {
        if (active) setLoading(false);
      }
    };

    initialFetch();
    const timer = setInterval(() => {
      loadTelemetry({ silent: true });
    }, POLL_INTERVAL_MS);

    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [loadTelemetry]);

  const filteredMonitors = useMemo(() => {
    if (statusFilter === "ALL") return monitors;
    return monitors.filter((m) => m.status === statusFilter);
  }, [monitors, statusFilter]);

  const handleSelectTab = (tab) => {
    const normalized = String(tab).toLowerCase();
    if (normalized === "monitors") setActiveTab("Monitors");
    else if (normalized === "incidents") setActiveTab("Incidents");
    else setActiveTab("Overview");
  };

  const handlePingNow = async (id) => {
    setPingingId(id);
    setErrorBanner("");
    try {
      await pingMonitorNow(id);
      await loadTelemetry({ silent: true });
    } catch (err) {
      setErrorBanner(err?.message || "Failed to execute manual ping.");
    } finally {
      setPingingId(null);
    }
  };

  const handleToggleActive = async (id) => {
    setErrorBanner("");
    try {
      await toggleMonitor(id);
      await loadTelemetry({ silent: true });
    } catch (err) {
      setErrorBanner(err?.message || "Failed to update monitor state.");
    }
  };

  const handleDelete = async (id) => {
    setErrorBanner("");
    try {
      await deleteMonitor(id);
      if (inspectedMonitorId === id) {
        setInspectedMonitorId(null);
      }
      await loadTelemetry({ silent: true });
    } catch (err) {
      setErrorBanner(err?.message || "Failed to delete monitor.");
    }
  };

  const handleResolveIncident = async (id) => {
    setResolvingId(id);
    setErrorBanner("");
    try {
      await resolveIncident(id);
      await loadTelemetry({ silent: true });
    } catch (err) {
      setErrorBanner(err?.message || "Failed to resolve incident.");
    } finally {
      setResolvingId(null);
    }
  };

  const handleCreated = async () => {
    await loadTelemetry({ silent: true });
  };

  const openIncidentCount =
    fleet?.openIncidents ??
    incidents.filter((inc) => inc.status === "OPEN").length;

  return (
    <div className="min-h-screen bg-[#0A0A0C] text-[#F4F4F6] pb-16">
      <Navbar
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        openIncidents={openIncidentCount}
        isRefreshing={isRefreshing}
        onRefresh={() => loadTelemetry()}
        onOpenCreateModal={() => setIsCreateOpen(true)}
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-8 space-y-6">
        {errorBanner && (
          <div
            role="alert"
            className="rounded-2xl bg-[#E11D2E]/10 border border-[#E11D2E]/45 px-4 py-3 flex items-center justify-between gap-3 text-xs font-mono-tech text-[#F4F4F6]"
          >
            <div className="flex items-center gap-2.5 text-[#E11D2E]">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorBanner("")}
              aria-label="Dismiss error"
              className="p-1 rounded-lg text-zinc-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {loading ? (
          <div className="py-28 flex flex-col items-center justify-center gap-3 text-zinc-400">
            <Loader2 className="w-7 h-7 animate-spin text-[#E11D2E]" />
            <span className="text-xs font-mono-tech uppercase tracking-widest">
              Synchronizing Fleet Telemetry...
            </span>
          </div>
        ) : (
          <>
            {activeTab === "Overview" && (
              <div className="space-y-6">
                <FleetKpiStrip fleet={fleet} />

                <TelemetryCore
                  fleet={fleet || {}}
                  monitors={monitors}
                  statusFilter={statusFilter}
                  onFilterStatus={setStatusFilter}
                  onInspectMonitor={(id) => setInspectedMonitorId(id)}
                />

                <section aria-label="Endpoints Grid" className="space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <h2 className="text-sm font-mono-tech uppercase tracking-wider text-zinc-400">
                      {statusFilter === "ALL"
                        ? `All Endpoints (${filteredMonitors.length})`
                        : `${statusFilter} Endpoints (${filteredMonitors.length})`}
                    </h2>
                    {statusFilter !== "ALL" && (
                      <button
                        type="button"
                        onClick={() => setStatusFilter("ALL")}
                        className="text-xs font-mono-tech text-zinc-400 hover:text-white underline cursor-pointer"
                      >
                        Reset filter
                      </button>
                    )}
                  </div>

                  {filteredMonitors.length === 0 ? (
                    <div className="obsidian-card rounded-2xl p-8 text-center text-xs font-mono-tech text-zinc-500">
                      No endpoints match status &ldquo;{statusFilter}&rdquo;.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                      {filteredMonitors.map((monitor) => (
                        <MonitorCard
                          key={monitor._id}
                          monitor={monitor}
                          isPinging={pingingId === monitor._id}
                          onPingNow={handlePingNow}
                          onInspect={(id) => setInspectedMonitorId(id)}
                          onToggleActive={handleToggleActive}
                          onDelete={handleDelete}
                        />
                      ))}
                    </div>
                  )}
                </section>

                <section
                  aria-label="Active and Recent Incidents"
                  className="space-y-4 pt-2"
                >
                  <div className="flex items-center justify-between gap-3">
                    <h2 className="text-sm font-mono-tech uppercase tracking-wider text-zinc-400">
                      Active &amp; Recent Incidents
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab("Incidents")}
                      className="text-xs font-mono-tech text-zinc-400 hover:text-white cursor-pointer"
                    >
                      Open Incident Triage →
                    </button>
                  </div>

                  <IncidentFeed
                    incidents={incidents.slice(0, 5)}
                    statusFilter={incidentFilter}
                    onChangeStatusFilter={setIncidentFilter}
                    resolvingId={resolvingId}
                    onResolveIncident={handleResolveIncident}
                  />
                </section>
              </div>
            )}

            {activeTab === "Monitors" && (
              <div className="space-y-6">
                <FleetKpiStrip fleet={fleet} />

                <section aria-label="All Monitored Endpoints" className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      {STATUS_FILTERS.map((status) => {
                        const active = statusFilter === status;
                        return (
                          <button
                            key={status}
                            type="button"
                            onClick={() => setStatusFilter(status)}
                            className={`px-3.5 py-1.5 rounded-full text-xs font-mono-tech font-medium border transition-all cursor-pointer ${
                              active
                                ? "bg-white text-[#0A0A0C] border-white"
                                : "bg-[#111114] text-zinc-400 border-[#222228] hover:text-white hover:border-zinc-600"
                            }`}
                          >
                            {status}
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={() => setIsCreateOpen(true)}
                      className="px-4 py-2 rounded-full bg-[#E11D2E] hover:bg-[#c81726] text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>New Endpoint</span>
                    </button>
                  </div>

                  {filteredMonitors.length === 0 ? (
                    <div className="obsidian-card rounded-2xl p-8 text-center text-xs font-mono-tech text-zinc-500">
                      No endpoints match status &ldquo;{statusFilter}&rdquo;.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                      {filteredMonitors.map((monitor) => (
                        <MonitorCard
                          key={monitor._id}
                          monitor={monitor}
                          isPinging={pingingId === monitor._id}
                          onPingNow={handlePingNow}
                          onInspect={(id) => setInspectedMonitorId(id)}
                          onToggleActive={handleToggleActive}
                          onDelete={handleDelete}
                        />
                      ))}
                    </div>
                  )}
                </section>
              </div>
            )}

            {activeTab === "Incidents" && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h1 className="text-xl font-bold text-[#F4F4F6]">
                      Incident Triage Feed
                    </h1>
                    <p className="text-xs font-mono-tech text-zinc-400 mt-0.5">
                      Auto-reconciled DOWNTIME and LATENCY_SPIKE alerts across
                      all SLA probes.
                    </p>
                  </div>
                </div>

                <IncidentFeed
                  incidents={incidents}
                  statusFilter={incidentFilter}
                  onChangeStatusFilter={setIncidentFilter}
                  resolvingId={resolvingId}
                  onResolveIncident={handleResolveIncident}
                />
              </div>
            )}
          </>
        )}
      </main>

      <CreateMonitorModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onCreated={handleCreated}
      />

      <MonitorInspectorDrawer
        monitorId={inspectedMonitorId}
        onClose={() => setInspectedMonitorId(null)}
        onPingSuccess={() => loadTelemetry({ silent: true })}
      />
    </div>
  );
}
