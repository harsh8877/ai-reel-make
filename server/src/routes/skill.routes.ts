import crypto from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.js";
import { AppError, asyncHandler } from "../middleware/error-handler.js";
import { validate } from "../middleware/validate.js";
import { CustomSkill } from "../models/CustomSkill.js";
import { objectIdSchema } from "../schemas/project.schema.js";
import { syncUserPlanAndCycle } from "../services/plans.js";

const skillIdParamsSchema = z.object({
  skillId: objectIdSchema,
});

const shareTokenParamsSchema = z.object({
  shareToken: z.string().trim().min(6).max(64),
});

const createCustomSkillSchema = z.object({
  name: z.string().trim().min(2).max(60),
  category: z
    .enum(["Artistic", "Motion", "Retro", "Typography", "Cinematic"])
    .default("Cinematic"),
  description: z.string().trim().max(240).optional().default(""),
  baseSkillId: z.string().trim().max(80).nullable().optional(),
  thumbnailUrl: z.string().trim().max(2000).nullable().optional(),
  effects: z.array(z.record(z.unknown())).max(60).default([]),
  colour: z.record(z.unknown()),
  subtitleStyle: z.record(z.unknown()),
  audioMix: z.record(z.unknown()).optional(),
});

export const skillRouter = Router();

/**
 * GET /api/skills/shared/:shareToken
 * Public read-only preview endpoint for shareable custom skill links.
 */
skillRouter.get(
  "/shared/:shareToken",
  validate({ params: shareTokenParamsSchema }),
  asyncHandler(async (req, res) => {
    const skill = await CustomSkill.findOne({
      shareToken: req.params.shareToken,
      isPublic: true,
    })
      .select("-userId")
      .lean();

    if (!skill) {
      throw new AppError(404, "SKILL_NOT_FOUND", "Shared skill link not found or expired.");
    }

    res.json({ skill });
  })
);

skillRouter.use(requireAuth);

/**
 * GET /api/skills
 * Lists custom "My Skills" saved by the signed-in user.
 */
skillRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const skills = await CustomSkill.find({ userId: req.authUser!.userId })
      .sort({ createdAt: -1 })
      .lean();

    res.json({ skills });
  })
);

/**
 * POST /api/skills
 * Saves the current EditDoc look (colour + effects + subtitleStyle + audioMix + skillOverlay)
 * as a reusable custom Skill. Free users can save 1 skill; Pro unlocks unlimited.
 */
skillRouter.post(
  "/",
  validate({ body: createCustomSkillSchema }),
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const body = req.body as z.infer<typeof createCustomSkillSchema>;
    const user = await syncUserPlanAndCycle(authUser.userId);

    const existingCount = await CustomSkill.countDocuments({ userId: authUser.userId });
    if (user.plan !== "pro" && existingCount >= 1) {
      throw new AppError(
        403,
        "PRO_REQUIRED",
        "Free accounts include 1 custom skill. Upgrade to Pro in Settings to save unlimited My Skills."
      );
    }

    const shareToken = crypto.randomBytes(8).toString("hex");
    const skill = await CustomSkill.create({
      userId: authUser.userId,
      name: body.name,
      category: body.category,
      description: body.description || "Custom saved look from the ReelCraft editor.",
      baseSkillId: body.baseSkillId ?? null,
      thumbnailUrl: body.thumbnailUrl ?? null,
      effects: body.effects,
      colour: body.colour,
      subtitleStyle: body.subtitleStyle,
      audioMix: body.audioMix ?? { speechVolume: 1, targetLufs: -14 },
      shareToken,
      isPublic: false,
    });

    res.status(201).json({ skill });
  })
);

/**
 * POST /api/skills/:skillId/share
 * Enables public shareable link for a custom skill and returns its shareToken.
 */
skillRouter.post(
  "/:skillId/share",
  validate({ params: skillIdParamsSchema }),
  asyncHandler(async (req, res) => {
    const authUser = req.authUser!;
    const skill = await CustomSkill.findOne({
      _id: req.params.skillId,
      userId: authUser.userId,
    });

    if (!skill) {
      throw new AppError(404, "SKILL_NOT_FOUND", "Custom skill not found.");
    }

    if (!skill.shareToken) {
      skill.shareToken = crypto.randomBytes(8).toString("hex");
    }
    skill.isPublic = true;
    await skill.save();

    res.json({
      shareToken: skill.shareToken,
      sharePath: `/skills?share=${skill.shareToken}`,
      skill,
    });
  })
);

/**
 * DELETE /api/skills/:skillId
 */
skillRouter.delete(
  "/:skillId",
  validate({ params: skillIdParamsSchema }),
  asyncHandler(async (req, res) => {
    const deleted = await CustomSkill.findOneAndDelete({
      _id: req.params.skillId,
      userId: req.authUser!.userId,
    }).lean();

    if (!deleted) {
      throw new AppError(404, "SKILL_NOT_FOUND", "Custom skill not found.");
    }

    res.json({ deleted: true, id: req.params.skillId });
  })
);
