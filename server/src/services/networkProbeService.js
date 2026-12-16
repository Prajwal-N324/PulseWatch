import dns from "node:dns";
import net from "node:net";
import { performance } from "node:perf_hooks";
import { redactSensitiveText } from "../utils/cryptoVault.js";

const DEFAULT_DB_PORTS = {
  postgres: 5432,
  postgresql: 5432,
  mysql: 3306,
  mongodb: 27017,
  "mongodb+srv": 27017,
  redis: 6379,
  rediss: 6379,
  tcp: 5432,
};

function ensureSrvDnsFallback() {
  const dnsServers = dns.getServers();
  if (dnsServers.length === 1 && dnsServers[0] === "127.0.0.1") {
    dns.setServers(["8.8.8.8", "1.1.1.1"]);
  }
}

/**
 * Extracts scheme, host, and port from a database URI or tcp:// target without returning credentials.
 * @param {string} rawUri
 */
export function parseDbTarget(rawUri) {
  const cleaned = String(rawUri || "").trim().replace(/^jdbc:/i, "");
  const schemeMatch = cleaned.match(/^([a-zA-Z][a-zA-Z0-9+.-]*):\/\//);
  if (!schemeMatch) {
    throw new Error("Invalid database or TCP URI");
  }

  const scheme = schemeMatch[1].toLowerCase();
  const isSrv = scheme === "mongodb+srv";

  // Extract authority without exposing userinfo to downstream logs
  const withoutScheme = cleaned.slice(schemeMatch[0].length);
  const authorityAndPath = withoutScheme.split(/[/?#]/)[0];
  const atIdx = authorityAndPath.lastIndexOf("@");
  const hostPortSegment =
    atIdx !== -1 ? authorityAndPath.slice(atIdx + 1) : authorityAndPath;

  // Handle comma-separated Mongo seed hosts by inspecting the primary host
  const primaryHostPort = hostPortSegment.split(",")[0].trim();
  if (!primaryHostPort) {
    throw new Error("Database URI is missing a target host");
  }

  let host = primaryHostPort;
  let port = DEFAULT_DB_PORTS[scheme] || 5432;

  if (primaryHostPort.startsWith("[")) {
    const closingIdx = primaryHostPort.indexOf("]");
    if (closingIdx === -1) {
      throw new Error("Malformed IPv6 host in database URI");
    }
    host = primaryHostPort.slice(1, closingIdx);
    const portSuffix = primaryHostPort.slice(closingIdx + 1);
    if (portSuffix.startsWith(":") && portSuffix.length > 1) {
      port = Number(portSuffix.slice(1));
    }
  } else {
    const colonIdx = primaryHostPort.lastIndexOf(":");
    if (colonIdx !== -1) {
      host = primaryHostPort.slice(0, colonIdx);
      const parsedPort = Number(primaryHostPort.slice(colonIdx + 1));
      if (!Number.isInteger(parsedPort) || parsedPort < 1 || parsedPort > 65535) {
        throw new Error("Invalid TCP port in database URI");
      }
      port = parsedPort;
    }
  }

  if (!host) {
    throw new Error("Database URI is missing a hostname");
  }

  return { scheme, host, port, isSrv };
}

/**
 * Resolves SRV / DNS host and port and performs a safe TCP socket connect (no queries run).
 * @param {string} rawUri
 * @param {number} timeoutMs
 */
export async function probeTcpSocket(rawUri, timeoutMs = 3000) {
  const startTime = performance.now();
  let target;

  try {
    target = parseDbTarget(rawUri);
  } catch (err) {
    return {
      isSuccess: false,
      statusCode: null,
      latencyMs: Math.max(1, Math.round(performance.now() - startTime)),
      host: null,
      port: null,
      errorMessage: redactSensitiveText(err.message),
    };
  }

  let resolvedHost = target.host;
  let resolvedPort = target.port;

  try {
    if (target.isSrv) {
      ensureSrvDnsFallback();
      const srvRecords = await dns.promises.resolveSrv(
        `_mongodb._tcp.${target.host}`
      );
      if (!srvRecords || srvRecords.length === 0) {
        throw new Error(`No SRV records found for ${target.host}`);
      }
      resolvedHost = srvRecords[0].name;
      resolvedPort = srvRecords[0].port || 27017;
    }

    await dns.promises.lookup(resolvedHost);
  } catch (err) {
    return {
      isSuccess: false,
      statusCode: null,
      latencyMs: Math.max(1, Math.round(performance.now() - startTime)),
      host: resolvedHost,
      port: resolvedPort,
      errorMessage: redactSensitiveText(
        err?.code ? `${err.code}: ${err.message}` : err?.message || "DNS lookup failed"
      ),
    };
  }

  return await new Promise((resolve) => {
    const socket = net.createConnection({
      host: resolvedHost,
      port: resolvedPort,
    });
    let settled = false;

    const finish = (result) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(result);
    };

    socket.setTimeout(timeoutMs);

    socket.once("connect", () => {
      finish({
        isSuccess: true,
        statusCode: null,
        latencyMs: Math.max(1, Math.round(performance.now() - startTime)),
        host: resolvedHost,
        port: resolvedPort,
        errorMessage: null,
      });
    });

    socket.once("timeout", () => {
      finish({
        isSuccess: false,
        statusCode: null,
        latencyMs: Math.max(1, Math.round(performance.now() - startTime)),
        host: resolvedHost,
        port: resolvedPort,
        errorMessage: `TCP socket timed out after ${timeoutMs}ms (${resolvedHost}:${resolvedPort})`,
      });
    });

    socket.once("error", (err) => {
      const code = err?.code;
      const msg = err?.message || "TCP socket error";
      finish({
        isSuccess: false,
        statusCode: null,
        latencyMs: Math.max(1, Math.round(performance.now() - startTime)),
        host: resolvedHost,
        port: resolvedPort,
        errorMessage: redactSensitiveText(code ? `${code}: ${msg}` : msg),
      });
    });
  });
}

/**
 * Performs an HTTP(S) probe with an AbortController timeout and optional in-memory auth injection.
 */
export async function probeHttpTarget({
  url,
  method = "GET",
  expectedStatus = 200,
  authType = "none",
  headerName = null,
  secret = null,
  timeoutMs = 5000,
}) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  const startTime = performance.now();

  let fetchUrl = url;
  const headers = {
    "User-Agent": "PulseWatch-SLA-Monitor/1.0",
    Accept: "application/json, text/plain, */*",
  };

  if (secret) {
    if (authType === "bearer") {
      headers.Authorization = `Bearer ${secret}`;
    } else if (authType === "header") {
      headers[headerName || "x-api-key"] = secret;
    } else if (authType === "query") {
      const parsed = new URL(url);
      parsed.searchParams.set(headerName || "key", secret);
      fetchUrl = parsed.toString();
    }
  }

  let statusCode = null;
  let isSuccess = false;
  let errorMessage = null;
  let latencyMs = 1;

  try {
    const response = await fetch(fetchUrl, {
      method,
      signal: controller.signal,
      headers,
    });

    latencyMs = Math.max(1, Math.round(performance.now() - startTime));
    statusCode = response.status;
    isSuccess = statusCode === expectedStatus;

    if (!isSuccess) {
      errorMessage = `Expected HTTP ${expectedStatus}, got ${statusCode}`;
    }
  } catch (err) {
    latencyMs = Math.max(1, Math.round(performance.now() - startTime));
    isSuccess = false;

    if (err?.name === "AbortError") {
      errorMessage = `Request timed out after ${timeoutMs}ms`;
    } else {
      const code = err?.cause?.code || err?.code;
      const message = err?.message || "Network error";
      errorMessage = redactSensitiveText(code ? `${code}: ${message}` : message);
    }
  } finally {
    clearTimeout(timeoutId);
  }

  return {
    isSuccess,
    statusCode,
    latencyMs,
    errorMessage,
  };
}
