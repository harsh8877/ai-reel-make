import fs from "node:fs";
import fsp from "node:fs/promises";
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";
import { env } from "../config/env.js";
import { SafetyBlockedError } from "./safety-filter.js";

function getGeminiApiKey(): string {
  if (!env.GEMINI_API_KEY) {
    throw new Error("GEMINI_API_KEY is not configured on the server.");
  }
  return env.GEMINI_API_KEY;
}

function getBaseUrl(): string {
  return env.GEMINI_API_BASE_URL.replace(/\/+$/, "");
}

function formatGeminiError(label: string, status: number, errText: string): string {
  if (status === 429) {
    if (/free_tier.*limit:\s*0|limit:\s*0.*free_tier/i.test(errText)) {
      return `${label} quota is 0 on Google AI Studio Free Tier. Enable billing in Google AI Studio (https://aistudio.google.com) for this API key to run live generation.`;
    }
    return `${label} rate limit or quota exceeded (429). Please check your plan and billing in Google AI Studio (https://aistudio.google.com/rate-limit).`;
  }
  return `${label} failed (${status}): ${errText.slice(0, 300)}`;
}

/* -------------------------------------------------------------------------- */
/* Official Veo 3.1 Video Generation (`:predictLongRunning`)                  */
/* -------------------------------------------------------------------------- */

interface VeoOperationResponse {
  name?: string;
  done?: boolean;
  error?: { code?: number; message?: string };
  response?: {
    generateVideoResponse?: {
      generatedSamples?: Array<{
        video?: { uri?: string };
      }>;
      raiMediaFilteredCount?: number;
      raiMediaFilteredReasons?: string[];
    };
  };
}

export async function generateVideoWithVeo(params: {
  prompt: string;
  aspectRatio: "16:9" | "9:16";
  durationSec: 4 | 6 | 8;
  outputMp4Path: string;
  onOperationStarted?: (operationName: string) => Promise<void>;
  onProgress?: (progress: number, message: string) => Promise<void>;
}): Promise<{ model: string; resolution: string; fileSizeBytes: number }> {
  const apiKey = getGeminiApiKey();
  const baseUrl = getBaseUrl();
  const model = env.GEMINI_VIDEO_MODEL;
  const resolution = "720p";

  // Official Gemini Omni 1.2 Flash route via Interactions API (`POST /v1beta/interactions`)
  if (model.startsWith("gemini-omni-")) {
    await params.onProgress?.(15, `Submitting prompt to ${model} (Interactions API)…`);
    const interRes = await fetch(`${baseUrl}/interactions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        model,
        input: params.prompt,
        response_format: {
          type: "video",
          duration: `${params.durationSec}s`,
          aspect_ratio: params.aspectRatio,
          resolution,
        },
        store: true,
      }),
    });

    if (!interRes.ok) {
      const errText = await interRes.text().catch(() => "");
      if (/safety|policy|blocked|prohibited/i.test(errText)) {
        throw new SafetyBlockedError(
          "PROVIDER_SAFETY_BLOCK",
          "Video prompt was blocked by Google safety filters."
        );
      }
      throw new Error(formatGeminiError("Gemini Omni video generation", interRes.status, errText));
    }

    const interJson = (await interRes.json()) as {
      id?: string;
      name?: string;
      output_video?: { data?: string; uri?: string };
      outputs?: Array<{ type?: string; data?: string; uri?: string }>;
    };
    const opRef = interJson.id ?? interJson.name;
    if (opRef) await params.onOperationStarted?.(opRef);

    const directB64 =
      interJson.output_video?.data ??
      interJson.outputs?.find((o) => o.type === "video" && o.data)?.data;
    const directUri =
      interJson.output_video?.uri ??
      interJson.outputs?.find((o) => o.type === "video" && o.uri)?.uri;

    if (directB64) {
      await params.onProgress?.(88, "Writing generated MP4…");
      const buf = Buffer.from(directB64, "base64");
      if (buf.length <= 0) throw new Error("Gemini Omni returned empty video bytes.");
      await fsp.writeFile(params.outputMp4Path, buf);
      return { model, resolution, fileSizeBytes: buf.length };
    }

    if (directUri) {
      await params.onProgress?.(88, "Downloading generated MP4…");
      const dl = await fetch(directUri, { headers: { "x-goog-api-key": apiKey } });
      if (!dl.ok || !dl.body) {
        throw new Error(`Failed to download generated Gemini Omni MP4 (${dl.status}).`);
      }
      await pipeline(
        Readable.fromWeb(dl.body as Parameters<typeof Readable.fromWeb>[0]),
        fs.createWriteStream(params.outputMp4Path)
      );
      const stat = await fsp.stat(params.outputMp4Path);
      if (stat.size <= 0) throw new Error("Downloaded Gemini Omni video file is empty.");
      return { model, resolution, fileSizeBytes: stat.size };
    }

    throw new Error("Gemini Omni completed without returning video bytes or URI.");
  }

  await params.onProgress?.(10, `Submitting prompt to ${model}…`);

  const startRes = await fetch(`${baseUrl}/models/${encodeURIComponent(model)}:predictLongRunning`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey,
    },
    body: JSON.stringify({
      instances: [{ prompt: params.prompt }],
      parameters: {
        aspectRatio: params.aspectRatio,
        durationSeconds: params.durationSec,
        resolution,
        sampleCount: 1,
      },
    }),
  });

  if (!startRes.ok) {
    const errText = await startRes.text().catch(() => "");
    if (/safety|policy|blocked|prohibited/i.test(errText)) {
      throw new SafetyBlockedError("PROVIDER_SAFETY_BLOCK", "Video prompt was blocked by Google safety filters.");
    }
    throw new Error(formatGeminiError("Gemini Veo video generation", startRes.status, errText));
  }

  const startJson = (await startRes.json()) as VeoOperationResponse;
  const operationName = startJson.name;
  if (!operationName) {
    throw new Error("Gemini Veo did not return a long-running operation name.");
  }

  await params.onOperationStarted?.(operationName);

  // Poll up to ~6 minutes (60 * 6s)
  const maxPolls = 60;
  let completedOp: VeoOperationResponse | null = null;

  for (let i = 1; i <= maxPolls; i++) {
    await new Promise((r) => setTimeout(r, 6000));
    const pct = Math.min(82, 12 + Math.round((i / maxPolls) * 70));
    await params.onProgress?.(pct, `Rendering ${params.durationSec}s ${params.aspectRatio} video (${i * 6}s elapsed)…`);

    const pollRes = await fetch(`${baseUrl}/${operationName.replace(/^\/+/, "")}`, {
      headers: { "x-goog-api-key": apiKey },
    });

    if (!pollRes.ok) {
      const errText = await pollRes.text().catch(() => "");
      throw new Error(`Gemini Veo poll failed (${pollRes.status}): ${errText.slice(0, 240)}`);
    }

    const op = (await pollRes.json()) as VeoOperationResponse;
    if (op.error) {
      if (/safety|policy|blocked|rai/i.test(op.error.message ?? "")) {
        throw new SafetyBlockedError(
          "PROVIDER_SAFETY_BLOCK",
          op.error.message || "Video generation blocked by provider safety filters."
        );
      }
      throw new Error(op.error.message || "Gemini Veo operation failed.");
    }

    if (op.done) {
      completedOp = op;
      break;
    }
  }

  if (!completedOp) {
    throw new Error("Video generation timed out waiting for Gemini Veo.");
  }

  const genResp = completedOp.response?.generateVideoResponse;
  if ((genResp?.raiMediaFilteredCount ?? 0) > 0 && !(genResp?.generatedSamples?.length)) {
    const reasons = genResp?.raiMediaFilteredReasons?.join("; ") || "Filtered by provider RAI safety checks.";
    throw new SafetyBlockedError("PROVIDER_RAI_FILTER", reasons);
  }

  const videoUri = genResp?.generatedSamples?.[0]?.video?.uri;
  if (!videoUri) {
    throw new Error("Gemini Veo completed without returning a downloadable video URI.");
  }

  await params.onProgress?.(88, "Downloading generated MP4…");

  const downloadRes = await fetch(videoUri, {
    headers: { "x-goog-api-key": apiKey },
  });

  if (!downloadRes.ok || !downloadRes.body) {
    throw new Error(`Failed to download generated Veo MP4 (${downloadRes.status}).`);
  }

  await pipeline(
    Readable.fromWeb(downloadRes.body as Parameters<typeof Readable.fromWeb>[0]),
    fs.createWriteStream(params.outputMp4Path)
  );

  const stat = await fsp.stat(params.outputMp4Path);
  if (stat.size <= 0) {
    throw new Error("Downloaded Veo video file is empty.");
  }

  return { model, resolution, fileSizeBytes: stat.size };
}

/* -------------------------------------------------------------------------- */
/* Official Gemini 3.1 Flash Image Generation (`:generateContent`)            */
/* -------------------------------------------------------------------------- */

interface GeminiContentResponse {
  promptFeedback?: {
    blockReason?: string;
    blockReasonMessage?: string;
  };
  candidates?: Array<{
    finishReason?: string;
    content?: {
      parts?: Array<{
        text?: string;
        inlineData?: { mimeType?: string; data?: string };
        inline_data?: { mime_type?: string; data?: string };
      }>;
    };
  }>;
}

export async function generateImageWithGemini(params: {
  prompt: string;
  aspectRatio: "16:9" | "9:16" | "1:1" | "4:5";
  referenceImagePath?: string;
  referenceImageMimeType?: string;
  outputImagePath: string;
  onProgress?: (progress: number, message: string) => Promise<void>;
}): Promise<{ model: string; resolution: string; mimeType: string; fileSizeBytes: number }> {
  const apiKey = getGeminiApiKey();
  const baseUrl = getBaseUrl();
  const model = env.GEMINI_IMAGE_MODEL;
  const resolution = "1K";

  const parts: Array<Record<string, unknown>> = [];

  if (params.referenceImagePath && params.referenceImageMimeType) {
    const refBuf = await fsp.readFile(params.referenceImagePath);
    parts.push({
      inlineData: {
        mimeType: params.referenceImageMimeType,
        data: refBuf.toString("base64"),
      },
    });
  }

  parts.push({ text: params.prompt });

  await params.onProgress?.(25, `Generating ${params.aspectRatio} image with ${model}…`);

  const response = await fetch(
    `${baseUrl}/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig: {
          responseModalities: ["IMAGE"],
          imageConfig: {
            aspectRatio: params.aspectRatio,
            imageSize: resolution,
          },
        },
      }),
    }
  );

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    if (/safety|policy|blocked|prohibited/i.test(errText)) {
      throw new SafetyBlockedError(
        "PROVIDER_SAFETY_BLOCK",
        "Image prompt was blocked by Google safety filters."
      );
    }
    throw new Error(formatGeminiError("Gemini image generation", response.status, errText));
  }

  const data = (await response.json()) as GeminiContentResponse;

  if (data.promptFeedback?.blockReason) {
    throw new SafetyBlockedError(
      data.promptFeedback.blockReason,
      data.promptFeedback.blockReasonMessage ||
        `Prompt blocked by safety filter (${data.promptFeedback.blockReason}).`
    );
  }

  const candidate = data.candidates?.[0];
  if (
    candidate?.finishReason &&
    ["SAFETY", "IMAGE_SAFETY", "PROHIBITED_CONTENT", "RECITATION"].includes(
      candidate.finishReason
    )
  ) {
    throw new SafetyBlockedError(
      candidate.finishReason,
      `Image generation blocked by provider safety filter (${candidate.finishReason}).`
    );
  }

  const responseParts = candidate?.content?.parts ?? [];
  const imagePart = responseParts.find(
    (p) => (p.inlineData?.data && p.inlineData.mimeType) || (p.inline_data?.data && p.inline_data.mime_type)
  );

  const b64 = imagePart?.inlineData?.data ?? imagePart?.inline_data?.data;
  const mimeType =
    imagePart?.inlineData?.mimeType ?? imagePart?.inline_data?.mime_type ?? "image/png";

  if (!b64) {
    throw new Error("Gemini did not return image bytes in the response.");
  }

  await params.onProgress?.(85, "Saving generated image…");
  const buffer = Buffer.from(b64, "base64");
  await fsp.writeFile(params.outputImagePath, buffer);

  return {
    model,
    resolution,
    mimeType,
    fileSizeBytes: buffer.length,
  };
}
