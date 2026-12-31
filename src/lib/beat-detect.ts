/**
 * Lightweight Web Audio API energy-flux beat detector.
 * Detects rhythmic onset peaks from any CORS-accessible audio URL and maps them
 * directly onto editor frame indices (fps = 30). Falls back to uniform BPM frames.
 */
export async function detectAudioBeats(params: {
  audioUrl: string;
  startFrame: number;
  endFrame: number;
  fps?: number;
}): Promise<{ beatFrames: number[]; estimatedBpm: number; method: "audio" | "bpm-fallback" }> {
  const fps = params.fps ?? 30;
  const durationSec = Math.max(1, (params.endFrame - params.startFrame) / fps);

  try {
    const res = await fetch(params.audioUrl);
    if (!res.ok) throw new Error("Audio fetch failed");
    const arrayBuffer = await res.arrayBuffer();

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
    await ctx.close().catch(() => undefined);

    const channel = audioBuffer.getChannelData(0);
    const sampleRate = audioBuffer.sampleRate;
    const hopSec = 0.05; // 50ms analysis windows
    const hopSize = Math.floor(sampleRate * hopSec);
    const maxSamples = Math.min(channel.length, Math.floor(durationSec * sampleRate));

    const energies: number[] = [];
    for (let i = 0; i + hopSize < maxSamples; i += hopSize) {
      let sum = 0;
      for (let j = i; j < i + hopSize; j += 4) {
        const s = channel[j] ?? 0;
        sum += s * s;
      }
      energies.push(Math.sqrt(sum / Math.max(1, hopSize / 4)));
    }

    const peaks: number[] = [];
    const windowRadius = 6; // 0.3s moving average
    let lastBeatSec = -1;

    for (let i = 2; i < energies.length - 1; i++) {
      let localAvg = 0;
      let count = 0;
      for (let k = Math.max(0, i - windowRadius); k <= Math.min(energies.length - 1, i + windowRadius); k++) {
        localAvg += energies[k] ?? 0;
        count += 1;
      }
      localAvg /= Math.max(1, count);

      const e = energies[i] ?? 0;
      const isLocalMax = e > (energies[i - 1] ?? 0) && e >= (energies[i + 1] ?? 0);
      const tSec = i * hopSec;

      // Minimum 0.32s between beats (~187 BPM max)
      if (isLocalMax && e > localAvg * 1.28 && tSec - lastBeatSec >= 0.32) {
        lastBeatSec = tSec;
        const frame = Math.round(params.startFrame + tSec * fps);
        if (frame >= params.startFrame && frame <= params.endFrame) {
          peaks.push(frame);
        }
      }
    }

    if (peaks.length >= 2) {
      const avgGapSec =
        ((peaks[peaks.length - 1]! - peaks[0]!) / fps) / Math.max(1, peaks.length - 1);
      const estimatedBpm = Math.max(60, Math.min(180, Math.round(60 / Math.max(0.3, avgGapSec))));
      return { beatFrames: peaks.slice(0, 48), estimatedBpm, method: "audio" };
    }
  } catch {
    // CORS or unsupported codec fallback
  }

  return {
    ...generateBpmBeatFrames({
      bpm: 120,
      startFrame: params.startFrame,
      endFrame: params.endFrame,
      fps,
    }),
    method: "bpm-fallback",
  };
}

export function generateBpmBeatFrames(params: {
  bpm: number;
  startFrame: number;
  endFrame: number;
  fps?: number;
}): { beatFrames: number[]; estimatedBpm: number } {
  const fps = params.fps ?? 30;
  const safeBpm = Math.max(60, Math.min(200, Math.round(params.bpm || 120)));
  const framesPerBeat = (60 / safeBpm) * fps;
  const beatFrames: number[] = [];

  for (let f = params.startFrame; f <= params.endFrame && beatFrames.length < 48; f += framesPerBeat) {
    beatFrames.push(Math.round(f));
  }

  return { beatFrames, estimatedBpm: safeBpm };
}
