import { maskSecret, redactSensitiveText } from "../utils/cryptoVault.js";
import {
  parseDbTarget,
  probeHttpTarget,
  probeTcpSocket,
} from "./networkProbeService.js";

const HEALTH_CANDIDATE_PATHS = ["/api/health", "/health", "/actuator/health", "/"];

const GEMINI_VAR_NAMES = new Set([
  "GEMINI_API_KEY",
  "AI_API_KEY",
  "GOOGLE_API_KEY",
]);
const GROQ_VAR_NAMES = new Set(["GROQ_API_KEY"]);
const OPENAI_VAR_NAMES = new Set(["OPENAI_API_KEY"]);
const GITHUB_VAR_NAMES = new Set(["GITHUB_TOKEN", "GH_TOKEN"]);
const DB_VAR_NAMES = new Set([
  "DATABASE_URL",
  "SPRING_DATASOURCE_URL",
  "MONGODB_URI",
  "REDIS_URL",
]);

function isDbUri(value) {
  return /^(?:jdbc:)?(?:postgres|postgresql|mysql|mongodb|mongodb\+srv|redis|rediss):\/\//i.test(
    value
  );
}

function isHttpUrl(value) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * Parses a multi-line .env text block or single KEY=VALUE line into entries.
 * Returns null when the input does not look like KEY=VALUE assignments.
 * @param {string} rawInput
 */
export function parseEnvEntries(rawInput) {
  const lines = String(rawInput || "").split(/\r?\n/);
  const entries = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    // Avoid treating query-string URLs (?foo=bar) as KEY=VALUE env lines
    if (/^https?:\/\//i.test(trimmed)) return null;

    const match = trimmed.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!match) {
      if (lines.length === 1) return null;
      continue;
    }

    const key = match[1];
    let value = match[2].trim();

    if (
      (value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
      (value.startsWith("'") && value.endsWith("'") && value.length >= 2)
    ) {
      value = value.slice(1, -1);
    } else {
      const inlineCommentIdx = value.indexOf(" #");
      if (inlineCommentIdx !== -1) {
        value = value.slice(0, inlineCommentIdx).trim();
      }
    }

    if (value) {
      entries.push({ key, value });
    }
  }

  return entries.length > 0 ? entries : null;
}

/**
 * Classifies a credential or env var into a monitor target config.
 */
export function classifyCredentialTarget({
  key = null,
  value,
  customUrl = "",
  authType,
  headerName,
}) {
  const upperKey = key ? key.toUpperCase() : "";
  const trimmedVal = String(value || "").trim();

  // 1. Database / Service TCP URIs
  if (DB_VAR_NAMES.has(upperKey) || isDbUri(trimmedVal)) {
    const parsed = parseDbTarget(trimmedVal);
    return {
      name: key ? `${parsed.scheme.toUpperCase()} (${key})` : `${parsed.scheme.toUpperCase()} Socket`,
      url: `tcp://${parsed.host}:${parsed.port}`,
      method: "GET",
      expectedStatus: 200,
      maxLatencyMs: 1500,
      intervalSeconds: 60,
      checkMode: "db_tcp",
      sourceLabel: key || `${parsed.scheme}://${parsed.host}`,
      authType: "none",
      headerName: null,
      credential: trimmedVal,
      maskedCredential: maskSecret(trimmedVal),
    };
  }

  // 2. Gemini / Google AI
  if (
    GEMINI_VAR_NAMES.has(upperKey) ||
    trimmedVal.startsWith("AIza") ||
    trimmedVal.startsWith("AQ.")
  ) {
    return {
      name: key ? `Gemini API (${key})` : "Gemini / Google AI",
      url: customUrl || "https://generativelanguage.googleapis.com/v1beta/models",
      method: "GET",
      expectedStatus: 200,
      maxLatencyMs: 2000,
      intervalSeconds: 60,
      checkMode: "api_key",
      sourceLabel: key || "Gemini Key",
      authType: customUrl && authType ? authType : "header",
      headerName:
        customUrl && headerName
          ? headerName
          : customUrl && authType === "bearer"
            ? null
            : "x-goog-api-key",
      credential: trimmedVal,
      maskedCredential: maskSecret(trimmedVal),
    };
  }

  // 3. Groq
  if (GROQ_VAR_NAMES.has(upperKey) || trimmedVal.startsWith("gsk_")) {
    return {
      name: key ? `Groq API (${key})` : "Groq API",
      url: customUrl || "https://api.groq.com/openai/v1/models",
      method: "GET",
      expectedStatus: 200,
      maxLatencyMs: 2000,
      intervalSeconds: 60,
      checkMode: "api_key",
      sourceLabel: key || "Groq Key",
      authType: "bearer",
      headerName: null,
      credential: trimmedVal,
      maskedCredential: maskSecret(trimmedVal),
    };
  }

  // 4. OpenAI
  if (OPENAI_VAR_NAMES.has(upperKey) || trimmedVal.startsWith("sk-")) {
    return {
      name: key ? `OpenAI API (${key})` : "OpenAI API",
      url: customUrl || "https://api.openai.com/v1/models",
      method: "GET",
      expectedStatus: 200,
      maxLatencyMs: 2000,
      intervalSeconds: 60,
      checkMode: "api_key",
      sourceLabel: key || "OpenAI Key",
      authType: "bearer",
      headerName: null,
      credential: trimmedVal,
      maskedCredential: maskSecret(trimmedVal),
    };
  }

  // 5. GitHub Token
  if (
    GITHUB_VAR_NAMES.has(upperKey) ||
    trimmedVal.startsWith("ghp_") ||
    trimmedVal.startsWith("github_pat_")
  ) {
    return {
      name: key ? `GitHub API (${key})` : "GitHub API Token",
      url: customUrl || "https://api.github.com/user",
      method: "GET",
      expectedStatus: 200,
      maxLatencyMs: 2000,
      intervalSeconds: 60,
      checkMode: "api_key",
      sourceLabel: key || "GitHub Token",
      authType: "bearer",
      headerName: null,
      credential: trimmedVal,
      maskedCredential: maskSecret(trimmedVal),
    };
  }

  // 6. Custom Protected Endpoint + Key
  if (customUrl && isHttpUrl(customUrl)) {
    const resolvedAuth = authType && authType !== "none" ? authType : "bearer";
    const resolvedHeader =
      resolvedAuth === "header"
        ? headerName || "x-api-key"
        : resolvedAuth === "query"
          ? headerName || "key"
          : null;

    return {
      name: key
        ? `Protected API (${key})`
        : `Protected ${new URL(customUrl).hostname}`,
      url: customUrl,
      method: "GET",
      expectedStatus: 200,
      maxLatencyMs: 1000,
      intervalSeconds: 60,
      checkMode: "api_key",
      sourceLabel: key || customUrl,
      authType: resolvedAuth,
      headerName: resolvedHeader,
      credential: trimmedVal,
      maskedCredential: maskSecret(trimmedVal),
    };
  }

  // 7. Plain HTTP(S) URL inside a .env entry (e.g. VITE_API_BASE_URL or API_URL)
  if (isHttpUrl(trimmedVal)) {
    return {
      name: key ? `${key}` : new URL(trimmedVal).hostname,
      url: trimmedVal,
      method: "GET",
      expectedStatus: 200,
      maxLatencyMs: 800,
      intervalSeconds: 60,
      checkMode: "http",
      sourceLabel: key || trimmedVal,
      authType: "none",
      headerName: null,
      credential: null,
      maskedCredential: null,
    };
  }

  return null;
}

/**
 * Probes candidate health paths on a base URL and returns the best live health URL + probe result.
 */
async function probeLiveHttpCandidates(rawUrl) {
  const parsed = new URL(rawUrl);
  const hasExplicitPath = parsed.pathname && parsed.pathname !== "/";
  const baseOrigin = parsed.origin;

  const candidates = hasExplicitPath
    ? [parsed.toString()]
    : HEALTH_CANDIDATE_PATHS.map((p) => new URL(p, baseOrigin).toString());

  let bestResult = null;
  let bestUrl = candidates[0];

  for (const candidate of candidates) {
    const res = await probeHttpTarget({
      url: candidate,
      method: "GET",
      expectedStatus: 200,
      timeoutMs: 5000,
    });

    if (res.isSuccess) {
      return { resolvedUrl: candidate, probeResult: res };
    }

    if (
      !bestResult ||
      (res.statusCode && res.statusCode < 500 && !bestResult.statusCode)
    ) {
      bestResult = res;
      bestUrl = candidate;
    }
  }

  return { resolvedUrl: bestUrl, probeResult: bestResult };
}

function extractHostedUrlsFromMarkdown(text) {
  const matches = String(text || "").match(
    /https:\/\/[a-zA-Z0-9.-]+\.(?:vercel\.app|onrender\.com|netlify\.app)(?:\/[^\s)"'<>]*)?/g
  );
  if (!matches) return [];
  return matches.slice(0, 5).map((foundUrl) => foundUrl.replace(/[.,;)]+$/, ""));
}

async function fetchRawReadmeUrls(owner, repo) {
  const branches = ["main", "master"];

  for (const branch of branches) {
    try {
      const res = await fetch(
        `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/README.md`,
        {
          headers: { "User-Agent": "PulseWatch-SLA-Monitor/1.0" },
          signal: AbortSignal.timeout(5000),
        }
      );

      if (res.ok) {
        const text = await res.text();
        return extractHostedUrlsFromMarkdown(text);
      }

      if (res.status !== 404) {
        break;
      }
    } catch {
      // Try next branch fallback
    }
  }

  return [];
}

/**
 * Resolves a GitHub repository URL to a live deployed URL via REST API + raw README fallback.
 */
export async function inspectGithubRepo(repoUrl) {
  const match = repoUrl.match(
    /^https?:\/\/(?:www\.)?github\.com\/([^/\s]+)\/([^/\s?#]+)/i
  );
  if (!match) {
    throw new Error("Invalid GitHub repository URL");
  }

  const owner = match[1];
  const repo = match[2].replace(/\.git$/i, "");
  const githubToken = process.env.GITHUB_TOKEN?.trim();
  const ghHeaders = {
    "User-Agent": "PulseWatch-SLA-Monitor/1.0",
    Accept: "application/vnd.github+json",
    ...(githubToken ? { Authorization: `Bearer ${githubToken}` } : {}),
  };

  const [repoRes, deploymentsRes] = await Promise.all([
    fetch(`https://api.github.com/repos/${owner}/${repo}`, {
      headers: ghHeaders,
      signal: AbortSignal.timeout(5000),
    }),
    fetch(`https://api.github.com/repos/${owner}/${repo}/deployments?per_page=3`, {
      headers: ghHeaders,
      signal: AbortSignal.timeout(5000),
    }),
  ]);

  const candidates = new Set();
  let repoName = repo;

  if (repoRes.status === 403 || repoRes.status === 429) {
    const rawUrls = await fetchRawReadmeUrls(owner, repo);
    for (const u of rawUrls) {
      candidates.add(u);
    }

    if (candidates.size === 0) {
      throw new Error(
        `GitHub API rate-limited (HTTP ${repoRes.status}) and no deployment URL found in raw README for ${owner}/${repo}`
      );
    }
  } else if (!repoRes.ok) {
    throw new Error(
      `GitHub repository lookup failed (HTTP ${repoRes.status}) for ${owner}/${repo}`
    );
  } else {
    const repoMeta = await repoRes.json();
    repoName = repoMeta?.name || repo;

    if (
      repoMeta?.homepage &&
      isHttpUrl(repoMeta.homepage) &&
      !/github\.com/i.test(repoMeta.homepage)
    ) {
      candidates.add(repoMeta.homepage.trim());
    }

    if (deploymentsRes.ok) {
      const deployments = await deploymentsRes.json();
      if (Array.isArray(deployments)) {
        for (const dep of deployments.slice(0, 2)) {
          if (dep?.payload?.web_url && isHttpUrl(dep.payload.web_url)) {
            candidates.add(dep.payload.web_url);
          }
          if (dep?.statuses_url) {
            try {
              const stRes = await fetch(dep.statuses_url, {
                headers: ghHeaders,
                signal: AbortSignal.timeout(4000),
              });
              if (stRes.ok) {
                const statuses = await stRes.json();
                const envUrl = statuses?.[0]?.environment_url;
                if (envUrl && isHttpUrl(envUrl)) {
                  candidates.add(envUrl);
                }
              }
            } catch {
              // Continue to README fallback
            }
          }
        }
      }
    }

    // Fallback: scan README.md via API or raw.githubusercontent.com for live hosting URLs
    if (candidates.size === 0) {
      try {
        const readmeRes = await fetch(
          `https://api.github.com/repos/${owner}/${repo}/readme`,
          {
            headers: ghHeaders,
            signal: AbortSignal.timeout(5000),
          }
        );
        if (readmeRes.ok) {
          const readmeJson = await readmeRes.json();
          const decoded = readmeJson?.content
            ? Buffer.from(readmeJson.content, "base64").toString("utf8")
            : "";
          for (const foundUrl of extractHostedUrlsFromMarkdown(decoded)) {
            candidates.add(foundUrl);
          }
        }
      } catch {
        // Fall through to raw README fetch
      }
    }

    if (candidates.size === 0) {
      const rawUrls = await fetchRawReadmeUrls(owner, repo);
      for (const u of rawUrls) {
        candidates.add(u);
      }
    }
  }

  if (candidates.size === 0) {
    throw new Error(
      `No deployment URL found in GitHub homepage, deployments, or README for ${owner}/${repo}`
    );
  }

  let chosen = null;
  for (const baseUrl of candidates) {
    const { resolvedUrl, probeResult } = await probeLiveHttpCandidates(baseUrl);
    if (!chosen || (probeResult.isSuccess && !chosen.probeResult.isSuccess)) {
      chosen = { resolvedUrl, probeResult };
    }
    if (probeResult.isSuccess) break;
  }

  return {
    name: `${repoName} (${new URL(chosen.resolvedUrl).pathname === "/" ? "Root" : new URL(chosen.resolvedUrl).pathname})`,
    url: chosen.resolvedUrl,
    method: "GET",
    expectedStatus: 200,
    maxLatencyMs: 800,
    intervalSeconds: 60,
    checkMode: "http",
    sourceLabel: `https://github.com/${owner}/${repo}`,
    authType: "none",
    headerName: null,
    credential: null,
    maskedCredential: null,
    probeResult: chosen.probeResult,
  };
}

/**
 * Inspects a single target preview (executes live probe without persisting to DB).
 */
async function probeTargetPreview(target) {
  if (target.checkMode === "db_tcp") {
    const probeResult = await probeTcpSocket(target.credential || target.url, 3000);
    return { ...target, probeResult };
  }

  if (target.checkMode === "api_key") {
    const probeResult = await probeHttpTarget({
      url: target.url,
      method: target.method,
      expectedStatus: target.expectedStatus,
      authType: target.authType,
      headerName: target.headerName,
      secret: target.credential,
      timeoutMs: 5000,
    });
    return { ...target, probeResult };
  }

  const { resolvedUrl, probeResult } = await probeLiveHttpCandidates(target.url);
  return {
    ...target,
    url: resolvedUrl,
    probeResult,
  };
}

/**
 * Smart target inspector supporting:
 * - Single live URLs
 * - GitHub repository URLs
 * - Standalone API keys
 * - Multi-line .env blocks of KEY=VALUE pairs
 */
export async function inspectTargets({
  rawInput,
  customUrl = "",
  authType,
  headerName,
}) {
  const input = String(rawInput || "").trim();
  const targets = [];
  const skipped = [];

  // 1. GitHub repository URL
  if (/^https?:\/\/(?:www\.)?github\.com\/[^/\s]+\/[^/\s?#]+/i.test(input)) {
    const ghTarget = await inspectGithubRepo(input);
    targets.push(ghTarget);
    return { targets, skipped };
  }

  // 2. Multi-line .env block or KEY=VALUE assignment(s)
  const envEntries = parseEnvEntries(input);
  if (envEntries) {
    const candidateTargets = [];

    for (const entry of envEntries) {
      try {
        const classified = classifyCredentialTarget({
          key: entry.key,
          value: entry.value,
          customUrl,
          authType,
          headerName,
        });
        if (classified) {
          candidateTargets.push(classified);
        } else {
          skipped.push({
            key: entry.key,
            reason: "Not a recognized API key, database URI, or HTTP URL",
          });
        }
      } catch (err) {
        skipped.push({
          key: entry.key,
          reason: redactSensitiveText(err.message),
        });
      }
    }

    const probed = await Promise.all(
      candidateTargets.map((t) => probeTargetPreview(t))
    );
    targets.push(...probed);
    return { targets, skipped };
  }

  // 3. Single live HTTP(S) URL (unless customUrl + standalone key)
  if (isHttpUrl(input) && !customUrl) {
    const { resolvedUrl, probeResult } = await probeLiveHttpCandidates(input);
    const parsed = new URL(resolvedUrl);
    targets.push({
      name: `${parsed.hostname}${parsed.pathname === "/" ? "" : parsed.pathname}`.slice(
        0,
        80
      ),
      url: resolvedUrl,
      method: "GET",
      expectedStatus: 200,
      maxLatencyMs: 800,
      intervalSeconds: 60,
      checkMode: "http",
      sourceLabel: input,
      authType: "none",
      headerName: null,
      credential: null,
      maskedCredential: null,
      probeResult,
    });
    return { targets, skipped };
  }

  // 4. Standalone API key or DB URI (optionally paired with customUrl)
  const singleTarget = classifyCredentialTarget({
    key: null,
    value: input,
    customUrl,
    authType,
    headerName,
  });

  if (!singleTarget) {
    throw new Error(
      "Could not recognize input as a live URL, GitHub repo, API key, database URI, or .env block. Pair unknown keys with a customUrl."
    );
  }

  targets.push(await probeTargetPreview(singleTarget));
  return { targets, skipped };
}
