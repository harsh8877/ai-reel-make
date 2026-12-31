import crypto from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { z } from "zod";
import { env } from "../config/env.js";
import { createPresignedReadUrl, uploadFileToR2 } from "../config/r2.js";
import { AppError } from "../middleware/error-handler.js";
import { Asset } from "../models/Asset.js";
import type { EditDoc, ImageOverlayItem, KenBurnsMotion } from "../types/edit-doc.js";
import {
  generateImageWithCloudflare,
  generateImageWithPollinations,
} from "./free-image.js";
import { generateImageWithGemini } from "./gemini-media.js";

const brollPlanSchema = z.object({
  moments: z
    .array(
      z.object({
        label: z.string().trim().min(2).max(60),
        prompt: z.string().trim().min(8).max(240),
        fromFrame: z.number().int().min(0),
        toFrame: z.number().int().positive(),
        kenBurns: z.enum(["zoom-in", "zoom-out", "pan-left", "pan-right"]).default("zoom-in"),
      })
    )
    .min(1)
    .max(4),
});

interface PlannedBrollMoment {
  label: string;
  prompt: string;
  fromFrame: number;
  toFrame: number;
  kenBurns: Exclude<KenBurnsMotion, "none">;
}

function buildFallbackMoments(doc: EditDoc, maxClips: number): PlannedBrollMoment[] {
  const fps = doc.fps || 30;
  const start = doc.trim.from;
  const end = Math.max(start + fps * 3, doc.trim.to);
  const span = end - start;
  const words = [...doc.words].sort((a, b) => a.from - b.from);
  const count = Math.min(maxClips, Math.max(1, Math.floor(span / (fps * 4))));
  const motions: Array<Exclude<KenBurnsMotion, "none">> = [
    "zoom-in",
    "pan-right",
    "zoom-out",
    "pan-left",
  ];

  const moments: PlannedBrollMoment[] = [];
  for (let i = 0; i < count; i++) {
    const slotCenter = start + Math.round(((i + 0.5) / count) * span);
    const clipLen = Math.min(fps * 3, Math.max(fps * 2, Math.round(span / (count * 2.2))));
    const fromFrame = Math.max(start, slotCenter - Math.round(clipLen / 2));
    const toFrame = Math.min(end, fromFrame + clipLen);
    const nearWords = words
      .filter((w) => w.from >= fromFrame - fps && w.to <= toFrame + fps)
      .map((w) => w.text)
      .join(" ")
      .slice(0, 80);

    moments.push({
      label: nearWords ? nearWords.split(/\s+/).slice(0, 3).join(" ") : `B-Roll ${i + 1}`,
      prompt: `Cinematic photorealistic vertical visual representing: ${nearWords || "modern creator storytelling desk setup"}. Dramatic studio lighting, shallow depth of field, NO text or words.`,
      fromFrame,
      toFrame: Math.max(fromFrame + 15, toFrame),
      kenBurns: motions[i % motions.length]!,
    });
  }
  return moments;
}

async function planBrollMoments(doc: EditDoc, maxClips: number): Promise<PlannedBrollMoment[]> {
  const words = [...doc.words].sort((a, b) => a.from - b.from);
  if (!env.LLM_API_KEY || words.length < 4) {
    return buildFallbackMoments(doc, maxClips);
  }

  const fps = doc.fps || 30;
  const timedTranscript = words
    .slice(0, 180)
    .map((w) => `[${w.from}f]${w.text}`)
    .join(" ");

  try {
    const endpoint = `${env.LLM_BASE_URL.replace(/\/+$/, "")}/chat/completions`;
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${env.LLM_API_KEY}`,
      },
      body: JSON.stringify({
        model: env.LLM_MODEL,
        temperature: 0.4,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content: [
              "You are an expert short-form video B-Roll director.",
              `Select ${maxClips} high-impact visual moments inside frame range [${doc.trim.from}, ${doc.trim.to}] (fps=${fps}).`,
              "Each B-roll overlay should last 60 to 105 frames (2-3.5s) and MUST NOT overlap another B-roll moment.",
              "Write vivid, photorealistic, cinematic image prompts with NO text, letters, logos, or words inside the image.",
              "Return ONLY JSON:",
              '{ "moments": [{ "label": string, "prompt": string, "fromFrame": integer, "toFrame": integer, "kenBurns": "zoom-in" | "zoom-out" | "pan-left" | "pan-right" }] }',
            ].join("\n"),
          },
          {
            role: "user",
            content: `Clip trim: ${doc.trim.from}..${doc.trim.to} frames\nTimed transcript:\n${timedTranscript}`,
          },
        ],
      }),
    });

    if (!response.ok) return buildFallbackMoments(doc, maxClips);
    const json = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const raw = json.choices?.[0]?.message?.content;
    if (!raw) return buildFallbackMoments(doc, maxClips);

    const parsed = brollPlanSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) return buildFallbackMoments(doc, maxClips);

    return parsed.data.moments.slice(0, maxClips).map((m) => {
      const fromFrame = Math.max(doc.trim.from, Math.min(m.fromFrame, doc.trim.to - 20));
      const toFrame = Math.max(fromFrame + 20, Math.min(m.toFrame, doc.trim.to));
      return {
        label: m.label,
        prompt: m.prompt,
        fromFrame,
        toFrame,
        kenBurns: m.kenBurns,
      };
    });
  } catch {
    return buildFallbackMoments(doc, maxClips);
  }
}

async function renderBrollImage(prompt: string, outputPath: string): Promise<{ mimeType: string; fileSizeBytes: number }> {
  if (env.IMAGE_PROVIDER === "cloudflare") {
    return generateImageWithCloudflare({
      prompt,
      aspectRatio: "9:16",
      outputImagePath: outputPath,
    });
  }
  if (env.IMAGE_PROVIDER === "pollinations") {
    return generateImageWithPollinations({
      prompt,
      aspectRatio: "9:16",
      outputImagePath: outputPath,
    });
  }
  return generateImageWithGemini({
    prompt,
    aspectRatio: "9:16",
    outputImagePath: outputPath,
  });
}

/**
 * Detects key visual B-roll moments from the clip transcript, generates 9:16 images
 * using the configured image provider, stores them in R2 as real Asset docs, and
 * returns timeline-synced ImageOverlayItems with Ken Burns motion & smooth fades.
 */
export async function generateAutoBrollOverlays(params: {
  userId: string;
  clipId: string;
  editDoc: EditDoc;
  maxClips: number;
}): Promise<{ overlays: ImageOverlayItem[]; momentsCount: number }> {
  const moments = await planBrollMoments(params.editDoc, params.maxClips);
  if (moments.length === 0) {
    throw new AppError(400, "NO_BROLL_MOMENTS", "Could not detect suitable B-roll moments.");
  }

  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), `reelcraft-broll-${params.clipId}-`));
  const createdOverlays: ImageOverlayItem[] = [];

  try {
    for (let i = 0; i < moments.length; i++) {
      const m = moments[i]!;
      const localPath = path.join(tempDir, `broll-${i}.png`);
      const generated = await renderBrollImage(m.prompt, localPath);
      const ext = generated.mimeType.includes("jpeg") ? "jpg" : generated.mimeType.includes("webp") ? "webp" : "png";
      const fileName = `broll-${m.label.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 28) || i}.${ext}`;
      const r2Key = `assets/${params.userId}/image/${Date.now()}-${crypto.randomUUID().slice(0, 8)}-${fileName}`;

      await uploadFileToR2(localPath, r2Key, generated.mimeType);

      const asset = await Asset.create({
        userId: params.userId,
        kind: "image",
        name: `B-Roll: ${m.label}`,
        fileName,
        mimeType: generated.mimeType,
        fileSizeBytes: generated.fileSizeBytes,
        r2Key,
        uploaded: true,
      });

      const signedUrl = await createPresignedReadUrl(r2Key, 3600).catch(() => undefined);

      createdOverlays.push({
        id: `broll-${Date.now()}-${i}-${crypto.randomBytes(3).toString("hex")}`,
        assetId: asset._id.toString(),
        name: `B-Roll: ${m.label}`,
        url: signedUrl,
        from: m.fromFrame,
        to: m.toFrame,
        x: 0.5,
        y: 0.34,
        scale: 0.62,
        opacity: 0.96,
        fadeInFrames: 10,
        fadeOutFrames: 10,
        kenBurns: m.kenBurns,
        brollLabel: m.label,
      });
    }

    return {
      overlays: createdOverlays,
      momentsCount: createdOverlays.length,
    };
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
  }
}
