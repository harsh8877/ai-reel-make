import fsp from "node:fs/promises";
import crypto from "node:crypto";
import { env } from "../config/env.js";

const POLLINATIONS_DIMENSIONS: Record<
  "16:9" | "9:16" | "1:1" | "4:5",
  { width: number; height: number }
> = {
  "9:16": { width: 432, height: 768 },
  "16:9": { width: 768, height: 432 },
  "1:1": { width: 768, height: 768 },
  "4:5": { width: 614, height: 768 },
};

/**
 * Optionally enriches very short prompts via the configured Groq/OpenAI-compatible LLM
 * so small diffusion models (like Pollinations `sana`) produce rich visual scenes
 * instead of garbled typography.
 */
async function enhancePromptWithLlm(prompt: string): Promise<string> {
  if (!env.LLM_API_KEY || prompt.trim().length >= 90) {
    return prompt;
  }

  try {
    const res = await fetch(`${env.LLM_BASE_URL.replace(/\/+$/, "")}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${env.LLM_API_KEY}`,
      },
      body: JSON.stringify({
        model: env.LLM_MODEL,
        messages: [
          {
            role: "system",
            content:
              "Rewrite the user's short image prompt into a vivid, visually stunning photography/illustration prompt (max 45 words). Describe subject, festive/mood lighting, colors, composition, and depth of field. Do NOT include any text, letters, numbers, words, or captions in the scene so diffusion models stay crisp and clean. Output only the rewritten prompt.",
          },
          { role: "user", content: prompt.trim() },
        ],
        temperature: 0.7,
        max_tokens: 350,
      }),
    });

    if (!res.ok) return prompt;
    const json = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const enhanced = json.choices?.[0]?.message?.content?.trim();
    return enhanced && enhanced.length >= 15 ? enhanced : prompt;
  } catch {
    return prompt;
  }
}

async function enhancePromptForFlux(prompt: string): Promise<string> {
  if (!env.LLM_API_KEY || prompt.trim().length >= 60) {
    return prompt;
  }

  try {
    const res = await fetch(`${env.LLM_BASE_URL.replace(/\/+$/, "")}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${env.LLM_API_KEY}`,
      },
      body: JSON.stringify({
        model: env.LLM_MODEL,
        messages: [
          {
            role: "system",
            content:
              "Expand the user's short image prompt into a vivid, professional photography/poster prompt (max 50 words). Add rich scene details, cinematic lighting, colors, depth of field, and clean composition. If the user's prompt contains words/greetings/numbers (like 'happy new year 2027'), keep that EXACT text clearly spelled and cleanly spaced on separate non-overlapping lines. Output only the rewritten prompt.",
          },
          { role: "user", content: prompt.trim() },
        ],
        temperature: 0.6,
        max_tokens: 350,
      }),
    });

    if (!res.ok) return prompt;
    const json = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const enhanced = json.choices?.[0]?.message?.content?.trim();
    return enhanced && enhanced.length >= 15 ? enhanced : prompt;
  } catch {
    return prompt;
  }
}

/**
 * High-quality FREE tier via Cloudflare Workers AI (`@cf/black-forest-labs/flux-1-schnell`).
 * 10,000 free neurons/day, no credit card, zero watermark, sharp typography.
 */
export async function generateImageWithCloudflare(params: {
  prompt: string;
  aspectRatio: "16:9" | "9:16" | "1:1" | "4:5";
  hasReferenceImage?: boolean;
  outputImagePath: string;
  onProgress?: (progress: number, message: string) => Promise<void>;
}): Promise<{ model: string; resolution: string; mimeType: string; fileSizeBytes: number }> {
  const accountId = env.CLOUDFLARE_ACCOUNT_ID;
  const apiToken = env.CLOUDFLARE_API_TOKEN;
  const model = env.CLOUDFLARE_IMAGE_MODEL;

  if (!accountId || !apiToken) {
    throw new Error(
      "CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN are required when IMAGE_PROVIDER=cloudflare."
    );
  }

  await params.onProgress?.(18, "Refining prompt for crisp FLUX.1 output…");
  const finalPrompt = await enhancePromptForFlux(params.prompt);

  await params.onProgress?.(
    35,
    params.hasReferenceImage
      ? "Generating FLUX.1 image on Cloudflare AI (free tier is text-only)…"
      : "Generating high-quality FLUX.1 image on Cloudflare Workers AI…"
  );

  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${model}`;

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      prompt: finalPrompt,
      steps: 8,
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    if (response.status === 429) {
      throw new Error(
        "Cloudflare Workers AI daily free quota (10,000 neurons) reached. Resets at 00:00 UTC."
      );
    }
    throw new Error(
      `Cloudflare AI image generation failed (${response.status}): ${errText.slice(0, 240)}`
    );
  }

  const data = (await response.json()) as {
    success?: boolean;
    result?: { image?: string };
    errors?: Array<{ message?: string }>;
  };

  const b64 = data.result?.image;
  if (!b64) {
    const reason = data.errors?.[0]?.message ?? "No image bytes returned.";
    throw new Error(`Cloudflare AI image generation failed: ${reason}`);
  }

  await params.onProgress?.(85, "Saving generated image…");
  const buffer = Buffer.from(b64, "base64");
  await fsp.writeFile(params.outputImagePath, buffer);

  return {
    model,
    resolution: "1024x1024",
    mimeType: "image/jpeg",
    fileSizeBytes: buffer.length,
  };
}

/**
 * Free keyless text-to-image fallback via Pollinations.ai classic public tier (`sana`).
 * Automatically enriches short prompts via Groq LLM to avoid garbled typography.
 */
export async function generateImageWithPollinations(params: {
  prompt: string;
  aspectRatio: "16:9" | "9:16" | "1:1" | "4:5";
  hasReferenceImage?: boolean;
  outputImagePath: string;
  onProgress?: (progress: number, message: string) => Promise<void>;
}): Promise<{ model: string; resolution: string; mimeType: string; fileSizeBytes: number }> {
  const { width, height } = POLLINATIONS_DIMENSIONS[params.aspectRatio];
  const seed = crypto.randomInt(1, 2_147_483_647);

  await params.onProgress?.(18, "Enhancing short prompt for better visual quality…");
  const finalPrompt = await enhancePromptWithLlm(params.prompt);

  await params.onProgress?.(
    35,
    params.hasReferenceImage
      ? `Generating free ${width}×${height} image (keyless tier is text-only)…`
      : `Generating free ${width}×${height} image with Pollinations.ai (sana)…`
  );

  const url = new URL(
    `https://image.pollinations.ai/prompt/${encodeURIComponent(finalPrompt)}`
  );
  url.searchParams.set("width", String(width));
  url.searchParams.set("height", String(height));
  url.searchParams.set("nologo", "true");
  url.searchParams.set("seed", String(seed));

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 90_000);

  let response: Response;
  try {
    response = await fetch(url.toString(), {
      signal: controller.signal,
      headers: {
        Accept: "image/*",
      },
    });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error("Free image generator timed out. Please try again.");
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }

  if (response.status === 429 || response.status === 402) {
    throw new Error(
      "Pollinations free tier rate limit reached. Wait ~45 seconds and retry, or add free Cloudflare Workers AI keys (FLUX.1, zero watermark, sharp text)."
    );
  }

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new Error(
      `Free image generation failed (${response.status}): ${errText.slice(0, 200) || "Service unavailable"}`
    );
  }

  const rawContentType = (
    (response.headers.get("content-type") ?? "image/jpeg").split(";")[0] ?? "image/jpeg"
  )
    .trim()
    .toLowerCase();

  if (!rawContentType.startsWith("image/")) {
    throw new Error("Free image generator did not return an image response.");
  }

  const mimeType =
    rawContentType === "image/png" || rawContentType === "image/webp"
      ? rawContentType
      : "image/jpeg";

  await params.onProgress?.(85, "Saving generated image…");
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.length < 1024) {
    throw new Error("Free image generator returned an empty or invalid image.");
  }

  await fsp.writeFile(params.outputImagePath, buffer);

  return {
    model: "pollinations/sana (free)",
    resolution: `${width}x${height}`,
    mimeType,
    fileSizeBytes: buffer.length,
  };
}
