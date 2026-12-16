const BASE_URL = import.meta.env.VITE_API_BASE_URL || "/api";

/**
 * Performs an HTTP request against the PulseWatch API and extracts structured error info.
 */
async function request(path, options = {}) {
  const { headers, body, ...rest } = options;

  const response = await fetch(`${BASE_URL}${path}`, {
    ...rest,
    headers: {
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...headers,
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok || payload?.success === false) {
    const baseMessage =
      payload?.message || `Request failed with HTTP ${response.status}`;
    const error = new Error(baseMessage);
    error.status = response.status;
    error.errors = Array.isArray(payload?.errors) ? payload.errors : [];
    throw error;
  }

  return payload;
}

export function fetchOverview() {
  return request("/monitors/overview");
}

export function fetchMonitorDetails(id) {
  return request(`/monitors/${id}`);
}

export function createMonitor(payload) {
  return request("/monitors", {
    method: "POST",
    body: payload,
  });
}

export function inspectEndpoints(payload) {
  return request("/endpoints/inspect", {
    method: "POST",
    body: payload,
  });
}

export function createEndpointsBatch(endpoints) {
  return request("/endpoints/batch", {
    method: "POST",
    body: { endpoints },
  });
}

export function pingMonitorNow(id) {
  return request(`/monitors/${id}/ping`, {
    method: "POST",
  });
}

export function toggleMonitor(id) {
  return request(`/monitors/${id}/toggle`, {
    method: "PATCH",
  });
}

export function deleteMonitor(id) {
  return request(`/monitors/${id}`, {
    method: "DELETE",
  });
}

export function fetchIncidents(status) {
  const query = status ? `?status=${encodeURIComponent(status)}` : "";
  return request(`/incidents${query}`);
}

export function resolveIncident(id) {
  return request(`/incidents/${id}/resolve`, {
    method: "PATCH",
  });
}
