import crypto from "node:crypto";
import { env } from "../config/env.js";
import { AppError } from "../middleware/error-handler.js";

export function isRazorpayConfigured(): boolean {
  return Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET);
}

export function isRazorpayTestMode(): boolean {
  return Boolean(env.RAZORPAY_KEY_ID?.startsWith("rzp_test_"));
}

export interface RazorpayOrderApiResponse {
  id: string;
  entity: "order";
  amount: number;
  amount_paid: number;
  amount_due: number;
  currency: string;
  receipt: string;
  status: string;
  created_at: number;
}

/**
 * Creates a server-to-server order via the official Razorpay Orders REST API.
 */
export async function createRazorpayOrder(params: {
  amountPaise: number;
  currency: string;
  receipt: string;
  notes?: Record<string, string>;
}): Promise<RazorpayOrderApiResponse> {
  if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) {
    throw new AppError(
      503,
      "RAZORPAY_NOT_CONFIGURED",
      "Razorpay keys are not configured on the server (set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET)."
    );
  }

  const basicAuth = Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString(
    "base64"
  );

  const response = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Basic ${basicAuth}`,
    },
    body: JSON.stringify({
      amount: params.amountPaise,
      currency: params.currency,
      receipt: params.receipt,
      notes: params.notes ?? {},
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new AppError(
      502,
      "RAZORPAY_ORDER_FAILED",
      `Razorpay order creation failed (${response.status}): ${errText.slice(0, 200)}`
    );
  }

  return (await response.json()) as RazorpayOrderApiResponse;
}

function timingSafeHexEquals(expectedHex: string, receivedHex: string): boolean {
  const expected = Buffer.from(expectedHex, "utf8");
  const received = Buffer.from(receivedHex, "utf8");
  if (expected.length !== received.length) return false;
  return crypto.timingSafeEqual(expected, received);
}

/**
 * Verifies Razorpay Checkout signature: HMAC-SHA256(order_id + "|" + payment_id, KEY_SECRET).
 */
export function verifyRazorpayCheckoutSignature(params: {
  orderId: string;
  paymentId: string;
  signature: string;
}): boolean {
  if (!env.RAZORPAY_KEY_SECRET) return false;
  const expected = crypto
    .createHmac("sha256", env.RAZORPAY_KEY_SECRET)
    .update(`${params.orderId}|${params.paymentId}`)
    .digest("hex");
  return timingSafeHexEquals(expected, params.signature);
}

/**
 * Verifies Razorpay webhook signature (`x-razorpay-signature`) over the RAW request Buffer.
 */
export function verifyRazorpayWebhookSignature(
  rawBody: Buffer,
  signatureHeader: string | undefined
): boolean {
  if (!env.RAZORPAY_WEBHOOK_SECRET || !signatureHeader) return false;
  const expected = crypto
    .createHmac("sha256", env.RAZORPAY_WEBHOOK_SECRET)
    .update(rawBody)
    .digest("hex");
  return timingSafeHexEquals(expected, signatureHeader);
}
