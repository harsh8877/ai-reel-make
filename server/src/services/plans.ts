import type mongoose from "mongoose";
import { env } from "../config/env.js";
import { AppError } from "../middleware/error-handler.js";
import { Asset } from "../models/Asset.js";
import { Clip } from "../models/Clip.js";
import { Generation } from "../models/Generation.js";
import { createNotification } from "../models/Notification.js";
import { Project } from "../models/Project.js";
import { getNextCreditCycleDate, User } from "../models/User.js";

export type PlanId = "free" | "pro";

export interface PlanDefinition {
  id: PlanId;
  name: string;
  pricePaise: number;
  currency: string;
  monthlyCredits: number;
  storageLimitBytes: number;
  billingCycleDays: number;
  features: string[];
}

export function getPlanDefinitions(): Record<PlanId, PlanDefinition> {
  return {
    free: {
      id: "free",
      name: "Free",
      pricePaise: 0,
      currency: env.RAZORPAY_PRO_CURRENCY,
      monthlyCredits: env.FREE_MONTHLY_CREDITS,
      storageLimitBytes: env.FREE_STORAGE_LIMIT_BYTES,
      billingCycleDays: 30,
      features: [
        `${env.FREE_MONTHLY_CREDITS} monthly credits`,
        `${Math.round(env.FREE_STORAGE_LIMIT_BYTES / (1024 * 1024 * 1024))} GB cloud storage`,
        "9:16 editor, subtitles & effects",
        "7-day export & generation retention",
      ],
    },
    pro: {
      id: "pro",
      name: "Pro",
      pricePaise: env.RAZORPAY_PRO_AMOUNT_PAISE,
      currency: env.RAZORPAY_PRO_CURRENCY,
      monthlyCredits: env.PRO_MONTHLY_CREDITS,
      storageLimitBytes: env.PRO_STORAGE_LIMIT_BYTES,
      billingCycleDays: 30,
      features: [
        `${env.PRO_MONTHLY_CREDITS} monthly credits`,
        `${Math.round(env.PRO_STORAGE_LIMIT_BYTES / (1024 * 1024 * 1024))} GB cloud storage`,
        "Priority video exports & AI generation",
        "Full cover studio, chat edit & metadata AI",
      ],
    },
  };
}

export function getCreditCosts() {
  return {
    uploadProject: env.CREDIT_COST_UPLOAD_PROJECT,
    exportClip: env.CREDIT_COST_EXPORT_CLIP,
    generateImage: env.CREDIT_COST_GEN_IMAGE,
    generateVideo: env.CREDIT_COST_GEN_VIDEO,
    autoBroll: Math.max(2, env.CREDIT_COST_GEN_IMAGE * 2),
  };
}

/**
 * Ensures expired Pro plans downgrade cleanly back to Free and expired 30-day
 * credit cycles refresh atomically before checking/charging credits.
 */
export async function syncUserPlanAndCycle(userId: mongoose.Types.ObjectId | string) {
  const user = await User.findById(userId);
  if (!user) throw new AppError(404, "USER_NOT_FOUND", "User not found");

  const now = new Date();
  let dirty = false;

  if (user.plan === "pro" && user.planExpiresAt && user.planExpiresAt.getTime() <= now.getTime()) {
    user.plan = "free";
    user.planExpiresAt = undefined;
    user.creditsBalance = Math.min(user.creditsBalance ?? 0, env.FREE_MONTHLY_CREDITS);
    user.creditsResetAt = getNextCreditCycleDate(now);
    dirty = true;
  } else if (!user.creditsResetAt || user.creditsResetAt.getTime() <= now.getTime()) {
    const planDef = getPlanDefinitions()[user.plan === "pro" ? "pro" : "free"];
    user.creditsBalance = planDef.monthlyCredits;
    user.creditsResetAt = getNextCreditCycleDate(now);
    dirty = true;
  }

  if (dirty) {
    await user.save();
  }

  return user;
}

/**
 * Atomically deducts credits on the server. Throws 402 INSUFFICIENT_CREDITS if short.
 */
export async function consumeCredits(
  userId: mongoose.Types.ObjectId | string,
  cost: number,
  actionLabel: string
): Promise<{ remainingBalance: number }> {
  const synced = await syncUserPlanAndCycle(userId);
  if (cost <= 0) {
    return { remainingBalance: synced.creditsBalance ?? 0 };
  }

  const updated = await User.findOneAndUpdate(
    { _id: userId, creditsBalance: { $gte: cost } },
    { $inc: { creditsBalance: -cost } },
    { new: true }
  ).lean();

  if (!updated) {
    throw new AppError(
      402,
      "INSUFFICIENT_CREDITS",
      `Not enough credits to ${actionLabel}. Need ${cost}, have ${synced.creditsBalance ?? 0}. Upgrade to Pro for ${env.PRO_MONTHLY_CREDITS} monthly credits.`,
      {
        required: cost,
        balance: synced.creditsBalance ?? 0,
        plan: synced.plan,
      }
    );
  }

  const remaining = updated.creditsBalance ?? 0;
  if (remaining <= 5) {
    await createNotification({
      userId,
      type: "credits_low",
      title: `Credits running low (${remaining} left)`,
      message: "Invite a creator for +20 bonus credits or upgrade to Pro in Settings.",
      href: "/settings?tab=plans",
    });
  }
  return { remainingBalance: remaining };
}

/**
 * Refunds previously deducted credits when a downstream enqueue/operation fails.
 */
export async function refundCredits(
  userId: mongoose.Types.ObjectId | string,
  cost: number
): Promise<void> {
  if (cost <= 0) return;
  await User.updateOne({ _id: userId }, { $inc: { creditsBalance: cost } }).catch(() => undefined);
}

/**
 * Computes real storage usage across MongoDB collections for a user (zero mock numbers).
 */
export async function getUserStorageUsage(userId: mongoose.Types.ObjectId | string) {
  const oid = userId;
  const [projectAgg, assetAgg, genAgg, clipCount] = await Promise.all([
    Project.aggregate<{ totalBytes: number; count: number }>([
      { $match: { userId: oid } },
      {
        $group: {
          _id: null,
          totalBytes: { $sum: { $ifNull: ["$fileSizeBytes", 0] } },
          count: { $sum: 1 },
        },
      },
    ]),
    Asset.aggregate<{ totalBytes: number; count: number }>([
      { $match: { userId: oid, uploaded: true } },
      {
        $group: {
          _id: null,
          totalBytes: { $sum: { $ifNull: ["$fileSizeBytes", 0] } },
          count: { $sum: 1 },
        },
      },
    ]),
    Generation.aggregate<{ totalBytes: number; count: number }>([
      { $match: { userId: oid, deletedAt: { $exists: false } } },
      {
        $group: {
          _id: null,
          totalBytes: { $sum: { $ifNull: ["$fileSizeBytes", 0] } },
          count: { $sum: 1 },
        },
      },
    ]),
    Clip.countDocuments({ userId: oid }),
  ]);

  const projectsBytes = projectAgg[0]?.totalBytes ?? 0;
  const projectCount = projectAgg[0]?.count ?? 0;
  const assetsBytes = assetAgg[0]?.totalBytes ?? 0;
  const assetCount = assetAgg[0]?.count ?? 0;
  const generationsBytes = genAgg[0]?.totalBytes ?? 0;
  const generationCount = genAgg[0]?.count ?? 0;

  return {
    totalBytes: projectsBytes + assetsBytes + generationsBytes,
    projectsBytes,
    assetsBytes,
    generationsBytes,
    projectCount,
    clipCount,
    assetCount,
    generationCount,
  };
}

export async function assertStorageQuota(
  userId: mongoose.Types.ObjectId | string,
  incomingBytes: number
): Promise<void> {
  const user = await syncUserPlanAndCycle(userId);
  const plan = getPlanDefinitions()[user.plan === "pro" ? "pro" : "free"];
  const usage = await getUserStorageUsage(user._id);

  if (usage.totalBytes + incomingBytes > plan.storageLimitBytes) {
    throw new AppError(
      403,
      "STORAGE_LIMIT_EXCEEDED",
      `Storage limit reached for your ${plan.name} plan (${Math.round(
        plan.storageLimitBytes / (1024 * 1024 * 1024)
      )} GB). Delete unused projects or upgrade to Pro.`
    );
  }
}
