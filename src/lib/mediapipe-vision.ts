"use client";

import {
  FaceDetector,
  FilesetResolver,
  ImageSegmenter,
} from "@mediapipe/tasks-vision";
import type { CropKeyframe } from "@/types/edit-doc";
import { smoothCropKeyframes } from "./crop-math";

const WASM_CDN =
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm";
const FACE_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite";
const SEGMENTER_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/1/selfie_segmenter.tflite";
const OBJECT_SEGMENTER_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/image_segmenter/deeplab_v3/float32/1/deeplab_v3.tflite";

let faceDetectorPromise: Promise<FaceDetector> | null = null;
let segmenterPromise: Promise<ImageSegmenter> | null = null;
let objectSegmenterPromise: Promise<ImageSegmenter> | null = null;

async function getFaceDetector(): Promise<FaceDetector> {
  if (!faceDetectorPromise) {
    faceDetectorPromise = (async () => {
      const vision = await FilesetResolver.forVisionTasks(WASM_CDN);
      return FaceDetector.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: FACE_MODEL_URL,
        },
        runningMode: "IMAGE",
        minDetectionConfidence: 0.45,
      });
    })();
  }
  return faceDetectorPromise;
}

async function getImageSegmenter(): Promise<ImageSegmenter> {
  if (!segmenterPromise) {
    segmenterPromise = (async () => {
      const vision = await FilesetResolver.forVisionTasks(WASM_CDN);
      return ImageSegmenter.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: SEGMENTER_MODEL_URL,
        },
        runningMode: "IMAGE",
        outputConfidenceMasks: true,
        outputCategoryMask: false,
      });
    })();
  }
  return segmenterPromise;
}

async function getObjectSegmenter(): Promise<ImageSegmenter> {
  if (!objectSegmenterPromise) {
    objectSegmenterPromise = (async () => {
      const vision = await FilesetResolver.forVisionTasks(WASM_CDN);
      return ImageSegmenter.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: OBJECT_SEGMENTER_MODEL_URL,
        },
        runningMode: "IMAGE",
        outputConfidenceMasks: false,
        outputCategoryMask: true,
      });
    })();
  }
  return objectSegmenterPromise;
}

async function loadVideoElement(videoUrl: string): Promise<HTMLVideoElement> {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    video.crossOrigin = "anonymous";
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.src = videoUrl;

    const cleanup = () => {
      video.onloadedmetadata = null;
      video.onerror = null;
    };

    video.onloadedmetadata = () => {
      cleanup();
      resolve(video);
    };
    video.onerror = () => {
      cleanup();
      reject(
        new Error(
          "Could not load video frame for MediaPipe. Ensure R2 CORS allows GET from this origin."
        )
      );
    };
  });
}

async function seekVideo(video: HTMLVideoElement, timeSec: number): Promise<void> {
  return new Promise((resolve) => {
    const target = Math.max(0, Math.min(video.duration - 0.05, timeSec));
    if (Math.abs(video.currentTime - target) < 0.02) {
      resolve();
      return;
    }
    const onSeeked = () => {
      video.removeEventListener("seeked", onSeeked);
      resolve();
    };
    video.addEventListener("seeked", onSeeked, { once: true });
    video.currentTime = target;
  });
}

/**
 * Runs real MediaPipe BlazeFace detection across the clip, applies EMA + deadzone smoothing,
 * and returns canonical frame-based `CropKeyframe[]` saved into EditDoc.
 */
export async function runSmoothedFaceTracking(params: {
  videoUrl: string;
  fps: number;
  smoothing: number;
  sampleIntervalSec?: number;
  onProgress?: (pct: number, detectedCount: number) => void;
}): Promise<{ keyframes: CropKeyframe[]; facesFound: number; samplesScanned: number }> {
  const { videoUrl, fps, smoothing, sampleIntervalSec = 0.6, onProgress } = params;

  const [detector, video] = await Promise.all([
    getFaceDetector(),
    loadVideoElement(videoUrl),
  ]);

  const width = video.videoWidth || 1080;
  const height = video.videoHeight || 1920;
  const duration = Math.max(0.5, video.duration || 1);

  const canvas = document.createElement("canvas");
  canvas.width = Math.min(640, width);
  canvas.height = Math.round((canvas.width / width) * height);
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not initialize canvas for face tracking.");
  }

  const rawKeyframes: CropKeyframe[] = [];
  let facesFound = 0;
  let lastCenterX = 0.5;
  let lastCenterY = 0.42;

  const totalSamples = Math.max(1, Math.ceil(duration / sampleIntervalSec));

  for (let i = 0; i < totalSamples; i++) {
    const t = Math.min(duration - 0.05, i * sampleIntervalSec);
    await seekVideo(video, t);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const result = detector.detect(canvas);
    const detections = result.detections;

    if (detections.length > 0) {
      // Pick the largest detected face (primary speaker)
      const primary = detections.reduce((best, curr) => {
        const bestArea = (best.boundingBox?.width ?? 0) * (best.boundingBox?.height ?? 0);
        const currArea = (curr.boundingBox?.width ?? 0) * (curr.boundingBox?.height ?? 0);
        return currArea > bestArea ? curr : best;
      });

      const box = primary.boundingBox;
      if (box) {
        lastCenterX = (box.originX + box.width / 2) / canvas.width;
        // Aim slightly above chin for natural headroom
        lastCenterY = (box.originY + box.height * 0.45) / canvas.height;
        facesFound += 1;
      }
    }

    rawKeyframes.push({
      frame: Math.round(t * fps),
      centerX: Number(Math.min(1, Math.max(0, lastCenterX)).toFixed(4)),
      centerY: Number(Math.min(1, Math.max(0, lastCenterY)).toFixed(4)),
      zoom: 1,
    });

    onProgress?.(Math.round(((i + 1) / totalSamples) * 100), facesFound);
  }

  const smoothed = smoothCropKeyframes(rawKeyframes, smoothing);
  return {
    keyframes: smoothed,
    facesFound,
    samplesScanned: totalSamples,
  };
}

/**
 * Multi-face Active Speaker Framing for 2-person podcasts & interviews.
 * Detects ALL faces across sampled frames, computes lower-face (mouth/chin) motion energy
 * between consecutive frames to identify who is speaking, and cuts/zooms smoothly onto the
 * active speaker with hold hysteresis to prevent jittery ping-pong cutting.
 */
export async function runMultiSpeakerFraming(params: {
  videoUrl: string;
  fps?: number;
  sampleIntervalSec?: number;
  onProgress?: (pct: number, speakerSwitches: number) => void;
}): Promise<{ keyframes: CropKeyframe[]; speakerSwitches: number; multiFaceFrames: number }> {
  const fps = params.fps ?? 30;
  const sampleIntervalSec = params.sampleIntervalSec ?? 0.35;

  const [detector, video] = await Promise.all([
    getFaceDetector(),
    loadVideoElement(params.videoUrl),
  ]);

  const width = video.videoWidth || 1080;
  const height = video.videoHeight || 1920;
  const duration = Math.max(0.5, video.duration || 1);

  const canvas = document.createElement("canvas");
  canvas.width = Math.min(480, width);
  canvas.height = Math.round((canvas.width / width) * height);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    throw new Error("Could not initialize canvas for multi-speaker framing.");
  }

  let prevData: Uint8ClampedArray | null = null;
  const totalSamples = Math.max(1, Math.ceil(duration / sampleIntervalSec));
  const keyframes: CropKeyframe[] = [];

  let currentX = 0.5;
  let currentY = 0.42;
  let currentZoom = 1.08;
  let activeSide: "left" | "right" | "center" = "center";
  let lastSwitchIdx = -4;
  let speakerSwitches = 0;
  let multiFaceFrames = 0;

  const regionEnergy = (
    curr: Uint8ClampedArray,
    prev: Uint8ClampedArray,
    x: number,
    y: number,
    w: number,
    h: number
  ) => {
    const startX = Math.max(0, Math.floor(x));
    const endX = Math.min(canvas.width - 1, Math.floor(x + w));
    const startY = Math.max(0, Math.floor(y + h * 0.5)); // lower-face mouth zone
    const endY = Math.min(canvas.height - 1, Math.floor(y + h));
    let diff = 0;
    let count = 0;
    for (let py = startY; py <= endY; py += 2) {
      for (let px = startX; px <= endX; px += 2) {
        const idx = (py * canvas.width + px) * 4;
        diff +=
          Math.abs((curr[idx] ?? 0) - (prev[idx] ?? 0)) +
          Math.abs((curr[idx + 1] ?? 0) - (prev[idx + 1] ?? 0)) +
          Math.abs((curr[idx + 2] ?? 0) - (prev[idx + 2] ?? 0));
        count += 1;
      }
    }
    return count > 0 ? diff / count : 0;
  };

  for (let i = 0; i < totalSamples; i++) {
    const t = Math.min(duration - 0.05, i * sampleIntervalSec);
    await seekVideo(video, t);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height).data;

    const detections = detector.detect(canvas).detections.filter((d) => Boolean(d.boundingBox));

    if (detections.length >= 2) {
      multiFaceFrames += 1;
      // Sort left-to-right to represent Host (left) vs Guest (right)
      const sorted = [...detections].sort(
        (a, b) => (a.boundingBox?.originX ?? 0) - (b.boundingBox?.originX ?? 0)
      );
      const leftFace = sorted[0]!;
      const rightFace = sorted[sorted.length - 1]!;
      const lb = leftFace.boundingBox!;
      const rb = rightFace.boundingBox!;

      let pick = leftFace;
      let nextSide: "left" | "right" = activeSide === "right" ? "right" : "left";

      if (prevData) {
        const leftEnergy = regionEnergy(imgData, prevData, lb.originX, lb.originY, lb.width, lb.height);
        const rightEnergy = regionEnergy(imgData, prevData, rb.originX, rb.originY, rb.width, rb.height);
        const energyDiff = Math.abs(leftEnergy - rightEnergy);

        // Require clear motion advantage + 1.4s hold hysteresis before switching speaker
        if (energyDiff > 2.2 && i - lastSwitchIdx >= 4) {
          nextSide = leftEnergy >= rightEnergy ? "left" : "right";
          if (nextSide !== activeSide && activeSide !== "center") {
            speakerSwitches += 1;
            lastSwitchIdx = i;
          }
          activeSide = nextSide;
        }
      }

      pick = activeSide === "right" ? rightFace : leftFace;
      const pb = pick.boundingBox!;
      currentX = (pb.originX + pb.width / 2) / canvas.width;
      currentY = (pb.originY + pb.height * 0.44) / canvas.height;
      currentZoom = 1.18;
    } else if (detections.length === 1) {
      const box = detections[0]!.boundingBox!;
      currentX = (box.originX + box.width / 2) / canvas.width;
      currentY = (box.originY + box.height * 0.45) / canvas.height;
      currentZoom = 1.04;
      activeSide = "center";
    }

    prevData = new Uint8ClampedArray(imgData);

    keyframes.push({
      frame: Math.round(t * fps),
      centerX: Number(Math.min(1, Math.max(0, currentX)).toFixed(4)),
      centerY: Number(Math.min(1, Math.max(0, currentY)).toFixed(4)),
      zoom: Number(currentZoom.toFixed(2)),
    });

    params.onProgress?.(Math.round(((i + 1) / totalSamples) * 100), speakerSwitches);
  }

  return {
    keyframes,
    speakerSwitches,
    multiFaceFrames,
  };
}

/**
 * Runs real MediaPipe Selfie Segmentation on a frame of the real clip and returns
 * a transparent foreground person cutout PNG data URL suitable for text-behind-speaker layering.
 */
export async function generatePersonCutoutPng(params: {
  videoUrl: string;
  timeSec: number;
}): Promise<string> {
  const [segmenter, video] = await Promise.all([
    getImageSegmenter(),
    loadVideoElement(params.videoUrl),
  ]);

  await seekVideo(video, params.timeSec);

  const vw = video.videoWidth || 1080;
  const vh = video.videoHeight || 1920;

  // Keep cutout crisp and upload compact
  const targetWidth = Math.min(720, vw);
  const targetHeight = Math.round((targetWidth / vw) * vh);

  const canvas = document.createElement("canvas");
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context unavailable for person segmentation.");

  ctx.drawImage(video, 0, 0, targetWidth, targetHeight);
  const segmentation = segmenter.segment(canvas);

  const confidenceMask = segmentation.confidenceMasks?.[0];
  if (!confidenceMask) {
    throw new Error("MediaPipe did not return a person confidence mask.");
  }

  const maskData = confidenceMask.getAsFloat32Array();
  const framePixels = ctx.getImageData(0, 0, targetWidth, targetHeight);
  const data = framePixels.data;

  // Soft-alpha matte for clean hair/shoulder edges behind large typography
  for (let i = 0; i < maskData.length; i++) {
    const confidence = maskData[i] ?? 0;
    const alpha =
      confidence <= 0.32
        ? 0
        : confidence >= 0.68
          ? 255
          : Math.round(((confidence - 0.32) / 0.36) * 255);
    data[i * 4 + 3] = alpha;
  }

  ctx.putImageData(framePixels, 0, 0);
  confidenceMask.close();

  return canvas.toDataURL("image/png");
}

export interface VideoMaskResult {
  blob: Blob;
  mimeType: "video/webm" | "video/mp4";
  maskFps: number;
  frameCount: number;
  foregroundCoverage: number;
}

/**
 * Generates a compact frame-synced grayscale alpha matte video in the browser:
 * - `"ai-object"`: MediaPipe DeepLabV3 (products, bottles, hands, pets, people, objects)
 * - `"ai-person"`: MediaPipe Selfie Segmenter (sharp portrait/creator/hair cutouts)
 * White pixels (255) keep the subject; black pixels (0) remove the background.
 * Uses `captureStream(0)` + `requestFrame()` so FFmpeg syncs every frame via `setpts`.
 */
export async function generateVideoSegmentationMask(params: {
  videoUrl: string;
  mode: "ai-object" | "ai-person";
  onProgress?: (pct: number, label: string) => void;
}): Promise<VideoMaskResult> {
  const { videoUrl, mode, onProgress } = params;

  onProgress?.(4, mode === "ai-object" ? "Loading AI Object model…" : "Loading AI Person model…");

  const [segmenter, video] = await Promise.all([
    mode === "ai-object" ? getObjectSegmenter() : getImageSegmenter(),
    loadVideoElement(videoUrl),
  ]);

  const vw = video.videoWidth || 720;
  const vh = video.videoHeight || 1280;
  const duration = Math.max(0.5, video.duration || 1);

  // Even dimensions at compact matte resolution (FFmpeg smoothly upscales + feathers)
  const rawW = Math.min(360, vw);
  const maskW = Math.max(2, Math.floor(rawW / 2) * 2);
  const maskH = Math.max(2, Math.floor(((maskW / vw) * vh) / 2) * 2);

  // Target ~10fps matte capped at 160 frames so even 60s clips finish cleanly
  const targetFps = Math.max(4, Math.min(12, Math.floor(160 / duration)));
  const maskFps = duration <= 16 ? 10 : targetFps;
  const frameCount = Math.max(2, Math.ceil(duration * maskFps));

  const srcCanvas = document.createElement("canvas");
  srcCanvas.width = maskW;
  srcCanvas.height = maskH;
  const srcCtx = srcCanvas.getContext("2d", { willReadFrequently: true });

  const maskCanvas = document.createElement("canvas");
  maskCanvas.width = maskW;
  maskCanvas.height = maskH;
  const maskCtx = maskCanvas.getContext("2d");

  if (!srcCtx || !maskCtx) {
    throw new Error("Canvas context unavailable for video background removal.");
  }

  const stream = maskCanvas.captureStream(0);
  const videoTrack = stream.getVideoTracks()[0] as CanvasCaptureMediaStreamTrack | undefined;
  if (!videoTrack || typeof videoTrack.requestFrame !== "function") {
    throw new Error(
      "Your browser does not support manual canvas frame capture. Use Google Chrome or Chroma Key mode."
    );
  }

  const preferredMimeTypes = [
    "video/webm;codecs=vp9",
    "video/webm;codecs=vp8",
    "video/webm",
  ];
  const selectedMime =
    preferredMimeTypes.find((m) =>
      typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(m)
    ) ?? "video/webm";

  const chunks: BlobPart[] = [];
  const recorder = new MediaRecorder(stream, {
    mimeType: selectedMime,
    videoBitsPerSecond: 1_200_000,
  });

  const stoppedPromise = new Promise<Blob>((resolve, reject) => {
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };
    recorder.onerror = () => reject(new Error("Failed to encode segmentation mask video."));
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: "video/webm" });
      if (blob.size <= 0) {
        reject(new Error("Generated segmentation mask video was empty."));
      } else {
        resolve(blob);
      }
    };
  });

  const maskImage = maskCtx.createImageData(maskW, maskH);
  const maskPixels = maskImage.data;
  let totalForegroundRatio = 0;

  recorder.start();

  try {
    for (let i = 0; i < frameCount; i++) {
      const t = Math.min(duration - 0.04, i / maskFps);
      await seekVideo(video, t);
      srcCtx.drawImage(video, 0, 0, maskW, maskH);

      const seg = segmenter.segment(srcCanvas);
      let fgCount = 0;
      const totalPx = maskW * maskH;

      if (mode === "ai-object") {
        const categoryMask = seg.categoryMask;
        if (!categoryMask) {
          throw new Error("DeepLabV3 did not return a category mask.");
        }
        const cats = categoryMask.getAsUint8Array();
        for (let p = 0; p < totalPx; p++) {
          const isFg = (cats[p] ?? 0) > 0;
          const v = isFg ? 255 : 0;
          if (isFg) fgCount += 1;
          const o = p * 4;
          maskPixels[o] = v;
          maskPixels[o + 1] = v;
          maskPixels[o + 2] = v;
          maskPixels[o + 3] = 255;
        }
        categoryMask.close();
      } else {
        const confMask = seg.confidenceMasks?.[0];
        if (!confMask) {
          throw new Error("Selfie Segmenter did not return a confidence mask.");
        }
        const confs = confMask.getAsFloat32Array();
        for (let p = 0; p < totalPx; p++) {
          const c = confs[p] ?? 0;
          const v =
            c <= 0.3
              ? 0
              : c >= 0.7
                ? 255
                : Math.round(((c - 0.3) / 0.4) * 255);
          if (v > 127) fgCount += 1;
          const o = p * 4;
          maskPixels[o] = v;
          maskPixels[o + 1] = v;
          maskPixels[o + 2] = v;
          maskPixels[o + 3] = 255;
        }
        confMask.close();
      }

      totalForegroundRatio += fgCount / Math.max(1, totalPx);
      maskCtx.putImageData(maskImage, 0, 0);
      videoTrack.requestFrame();
      // Give MediaRecorder one micro-tick to capture the frame cleanly
      await new Promise((r) => setTimeout(r, 4));

      onProgress?.(
        Math.round(8 + ((i + 1) / frameCount) * 62),
        `Removing background… frame ${i + 1}/${frameCount}`
      );
    }
  } finally {
    if (recorder.state !== "inactive") {
      recorder.stop();
    }
    videoTrack.stop();
  }

  const blob = await stoppedPromise;
  const avgCoverage = totalForegroundRatio / Math.max(1, frameCount);

  return {
    blob,
    mimeType: "video/webm",
    maskFps,
    frameCount,
    foregroundCoverage: Number(avgCoverage.toFixed(3)),
  };
}
