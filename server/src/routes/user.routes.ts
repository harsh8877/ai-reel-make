import { Router } from "express";
import { z } from "zod";
import { getFirebaseAuth } from "../config/firebase.js";
import { deleteR2Object } from "../config/r2.js";
import { requireAuth } from "../middleware/auth.js";
import { AppError, asyncHandler } from "../middleware/error-handler.js";
import { validate } from "../middleware/validate.js";
import { Asset } from "../models/Asset.js";
import { BillingOrder } from "../models/BillingOrder.js";
import { Clip } from "../models/Clip.js";
import { Generation } from "../models/Generation.js";
import { Job } from "../models/Job.js";
import { Project } from "../models/Project.js";
import { SpendLedger } from "../models/SpendLedger.js";
import { User } from "../models/User.js";
import {
  getCreditCosts,
  getPlanDefinitions,
  getUserStorageUsage,
  syncUserPlanAndCycle,
} from "../services/plans.js";

export const userRouter = Router();
userRouter.use(requireAuth);

const updateProfileSchema = z.object({
  displayName: z.string().trim().min(1).max(80),
});

const deleteAccountSchema = z.object({
  confirm: z.literal("DELETE"),
});

const toggleFavouriteSchema = z.object({
  section: z.enum(["subtitles", "colours", "effects"]),
  itemId: z.string().trim().min(1).max(80),
  favourited: z.boolean(),
});

/**
 * GET /api/users/me
 * Returns authenticated profile, active plan, credits balance, real storage breakdown, and counts.
 */
userRouter.get(
  "/me",
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const user = await syncUserPlanAndCycle(authUser.userId);
    const planId = user.plan === "pro" ? "pro" : "free";
    const plan = getPlanDefinitions()[planId];
    const storage = await getUserStorageUsage(user._id);

    res.json({
      profile: {
        id: user._id.toString(),
        firebaseUid: user.firebaseUid,
        email: user.email,
        displayName: user.displayName ?? "",
        role: user.role === "admin" ? "admin" : "user",
        plan: planId,
        planName: plan.name,
        planExpiresAt: user.planExpiresAt ?? null,
        creditsBalance: user.creditsBalance ?? 0,
        monthlyCredits: plan.monthlyCredits,
        creditsResetAt: user.creditsResetAt,
        createdAt: user.createdAt,
      },
      storage: {
        ...storage,
        limitBytes: plan.storageLimitBytes,
        percentUsed: Math.min(
          100,
          Math.round((storage.totalBytes / Math.max(1, plan.storageLimitBytes)) * 1000) / 10
        ),
      },
      creditCosts: getCreditCosts(),
    });
  })
);

/**
 * PATCH /api/users/me
 * Updates editable profile fields (display name).
 */
userRouter.patch(
  "/me",
  validate({ body: updateProfileSchema }),
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const { displayName } = req.body as z.infer<typeof updateProfileSchema>;

    const user = await User.findByIdAndUpdate(
      authUser.userId,
      { $set: { displayName } },
      { new: true }
    ).lean();

    if (!user) throw new AppError(404, "USER_NOT_FOUND", "User not found");

    res.json({
      displayName: user.displayName ?? "",
    });
  })
);

/**
 * DELETE /api/users/me
 * Permanently deletes the authenticated user's R2 media files, MongoDB records
 * (projects, clips, jobs, assets, generations, billing history, spend ledger),
 * and Firebase Auth account.
 */
userRouter.delete(
  "/me",
  validate({ body: deleteAccountSchema }),
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const userId = authUser.userId;

    // Collect every owned R2 key across all collections before deleting DB records
    const [projects, clips, jobs, assets, generations] = await Promise.all([
      Project.find({ userId }).select("r2Key").lean(),
      Clip.find({ userId })
        .select("videoKey thumbnailKey coverKey filmstripKeys maskKeys")
        .lean(),
      Job.find({ userId }).select("outputKey").lean(),
      Asset.find({ userId }).select("r2Key").lean(),
      Generation.find({ userId })
        .select("outputKey thumbnailKey referenceImageKey")
        .lean(),
    ]);

    const r2Keys = new Set<string>();
    for (const p of projects) if (p.r2Key) r2Keys.add(p.r2Key);
    for (const c of clips) {
      if (c.videoKey) r2Keys.add(c.videoKey);
      if (c.thumbnailKey) r2Keys.add(c.thumbnailKey);
      if (c.coverKey) r2Keys.add(c.coverKey);
      for (const k of c.filmstripKeys ?? []) if (k) r2Keys.add(k);
      for (const k of c.maskKeys ?? []) if (k) r2Keys.add(k);
    }
    for (const j of jobs) if (j.outputKey) r2Keys.add(j.outputKey);
    for (const a of assets) if (a.r2Key) r2Keys.add(a.r2Key);
    for (const g of generations) {
      if (g.outputKey) r2Keys.add(g.outputKey);
      if (g.thumbnailKey) r2Keys.add(g.thumbnailKey);
      if (g.referenceImageKey) r2Keys.add(g.referenceImageKey);
    }

    // Delete R2 objects in bounded batches of 20
    const keyList = Array.from(r2Keys);
    let deletedFilesCount = 0;
    for (let i = 0; i < keyList.length; i += 20) {
      const batch = keyList.slice(i, i + 20);
      const results = await Promise.allSettled(batch.map((k) => deleteR2Object(k)));
      deletedFilesCount += results.filter((r) => r.status === "fulfilled").length;
    }

    // Delete all user MongoDB records
    await Promise.all([
      Clip.deleteMany({ userId }),
      Job.deleteMany({ userId }),
      Project.deleteMany({ userId }),
      Asset.deleteMany({ userId }),
      Generation.deleteMany({ userId }),
      BillingOrder.deleteMany({ userId }),
      SpendLedger.deleteMany({ scope: "user", scopeId: userId.toString() }),
      User.deleteOne({ _id: userId }),
    ]);

    // Delete Firebase Auth account (best-effort if already removed)
    await getFirebaseAuth().deleteUser(authUser.firebaseUid).catch((err) => {
      console.error("[account-delete] Firebase deleteUser failed:", err);
    });

    res.json({
      deleted: true,
      deletedFilesCount,
    });
  })
);

/**
 * GET /api/users/me/favourites
 * Returns the authenticated user's persisted favourites for subtitles, colours, and effects.
 */
userRouter.get(
  "/me/favourites",
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const user = await User.findById(authUser.userId).lean();
    if (!user) throw new AppError(404, "USER_NOT_FOUND", "User not found");

    res.json({
      favourites: {
        subtitles: user.favourites?.subtitles ?? [],
        colours: user.favourites?.colours ?? [],
        effects: user.favourites?.effects ?? [],
      },
    });
  })
);

/**
 * PATCH /api/users/me/favourites
 * Atomically adds or removes an item ID in the user's favourites list.
 */
userRouter.patch(
  "/me/favourites",
  validate({ body: toggleFavouriteSchema }),
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const { section, itemId, favourited } = req.body as z.infer<typeof toggleFavouriteSchema>;
    const pathKey = `favourites.${section}`;

    const update = favourited
      ? { $addToSet: { [pathKey]: itemId } }
      : { $pull: { [pathKey]: itemId } };

    const user = await User.findByIdAndUpdate(authUser.userId, update, { new: true }).lean();
    if (!user) throw new AppError(404, "USER_NOT_FOUND", "User not found");

    res.json({
      favourites: {
        subtitles: user.favourites?.subtitles ?? [],
        colours: user.favourites?.colours ?? [],
        effects: user.favourites?.effects ?? [],
      },
    });
  })
);
