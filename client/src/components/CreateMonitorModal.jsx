import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle, Loader2, X } from "lucide-react";
import { createMonitor } from "../api/pulseApi.js";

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

export default function CreateMonitorModal({ isOpen, onClose, onCreated }) {
  const [formData, setFormData] = useState(INITIAL_FORM);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [fieldErrors, setFieldErrors] = useState([]);

  useEffect(() => {
    if (!isOpen) return undefined;

    const handleKeyDown = (e) => {
      if (e.key === "Escape" && !isSubmitting) {
        onClose?.();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, isSubmitting, onClose]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSubmit = async (e) => {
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
      setFormData(INITIAL_FORM);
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
            if (!isSubmitting) onClose?.();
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
            className="obsidian-card max-w-lg w-full rounded-2xl p-6 shadow-2xl space-y-5"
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
                disabled={isSubmitting}
                onClick={() => onClose?.()}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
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

            <form onSubmit={handleSubmit} className="space-y-4">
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
                  onClick={() => onClose?.()}
                  className="px-4 py-2.5 rounded-xl bg-[#0A0A0C] border border-[#222228] text-xs font-medium text-zinc-300 hover:text-white transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2.5 rounded-xl bg-[#E11D2E] hover:bg-[#c81726] disabled:opacity-60 text-white text-xs sm:text-sm font-medium flex items-center gap-2 transition-colors cursor-pointer"
                >
                  {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Deploy &amp; Run Baseline Ping</span>
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
