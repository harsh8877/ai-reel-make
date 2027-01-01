import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { env } from "../config/env.js";
import {
  createPresignedReadUrl,
  headR2Object,
  uploadFileToR2,
} from "../config/r2.js";

const execFileAsync = promisify(execFile);

export const BUILTIN_SFX_PREFIX = "builtin-sfx:";
const R2_KEY_PREFIX = "builtin/sfx/v1";
const SAMPLE_RATE = 44100;

export type BuiltinSfxCategory =
  | "Transition"
  | "UI / Pop"
  | "Riser"
  | "Impact"
  | "Camera";

export interface BuiltinSfxMeta {
  id: string;
  assetId: string;
  name: string;
  category: BuiltinSfxCategory;
  durationSec: number;
  description: string;
  accentColor: string;
}

const BUILTIN_SFX_LIST: BuiltinSfxMeta[] = [
  {
    id: "whoosh-fast",
    assetId: `${BUILTIN_SFX_PREFIX}whoosh-fast`,
    name: "Fast Whoosh",
    category: "Transition",
    durationSec: 0.45,
    description: "Clean airy swoosh for whip-pans & fast cuts",
    accentColor: "#38BDF8",
  },
  {
    id: "whoosh-deep",
    assetId: `${BUILTIN_SFX_PREFIX}whoosh-deep`,
    name: "Deep Whoosh",
    category: "Transition",
    durationSec: 0.85,
    description: "Heavy cinematic sweep for scene reveals",
    accentColor: "#818CF8",
  },
  {
    id: "pop-bubble",
    assetId: `${BUILTIN_SFX_PREFIX}pop-bubble`,
    name: "Crisp Pop",
    category: "UI / Pop",
    durationSec: 0.18,
    description: "Snappy pop for captions, stickers & callouts",
    accentColor: "#F97316",
  },
  {
    id: "click-tap",
    assetId: `${BUILTIN_SFX_PREFIX}click-tap`,
    name: "UI Click",
    category: "UI / Pop",
    durationSec: 0.1,
    description: "Subtle tactile tap for text or icon appearances",
    accentColor: "#2DD4BF",
  },
  {
    id: "ding-bell",
    assetId: `${BUILTIN_SFX_PREFIX}ding-bell`,
    name: "Notification Ding",
    category: "UI / Pop",
    durationSec: 0.9,
    description: "Bright bell chime for highlights & key points",
    accentColor: "#FBBF24",
  },
  {
    id: "chime-sparkle",
    assetId: `${BUILTIN_SFX_PREFIX}chime-sparkle`,
    name: "Sparkle Chime",
    category: "UI / Pop",
    durationSec: 1.05,
    description: "Uplifting 3-note chime for before/after reveals",
    accentColor: "#34D399",
  },
  {
    id: "riser-hook",
    assetId: `${BUILTIN_SFX_PREFIX}riser-hook`,
    name: "Hook Riser",
    category: "Riser",
    durationSec: 1.4,
    description: "Smooth ascending sweep leading into your hook",
    accentColor: "#C084FC",
  },
  {
    id: "impact-boom",
    assetId: `${BUILTIN_SFX_PREFIX}impact-boom`,
    name: "Sub Impact Boom",
    category: "Impact",
    durationSec: 1.1,
    description: "Punchy low-end hit for punch-zoom & dramatic beats",
    accentColor: "#FB7185",
  },
  {
    id: "glitch-zap",
    assetId: `${BUILTIN_SFX_PREFIX}glitch-zap`,
    name: "Glitch Zap",
    category: "Transition",
    durationSec: 0.32,
    description: "Modern digital cut accent for RGB split & zoom",
    accentColor: "#22D3EE",
  },
  {
    id: "camera-shutter",
    assetId: `${BUILTIN_SFX_PREFIX}camera-shutter`,
    name: "Camera Shutter",
    category: "Camera",
    durationSec: 0.24,
    description: "Crisp DSLR snap for freeze-frames & B-roll",
    accentColor: "#A78BFA",
  },
];

const SFX_MAP = new Map<string, BuiltinSfxMeta>(
  BUILTIN_SFX_LIST.map((s) => [s.id, s])
);

const ensuredKeys = new Set<string>();
const inflightEnsures = new Map<string, Promise<string>>();

export function getBuiltinSfxR2Key(sfxId: string): string {
  return `${R2_KEY_PREFIX}/${sfxId}.mp3`;
}

export function isBuiltinSfxAssetId(assetId: string): boolean {
  return assetId.startsWith(BUILTIN_SFX_PREFIX);
}

export function extractBuiltinSfxId(assetId: string): string {
  return assetId.slice(BUILTIN_SFX_PREFIX.length);
}

export function getBuiltinSfxMeta(sfxId: string): BuiltinSfxMeta | null {
  return SFX_MAP.get(sfxId) ?? null;
}

export async function listBuiltinSfxCatalog(): Promise<
  Array<BuiltinSfxMeta & { url: string | null }>
> {
  return Promise.all(
    BUILTIN_SFX_LIST.map(async (meta) => {
      const r2Key = getBuiltinSfxR2Key(meta.id);
      const url = ensuredKeys.has(r2Key)
        ? await createPresignedReadUrl(r2Key, 3600).catch(() => null)
        : null;
      return { ...meta, url };
    })
  );
}

/* -------------------------------------------------------------------------- */
/* Studio-grade PCM SFX synthesizer (stereo WAV -> FFmpeg MP3)                */
/* -------------------------------------------------------------------------- */

function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return (s / 0xffffffff) * 2 - 1;
  };
}

function encodeStereoWav(left: Float32Array, right: Float32Array): Buffer {
  const numFrames = left.length;
  const dataSize = numFrames * 4;
  const buffer = Buffer.alloc(44 + dataSize);

  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write("WAVE", 8);
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(2, 22);
  buffer.writeUInt32LE(SAMPLE_RATE, 24);
  buffer.writeUInt32LE(SAMPLE_RATE * 4, 28);
  buffer.writeUInt16LE(4, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(dataSize, 40);

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    const l = Math.max(-1, Math.min(1, left[i]!));
    const r = Math.max(-1, Math.min(1, right[i]!));
    buffer.writeInt16LE(Math.round(l * 32767), offset);
    buffer.writeInt16LE(Math.round(r * 32767), offset + 2);
    offset += 4;
  }

  return buffer;
}

function synthesizeSfxBuffer(sfxId: string, durationSec: number): Buffer {
  const n = Math.round(durationSec * SAMPLE_RATE);
  const left = new Float32Array(n);
  const right = new Float32Array(n);
  const rng = createRng(
    sfxId.split("").reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 17)
  );

  if (sfxId === "whoosh-fast" || sfxId === "whoosh-deep") {
    const isDeep = sfxId === "whoosh-deep";
    let lpL = 0;
    let lpR = 0;
    let hpL = 0;
    let hpR = 0;
    for (let i = 0; i < n; i++) {
      const u = i / n;
      // Smooth bell-shaped envelope with stereo pan left -> right
      const env = Math.pow(Math.sin(Math.PI * u), isDeep ? 1.45 : 1.7);
      const pan = -0.65 + u * 1.3;
      const gL = Math.cos(((pan + 1) * Math.PI) / 4);
      const gR = Math.sin(((pan + 1) * Math.PI) / 4);
      const cutoff = isDeep
        ? 0.04 + 0.22 * Math.sin(Math.PI * u)
        : 0.08 + 0.42 * Math.sin(Math.PI * u);
      const wL = rng();
      const wR = rng() * 0.7 + wL * 0.3;
      lpL += cutoff * (wL - lpL);
      lpR += cutoff * (wR - lpR);
      hpL += (isDeep ? 0.01 : 0.025) * (lpL - hpL);
      hpR += (isDeep ? 0.01 : 0.025) * (lpR - hpR);
      const body = isDeep
        ? Math.sin(2 * Math.PI * (65 + 110 * u) * (i / SAMPLE_RATE)) * env * 0.32
        : 0;
      left[i] = (lpL - hpL) * env * 1.9 * gL + body * gL;
      right[i] = (lpR - hpR) * env * 1.9 * gR + body * gR;
    }
  } else if (sfxId === "pop-bubble") {
    let phase = 0;
    for (let i = 0; i < n; i++) {
      const t = i / SAMPLE_RATE;
      const freq = 220 + 480 * Math.exp(-t * 28);
      phase += (2 * Math.PI * freq) / SAMPLE_RATE;
      const env = Math.min(1, t / 0.004) * Math.exp(-t * 20);
      const sig = Math.sin(phase) * env * 0.9;
      left[i] = sig;
      right[i] = sig;
    }
  } else if (sfxId === "click-tap") {
    for (let i = 0; i < n; i++) {
      const t = i / SAMPLE_RATE;
      const env = Math.exp(-t * 95);
      const tone = Math.sin(2 * Math.PI * 1650 * t) * 0.55;
      const snap = rng() * 0.55 * Math.exp(-t * 160);
      const sig = (tone + snap) * env;
      left[i] = sig;
      right[i] = sig;
    }
  } else if (sfxId === "ding-bell") {
    const base = 1046.5; // C6
    const partials = [
      { ratio: 1, amp: 0.65, decay: 3.4 },
      { ratio: 2, amp: 0.25, decay: 5.5 },
      { ratio: 2.99, amp: 0.14, decay: 7.5 },
      { ratio: 4.18, amp: 0.07, decay: 10 },
    ];
    for (let i = 0; i < n; i++) {
      const t = i / SAMPLE_RATE;
      const attack = Math.min(1, t / 0.004);
      let sL = 0;
      let sR = 0;
      for (let p = 0; p < partials.length; p++) {
        const { ratio, amp, decay } = partials[p]!;
        const v = amp * Math.exp(-t * decay);
        sL += v * Math.sin(2 * Math.PI * base * ratio * t);
        sR += v * Math.sin(2 * Math.PI * base * ratio * (1 + (p % 2 === 0 ? 0.0018 : -0.0018)) * t);
      }
      left[i] = sL * attack;
      right[i] = sR * attack;
    }
  } else if (sfxId === "chime-sparkle") {
    const notes = [
      { start: 0, freq: 880 }, // A5
      { start: 0.09, freq: 1174.66 }, // D6
      { start: 0.18, freq: 1760 }, // A6
    ];
    for (const note of notes) {
      const sIdx = Math.round(note.start * SAMPLE_RATE);
      for (let i = sIdx; i < n; i++) {
        const t = (i - sIdx) / SAMPLE_RATE;
        const attack = Math.min(1, t / 0.006);
        const env = attack * Math.exp(-t * 4.2);
        const sig =
          (Math.sin(2 * Math.PI * note.freq * t) * 0.7 +
            Math.sin(4 * Math.PI * note.freq * t) * 0.22 * Math.exp(-t * 7)) *
          env *
          0.42;
        left[i] = left[i]! + sig * (note.start === 0 ? 0.95 : 0.7);
        right[i] = right[i]! + sig * (note.start === 0.18 ? 0.95 : 0.7);
      }
    }
  } else if (sfxId === "riser-hook") {
    let phase = 0;
    let lp = 0;
    for (let i = 0; i < n; i++) {
      const u = i / n;
      const t = i / SAMPLE_RATE;
      const env = Math.pow(u, 1.8) * (u > 0.92 ? (1 - u) / 0.08 : 1);
      const freq = 130 + 950 * u * u;
      phase += (2 * Math.PI * freq) / SAMPLE_RATE;
      const tone =
        (Math.sin(phase) * 0.65 + Math.sin(phase * 1.5) * 0.25) * env * 0.55;
      lp += (0.04 + 0.5 * u * u) * (rng() - lp);
      const air = lp * env * 0.6;
      left[i] = tone + air * (0.9 - 0.3 * Math.sin(u * Math.PI * 6));
      right[i] = tone + air * (0.9 + 0.3 * Math.sin(u * Math.PI * 6));
      void t;
    }
  } else if (sfxId === "impact-boom") {
    let phase = 0;
    let lp = 0;
    for (let i = 0; i < n; i++) {
      const t = i / SAMPLE_RATE;
      const freq = 38 + 135 * Math.exp(-t * 14);
      phase += (2 * Math.PI * freq) / SAMPLE_RATE;
      const subEnv = Math.min(1, t / 0.005) * Math.exp(-t * 3.1);
      lp += 0.22 * (rng() - lp);
      const punch = lp * Math.exp(-t * 28) * 0.75;
      const sig = Math.tanh((Math.sin(phase) * subEnv * 0.95 + punch) * 1.3);
      left[i] = sig * 0.92;
      right[i] = sig * 0.92;
    }
  } else if (sfxId === "glitch-zap") {
    let phase = 0;
    for (let i = 0; i < n; i++) {
      const t = i / SAMPLE_RATE;
      const u = i / n;
      const step = Math.floor(u * 12);
      const freq = 180 + ((step * 397) % 1400);
      phase += (2 * Math.PI * freq) / SAMPLE_RATE;
      const env = Math.pow(1 - u, 1.35) * (step % 3 === 1 ? 0.35 : 1);
      const raw = Math.sign(Math.sin(phase)) * 0.32 + Math.sin(phase * 1.5) * 0.28 + rng() * 0.16;
      left[i] = raw * env * (step % 2 === 0 ? 1 : 0.65);
      right[i] = raw * env * (step % 2 === 0 ? 0.65 : 1);
      void t;
    }
  } else {
    // camera-shutter: crisp two-click mechanical snap
    const clicks = [
      { start: 0, gain: 0.95, decay: 68 },
      { start: 0.068, gain: 0.65, decay: 78 },
    ];
    for (const c of clicks) {
      const sIdx = Math.round(c.start * SAMPLE_RATE);
      let hp = 0;
      let prev = 0;
      for (let i = sIdx; i < n; i++) {
        const t = (i - sIdx) / SAMPLE_RATE;
        const w = rng();
        hp = 0.72 * (hp + w - prev);
        prev = w;
        const body = Math.sin(2 * Math.PI * 320 * t) * Math.exp(-t * 85) * 0.35;
        const env = Math.exp(-t * c.decay);
        const sig = (hp * 1.2 + body) * env * c.gain;
        left[i] = left[i]! + sig;
        right[i] = right[i]! + sig;
      }
    }
  }

  // Soft normalize to ~ -1.5 dBFS peak
  let peak = 0;
  for (let i = 0; i < n; i++) {
    const l = Math.tanh(left[i]! * 1.1);
    const r = Math.tanh(right[i]! * 1.1);
    left[i] = l;
    right[i] = r;
    const m = Math.max(Math.abs(l), Math.abs(r));
    if (m > peak) peak = m;
  }
  if (peak > 0.001) {
    const scale = 0.84 / peak;
    for (let i = 0; i < n; i++) {
      left[i] = left[i]! * scale;
      right[i] = right[i]! * scale;
    }
  }

  return encodeStereoWav(left, right);
}

/**
 * Ensures the given built-in SFX exists in R2 (`builtin/sfx/v1/<id>.mp3`)
 * and returns a fresh signed read URL. Generated once globally across all users.
 */
export async function ensureBuiltinSfxUrl(sfxId: string): Promise<{
  meta: BuiltinSfxMeta;
  url: string;
}> {
  const meta = SFX_MAP.get(sfxId);
  if (!meta) {
    throw new Error(`Unknown built-in SFX: ${sfxId}`);
  }

  const r2Key = getBuiltinSfxR2Key(meta.id);
  if (ensuredKeys.has(r2Key)) {
    const url = await createPresignedReadUrl(r2Key, 3600);
    return { meta, url };
  }

  let pending = inflightEnsures.get(r2Key);
  if (!pending) {
    pending = (async () => {
      try {
        await headR2Object(r2Key);
        ensuredKeys.add(r2Key);
        return r2Key;
      } catch {
        // Not yet uploaded to R2 — synthesize & upload once
      }

      const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), `reelcraft-bsfx-${meta.id}-`));
      try {
        const wavPath = path.join(tempDir, `${meta.id}.wav`);
        const mp3Path = path.join(tempDir, `${meta.id}.mp3`);
        const wavBuffer = synthesizeSfxBuffer(meta.id, meta.durationSec);
        await fs.writeFile(wavPath, wavBuffer);

        await execFileAsync(
          env.FFMPEG_PATH,
          [
            "-y",
            "-i",
            wavPath,
            "-c:a",
            "libmp3lame",
            "-b:a",
            "128k",
            "-ar",
            "44100",
            "-ac",
            "2",
            mp3Path,
          ],
          { timeout: 30_000, maxBuffer: 2 * 1024 * 1024 }
        );

        await uploadFileToR2(mp3Path, r2Key, "audio/mpeg");
        ensuredKeys.add(r2Key);
        return r2Key;
      } finally {
        await fs.rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
      }
    })();

    inflightEnsures.set(r2Key, pending);
    pending.finally(() => inflightEnsures.delete(r2Key));
  }

  await pending;
  const url = await createPresignedReadUrl(r2Key, 3600);
  return { meta, url };
}
