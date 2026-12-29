import crypto from "node:crypto";
import { Router, type RequestHandler } from "express";
import { z } from "zod";
import { env } from "../config/env.js";
import { requireAuth } from "../middleware/auth.js";
import { AppError, asyncHandler } from "../middleware/error-handler.js";
import { validate } from "../middleware/validate.js";
import { BillingOrder } from "../models/BillingOrder.js";
import { getNextCreditCycleDate, User } from "../models/User.js";
import { WebhookEvent } from "../models/WebhookEvent.js";
import {
  getCreditCosts,
  getPlanDefinitions,
  syncUserPlanAndCycle,
} from "../services/plans.js";
import {
  createRazorpayOrder,
  isRazorpayConfigured,
  isRazorpayTestMode,
  verifyRazorpayCheckoutSignature,
  verifyRazorpayWebhookSignature,
} from "../services/razorpay.js";

/**
 * Idempotently transitions a BillingOrder from "created" -> "paid" and activates
 * the user's Pro plan + grants credits EXACTLY ONCE across checkout verify & webhooks.
 */
async function fulfillPaidOrder(params: {
  razorpayOrderId: string;
  razorpayPaymentId?: string;
  verifiedBy: "checkout" | "webhook";
}): Promise<{ order: InstanceType<typeof BillingOrder> | null; newlyActivated: boolean }> {
  // Atomically claim the transition ONLY if status is not already "paid"
  const updatedOrder = await BillingOrder.findOneAndUpdate(
    {
      razorpayOrderId: params.razorpayOrderId,
      status: { $ne: "paid" },
    },
    {
      $set: {
        status: "paid",
        verifiedBy: params.verifiedBy,
        paidAt: new Date(),
        ...(params.razorpayPaymentId ? { razorpayPaymentId: params.razorpayPaymentId } : {}),
      },
    },
    { new: true }
  );

  if (!updatedOrder) {
    // Already fulfilled (or order doesn't exist) — strictly idempotent no-op
    const existing = await BillingOrder.findOne({ razorpayOrderId: params.razorpayOrderId });
    return { order: existing, newlyActivated: false };
  }

  const now = new Date();
  const user = await User.findById(updatedOrder.userId);
  if (user) {
    const baseExpiry =
      user.plan === "pro" && user.planExpiresAt && user.planExpiresAt.getTime() > now.getTime()
        ? user.planExpiresAt
        : now;
    user.plan = "pro";
    user.planExpiresAt = getNextCreditCycleDate(baseExpiry);
    user.creditsBalance = (user.creditsBalance ?? 0) + updatedOrder.creditsGranted;
    user.creditsResetAt = getNextCreditCycleDate(now);
    await user.save();
  }

  return { order: updatedOrder, newlyActivated: true };
}

/**
 * Raw-body Razorpay webhook handler.
 * MUST be mounted with `express.raw({ type: "application/json" })` BEFORE `express.json()`.
 */
export const razorpayWebhookHandler: RequestHandler = async (req, res) => {
  try {
    if (!env.RAZORPAY_WEBHOOK_SECRET) {
      res.status(503).json({
        error: {
          code: "WEBHOOK_NOT_CONFIGURED",
          message: "RAZORPAY_WEBHOOK_SECRET is not configured on the server.",
        },
      });
      return;
    }

    const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(String(req.body ?? ""));
    const signature = req.headers["x-razorpay-signature"];
    const sigHeader = Array.isArray(signature) ? signature[0] : signature;

    if (!verifyRazorpayWebhookSignature(rawBody, sigHeader)) {
      res.status(400).json({
        error: {
          code: "INVALID_WEBHOOK_SIGNATURE",
          message: "Invalid Razorpay webhook signature.",
        },
      });
      return;
    }

    let payload: {
      event?: string;
      payload?: {
        payment?: {
          entity?: {
            id?: string;
            order_id?: string;
            error_description?: string;
          };
        };
        order?: {
          entity?: {
            id?: string;
          };
        };
      };
    };

    try {
      payload = JSON.parse(rawBody.toString("utf8")) as typeof payload;
    } catch {
      res.status(400).json({
        error: { code: "INVALID_JSON", message: "Webhook body is not valid JSON." },
      });
      return;
    }

    const eventHeader = req.headers["x-razorpay-event-id"];
    const explicitEventId = Array.isArray(eventHeader) ? eventHeader[0] : eventHeader;
    const eventId =
      explicitEventId?.trim() ||
      crypto.createHash("sha256").update(rawBody).digest("hex");

    const eventType = payload.event ?? "unknown";
    const paymentEntity = payload.payload?.payment?.entity;
    const orderEntity = payload.payload?.order?.entity;
    const razorpayOrderId = paymentEntity?.order_id ?? orderEntity?.id;
    const razorpayPaymentId = paymentEntity?.id;

    // Event-level idempotency check via unique index on `eventId`
    try {
      await WebhookEvent.create({
        eventId,
        eventType,
        razorpayOrderId,
        razorpayPaymentId,
      });
    } catch (err: unknown) {
      const mongoErr = err as { code?: number };
      if (mongoErr?.code === 11000) {
        res.status(200).json({ ok: true, duplicate: true });
        return;
      }
      throw err;
    }

    if ((eventType === "order.paid" || eventType === "payment.captured") && razorpayOrderId) {
      await fulfillPaidOrder({
        razorpayOrderId,
        razorpayPaymentId,
        verifiedBy: "webhook",
      });
    } else if (eventType === "payment.failed" && razorpayOrderId) {
      await BillingOrder.updateOne(
        { razorpayOrderId, status: "created" },
        {
          $set: {
            status: "failed",
            failureReason:
              paymentEntity?.error_description ?? "Payment failed at Razorpay gateway.",
            ...(razorpayPaymentId ? { razorpayPaymentId } : {}),
          },
        }
      );
    }

    res.status(200).json({ ok: true });
  } catch (err) {
    console.error("[razorpay-webhook] Error:", err);
    res.status(500).json({ error: { code: "WEBHOOK_ERROR", message: "Internal webhook error" } });
  }
};

export const billingRouter = Router();
billingRouter.use(requireAuth);

/**
 * GET /api/billing/plans
 * Returns Free and Pro plan specs, Razorpay test-mode readiness, public key ID, and user status.
 */
billingRouter.get(
  "/plans",
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const user = await syncUserPlanAndCycle(authUser.userId);
    const plans = getPlanDefinitions();

    res.json({
      razorpay: {
        configured: isRazorpayConfigured(),
        testMode: isRazorpayTestMode(),
        keyId: isRazorpayConfigured() ? env.RAZORPAY_KEY_ID ?? null : null,
      },
      plans: [plans.free, plans.pro],
      creditCosts: getCreditCosts(),
      current: {
        plan: user.plan === "pro" ? "pro" : "free",
        planExpiresAt: user.planExpiresAt ?? null,
        creditsBalance: user.creditsBalance ?? 0,
        creditsResetAt: user.creditsResetAt,
      },
    });
  })
);

/**
 * POST /api/billing/orders
 * Creates a Razorpay Checkout order for the Pro plan with optional `Idempotency-Key` support.
 */
billingRouter.post(
  "/orders",
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const plans = getPlanDefinitions();
    const proPlan = plans.pro;

    const rawIdempotency = req.headers["idempotency-key"];
    const idempotencyKey =
      typeof rawIdempotency === "string" && rawIdempotency.trim().length > 0
        ? rawIdempotency.trim().slice(0, 120)
        : undefined;

    if (idempotencyKey) {
      const existing = await BillingOrder.findOne({
        userId: authUser.userId,
        idempotencyKey,
      }).lean();
      if (existing) {
        res.status(200).json({
          order: existing,
          reused: true,
          razorpay: {
            keyId: env.RAZORPAY_KEY_ID ?? null,
            orderId: existing.razorpayOrderId,
            amount: existing.amount,
            currency: existing.currency,
            name: "ReelCraft Pro",
            description: `Pro Plan — ${existing.creditsGranted} credits (30 days)`,
          },
        });
        return;
      }
    }

    const receipt = `rc_${authUser.userId.toString().slice(-8)}_${Date.now()}`;
    const rzpOrder = await createRazorpayOrder({
      amountPaise: proPlan.pricePaise,
      currency: proPlan.currency,
      receipt,
      notes: {
        userId: authUser.userId.toString(),
        email: authUser.email,
        plan: "pro",
      },
    });

    const billingOrder = await BillingOrder.create({
      userId: authUser.userId,
      razorpayOrderId: rzpOrder.id,
      plan: "pro",
      amount: rzpOrder.amount,
      currency: rzpOrder.currency,
      creditsGranted: proPlan.monthlyCredits,
      receipt,
      idempotencyKey,
      status: "created",
    });

    res.status(201).json({
      order: billingOrder,
      reused: false,
      razorpay: {
        keyId: env.RAZORPAY_KEY_ID ?? null,
        orderId: rzpOrder.id,
        amount: rzpOrder.amount,
        currency: rzpOrder.currency,
        name: "ReelCraft Pro",
        description: `Pro Plan — ${proPlan.monthlyCredits} credits (30 days)`,
      },
    });
  })
);

const verifyPaymentSchema = z.object({
  razorpay_order_id: z.string().trim().min(1),
  razorpay_payment_id: z.string().trim().min(1),
  razorpay_signature: z.string().trim().min(1),
});

/**
 * POST /api/billing/verify
 * Verifies the Razorpay Checkout HMAC-SHA256 signature and idempotently activates Pro + credits.
 */
billingRouter.post(
  "/verify",
  validate({ body: verifyPaymentSchema }),
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body as z.infer<
      typeof verifyPaymentSchema
    >;

    const ownsOrder = await BillingOrder.findOne({
      razorpayOrderId: razorpay_order_id,
      userId: authUser.userId,
    }).lean();

    if (!ownsOrder) {
      throw new AppError(404, "ORDER_NOT_FOUND", "Billing order not found for this account.");
    }

    const valid = verifyRazorpayCheckoutSignature({
      orderId: razorpay_order_id,
      paymentId: razorpay_payment_id,
      signature: razorpay_signature,
    });

    if (!valid) {
      throw new AppError(400, "INVALID_SIGNATURE", "Payment signature verification failed.");
    }

    const { order, newlyActivated } = await fulfillPaidOrder({
      razorpayOrderId: razorpay_order_id,
      razorpayPaymentId: razorpay_payment_id,
      verifiedBy: "checkout",
    });

    const user = await User.findById(authUser.userId).lean();
    res.json({
      verified: true,
      newlyActivated,
      order,
      account: {
        plan: user?.plan ?? "free",
        planExpiresAt: user?.planExpiresAt ?? null,
        creditsBalance: user?.creditsBalance ?? 0,
        creditsResetAt: user?.creditsResetAt ?? null,
      },
    });
  })
);

/**
 * GET /api/billing/history
 * Returns the authenticated user's real Razorpay billing history newest first.
 */
billingRouter.get(
  "/history",
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const orders = await BillingOrder.find({ userId: authUser.userId })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    res.json({ orders });
  })
);
