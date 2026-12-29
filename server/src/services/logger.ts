import { ErrorEvent } from "../models/ErrorEvent.js";

const REDACTED_KEYS = new Set([
  "authorization",
  "cookie",
  "password",
  "secret",
  "token",
  "apikey",
  "api_key",
  "x-goog-api-key",
  "x-razorpay-signature",
  "firebase_private_key",
  "r2_secret_access_key",
  "razorpay_key_secret",
  "razorpay_webhook_secret",
  "gemini_api_key",
  "llm_api_key",
  "whisper_api_key",
]);

export function redactSensitive(value: unknown, depth = 0): unknown {
  if (depth > 5 || value === null || value === undefined) return value;
  if (typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map((item) => redactSensitive(item, depth + 1));

  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (REDACTED_KEYS.has(k.toLowerCase())) {
      out[k] = "[REDACTED]";
    } else {
      out[k] = redactSensitive(v, depth + 1);
    }
  }
  return out;
}

export function logJson(
  level: "info" | "warn" | "error",
  event: string,
  meta?: Record<string, unknown>
): void {
  const line = JSON.stringify({
    ts: new Date().toISOString(),
    level,
    event,
    ...(meta ? (redactSensitive(meta) as Record<string, unknown>) : {}),
  });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

/**
 * Persists real errors to MongoDB `ErrorEvent` for admin monitoring (never throws).
 */
export async function recordErrorEvent(params: {
  source: "api" | "worker" | "client" | "backup";
  level?: "error" | "warn" | "fatal";
  code?: string;
  message: string;
  route?: string;
  requestId?: string;
  userId?: string;
  stack?: string;
}): Promise<void> {
  try {
    await ErrorEvent.create({
      source: params.source,
      level: params.level ?? "error",
      code: params.code?.slice(0, 80),
      message: params.message.slice(0, 1200),
      route: params.route?.slice(0, 300),
      requestId: params.requestId?.slice(0, 80),
      userId: params.userId,
      stackSnippet: params.stack?.slice(0, 2000),
    });
  } catch (err) {
    logJson("error", "error_event_persist_failed", {
      originalMessage: params.message,
      persistError: err instanceof Error ? err.message : String(err),
    });
  }
}
