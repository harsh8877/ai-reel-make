import crypto from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.js";
import { AppError, asyncHandler } from "../middleware/error-handler.js";
import { validate } from "../middleware/validate.js";
import { createNotification, Notification } from "../models/Notification.js";
import { User } from "../models/User.js";
import { objectIdSchema } from "../schemas/project.schema.js";

const REFERRAL_BONUS_CREDITS = 20;

const notifIdParamsSchema = z.object({
  id: objectIdSchema,
});

const applyReferralSchema = z.object({
  code: z.string().trim().min(4).max(20),
});

async function ensureReferralCode(userId: string): Promise<string> {
  const user = await User.findById(userId).select("referralCode");
  if (!user) throw new AppError(404, "USER_NOT_FOUND", "User not found");
  if (user.referralCode) return user.referralCode;

  const code = `RC${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
  user.referralCode = code;
  await user.save();
  return code;
}

export const notificationRouter = Router();

notificationRouter.use(requireAuth);

/**
 * GET /api/notifications
 */
notificationRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const userId = req.authUser!.userId;
    const [items, unreadCount] = await Promise.all([
      Notification.find({ userId }).sort({ createdAt: -1 }).limit(30).lean(),
      Notification.countDocuments({ userId, read: false }),
    ]);
    res.json({ notifications: items, unreadCount });
  })
);

/**
 * POST /api/notifications/read-all
 */
notificationRouter.post(
  "/read-all",
  asyncHandler(async (req, res) => {
    await Notification.updateMany(
      { userId: req.authUser!.userId, read: false },
      { $set: { read: true } }
    );
    res.json({ ok: true });
  })
);

/**
 * POST /api/notifications/:id/read
 */
notificationRouter.post(
  "/:id/read",
  validate({ params: notifIdParamsSchema }),
  asyncHandler(async (req, res) => {
    await Notification.updateOne(
      { _id: req.params.id, userId: req.authUser!.userId },
      { $set: { read: true } }
    );
    res.json({ ok: true });
  })
);

/**
 * GET /api/notifications/referral
 * Returns user's unique referral code, invite path, and total bonus credits earned.
 */
notificationRouter.get(
  "/referral",
  asyncHandler(async (req, res) => {
    const userId = req.authUser!.userId.toString();
    const referralCode = await ensureReferralCode(userId);
    const user = await User.findById(userId)
      .select("referralCount referredBy")
      .lean();
    const count = user?.referralCount ?? 0;

    res.json({
      referralCode,
      invitePath: `/login?ref=${referralCode}`,
      referralCount: count,
      bonusPerReferral: REFERRAL_BONUS_CREDITS,
      creditsEarned: count * REFERRAL_BONUS_CREDITS,
      alreadyClaimed: Boolean(user?.referredBy),
    });
  })
);

/**
 * POST /api/notifications/referral/apply
 * Applies a friend's referral code — BOTH inviter and invitee receive +20 bonus credits.
 */
notificationRouter.post(
  "/referral/apply",
  validate({ body: applyReferralSchema }),
  asyncHandler(async (req, res) => {
    const authUserId = req.authUser!.userId.toString();
    const code = (req.body as z.infer<typeof applyReferralSchema>).code.toUpperCase();

    const [me, inviter] = await Promise.all([
      User.findById(authUserId),
      User.findOne({ referralCode: code }),
    ]);

    if (!me) throw new AppError(404, "USER_NOT_FOUND", "User not found");
    if (me.referredBy) {
      throw new AppError(409, "REFERRAL_ALREADY_USED", "You already claimed a referral bonus.");
    }
    if (!inviter) {
      throw new AppError(404, "INVALID_REFERRAL_CODE", "Referral code not found.");
    }
    if (inviter._id.toString() === me._id.toString()) {
      throw new AppError(400, "SELF_REFERRAL", "You cannot use your own referral code.");
    }

    me.referredBy = inviter._id;
    me.creditsBalance = (me.creditsBalance ?? 0) + REFERRAL_BONUS_CREDITS;
    await me.save();

    inviter.referralCount = (inviter.referralCount ?? 0) + 1;
    inviter.creditsBalance = (inviter.creditsBalance ?? 0) + REFERRAL_BONUS_CREDITS;
    await inviter.save();

    await Promise.all([
      createNotification({
        userId: me._id,
        type: "referral_bonus",
        title: `+${REFERRAL_BONUS_CREDITS} Referral Bonus Credits!`,
        message: `Welcome! You redeemed ${code} and earned ${REFERRAL_BONUS_CREDITS} free credits.`,
        href: "/settings?tab=plans",
      }),
      createNotification({
        userId: inviter._id,
        type: "referral_bonus",
        title: `+${REFERRAL_BONUS_CREDITS} Creator Invite Bonus!`,
        message: `A creator joined using your code ${code}. You both received ${REFERRAL_BONUS_CREDITS} bonus credits.`,
        href: "/settings?tab=plans",
      }),
    ]);

    res.json({
      applied: true,
      bonusCredits: REFERRAL_BONUS_CREDITS,
      newBalance: me.creditsBalance,
    });
  })
);
