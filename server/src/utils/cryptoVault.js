import crypto from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;

/**
 * Loads and validates the 32-byte AES-256-GCM key from process.env.ENCRYPTION_KEY.
 * Supports 64-character hex or 32-byte base64 strings.
 * @returns {Buffer}
 */
export function getEncryptionKey() {
  const raw = process.env.ENCRYPTION_KEY?.trim();

  if (!raw) {
    throw new Error(
      "ENCRYPTION_KEY is missing from environment variables. Provide a 64-character hex string or 32-byte base64 key."
    );
  }

  let keyBuffer;
  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    keyBuffer = Buffer.from(raw, "hex");
  } else {
    // Validate base64 encoding for 32-byte key
    const decoded = Buffer.from(raw, "base64");
    const normalizedInput = raw.replace(/=+$/, "");
    const normalizedReencoded = decoded.toString("base64").replace(/=+$/, "");
    if (decoded.length === 32 && normalizedInput === normalizedReencoded) {
      keyBuffer = decoded;
    }
  }

  if (!keyBuffer || keyBuffer.length !== 32) {
    throw new Error(
      "ENCRYPTION_KEY is invalid. Must decode to exactly 32 bytes (64-char hex or 32-byte base64)."
    );
  }

  return keyBuffer;
}

/**
 * Startup guard to fail fast if ENCRYPTION_KEY is missing or malformed.
 */
export function validateEncryptionKey() {
  getEncryptionKey();
}

/**
 * Encrypts a plaintext credential using AES-256-GCM with a fresh 12-byte IV.
 * @param {string} plaintext
 * @returns {string} Packed "iv:authTag:ciphertext" in hex
 */
export function encryptSecret(plaintext) {
  if (typeof plaintext !== "string" || plaintext.length === 0) {
    throw new Error("Cannot encrypt an empty credential");
  }

  const key = getEncryptionKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv, {
    authTagLength: AUTH_TAG_LENGTH,
  });

  const ciphertext = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return `${iv.toString("hex")}:${authTag.toString("hex")}:${ciphertext.toString("hex")}`;
}

/**
 * Decrypts a packed "iv:authTag:ciphertext" AES-256-GCM payload.
 * Rejects any tampered ciphertext, IV, or authentication tag.
 * @param {string} packed
 * @returns {string}
 */
export function decryptSecret(packed) {
  if (typeof packed !== "string") {
    throw new Error("Encrypted credential payload must be a string");
  }

  const parts = packed.split(":");
  if (parts.length !== 3) {
    throw new Error("Malformed encrypted credential payload");
  }

  const [ivHex, tagHex, cipherHex] = parts;
  const iv = Buffer.from(ivHex, "hex");
  const authTag = Buffer.from(tagHex, "hex");
  const ciphertext = Buffer.from(cipherHex, "hex");

  if (iv.length !== IV_LENGTH || authTag.length !== AUTH_TAG_LENGTH) {
    throw new Error("Invalid IV or authentication tag length");
  }

  const key = getEncryptionKey();
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv, {
    authTagLength: AUTH_TAG_LENGTH,
  });
  decipher.setAuthTag(authTag);

  const plaintext = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]);

  return plaintext.toString("utf8");
}

/**
 * Returns a non-sensitive masked preview of an API key or connection string.
 * @param {string | null | undefined} raw
 * @returns {string}
 */
export function maskSecret(raw) {
  if (typeof raw !== "string") return "";
  const trimmed = raw.trim();
  if (!trimmed) return "";

  const cleanUri = trimmed.startsWith("jdbc:") ? trimmed.slice(5) : trimmed;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(cleanUri)) {
    const schemeMatch = cleanUri.match(/^([a-zA-Z][a-zA-Z0-9+.-]*:\/\/)/);
    const scheme = schemeMatch ? schemeMatch[1] : "";
    const afterScheme = cleanUri.slice(scheme.length);
    const atIndex = afterScheme.indexOf("@");
    const hostPart =
      atIndex !== -1 ? afterScheme.slice(atIndex + 1) : afterScheme;
    const hostOnly = hostPart.split(/[/?#]/)[0] || "endpoint";
    const hostPreview =
      hostOnly.length > 14 ? `${hostOnly.slice(0, 12)}...` : hostOnly;
    return `${scheme}••••@${hostPreview}`;
  }

  if (trimmed.length <= 8) {
    return `${trimmed.slice(0, 2)}••••`;
  }

  return `${trimmed.slice(0, 4)}••••••${trimmed.slice(-6)}`;
}

/**
 * Redacts Authorization headers, x-api-key headers, ?key= query strings,
 * and embedded URI credentials from error messages and log output.
 * @param {string | null | undefined} text
 * @returns {string | null | undefined}
 */
export function redactSensitiveText(text) {
  if (typeof text !== "string" || !text) return text;

  return text
    .replace(
      /(authorization\s*[:=]\s*(?:bearer\s+)?)([^\s,;]+)/gi,
      "$1[REDACTED]"
    )
    .replace(
      /((?:x-api-key|x-goog-api-key)\s*[:=]\s*)([^\s,;]+)/gi,
      "$1[REDACTED]"
    )
    .replace(/([?&](?:key|api_key|token)=)([^&\s]+)/gi, "$1[REDACTED]")
    .replace(/([a-zA-Z][a-zA-Z0-9+.-]*:\/\/)([^:@/\s]+):([^@/\s]+)@/gi, "$1••••:••••@");
}
