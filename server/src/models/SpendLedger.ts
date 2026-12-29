import mongoose, { Schema, type InferSchemaType } from "mongoose";
import { env } from "../config/env.js";
import { AppError } from "../middleware/error-handler.js";

const spendLedgerSchema = new Schema(
  {
    scope: {
      type: String,
      enum: ["site", "user"],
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
async function ensureLedgerDoc(scope: "site" | "user", scopeId: string, dayKey: string) {
  await SpendLedger.updateOne(
    { scope, scopeId, dayKey },
    { $setOnInsert: { scope, scopeId, dayKey, reservedUsd: 0, jobCount: 0 } },
    { upsert: true }
  );
}

/**
 * Atomically reserves budget against BOTH the user's daily cap and the site-wide daily cap.
 * Rolls back the user reservation if the site-wide cap is hit so no phantom spend leaks.
 */
export async function reserveDailySpend(params: {
  userId: string;
  costUsd: number;
  dayKey?: string;
}): Promise<{ dayKey: string }> {
  const dayKey = params.dayKey ?? getUtcDayKey();
  const cost = roundUsd(params.costUsd);
  const maxUserUsd = roundUsd(env.GEN_USER_DAILY_SPEND_LIMIT_USD);
  const maxSiteUsd = roundUsd(env.GEN_SITE_DAILY_SPEND_LIMIT_USD);

  await Promise.all([
    ensureLedgerDoc("user", params.userId, dayKey),
    ensureLedgerDoc("site", "global", dayKey),
  ]);

  // 1. Atomic user reservation (spend + count cap)
  const userUpdated = await SpendLedger.findOneAndUpdate(
    {
      scope: "user",
      scopeId: params.userId,
      dayKey,
      reservedUsd: { $lte: roundUsd(maxUserUsd - cost) + 0.0001 },
      jobCount: { $lt: env.GEN_USER_DAILY_COUNT_LIMIT },
    },
    {
      $inc: { reservedUsd: cost, jobCount: 1 },
    },
    { new: true }
  );

  if (!userUpdated) {
    throw new AppError(
      429,
      "USER_DAILY_LIMIT_EXCEEDED",
      `Daily generation limit reached ($${maxUserUsd.toFixed(2)} or ${env.GEN_USER_DAILY_COUNT_LIMIT} generations per UTC day).`
    );
  }

  // 2. Atomic site-wide reservation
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
    // Roll back user reservation immediately
    await SpendLedger.updateOne(
      { scope: "user", scopeId: params.userId, dayKey },
      { $inc: { reservedUsd: -cost, jobCount: -1 } }
    );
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
  dayKey: string;
}): Promise<void> {
  const cost = roundUsd(params.costUsd);
  await Promise.allSettled([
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
  ]);
}

export async function getDailyUsageSnapshot(userId: string, dayKey = getUtcDayKey()) {
  const [userLedger, siteLedger] = await Promise.all([
    SpendLedger.findOne({ scope: "user", scopeId: userId, dayKey }).lean(),
    SpendLedger.findOne({ scope: "site", scopeId: "global", dayKey }).lean(),
  ]);

  const userSpent = roundUsd(userLedger?.reservedUsd ?? 0);
  const userCount = userLedger?.jobCount ?? 0;
  const siteSpent = roundUsd(siteLedger?.reservedUsd ?? 0);

  return {
    dayKey,
    resetAt: getNextUtcMidnightIso(),
    userSpentTodayUsd: userSpent,
    userCountToday: userCount,
    userRemainingUsd: roundUsd(Math.max(0, env.GEN_USER_DAILY_SPEND_LIMIT_USD - userSpent)),
    userRemainingCount: Math.max(0, env.GEN_USER_DAILY_COUNT_LIMIT - userCount),
    siteSpentTodayUsd: siteSpent,
    siteRemainingUsd: roundUsd(Math.max(0, env.GEN_SITE_DAILY_SPEND_LIMIT_USD - siteSpent)),
  };
}
