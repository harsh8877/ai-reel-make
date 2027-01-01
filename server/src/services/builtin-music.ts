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

export const BUILTIN_MUSIC_PREFIX = "builtin-music:";
const R2_KEY_PREFIX = "builtin/music/v1";
const SAMPLE_RATE = 44100;

export type BuiltinMusicMood =
  | "Chill"
  | "Upbeat"
  | "Calm"
  | "Cinematic"
  | "Corporate"
  | "Focus"
  | "Warm"
  | "Energy";

export interface BuiltinMusicTrackMeta {
  id: string;
  assetId: string;
  name: string;
  mood: BuiltinMusicMood;
  bpm: number;
  durationSec: number;
  description: string;
  accentColor: string;
}

interface InternalTrackSpec extends BuiltinMusicTrackMeta {
  bars: number;
  chords: number[][];
  bass: number[];
  style:
    | "lofi"
    | "upbeat"
    | "ambient"
    | "cinematic"
    | "corporate"
    | "focus"
    | "warm"
    | "energy";
}

const INTERNAL_TRACKS: InternalTrackSpec[] = [
  {
    id: "lofi-chill",
    assetId: `${BUILTIN_MUSIC_PREFIX}lofi-chill`,
    name: "Midnight Lo-Fi",
    mood: "Chill",
    bpm: 80,
    bars: 4,
    durationSec: 12,
    description: "Warm electric piano chords with relaxed dusty groove",
    accentColor: "#818CF8",
    style: "lofi",
    // Fmaj7 - Em7 - Dm7 - Cmaj7
    chords: [
      [53, 57, 60, 64],
      [52, 55, 59, 62],
      [50, 53, 57, 60],
      [48, 52, 55, 59],
    ],
    bass: [41, 40, 38, 36],
  },
  {
    id: "upbeat-pop",
    assetId: `${BUILTIN_MUSIC_PREFIX}upbeat-pop`,
    name: "Fresh Pulse",
    mood: "Upbeat",
    bpm: 120,
    bars: 8,
    durationSec: 16,
    description: "Bright plucked arpeggios with bouncy four-on-the-floor beat",
    accentColor: "#F97316",
    style: "upbeat",
    // C - G - Am - F (x2)
    chords: [
      [60, 64, 67],
      [55, 59, 62],
      [57, 60, 64],
      [53, 57, 60],
      [60, 64, 67],
      [55, 59, 62],
      [57, 60, 64],
      [53, 57, 60],
    ],
    bass: [48, 43, 45, 41, 48, 43, 45, 41],
  },
  {
    id: "ambient-glow",
    assetId: `${BUILTIN_MUSIC_PREFIX}ambient-glow`,
    name: "Warm Ambient Pad",
    mood: "Calm",
    bpm: 60,
    bars: 4,
    durationSec: 16,
    description: "Soft airy pads ideal underneath talking-head reels",
    accentColor: "#38BDF8",
    style: "ambient",
    // Dmaj9 - Bm9 - Gmaj9 - Aadd9
    chords: [
      [50, 57, 61, 64, 66],
      [47, 54, 57, 61, 62],
      [43, 50, 54, 57, 59],
      [45, 52, 57, 59, 61],
    ],
    bass: [38, 35, 31, 33],
  },
  {
    id: "cinematic-rise",
    assetId: `${BUILTIN_MUSIC_PREFIX}cinematic-rise`,
    name: "Cinematic Horizon",
    mood: "Cinematic",
    bpm: 90,
    bars: 6,
    durationSec: 16,
    description: "Wide dramatic chords with deep heartbeat pulse",
    accentColor: "#C084FC",
    style: "cinematic",
    // Am - F - C - G - Dm - E7sus4
    chords: [
      [57, 60, 64, 69],
      [53, 57, 60, 65],
      [48, 55, 60, 64],
      [55, 59, 62, 67],
      [50, 57, 62, 65],
      [52, 57, 59, 64],
    ],
    bass: [33, 29, 36, 31, 38, 40],
  },
  {
    id: "corporate-tech",
    assetId: `${BUILTIN_MUSIC_PREFIX}corporate-tech`,
    name: "Clean Tech Flow",
    mood: "Corporate",
    bpm: 112,
    bars: 8,
    durationSec: 17.14,
    description: "Crisp muted synth groove for product demos & tutorials",
    accentColor: "#2DD4BF",
    style: "corporate",
    // Em - C - G - D (x2)
    chords: [
      [52, 55, 59, 64],
      [48, 55, 60, 64],
      [55, 59, 62, 67],
      [50, 54, 57, 62],
      [52, 55, 59, 64],
      [48, 55, 60, 64],
      [55, 59, 62, 67],
      [50, 54, 57, 62],
    ],
    bass: [40, 36, 43, 38, 40, 36, 43, 38],
  },
  {
    id: "deep-focus",
    assetId: `${BUILTIN_MUSIC_PREFIX}deep-focus`,
    name: "Minimal Groove",
    mood: "Focus",
    bpm: 96,
    bars: 6,
    durationSec: 15,
    description: "Subtle electric piano pulse for tips & explainers",
    accentColor: "#34D399",
    style: "focus",
    // Dm9 - G13 - Cmaj9 - Am7 - Dm9 - Em7
    chords: [
      [50, 57, 60, 64],
      [55, 59, 64, 65],
      [48, 55, 59, 62],
      [45, 52, 55, 60],
      [50, 57, 60, 64],
      [52, 55, 59, 62],
    ],
    bass: [38, 31, 36, 33, 38, 40],
  },
  {
    id: "acoustic-breeze",
    assetId: `${BUILTIN_MUSIC_PREFIX}acoustic-breeze`,
    name: "Soft Keys Breeze",
    mood: "Warm",
    bpm: 96,
    bars: 8,
    durationSec: 20,
    description: "Gentle broken-chord melody for lifestyle & brand stories",
    accentColor: "#FBBF24",
    style: "warm",
    // G - D - Em7 - Cmaj7 (x2)
    chords: [
      [55, 59, 62, 67],
      [54, 57, 62, 66],
      [52, 55, 59, 62],
      [48, 52, 55, 59],
      [55, 59, 62, 67],
      [54, 57, 62, 66],
      [52, 55, 59, 62],
      [48, 52, 55, 59],
    ],
    bass: [43, 42, 40, 36, 43, 42, 40, 36],
  },
  {
    id: "energetic-trap",
    assetId: `${BUILTIN_MUSIC_PREFIX}energetic-trap`,
    name: "Reel Bounce",
    mood: "Energy",
    bpm: 128,
    bars: 8,
    durationSec: 15,
    description: "Punchy sub bass & snappy hats for hooks & fast cuts",
    accentColor: "#FB7185",
    style: "energy",
    // Fm - Db - Ab - Eb (x2)
    chords: [
      [53, 56, 60],
      [49, 53, 56],
      [56, 60, 63],
      [51, 55, 58],
      [53, 56, 60],
      [49, 53, 56],
      [56, 60, 63],
      [51, 55, 58],
    ],
    bass: [41, 37, 44, 39, 41, 37, 44, 39],
  },
];

const TRACK_MAP = new Map<string, InternalTrackSpec>(
  INTERNAL_TRACKS.map((t) => [t.id, t])
);

// In-memory cache of R2 keys confirmed present in this process lifecycle
const ensuredKeys = new Set<string>();
const inflightEnsures = new Map<string, Promise<string>>();

export function getBuiltinMusicR2Key(trackId: string): string {
  return `${R2_KEY_PREFIX}/${trackId}.mp3`;
}

export function isBuiltinMusicAssetId(assetId: string): boolean {
  return assetId.startsWith(BUILTIN_MUSIC_PREFIX);
}

export function extractBuiltinTrackId(assetId: string): string {
  return assetId.slice(BUILTIN_MUSIC_PREFIX.length);
}

export function getBuiltinMusicMeta(trackId: string): BuiltinMusicTrackMeta | null {
  const spec = TRACK_MAP.get(trackId);
  if (!spec) return null;
  const { bars: _b, chords: _c, bass: _bs, style: _s, ...meta } = spec;
  void _b;
  void _c;
  void _bs;
  void _s;
  return meta;
}

export async function listBuiltinMusicCatalog(): Promise<
  Array<BuiltinMusicTrackMeta & { url: string | null }>
> {
  return Promise.all(
    INTERNAL_TRACKS.map(async (spec) => {
      const r2Key = getBuiltinMusicR2Key(spec.id);
      const url = ensuredKeys.has(r2Key)
        ? await createPresignedReadUrl(r2Key, 3600).catch(() => null)
        : null;
      return {
        id: spec.id,
        assetId: spec.assetId,
        name: spec.name,
        mood: spec.mood,
        bpm: spec.bpm,
        durationSec: spec.durationSec,
        description: spec.description,
        accentColor: spec.accentColor,
        url,
      };
    })
  );
}

/* -------------------------------------------------------------------------- */
/* Lightweight musical PCM synthesizer (circular loop, zero clicks)           */
/* -------------------------------------------------------------------------- */

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// Deterministic PRNG so synthesized audio is reproducible and never harsh
function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return (s / 0xffffffff) * 2 - 1;
  };
}

function addStereo(
  left: Float32Array,
  right: Float32Array,
  index: number,
  sampleL: number,
  sampleR: number
): void {
  const total = left.length;
  const i = ((index % total) + total) % total;
  left[i] = (left[i] ?? 0) + sampleL;
  right[i] = (right[i] ?? 0) + sampleR;
}

function addPadChord(
  left: Float32Array,
  right: Float32Array,
  startSec: number,
  durSec: number,
  notes: number[],
  gain: number,
  attackSec: number,
  releaseSec: number
): void {
  const startIdx = Math.round(startSec * SAMPLE_RATE);
  const totalLen = Math.round((durSec + releaseSec) * SAMPLE_RATE);
  const attackN = Math.max(1, Math.round(attackSec * SAMPLE_RATE));
  const releaseStartN = Math.round(durSec * SAMPLE_RATE);
  const releaseN = Math.max(1, Math.round(releaseSec * SAMPLE_RATE));
  const perNote = gain / Math.max(1, Math.sqrt(notes.length));

  for (let ni = 0; ni < notes.length; ni++) {
    const freq = midiToFreq(notes[ni]!);
    const detune = (ni % 2 === 0 ? -1 : 1) * 0.0028;
    const freqL = freq * (1 - detune);
    const freqR = freq * (1 + detune);
    const pan = notes.length > 1 ? -0.35 + (ni / (notes.length - 1)) * 0.7 : 0;
    const gainL = perNote * Math.cos(((pan + 1) * Math.PI) / 4);
    const gainR = perNote * Math.sin(((pan + 1) * Math.PI) / 4);
    const lfoPhase = ni * 1.13;

    let lpL = 0;
    let lpR = 0;
    for (let i = 0; i < totalLen; i++) {
      const t = i / SAMPLE_RATE;
      let env = 1;
      if (i < attackN) {
        env = 0.5 - 0.5 * Math.cos((Math.PI * i) / attackN);
      } else if (i >= releaseStartN) {
        const r = Math.min(1, (i - releaseStartN) / releaseN);
        env = 0.5 + 0.5 * Math.cos(Math.PI * r);
      }

      const lfo = 0.92 + 0.08 * Math.sin(2 * Math.PI * 0.28 * t + lfoPhase);
      const rawL =
        0.68 * Math.sin(2 * Math.PI * freqL * t) +
        0.22 * Math.sin(4 * Math.PI * freqL * t) +
        0.1 * Math.sin(6 * Math.PI * freqL * t);
      const rawR =
        0.68 * Math.sin(2 * Math.PI * freqR * t) +
        0.22 * Math.sin(4 * Math.PI * freqR * t) +
        0.1 * Math.sin(6 * Math.PI * freqR * t);

      lpL += 0.14 * (rawL - lpL);
      lpR += 0.14 * (rawR - lpR);
      addStereo(left, right, startIdx + i, lpL * env * lfo * gainL, lpR * env * lfo * gainR);
    }
  }
}

function addRhodesNote(
  left: Float32Array,
  right: Float32Array,
  startSec: number,
  durSec: number,
  midi: number,
  gain: number,
  pan = 0
): void {
  const startIdx = Math.round(startSec * SAMPLE_RATE);
  const len = Math.round(durSec * SAMPLE_RATE);
  const freq = midiToFreq(midi);
  const gainL = gain * Math.cos(((pan + 1) * Math.PI) / 4);
  const gainR = gain * Math.sin(((pan + 1) * Math.PI) / 4);
  const attackN = Math.max(1, Math.round(0.008 * SAMPLE_RATE));

  for (let i = 0; i < len; i++) {
    const t = i / SAMPLE_RATE;
    const attack = i < attackN ? i / attackN : 1;
    const bodyEnv = Math.exp(-t * 2.1);
    const tailFade = i > len - 600 ? Math.max(0, (len - i) / 600) : 1;
    const tine = Math.exp(-t * 14) * Math.sin(2 * Math.PI * freq * 3 * t) * 0.25;
    const fm = Math.sin(2 * Math.PI * freq * 2 * t) * Math.exp(-t * 9) * 0.45;
    const sig =
      (Math.sin(2 * Math.PI * freq * t + fm) * 0.8 +
        Math.sin(4 * Math.PI * freq * t) * 0.18 * Math.exp(-t * 4) +
        tine) *
      attack *
      bodyEnv *
      tailFade;

    addStereo(left, right, startIdx + i, sig * gainL, sig * gainR);
  }
}

function addPluckNote(
  left: Float32Array,
  right: Float32Array,
  startSec: number,
  durSec: number,
  midi: number,
  gain: number,
  pan = 0,
  brightness = 0.28
): void {
  const startIdx = Math.round(startSec * SAMPLE_RATE);
  const len = Math.round(durSec * SAMPLE_RATE);
  const freq = midiToFreq(midi);
  const gainL = gain * Math.cos(((pan + 1) * Math.PI) / 4);
  const gainR = gain * Math.sin(((pan + 1) * Math.PI) / 4);
  const attackN = Math.max(1, Math.round(0.004 * SAMPLE_RATE));
  let lp = 0;

  for (let i = 0; i < len; i++) {
    const t = i / SAMPLE_RATE;
    const attack = i < attackN ? i / attackN : 1;
    const env = Math.exp(-t * 7.5) * attack;
    const phase = (freq * t) % 1;
    // Soft triangle blended with gentle sine
    const tri = 4 * Math.abs(phase - 0.5) - 1;
    const raw = 0.55 * Math.sin(2 * Math.PI * freq * t) + 0.45 * tri;
    const cutoff = 0.06 + brightness * Math.exp(-t * 8);
    lp += cutoff * (raw - lp);
    addStereo(left, right, startIdx + i, lp * env * gainL, lp * env * gainR);
  }
}

function addBassNote(
  left: Float32Array,
  right: Float32Array,
  startSec: number,
  durSec: number,
  midi: number,
  gain: number,
  punch = 0.2
): void {
  const startIdx = Math.round(startSec * SAMPLE_RATE);
  const len = Math.round(durSec * SAMPLE_RATE);
  const freq = midiToFreq(midi);
  const attackN = Math.max(1, Math.round(0.006 * SAMPLE_RATE));
  const releaseN = Math.max(1, Math.round(0.04 * SAMPLE_RATE));
  let lp = 0;

  for (let i = 0; i < len; i++) {
    const t = i / SAMPLE_RATE;
    const attack = i < attackN ? i / attackN : 1;
    const release = i > len - releaseN ? Math.max(0, (len - i) / releaseN) : 1;
    const env = attack * release * Math.exp(-t * (1.4 + punch * 2));
    const raw =
      0.8 * Math.sin(2 * Math.PI * freq * t) +
      0.24 * Math.sin(4 * Math.PI * freq * t) * (0.4 + 0.6 * Math.exp(-t * 6));
    lp += 0.16 * (raw - lp);
    addStereo(left, right, startIdx + i, lp * env * gain, lp * env * gain);
  }
}

function addKick(
  left: Float32Array,
  right: Float32Array,
  startSec: number,
  gain: number,
  tight = false
): void {
  const startIdx = Math.round(startSec * SAMPLE_RATE);
  const len = Math.round((tight ? 0.22 : 0.34) * SAMPLE_RATE);
  let phase = 0;
  for (let i = 0; i < len; i++) {
    const t = i / SAMPLE_RATE;
    const f = 44 + (tight ? 120 : 105) * Math.exp(-t * (tight ? 28 : 22));
    phase += (2 * Math.PI * f) / SAMPLE_RATE;
    const env = Math.exp(-t * (tight ? 12 : 8.5));
    const click = Math.exp(-t * 160) * 0.22;
    const sig = (Math.sin(phase) * env + click) * gain;
    addStereo(left, right, startIdx + i, sig, sig);
  }
}

function addSnare(
  left: Float32Array,
  right: Float32Array,
  startSec: number,
  gain: number,
  rng: () => number,
  soft = false
): void {
  const startIdx = Math.round(startSec * SAMPLE_RATE);
  const len = Math.round((soft ? 0.14 : 0.18) * SAMPLE_RATE);
  let bp1 = 0;
  let bp2 = 0;
  for (let i = 0; i < len; i++) {
    const t = i / SAMPLE_RATE;
    const n = rng();
    bp1 += (soft ? 0.22 : 0.35) * (n - bp1);
    bp2 += 0.08 * (bp1 - bp2);
    const noise = (bp1 - bp2) * Math.exp(-t * (soft ? 24 : 18));
    const body = Math.sin(2 * Math.PI * 185 * t) * Math.exp(-t * 32) * (soft ? 0.18 : 0.28);
    const sig = (noise * 1.4 + body) * gain;
    addStereo(left, right, startIdx + i, sig, sig);
  }
}

function addHat(
  left: Float32Array,
  right: Float32Array,
  startSec: number,
  gain: number,
  rng: () => number,
  decay = 42,
  pan = 0.18
): void {
  const startIdx = Math.round(startSec * SAMPLE_RATE);
  const len = Math.round(0.085 * SAMPLE_RATE);
  let prev = 0;
  let hp = 0;
  const gainL = gain * Math.cos(((pan + 1) * Math.PI) / 4);
  const gainR = gain * Math.sin(((pan + 1) * Math.PI) / 4);

  for (let i = 0; i < len; i++) {
    const t = i / SAMPLE_RATE;
    const n = rng();
    hp = 0.88 * (hp + n - prev);
    prev = n;
    const sig = hp * Math.exp(-t * decay);
    addStereo(left, right, startIdx + i, sig * gainL, sig * gainR);
  }
}

function applyCircularDelay(
  left: Float32Array,
  right: Float32Array,
  delaySec: number,
  feedback: number,
  mix: number
): void {
  const total = left.length;
  const delayN = Math.max(1, Math.round(delaySec * SAMPLE_RATE) % total);
  const wetL = new Float32Array(total);
  const wetR = new Float32Array(total);

  // Two-pass ping-pong echo wrapped around the loop boundary
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < total; i++) {
      const prevIdx = (i - delayN + total) % total;
      const inL = pass === 0 ? left[prevIdx]! : wetR[prevIdx]! * feedback;
      const inR = pass === 0 ? right[prevIdx]! : wetL[prevIdx]! * feedback;
      if (pass === 0) {
        wetL[i] = inR * mix;
        wetR[i] = inL * mix;
      } else {
        wetL[i] = wetL[i]! + inL * 0.55;
        wetR[i] = wetR[i]! + inR * 0.55;
      }
    }
  }

  for (let i = 0; i < total; i++) {
    left[i] = left[i]! + wetL[i]!;
    right[i] = right[i]! + wetR[i]!;
  }
}

function encodeStereoWav(left: Float32Array, right: Float32Array): Buffer {
  const numFrames = left.length;
  const dataSize = numFrames * 4; // 16-bit stereo
  const buffer = Buffer.alloc(44 + dataSize);

  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write("WAVE", 8);
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16); // PCM chunk size
  buffer.writeUInt16LE(1, 20); // PCM format
  buffer.writeUInt16LE(2, 22); // Stereo
  buffer.writeUInt32LE(SAMPLE_RATE, 24);
  buffer.writeUInt32LE(SAMPLE_RATE * 4, 28); // Byte rate
  buffer.writeUInt16LE(4, 32); // Block align
  buffer.writeUInt16LE(16, 34); // Bits per sample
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

function synthesizeTrackWav(spec: InternalTrackSpec): Buffer {
  const beatSec = 60 / spec.bpm;
  const barSec = beatSec * 4;
  const totalSec = barSec * spec.bars;
  const totalSamples = Math.round(totalSec * SAMPLE_RATE);

  const left = new Float32Array(totalSamples);
  const right = new Float32Array(totalSamples);
  const rng = createRng(spec.id.split("").reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 7));

  for (let bar = 0; bar < spec.bars; bar++) {
    const barStart = bar * barSec;
    const chord = spec.chords[bar % spec.chords.length]!;
    const rootBass = spec.bass[bar % spec.bass.length]!;

    if (spec.style === "lofi") {
      // Warm Rhodes chords + lazy swing hats + dusty kick/snare
      addPadChord(left, right, barStart, barSec, chord, 0.2, 0.16, 0.28);
      chord.forEach((n, idx) => {
        addRhodesNote(left, right, barStart + idx * 0.02, beatSec * 3.5, n + 12, 0.14, (idx - 1.5) * 0.22);
      });
      if (bar % 2 === 1) {
        addRhodesNote(left, right, barStart + beatSec * 2.5, beatSec * 1.4, chord[chord.length - 1]! + 12, 0.1, 0.25);
      }
      addBassNote(left, right, barStart, beatSec * 2.6, rootBass, 0.34, 0.1);
      addBassNote(left, right, barStart + beatSec * 2.75, beatSec * 1.15, rootBass + 7, 0.18, 0.15);

      addKick(left, right, barStart, 0.56);
      addKick(left, right, barStart + beatSec * 2.5, 0.38);
      addSnare(left, right, barStart + beatSec, 0.22, rng, true);
      addSnare(left, right, barStart + beatSec * 3, 0.24, rng, true);
      for (let h = 0; h < 8; h++) {
        const swing = h % 2 === 1 ? beatSec * 0.07 : 0;
        addHat(left, right, barStart + h * beatSec * 0.5 + swing, 0.08 + (h % 2) * 0.025, rng, 46, h % 2 === 0 ? -0.15 : 0.2);
      }
    } else if (spec.style === "upbeat") {
      addPadChord(left, right, barStart, barSec, chord, 0.16, 0.08, 0.18);
      const pattern = [0, 1, 2, 1, 0, 2, 1, 2];
      for (let step = 0; step < 8; step++) {
        const n = chord[pattern[step]! % chord.length]!;
        addPluckNote(
          left,
          right,
          barStart + step * beatSec * 0.5,
          beatSec * 0.65,
          n + (step % 4 === 2 ? 12 : 0),
          step % 2 === 0 ? 0.18 : 0.13,
          step % 2 === 0 ? -0.25 : 0.25,
          0.32
        );
      }
      for (let b = 0; b < 4; b++) {
        addBassNote(left, right, barStart + b * beatSec, beatSec * 0.72, rootBass + (b === 3 ? 7 : 0), 0.28, 0.3);
        addKick(left, right, barStart + b * beatSec, 0.55, true);
        addHat(left, right, barStart + (b + 0.5) * beatSec, 0.12, rng, 34, 0.18);
      }
      addSnare(left, right, barStart + beatSec, 0.24, rng);
      addSnare(left, right, barStart + beatSec * 3, 0.24, rng);
    } else if (spec.style === "ambient") {
      addPadChord(left, right, barStart, barSec, chord, 0.3, 0.9, 1.1);
      addBassNote(left, right, barStart, barSec, rootBass, 0.22, 0.0);
      addRhodesNote(left, right, barStart + beatSec * 0.5, beatSec * 3.2, chord[chord.length - 1]! + 12, 0.09, -0.35);
      addRhodesNote(left, right, barStart + beatSec * 2.5, beatSec * 2.8, chord[1]! + 12, 0.08, 0.35);
    } else if (spec.style === "cinematic") {
      addPadChord(left, right, barStart, barSec, chord, 0.3, 0.45, 0.65);
      addPadChord(left, right, barStart, barSec, [chord[0]! - 12, chord[2]!], 0.14, 0.6, 0.6);
      addBassNote(left, right, barStart, barSec * 0.95, rootBass, 0.32, 0.05);
      // Slow heartbeat low pulse
      addKick(left, right, barStart, 0.48);
      addKick(left, right, barStart + beatSec * 1.5, 0.26);
      addKick(left, right, barStart + beatSec * 2.75, 0.3);
      addRhodesNote(left, right, barStart + beatSec * 2, beatSec * 2.4, chord[chord.length - 1]! + 12, 0.09, 0.22);
    } else if (spec.style === "corporate") {
      addPadChord(left, right, barStart, barSec, chord, 0.14, 0.12, 0.2);
      for (let step = 0; step < 8; step++) {
        if (step === 3 || step === 7) continue;
        const n = chord[step % chord.length]!;
        addPluckNote(
          left,
          right,
          barStart + step * beatSec * 0.5,
          beatSec * 0.5,
          n + 12,
          0.14,
          (step % 3 - 1) * 0.28,
          0.25
        );
      }
      for (let b = 0; b < 4; b++) {
        addBassNote(left, right, barStart + b * beatSec, beatSec * 0.55, rootBass, 0.26, 0.35);
        addKick(left, right, barStart + b * beatSec, 0.42, true);
        addHat(left, right, barStart + b * beatSec, 0.06, rng, 55, -0.2);
        addHat(left, right, barStart + (b + 0.5) * beatSec, 0.1, rng, 40, 0.2);
      }
      addSnare(left, right, barStart + beatSec, 0.15, rng, true);
      addSnare(left, right, barStart + beatSec * 3, 0.15, rng, true);
    } else if (spec.style === "focus") {
      addPadChord(left, right, barStart, barSec, chord, 0.15, 0.2, 0.25);
      // Syncopated electric piano stabs
      const hits = [0, 1.5, 2.5];
      hits.forEach((h, idx) => {
        chord.forEach((n, ni) => {
          addRhodesNote(left, right, barStart + h * beatSec, beatSec * 1.1, n + 12, idx === 0 ? 0.1 : 0.07, (ni - 1.5) * 0.18);
        });
      });
      addBassNote(left, right, barStart, beatSec * 1.8, rootBass, 0.28, 0.2);
      addBassNote(left, right, barStart + beatSec * 2, beatSec * 1.6, rootBass + 5, 0.22, 0.25);
      addKick(left, right, barStart, 0.36, true);
      addKick(left, right, barStart + beatSec * 2.5, 0.28, true);
      addHat(left, right, barStart + beatSec, 0.09, rng, 52, 0.15);
      addHat(left, right, barStart + beatSec * 2, 0.07, rng, 58, -0.15);
      addHat(left, right, barStart + beatSec * 3, 0.09, rng, 52, 0.15);
    } else if (spec.style === "warm") {
      addPadChord(left, right, barStart, barSec, chord, 0.18, 0.25, 0.38);
      // Broken-chord warm piano/kalimba arpeggio
      const arp = [0, 1, 2, 3, 2, 1, 3, 2];
      for (let step = 0; step < 8; step++) {
        const n = chord[arp[step]! % chord.length]!;
        addRhodesNote(
          left,
          right,
          barStart + step * beatSec * 0.5,
          beatSec * 1.4,
          n + 12,
          step % 2 === 0 ? 0.13 : 0.09,
          (step % 2 === 0 ? -0.25 : 0.25)
        );
      }
      addBassNote(left, right, barStart, beatSec * 3.8, rootBass, 0.28, 0.05);
      addKick(left, right, barStart, 0.32);
      for (let h = 0; h < 8; h++) {
        addHat(left, right, barStart + h * beatSec * 0.5, 0.055, rng, 45, 0.15);
      }
    } else {
      // energetic-trap ("Reel Bounce")
      addPadChord(left, right, barStart, barSec, chord, 0.14, 0.06, 0.14);
      const hook = [0, 2, 1, 2, 0, 2, 1, 0];
      for (let step = 0; step < 8; step++) {
        if (step === 2 || step === 5) continue;
        const n = chord[hook[step]! % chord.length]!;
        addPluckNote(
          left,
          right,
          barStart + step * beatSec * 0.5,
          beatSec * 0.45,
          n + 12,
          0.19,
          step % 2 === 0 ? -0.22 : 0.22,
          0.38
        );
      }
      addBassNote(left, right, barStart, beatSec * 1.4, rootBass - 12, 0.42, 0.25);
      addBassNote(left, right, barStart + beatSec * 1.5, beatSec * 1.1, rootBass - 12, 0.34, 0.3);
      addBassNote(left, right, barStart + beatSec * 3, beatSec * 0.8, rootBass - 5, 0.3, 0.3);
      addKick(left, right, barStart, 0.62, true);
      addKick(left, right, barStart + beatSec * 1.5, 0.48, true);
      addKick(left, right, barStart + beatSec * 2.5, 0.38, true);
      addSnare(left, right, barStart + beatSec * 2, 0.3, rng);
      for (let h = 0; h < 8; h++) {
        addHat(left, right, barStart + h * beatSec * 0.5, 0.11, rng, 46, h % 2 === 0 ? -0.18 : 0.22);
      }
      // Subtle trap roll on last beat
      if (bar % 2 === 1) {
        addHat(left, right, barStart + beatSec * 3.25, 0.08, rng, 60, 0.25);
        addHat(left, right, barStart + beatSec * 3.75, 0.09, rng, 60, -0.25);
      }
    }
  }

  // Circular stereo delay adds warmth & space without breaking the seamless loop
  const delayBeats = spec.style === "ambient" || spec.style === "cinematic" ? 1.5 : 0.75;
  const delayMix = spec.style === "ambient" || spec.style === "cinematic" ? 0.26 : 0.16;
  applyCircularDelay(left, right, beatSec * delayBeats, 0.35, delayMix);

  // Soft-clip limiter & normalize to ~ -2.5 dBFS peak
  let peak = 0;
  for (let i = 0; i < totalSamples; i++) {
    const l = Math.tanh(left[i]! * 1.15);
    const r = Math.tanh(right[i]! * 1.15);
    left[i] = l;
    right[i] = r;
    const m = Math.max(Math.abs(l), Math.abs(r));
    if (m > peak) peak = m;
  }

  if (peak > 0.001) {
    const scale = 0.76 / peak;
    for (let i = 0; i < totalSamples; i++) {
      left[i] = left[i]! * scale;
      right[i] = right[i]! * scale;
    }
  }

  return encodeStereoWav(left, right);
}

/**
 * Ensures the given built-in music track exists in R2 (`builtin/music/v1/<id>.mp3`)
 * and returns a fresh signed read URL. Generated once globally across all users.
 */
export async function ensureBuiltinMusicUrl(trackId: string): Promise<{
  meta: BuiltinMusicTrackMeta;
  url: string;
}> {
  const spec = TRACK_MAP.get(trackId);
  if (!spec) {
    throw new Error(`Unknown built-in music track: ${trackId}`);
  }

  const r2Key = getBuiltinMusicR2Key(spec.id);
  if (ensuredKeys.has(r2Key)) {
    const url = await createPresignedReadUrl(r2Key, 3600);
    return { meta: getBuiltinMusicMeta(spec.id)!, url };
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

      const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), `reelcraft-bmusic-${spec.id}-`));
      try {
        const wavPath = path.join(tempDir, `${spec.id}.wav`);
        const mp3Path = path.join(tempDir, `${spec.id}.mp3`);
        const wavBuffer = synthesizeTrackWav(spec);
        await fs.writeFile(wavPath, wavBuffer);

        await execFileAsync(
          env.FFMPEG_PATH,
          [
            "-y",
            "-i",
            wavPath,
            "-af",
            "highpass=f=35,lowpass=f=15000",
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
  return { meta: getBuiltinMusicMeta(spec.id)!, url };
}
