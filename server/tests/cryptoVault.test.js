import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import net from "node:net";

import {
  decryptSecret,
  encryptSecret,
  maskSecret,
  redactSensitiveText,
  validateEncryptionKey,
} from "../src/utils/cryptoVault.js";
import Monitor from "../src/models/Monitor.js";
import { prepareMonitorPayload } from "../src/controllers/monitorController.js";
import {
  classifyCredentialTarget,
  inspectGithubRepo,
  parseEnvEntries,
} from "../src/services/targetInspectorService.js";
import { probeTcpSocket } from "../src/services/networkProbeService.js";

const TEST_HEX_KEY = crypto.randomBytes(32).toString("hex");
const TEST_B64_KEY = crypto.randomBytes(32).toString("base64");

test("AES-256-GCM encrypts and decrypts with 64-char hex and 32-byte base64 keys using unique 12-byte IVs", () => {
  process.env.ENCRYPTION_KEY = TEST_HEX_KEY;
  validateEncryptionKey();

  const secret = "AIzaSyD9876543210SecretKeyExampleHcvSUg";
  const packed1 = encryptSecret(secret);
  const packed2 = encryptSecret(secret);

  assert.notEqual(packed1, packed2, "Each encryption must generate a fresh IV");
  assert.equal(packed1.split(":").length, 3);
  assert.equal(packed1.split(":")[0].length, 24, "IV must be 12 bytes (24 hex chars)");
  assert.equal(packed1.split(":")[1].length, 32, "Auth tag must be 16 bytes (32 hex chars)");
  assert.equal(decryptSecret(packed1), secret);
  assert.equal(decryptSecret(packed2), secret);

  process.env.ENCRYPTION_KEY = TEST_B64_KEY;
  validateEncryptionKey();
  const packedB64 = encryptSecret(secret);
  assert.equal(decryptSecret(packedB64), secret);
});

test("AES-256-GCM rejects tampered ciphertext, IV, or authentication tag", () => {
  process.env.ENCRYPTION_KEY = TEST_HEX_KEY;
  const secret = "gsk_super_secret_groq_token_123456";
  const [ivHex, tagHex, cipherHex] = encryptSecret(secret).split(":");

  // Flip a byte in ciphertext
  const flippedCipher =
    (cipherHex.startsWith("a") ? "b" : "a") + cipherHex.slice(1);
  assert.throws(() => decryptSecret(`${ivHex}:${tagHex}:${flippedCipher}`));

  // Flip a byte in GCM auth tag
  const flippedTag = (tagHex.startsWith("0") ? "1" : "0") + tagHex.slice(1);
  assert.throws(() => decryptSecret(`${ivHex}:${flippedTag}:${cipherHex}`));

  // Flip a byte in IV
  const flippedIv = (ivHex.startsWith("0") ? "1" : "0") + ivHex.slice(1);
  assert.throws(() => decryptSecret(`${flippedIv}:${tagHex}:${cipherHex}`));
});

test("validateEncryptionKey throws clear startup error when missing or invalid", () => {
  const prev = process.env.ENCRYPTION_KEY;
  try {
    delete process.env.ENCRYPTION_KEY;
    assert.throws(() => validateEncryptionKey(), /ENCRYPTION_KEY is missing/);

    process.env.ENCRYPTION_KEY = "not-a-valid-32-byte-key";
    assert.throws(() => validateEncryptionKey(), /ENCRYPTION_KEY is invalid/);
  } finally {
    process.env.ENCRYPTION_KEY = prev;
  }
});

test("maskSecret and redactSensitiveText strip sensitive tokens and URI credentials", () => {
  assert.equal(maskSecret("AIzaSyB999888777HcvSUg"), "AIza••••••HcvSUg");
  assert.equal(
    maskSecret("postgres://admin:superpass@ep-summer-123.neon.tech:5432/app"),
    "postgres://••••@ep-summer-12..."
  );

  const rawError =
    "Request failed with Authorization: Bearer sk-secret123, x-api-key: mysecret99, https://api.test.dev/v1?key=AIzaSecretVal";
  const sanitized = redactSensitiveText(rawError);

  assert.ok(!sanitized.includes("sk-secret123"));
  assert.ok(!sanitized.includes("mysecret99"));
  assert.ok(!sanitized.includes("AIzaSecretVal"));
  assert.match(sanitized, /\[REDACTED\]/);
});

test("Monitor schema and prepareMonitorPayload strip plaintext secrets and hide encryptedCredential", async () => {
  process.env.ENCRYPTION_KEY = TEST_HEX_KEY;
  const rawApiKey = "AIzaSyTestPlaintextKeyMustNeverAppearHcvSUg";

  assert.equal(
    Monitor.schema.path("encryptedCredential").options.select,
    false,
    "encryptedCredential must be select: false on Monitor schema"
  );

  const safePayload = prepareMonitorPayload({
    name: "Gemini Production Key",
    url: "https://generativelanguage.googleapis.com/v1beta/models",
    method: "GET",
    expectedStatus: 200,
    maxLatencyMs: 2000,
    intervalSeconds: 60,
    checkMode: "api_key",
    sourceLabel: "GEMINI_API_KEY",
    authType: "header",
    headerName: "x-goog-api-key",
    credential: rawApiKey,
  });

  assert.equal("credential" in safePayload, false);
  assert.ok(safePayload.encryptedCredential);
  assert.notEqual(safePayload.encryptedCredential, rawApiKey);
  assert.equal(safePayload.maskedCredential, "AIza••••••HcvSUg");

  const doc = new Monitor(safePayload);
  await doc.validate();

  // Verify encryptedCredential decrypts back to the secret
  assert.equal(decryptSecret(doc.encryptedCredential), rawApiKey);

  // Verify serialized JSON omits both plaintext and encrypted blob
  const serialized = JSON.stringify(doc.toJSON());
  assert.ok(!serialized.includes(rawApiKey));
  assert.ok(!serialized.includes("encryptedCredential"));
  assert.ok(serialized.includes("AIza••••••HcvSUg"));
});

test("prepareMonitorPayload sanitizes db_tcp connection strings out of Monitor.url", async () => {
  process.env.ENCRYPTION_KEY = TEST_HEX_KEY;
  const rawDbUri = "postgres://produser:UltraSecretPass123@db.example.com:5432/pulse";

  const safePayload = prepareMonitorPayload({
    name: "Primary Postgres",
    url: rawDbUri,
    checkMode: "db_tcp",
    sourceLabel: "DATABASE_URL",
    credential: rawDbUri,
  });

  const doc = new Monitor(safePayload);
  await doc.validate();
  assert.equal(doc.url, "tcp://db.example.com:5432");
  assert.ok(!doc.url.includes("UltraSecretPass123"));
  assert.ok(!JSON.stringify(doc.toJSON()).includes("UltraSecretPass123"));
  assert.equal(decryptSecret(doc.encryptedCredential), rawDbUri);
});

test("parseEnvEntries and classifyCredentialTarget detect AI keys and DB URIs accurately", () => {
  const envBlock = `
    # Production variables
    PORT=5000
    AI_API_KEY="AQ.AbcDef1234567890"
    GROQ_API_KEY=gsk_testGroqKey987654
    OPENAI_API_KEY=sk-proj-testOpenAI12345
    GITHUB_TOKEN=ghp_testGithubToken999
    DATABASE_URL=postgres://user:pass@pg-host.internal:5432/prod
  `;

  const entries = parseEnvEntries(envBlock);
  assert.equal(entries.length, 6);

  const gemini = classifyCredentialTarget(entries[1]);
  assert.equal(gemini.checkMode, "api_key");
  assert.equal(gemini.authType, "header");
  assert.equal(gemini.headerName, "x-goog-api-key");

  const groq = classifyCredentialTarget(entries[2]);
  assert.equal(groq.url, "https://api.groq.com/openai/v1/models");
  assert.equal(groq.authType, "bearer");

  const openai = classifyCredentialTarget(entries[3]);
  assert.equal(openai.url, "https://api.openai.com/v1/models");
  assert.equal(openai.authType, "bearer");

  const github = classifyCredentialTarget(entries[4]);
  assert.equal(github.url, "https://api.github.com/user");
  assert.equal(github.authType, "bearer");

  const db = classifyCredentialTarget(entries[5]);
  assert.equal(db.checkMode, "db_tcp");
  assert.equal(db.url, "tcp://pg-host.internal:5432");
});

test("probeTcpSocket succeeds against an active TCP listener and rejects closed ports", async () => {
  const server = net.createServer((socket) => socket.end());
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();

  try {
    const okResult = await probeTcpSocket(
      `postgres://user:pass@127.0.0.1:${port}/db`,
      1500
    );
    assert.equal(okResult.isSuccess, true);
    assert.equal(okResult.errorMessage, null);
    assert.ok(okResult.latencyMs >= 1);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }

  const failResult = await probeTcpSocket(
    `postgres://user:pass@127.0.0.1:${port}/db`,
    1500
  );
  assert.equal(failResult.isSuccess, false);
  assert.ok(!failResult.errorMessage.includes("pass"));
});

test("inspectGithubRepo sends GITHUB_TOKEN on api.github.com requests", async () => {
  const originalFetch = globalThis.fetch;
  const prevToken = process.env.GITHUB_TOKEN;
  const authHeadersSeen = [];

  process.env.GITHUB_TOKEN = "ghp_test_rate_limit_token";
  globalThis.fetch = async (url, options = {}) => {
    if (String(url).startsWith("https://api.github.com/")) {
      authHeadersSeen.push(options?.headers?.Authorization || null);
    }

    if (url === "https://api.github.com/repos/octo/demo") {
      return new Response(
        JSON.stringify({ name: "demo", homepage: "https://demo-app.vercel.app" }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }

    if (String(url).includes("/deployments")) {
      return new Response(JSON.stringify([]), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    if (url === "https://demo-app.vercel.app/api/health") {
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }

    return new Response("Not Found", { status: 404 });
  };

  try {
    const result = await inspectGithubRepo("https://github.com/octo/demo");
    assert.equal(result.url, "https://demo-app.vercel.app/api/health");
    assert.equal(result.probeResult.isSuccess, true);
    assert.ok(authHeadersSeen.length >= 2);
    assert.ok(
      authHeadersSeen.every((h) => h === "Bearer ghp_test_rate_limit_token")
    );
  } finally {
    globalThis.fetch = originalFetch;
    if (prevToken === undefined) delete process.env.GITHUB_TOKEN;
    else process.env.GITHUB_TOKEN = prevToken;
  }
});

test("inspectGithubRepo falls back to raw.githubusercontent.com main/master README on HTTP 403/429", async () => {
  const originalFetch = globalThis.fetch;
  const prevToken = process.env.GITHUB_TOKEN;
  delete process.env.GITHUB_TOKEN;

  const requestedUrls = [];
  globalThis.fetch = async (url) => {
    const u = String(url);
    requestedUrls.push(u);

    if (u.startsWith("https://api.github.com/")) {
      return new Response(JSON.stringify({ message: "API rate limit exceeded" }), {
        status: 403,
        headers: { "Content-Type": "application/json" },
      });
    }

    if (u === "https://raw.githubusercontent.com/octo/legacy/main/README.md") {
      return new Response("Not Found", { status: 404 });
    }

    if (u === "https://raw.githubusercontent.com/octo/legacy/master/README.md") {
      return new Response(
        "# Legacy App\nLive API: https://legacy-api.onrender.com\n",
        { status: 200 }
      );
    }

    if (u === "https://legacy-api.onrender.com/api/health") {
      return new Response("Not Found", { status: 404 });
    }

    if (u === "https://legacy-api.onrender.com/health") {
      return new Response(JSON.stringify({ status: "ok" }), { status: 200 });
    }

    return new Response("Not Found", { status: 404 });
  };

  try {
    const result = await inspectGithubRepo("https://github.com/octo/legacy");
    assert.equal(result.url, "https://legacy-api.onrender.com/health");
    assert.equal(result.probeResult.isSuccess, true);
    assert.ok(
      requestedUrls.includes(
        "https://raw.githubusercontent.com/octo/legacy/main/README.md"
      )
    );
    assert.ok(
      requestedUrls.includes(
        "https://raw.githubusercontent.com/octo/legacy/master/README.md"
      )
    );
  } finally {
    globalThis.fetch = originalFetch;
    if (prevToken !== undefined) process.env.GITHUB_TOKEN = prevToken;
  }
});
