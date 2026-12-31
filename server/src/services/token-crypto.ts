import crypto from "node:crypto";
import { env } from "../config/env.js";

function deriveKey(): Buffer {
  const secret = process.env.OAUTH_TOKEN_ENCRYPTION_KEY || env.FIREBASE_PRIVATE_KEY;
  return crypto.createHash("sha256").update(secret).digest();
}

/**
 * Encrypts OAuth access/refresh tokens at rest using AES-256-GCM.
 */
export function encryptSecret(plaintext: string): string {
  const key = deriveKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString("base64url")}.${authTag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

/**
 * Decrypts AES-256-GCM encrypted OAuth tokens.
 */
export function decryptSecret(payload: string): string {
  const parts = payload.split(".");
  if (parts.length !== 3) {
    throw new Error("Invalid encrypted token payload");
  }
  const [ivB64, tagB64, dataB64] = parts;
  const key = deriveKey();
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(ivB64!, "base64url")
  );
  decipher.setAuthTag(Buffer.from(tagB64!, "base64url"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataB64!, "base64url")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

/**
 * Creates an HMAC-SHA256 signed OAuth CSRF state parameter encoding userId & platform.
 */
export function signOAuthState(payload: { userId: string; platform: string }): string {
  const body = Buffer.from(
    JSON.stringify({ ...payload, exp: Date.now() + 15 * 60 * 1000 })
  ).toString("base64url");
  const sig = crypto.createHmac("sha256", deriveKey()).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function verifyOAuthState(
  state: string
): { userId: string; platform: string } | null {
  const parts = state.split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;

  const expected = crypto.createHmac("sha256", deriveKey()).update(body).digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as {
      userId?: string;
      platform?: string;
      exp?: number;
    };
    if (!parsed.userId || !parsed.platform || !parsed.exp || parsed.exp < Date.now()) {
      return null;
    }
    return { userId: parsed.userId, platform: parsed.platform };
  } catch {
    return null;
  }
}
