import crypto from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { env } from "../config/env.js";
import { createPresignedReadUrl, uploadFileToR2 } from "../config/r2.js";
import { AppError } from "../middleware/error-handler.js";
import { Asset } from "../models/Asset.js";
import type { AudioTrackItem, EditDoc } from "../types/edit-doc.js";

async function rewriteScriptForVoiceover(params: {
  sourceText: string;
  language: "en" | "hi" | "gu";
}): Promise<string> {
  if (!env.LLM_API_KEY) {
    return params.sourceText.slice(0, 600);
  }

  const langLabel =
    params.language === "gu"
      ? "natural conversational Gujarati"
      : params.language === "hi"
        ? "natural conversational Hindi"
        : "punchy natural English";

  try {
    const endpoint = `${env.LLM_BASE_URL.replace(/\/+$/, "")}/chat/completions`;
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${env.LLM_API_KEY}`,
      },
      body: JSON.stringify({
        model: env.LLM_MODEL,
        temperature: 0.45,
        messages: [
          {
            role: "system",
            content: `Rewrite this short-form reel script into a crisp, scroll-stopping voiceover narration in ${langLabel}. Keep it concise (under 70 words). Output ONLY the spoken narration text — no quotes, stage directions, or hashtags.`,
          },
          { role: "user", content: params.sourceText.slice(0, 2000) },
        ],
      }),
    });
    if (!res.ok) return params.sourceText.slice(0, 600);
    const json = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return json.choices?.[0]?.message?.content?.trim() || params.sourceText.slice(0, 600);
  } catch {
    return params.sourceText.slice(0, 600);
  }
}

/**
 * Generates an AI voiceover / dubbed MP3 track in EN / HI / GU using an OpenAI-compatible
 * `/audio/speech` endpoint, stores it as an Asset in R2, and returns a timeline AudioTrackItem.
 */
export async function generateAiVoiceoverTrack(params: {
  userId: string;
  clipId: string;
  editDoc: EditDoc;
  language: "en" | "hi" | "gu";
  rewriteHook: boolean;
  customScript?: string;
  voice: "alloy" | "echo" | "fable" | "onyx" | "nova" | "shimmer";
}): Promise<{ track: AudioTrackItem; script: string }> {
  const ttsApiKey = env.WHISPER_API_KEY || env.LLM_API_KEY;
  if (!ttsApiKey) {
    throw new AppError(
      503,
      "TTS_NOT_CONFIGURED",
      "Configure WHISPER_API_KEY (OpenAI-compatible /audio/speech) on the server to generate AI voiceovers."
    );
  }

  const baseTranscript =
    params.customScript?.trim() ||
    params.editDoc.words
      .map((w) => w.text)
      .join(" ")
      .trim();

  if (baseTranscript.length < 3) {
    throw new AppError(400, "EMPTY_SCRIPT", "Provide a script or ensure the clip has transcript words.");
  }

  const finalScript = params.rewriteHook
    ? await rewriteScriptForVoiceover({
        sourceText: baseTranscript,
        language: params.language,
      })
    : baseTranscript.slice(0, 1200);

  const ttsBaseUrl = env.WHISPER_BASE_URL.replace(/\/+$/, "");
  const ttsRes = await fetch(`${ttsBaseUrl}/audio/speech`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${ttsApiKey}`,
    },
    body: JSON.stringify({
      model: "tts-1",
      voice: params.voice,
      input: finalScript,
      response_format: "mp3",
    }),
  });

  if (!ttsRes.ok) {
    const errText = await ttsRes.text().catch(() => "");
    throw new AppError(
      502,
      "TTS_FAILED",
      `TTS voiceover request failed (${ttsRes.status}): ${errText.slice(0, 220)}`
    );
  }

  const audioBuffer = Buffer.from(await ttsRes.arrayBuffer());
  if (audioBuffer.length < 64) {
    throw new AppError(502, "TTS_EMPTY_AUDIO", "TTS provider returned empty audio.");
  }

  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), `reelcraft-tts-${params.clipId}-`));
  try {
    const fileName = `ai-voiceover-${params.language}-${crypto.randomUUID().slice(0, 6)}.mp3`;
    const localPath = path.join(tempDir, fileName);
    await fs.writeFile(localPath, audioBuffer);

    const r2Key = `assets/${params.userId}/music/${Date.now()}-${fileName}`;
    await uploadFileToR2(localPath, r2Key, "audio/mpeg");

    const langBadge = params.language.toUpperCase();
    const asset = await Asset.create({
      userId: params.userId,
      kind: "music",
      name: `AI Voiceover (${langBadge})`,
      fileName,
      mimeType: "audio/mpeg",
      fileSizeBytes: audioBuffer.length,
      r2Key,
      uploaded: true,
    });

    const signedUrl = await createPresignedReadUrl(r2Key, 3600).catch(() => undefined);

    const track: AudioTrackItem = {
      id: `ai-vo-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
      assetId: asset._id.toString(),
      kind: "music",
      name: `AI Voiceover (${langBadge})`,
      url: signedUrl,
      from: params.editDoc.trim.from,
      to: params.editDoc.trim.to,
      volume: 1.0,
      fadeInFrames: 4,
      fadeOutFrames: 6,
      autoDuck: false,
      duckLevel: 0.5,
    };

    return { track, script: finalScript };
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
  }
}
