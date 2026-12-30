import mongoose, { Schema, type InferSchemaType } from "mongoose";
import { env } from "../config/env.js";
import { AppError } from "../middleware/error-handler.js";

const spendLedgerSchema = new Schema(
  {
    scope: {
      type: String,
      enum: ["site", "user", "user_image", "user_video"],
      required: true,
    },
    scopeId: {
      type: String,
      required: true,
    },
    dayKey: {
      type: String,
      required: true,
    },
    reservedUsd: {
      type: Number,
      default: 0,
      min: 0,
    },
    jobCount: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

spendLedgerSchema.index({ scope: 1, scopeId: 1, dayKey: 1 }, { unique: true });

export type SpendLedgerRecord = InferSchemaType<typeof spendLedgerSchema>;

export const SpendLedger: mongoose.Model<SpendLedgerRecord> =
  (mongoose.models.SpendLedger as mongoose.Model<SpendLedgerRecord> | undefined) ??
  mongoose.model<SpendLedgerRecord>("SpendLedger", spendLedgerSchema);

export function getUtcDayKey(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function getNextUtcMidnightIso(date = new Date()): string {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + 1)
  ).toISOString();
}

function roundUsd(value: number): number {
  return Math.round(value * 10000) / 10000;
}

/**
 * Ensures the daily ledger documents exist before atomic `$expr`/`$lte` conditional reservation.
 */
async function ensureLedgerDoc(
  scope: "site" | "user" | "user_image" | "user_video",
  scopeId: string,
  dayKey: string
) {
  await SpendLedger.updateOne(
    { scope, scopeId, dayKey },
    { $setOnInsert: { scope, scopeId, dayKey, reservedUsd: 0, jobCount: 0 } },
    { upsert: true }
  );
}

/**
 * Atomically reserves budget against:
 *   1. The user's per-type daily count cap (image vs video separately)
 *   2. The user's daily USD spend cap
 *   3. The site-wide daily USD spend cap
 * Rolls back cleanly on any failure so no phantom spend/count leaks.
 */
export async function reserveDailySpend(params: {
  userId: string;
  costUsd: number;
  kind?: "image" | "video";
  dayKey?: string;
}): Promise<{ dayKey: string }> {
  const dayKey = params.dayKey ?? getUtcDayKey();
  const cost = roundUsd(params.costUsd);
  const maxUserUsd = roundUsd(env.GEN_USER_DAILY_SPEND_LIMIT_USD);
  const maxSiteUsd = roundUsd(env.GEN_SITE_DAILY_SPEND_LIMIT_USD);
  const kindScope =
    params.kind === "image"
      ? "user_image"
      : params.kind === "video"
        ? "user_video"
        : null;
  const maxKindCount =
    params.kind === "image"
      ? env.GEN_USER_DAILY_IMAGE_LIMIT
      : params.kind === "video"
        ? env.GEN_USER_DAILY_VIDEO_LIMIT
        : env.GEN_USER_DAILY_COUNT_LIMIT;

  const ensures = [
    ensureLedgerDoc("user", params.userId, dayKey),
    ensureLedgerDoc("site", "global", dayKey),
  ];
  if (kindScope) ensures.push(ensureLedgerDoc(kindScope, params.userId, dayKey));
  await Promise.all(ensures);

  // 1. Atomic per-type user count reservation (separate image vs video limits)
  if (kindScope) {
    const kindUpdated = await SpendLedger.findOneAndUpdate(
      {
        scope: kindScope,
        scopeId: params.userId,
        dayKey,
        jobCount: { $lt: maxKindCount },
      },
      {
        $inc: { reservedUsd: cost, jobCount: 1 },
      },
      { new: true }
    );

    if (!kindUpdated) {
      throw new AppError(
        429,
        params.kind === "image"
          ? "USER_DAILY_IMAGE_LIMIT_EXCEEDED"
          : "USER_DAILY_VIDEO_LIMIT_EXCEEDED",
        `Daily ${params.kind} limit reached (${maxKindCount} ${params.kind}s per UTC day).`
      );
    }
  }

  // 2. Atomic user USD spend reservation
  const userUpdated = await SpendLedger.findOneAndUpdate(
    {
      scope: "user",
      scopeId: params.userId,
      dayKey,
      reservedUsd: { $lte: roundUsd(maxUserUsd - cost) + 0.0001 },
    },
    {
      $inc: { reservedUsd: cost, jobCount: 1 },
    },
    { new: true }
  );

  if (!userUpdated) {
    if (kindScope) {
      await SpendLedger.updateOne(
        { scope: kindScope, scopeId: params.userId, dayKey },
        { $inc: { reservedUsd: -cost, jobCount: -1 } }
      );
    }
    throw new AppError(
      429,
      "USER_DAILY_LIMIT_EXCEEDED",
      `Daily spend limit reached ($${maxUserUsd.toFixed(2)} per UTC day).`
    );
  }

  // 3. Atomic site-wide reservation
  const siteUpdated = await SpendLedger.findOneAndUpdate(
    {
      scope: "site",
      scopeId: "global",
      dayKey,
      reservedUsd: { $lte: roundUsd(maxSiteUsd - cost) + 0.0001 },
    },
    {
      $inc: { reservedUsd: cost, jobCount: 1 },
    },
    { new: true }
  );

  if (!siteUpdated) {
    // Roll back user + per-type reservations immediately
    const rollbacks = [
      SpendLedger.updateOne(
        { scope: "user", scopeId: params.userId, dayKey },
        { $inc: { reservedUsd: -cost, jobCount: -1 } }
      ),
    ];
    if (kindScope) {
      rollbacks.push(
        SpendLedger.updateOne(
          { scope: kindScope, scopeId: params.userId, dayKey },
          { $inc: { reservedUsd: -cost, jobCount: -1 } }
        )
      );
    }
    await Promise.all(rollbacks);
    throw new AppError(
      429,
      "SITE_DAILY_LIMIT_EXCEEDED",
      "The site-wide daily generation budget has been reached. Please try again after UTC midnight."
    );
  }

  return { dayKey };
}

/**
 * Releases previously reserved spend when a generation fails or is blocked by safety filters
 * (providers do not bill failed or safety-filtered outputs).
 */
export async function releaseDailySpend(params: {
  userId: string;
  costUsd: number;
  kind?: "image" | "video";
  dayKey: string;
}): Promise<void> {
  const cost = roundUsd(params.costUsd);
  const kindScope =
    params.kind === "image"
      ? "user_image"
      : params.kind === "video"
        ? "user_video"
        : null;

  const updates = [
    SpendLedger.updateOne(
      { scope: "user", scopeId: params.userId, dayKey: params.dayKey },
      [
        {
          $set: {
            reservedUsd: { $max: [0, { $subtract: ["$reservedUsd", cost] }] },
            jobCount: { $max: [0, { $subtract: ["$jobCount", 1] }] },
          },
        },
      ]
    ),
    SpendLedger.updateOne(
      { scope: "site", scopeId: "global", dayKey: params.dayKey },
      [
        {
          $set: {
            reservedUsd: { $max: [0, { $subtract: ["$reservedUsd", cost] }] },
            jobCount: { $max: [0, { $subtract: ["$jobCount", 1] }] },
          },
        },
      ]
    ),
  ];

  if (kindScope) {
    updates.push(
      SpendLedger.updateOne(
        { scope: kindScope, scopeId: params.userId, dayKey: params.dayKey },
        [
          {
            $set: {
              reservedUsd: { $max: [0, { $subtract: ["$reservedUsd", cost] }] },
              jobCount: { $max: [0, { $subtract: ["$jobCount", 1] }] },
            },
          },
        ]
      )
    );
  }

  await Promise.allSettled(updates);
}

export async function getDailyUsageSnapshot(userId: string, dayKey = getUtcDayKey()) {
  const [userLedger, siteLedger, imageLedger, videoLedger] = await Promise.all([
    SpendLedger.findOne({ scope: "user", scopeId: userId, dayKey }).lean(),
    SpendLedger.findOne({ scope: "site", scopeId: "global", dayKey }).lean(),
    SpendLedger.findOne({ scope: "user_image", scopeId: userId, dayKey }).lean(),
    SpendLedger.findOne({ scope: "user_video", scopeId: userId, dayKey }).lean(),
  ]);

  const userSpent = roundUsd(userLedger?.reservedUsd ?? 0);
  const userCount = userLedger?.jobCount ?? 0;
  const siteSpent = roundUsd(siteLedger?.reservedUsd ?? 0);
  const imageCount = imageLedger?.jobCount ?? 0;
  const imageSpent = roundUsd(imageLedger?.reservedUsd ?? 0);
  const videoCount = videoLedger?.jobCount ?? 0;
  const videoSpent = roundUsd(videoLedger?.reservedUsd ?? 0);

  return {
    dayKey,
    resetAt: getNextUtcMidnightIso(),
    userSpentTodayUsd: userSpent,
    userCountToday: userCount,
    userRemainingUsd: roundUsd(Math.max(0, env.GEN_USER_DAILY_SPEND_LIMIT_USD - userSpent)),
    userRemainingCount: Math.max(0, env.GEN_USER_DAILY_COUNT_LIMIT - userCount),
    siteSpentTodayUsd: siteSpent,
    siteRemainingUsd: roundUsd(Math.max(0, env.GEN_SITE_DAILY_SPEND_LIMIT_USD - siteSpent)),
    byType: {
      image: {
        countToday: imageCount,
        dailyLimit: env.GEN_USER_DAILY_IMAGE_LIMIT,
        remainingCount: Math.max(0, env.GEN_USER_DAILY_IMAGE_LIMIT - imageCount),
        spentTodayUsd: imageSpent,
      },
      video: {
        countToday: videoCount,
        dailyLimit: env.GEN_USER_DAILY_VIDEO_LIMIT,
        remainingCount: Math.max(0, env.GEN_USER_DAILY_VIDEO_LIMIT - videoCount),
        spentTodayUsd: videoSpent,
      },
    },
  };
}
