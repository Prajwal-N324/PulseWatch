import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  CheckSquare,
  KeyRound,
  Loader2,
  Radar,
  Square,
  X,
} from "lucide-react";
import {
  createEndpointsBatch,
  createMonitor,
  inspectEndpoints,
} from "../api/pulseApi.js";

const INITIAL_FORM = {
  name: "",
  url: "",
  method: "GET",
  expectedStatus: 200,
  maxLatencyMs: 800,
  intervalSeconds: 60,
};

const INTERVAL_OPTIONS = [
  { value: 15, label: "15s" },
  { value: 30, label: "30s" },
  { value: 60, label: "60s" },
  { value: 120, label: "120s" },
  { value: 300, label: "300s" },
];

const SMART_INPUT_HINTS = [
  {
    id: "url",
    label: "Live Endpoint URL",
    placeholder: "https://api.example.com/health",
  },
  {
    id: "github",
    label: "GitHub Repo Link",
    placeholder: "https://github.com/owner/repo",
  },
  {
    id: "env",
    label: "API Key / .env Variables",
    placeholder:
      "AIzaSy... (or multi-line .env):\nGEMINI_API_KEY=AIza...\nGROQ_API_KEY=gsk_...\nDATABASE_URL=postgres://user:pass@host:5432/db",
  },
];

export default function CreateMonitorModal({ isOpen, onClose, onCreated }) {
  const [mode, setMode] = useState("smart");
  const [smartHint, setSmartHint] = useState("env");
  const [formData, setFormData] = useState(INITIAL_FORM);

  // Smart Target Inspector state
  const [rawInput, setRawInput] = useState("");
  const [customUrl, setCustomUrl] = useState("");
  const [authType, setAuthType] = useState("bearer");
  const [headerName, setHeaderName] = useState("");
  const [inspectedTargets, setInspectedTargets] = useState([]);
  const [skippedEntries, setSkippedEntries] = useState([]);
  const [selectedIndices, setSelectedIndices] = useState([]);
  const [isInspecting, setIsInspecting] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [fieldErrors, setFieldErrors] = useState([]);

  const resetAll = useCallback(() => {
    setFormData(INITIAL_FORM);
    setRawInput("");
    setCustomUrl("");
    setAuthType("bearer");
    setHeaderName("");
    setInspectedTargets([]);
    setSkippedEntries([]);
    setSelectedIndices([]);
    setErrorMsg("");
    setFieldErrors([]);
  }, []);

  const handleClose = () => {
    resetAll();
    onClose?.();
  };

  useEffect(() => {
    if (!isOpen) return undefined;

    const handleKeyDown = (e) => {
      if (e.key === "Escape" && !isSubmitting && !isInspecting) {
        resetAll();
        onClose?.();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, isSubmitting, isInspecting, onClose, resetAll]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleInspect = async (e) => {
    e.preventDefault();
    setErrorMsg("");
    setFieldErrors([]);
    setInspectedTargets([]);
    setSkippedEntries([]);
    setIsInspecting(true);

    try {
      const payload = {
        rawInput: rawInput.trim(),
        ...(customUrl.trim() ? { customUrl: customUrl.trim(), authType } : {}),
        ...(customUrl.trim() && headerName.trim()
          ? { headerName: headerName.trim() }
          : {}),
      };

      const res = await inspectEndpoints(payload);
      const targets = res.data?.targets || [];
      setInspectedTargets(targets);
      setSkippedEntries(res.data?.skipped || []);
      setSelectedIndices(targets.map((_, idx) => idx));
    } catch (err) {
      setErrorMsg(err?.message || "Failed to inspect target input.");
      setFieldErrors(Array.isArray(err?.errors) ? err.errors : []);
    } finally {
      setIsInspecting(false);
    }
  };

  const toggleTargetSelection = (idx) => {
    setSelectedIndices((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  };

  const handleDeploySelected = async () => {
    const chosen = inspectedTargets.filter((_, idx) =>
      selectedIndices.includes(idx)
    );
    if (chosen.length === 0) {
      setErrorMsg("Select at least one inspected target to deploy.");
      return;
    }

    setErrorMsg("");
    setFieldErrors([]);
    setIsSubmitting(true);

    try {
      const sanitizeTarget = (t) => ({
        name: t.name,
        url: t.url,
        method: t.method || "GET",
        expectedStatus: Number(t.expectedStatus || 200),
        maxLatencyMs: Number(t.maxLatencyMs || 800),
        intervalSeconds: Number(t.intervalSeconds || 60),
        checkMode: t.checkMode || "http",
        sourceLabel: t.sourceLabel || null,
        authType: t.authType || "none",
        headerName: t.headerName || null,
        ...(t.credential ? { credential: t.credential } : {}),
      });

      const payloads = chosen.map(sanitizeTarget);

      // Clear raw credential inputs from component state immediately on submission
      setRawInput("");
      setInspectedTargets((prev) =>
        prev.map((item) => ({ ...item, credential: null }))
      );

      let result;
      if (payloads.length === 1) {
        result = await createMonitor(payloads[0]);
      } else {
        result = await createEndpointsBatch(payloads);
      }

      resetAll();
      onCreated?.(result);
      onClose?.();
    } catch (err) {
      setErrorMsg(err?.message || "Failed to deploy inspected targets.");
      setFieldErrors(Array.isArray(err?.errors) ? err.errors : []);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleManualSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg("");
    setFieldErrors([]);
    setIsSubmitting(true);

    try {
      const payload = {
        name: formData.name.trim(),
        url: formData.url.trim(),
        method: formData.method,
        expectedStatus: Number(formData.expectedStatus),
        maxLatencyMs: Number(formData.maxLatencyMs),
        intervalSeconds: Number(formData.intervalSeconds),
      };

      const result = await createMonitor(payload);
      resetAll();
      onCreated?.(result);
      onClose?.();
    } catch (err) {
      setErrorMsg(err?.message || "Failed to deploy endpoint monitor.");
      setFieldErrors(Array.isArray(err?.errors) ? err.errors : []);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={() => {
            if (!isSubmitting && !isInspecting) handleClose();
          }}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.2 }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-monitor-title"
            className="obsidian-card max-w-2xl w-full max-h-[90vh] overflow-y-auto rounded-2xl p-6 shadow-2xl space-y-5"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[11px] font-mono-tech uppercase tracking-widest text-[#E11D2E]">
                  SLA TELEMETRY PROVISIONING
                </p>
                <h2
                  id="create-monitor-title"
                  className="text-lg font-bold text-[#F4F4F6] mt-1"
                >
                  Deploy New Endpoint Monitor
                </h2>
              </div>

              <button
                type="button"
                disabled={isSubmitting || isInspecting}
                onClick={handleClose}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Mode tabs */}
            <div className="flex items-center gap-2 p-1 rounded-xl bg-[#0A0A0C] border border-[#222228]">
              <button
                type="button"
                onClick={() => {
                  setMode("smart");
                  setErrorMsg("");
                  setFieldErrors([]);
                }}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  mode === "smart"
                    ? "bg-white text-[#0A0A0C]"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                <Radar className="w-3.5 h-3.5" />
                <span>Smart Target Inspector (.env / GitHub / Key)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("manual");
                  setErrorMsg("");
                  setFieldErrors([]);
                }}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  mode === "manual"
                    ? "bg-white text-[#0A0A0C]"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                Manual HTTP Config
              </button>
            </div>

            {errorMsg && (
              <div className="rounded-xl bg-[#E11D2E]/10 border border-[#E11D2E]/40 p-3.5 text-xs text-[#F4F4F6] space-y-1.5">
                <div className="flex items-center gap-2 font-medium text-[#E11D2E]">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
                {fieldErrors.length > 0 && (
                  <ul className="list-disc list-inside text-zinc-300 font-mono-tech space-y-0.5 pl-1">
                    {fieldErrors.map((fe, idx) => (
                      <li key={`${fe.field}-${idx}`}>
                        {fe.field ? `${fe.field}: ` : ""}
                        {fe.message}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {mode === "smart" ? (
              <div className="space-y-4">
                <form onSubmit={handleInspect} className="space-y-3.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {SMART_INPUT_HINTS.map((hint) => (
                      <button
                        key={hint.id}
                        type="button"
                        onClick={() => setSmartHint(hint.id)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-mono-tech border transition-colors cursor-pointer ${
                          smartHint === hint.id
                            ? "bg-white/10 text-[#F4F4F6] border-zinc-500"
                            : "bg-[#0A0A0C] text-zinc-400 border-[#222228] hover:text-zinc-200"
                        }`}
                      >
                        {hint.label}
                      </button>
                    ))}
                  </div>

                  <div>
                    <label
                      htmlFor="smart-raw-input"
                      className="block text-xs font-mono-tech uppercase tracking-wider text-zinc-400 mb-1.5"
                    >
                      Paste URL, GitHub Repo, API Key, or .env Block
                    </label>
                    <textarea
                      id="smart-raw-input"
                      rows={4}
                      required
                      value={rawInput}
                      onChange={(e) => setRawInput(e.target.value)}
                      placeholder={
                        SMART_INPUT_HINTS.find((h) => h.id === smartHint)
                          ?.placeholder
                      }
                      className="w-full rounded-xl bg-[#0A0A0C] border border-[#222228] focus:border-zinc-500 focus:outline-none px-3.5 py-2.5 text-xs font-mono-tech text-[#F4F4F6] placeholder:text-zinc-600"
                    />
                    <p className="text-[11px] text-zinc-500 mt-1 flex items-center gap-1.5">
                      <KeyRound className="w-3 h-3 text-zinc-400" />
                      <span>
                        Credentials are encrypted with AES-256-GCM before storage
                        and masked in all UI views.
                      </span>
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-1">
                      <label
                        htmlFor="smart-custom-url"
                        className="block text-[11px] font-mono-tech uppercase tracking-wider text-zinc-500 mb-1"
                      >
                        Custom URL (Optional)
                      </label>
                      <input
                        id="smart-custom-url"
                        type="url"
                        value={customUrl}
                        onChange={(e) => setCustomUrl(e.target.value)}
                        placeholder="https://api.example.com"
                        className="w-full rounded-xl bg-[#0A0A0C] border border-[#222228] focus:border-zinc-500 focus:outline-none px-3 py-2 text-xs font-mono-tech text-[#F4F4F6] placeholder:text-zinc-600"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="smart-auth-type"
                        className="block text-[11px] font-mono-tech uppercase tracking-wider text-zinc-500 mb-1"
                      >
                        Auth Injection
                      </label>
                      <select
                        id="smart-auth-type"
                        value={authType}
                        onChange={(e) => setAuthType(e.target.value)}
                        className="w-full rounded-xl bg-[#0A0A0C] border border-[#222228] focus:border-zinc-500 focus:outline-none px-3 py-2 text-xs font-mono-tech text-[#F4F4F6]"
                      >
                        <option value="bearer">Bearer Token</option>
                        <option value="header">Custom Header</option>
                        <option value="query">Query Param</option>
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="smart-header-name"
                        className="block text-[11px] font-mono-tech uppercase tracking-wider text-zinc-500 mb-1"
                      >
                        Header / Param Name
                      </label>
                      <input
                        id="smart-header-name"
                        type="text"
                        value={headerName}
                        onChange={(e) => setHeaderName(e.target.value)}
                        placeholder="x-api-key"
                        className="w-full rounded-xl bg-[#0A0A0C] border border-[#222228] focus:border-zinc-500 focus:outline-none px-3 py-2 text-xs font-mono-tech text-[#F4F4F6] placeholder:text-zinc-600"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={isInspecting || !rawInput.trim()}
                      className="px-4 py-2 rounded-xl bg-white text-[#0A0A0C] hover:bg-zinc-200 disabled:opacity-60 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      {isInspecting && (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E11D2E]" />
                      )}
                      <span>
                        {isInspecting
                          ? "Resolving & Probing..."
                          : "Inspect & Probe Targets"}
                      </span>
                    </button>
                  </div>
                </form>

                {inspectedTargets.length > 0 && (
                  <div className="space-y-2.5 pt-2 border-t border-[#222228]">
                    <div className="text-xs font-mono-tech uppercase tracking-wider text-zinc-400">
                      Resolved Targets ({inspectedTargets.length})
                    </div>

                    <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                      {inspectedTargets.map((target, idx) => {
                        const checked = selectedIndices.includes(idx);
                        const ok = target.probeResult?.isSuccess;
                        return (
                          <div
                            key={`${target.name}-${idx}`}
                            onClick={() => toggleTargetSelection(idx)}
                            className={`rounded-xl border p-3 flex items-start justify-between gap-3 cursor-pointer transition-colors ${
                              checked
                                ? "bg-[#0A0A0C] border-zinc-500"
                                : "bg-[#0A0A0C]/50 border-[#222228] opacity-60"
                            }`}
                          >
                            <div className="flex items-start gap-2.5 min-w-0">
                              {checked ? (
                                <CheckSquare className="w-4 h-4 text-[#E11D2E] shrink-0 mt-0.5" />
                              ) : (
                                <Square className="w-4 h-4 text-zinc-500 shrink-0 mt-0.5" />
                              )}
                              <div className="min-w-0 space-y-0.5">
                                <div className="text-xs font-semibold text-[#F4F4F6] flex items-center gap-2 flex-wrap">
                                  <span>{target.name}</span>
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-mono-tech bg-white/[0.06] text-zinc-300">
                                    {target.checkMode}
                                  </span>
                                </div>
                                <div className="text-[11px] font-mono-tech text-zinc-400 truncate">
                                  {target.url}
                                </div>
                                {target.sourceLabel &&
                                  target.sourceLabel !== target.url && (
                                    <div className="text-[10px] font-mono-tech text-zinc-500 truncate">
                                      Source: {target.sourceLabel}
                                    </div>
                                  )}
                                {target.maskedCredential && (
                                  <div className="text-[10px] font-mono-tech text-zinc-500">
                                    Secret: {target.maskedCredential}
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="text-right font-mono-tech shrink-0">
                              <span
                                className={`text-[11px] font-semibold ${
                                  ok ? "text-emerald-400" : "text-[#E11D2E]"
                                }`}
                              >
                                {target.probeResult?.statusCode ??
                                  (ok ? "TCP OK" : "FAIL")}
                              </span>
                              <div className="text-[10px] text-zinc-400">
                                {target.probeResult?.latencyMs ?? 0}ms
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {skippedEntries.length > 0 && (
                      <div className="text-[11px] font-mono-tech text-zinc-500">
                        Skipped {skippedEntries.length} non-probe variable(s):{" "}
                        {skippedEntries.map((s) => s.key).join(", ")}
                      </div>
                    )}

                    <div className="flex items-center justify-end gap-2.5 pt-2">
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={handleClose}
                        className="px-4 py-2.5 rounded-xl bg-[#0A0A0C] border border-[#222228] text-xs font-medium text-zinc-300 hover:text-white transition-colors cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={isSubmitting || selectedIndices.length === 0}
                        onClick={handleDeploySelected}
                        className="px-5 py-2.5 rounded-xl bg-[#E11D2E] hover:bg-[#c81726] disabled:opacity-60 text-white text-xs sm:text-sm font-medium flex items-center gap-2 transition-colors cursor-pointer"
                      >
                        {isSubmitting && (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        )}
                        <span>
                          Deploy {selectedIndices.length} Encrypted Monitor
                          {selectedIndices.length === 1 ? "" : "s"}
                        </span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <form onSubmit={handleManualSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="monitor-name"
                    className="block text-xs font-mono-tech uppercase tracking-wider text-zinc-400 mb-1.5"
                  >
                    Endpoint Name
                  </label>
                  <input
                    id="monitor-name"
                    name="name"
                    type="text"
                    required
                    value={formData.name}
                    onChange={handleChange}
                    placeholder="Core Payment Gateway"
                    className="w-full rounded-xl bg-[#0A0A0C] border border-[#222228] focus:border-zinc-500 focus:outline-none px-3.5 py-2.5 text-sm text-[#F4F4F6] placeholder:text-zinc-600"
                  />
                </div>

                <div>
                  <label
                    htmlFor="monitor-url"
                    className="block text-xs font-mono-tech uppercase tracking-wider text-zinc-400 mb-1.5"
                  >
                    Target URL
                  </label>
                  <input
                    id="monitor-url"
                    name="url"
                    type="url"
                    required
                    value={formData.url}
                    onChange={handleChange}
                    placeholder="https://api.example.com/health"
                    className="w-full rounded-xl bg-[#0A0A0C] border border-[#222228] focus:border-zinc-500 focus:outline-none px-3.5 py-2.5 text-sm font-mono-tech text-[#F4F4F6] placeholder:text-zinc-600"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="monitor-method"
                      className="block text-xs font-mono-tech uppercase tracking-wider text-zinc-400 mb-1.5"
                    >
                      HTTP Method
                    </label>
                    <select
                      id="monitor-method"
                      name="method"
                      value={formData.method}
                      onChange={handleChange}
                      className="w-full rounded-xl bg-[#0A0A0C] border border-[#222228] focus:border-zinc-500 focus:outline-none px-3.5 py-2.5 text-sm font-mono-tech text-[#F4F4F6]"
                    >
                      <option value="GET">GET</option>
                      <option value="HEAD">HEAD</option>
                      <option value="POST">POST</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="monitor-status"
                      className="block text-xs font-mono-tech uppercase tracking-wider text-zinc-400 mb-1.5"
                    >
                      Expected HTTP Status
                    </label>
                    <input
                      id="monitor-status"
                      name="expectedStatus"
                      type="number"
                      min={100}
                      max={599}
                      required
                      value={formData.expectedStatus}
                      onChange={handleChange}
                      className="w-full rounded-xl bg-[#0A0A0C] border border-[#222228] focus:border-zinc-500 focus:outline-none px-3.5 py-2.5 text-sm font-mono-tech text-[#F4F4F6]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="monitor-latency"
                      className="block text-xs font-mono-tech uppercase tracking-wider text-zinc-400 mb-1.5"
                    >
                      Max Latency SLA (ms)
                    </label>
                    <input
                      id="monitor-latency"
                      name="maxLatencyMs"
                      type="number"
                      min={50}
                      max={10000}
                      required
                      value={formData.maxLatencyMs}
                      onChange={handleChange}
                      className="w-full rounded-xl bg-[#0A0A0C] border border-[#222228] focus:border-zinc-500 focus:outline-none px-3.5 py-2.5 text-sm font-mono-tech text-[#F4F4F6]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="monitor-interval"
                      className="block text-xs font-mono-tech uppercase tracking-wider text-zinc-400 mb-1.5"
                    >
                      Poll Interval
                    </label>
                    <select
                      id="monitor-interval"
                      name="intervalSeconds"
                      value={formData.intervalSeconds}
                      onChange={handleChange}
                      className="w-full rounded-xl bg-[#0A0A0C] border border-[#222228] focus:border-zinc-500 focus:outline-none px-3.5 py-2.5 text-sm font-mono-tech text-[#F4F4F6]"
                    >
                      {INTERVAL_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={handleClose}
                    className="px-4 py-2.5 rounded-xl bg-[#0A0A0C] border border-[#222228] text-xs font-medium text-zinc-300 hover:text-white transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-5 py-2.5 rounded-xl bg-[#E11D2E] hover:bg-[#c81726] disabled:opacity-60 text-white text-xs sm:text-sm font-medium flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    {isSubmitting && (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    )}
                    <span>Deploy &amp; Run Baseline Ping</span>
                  </button>
                </div>
              </form>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
