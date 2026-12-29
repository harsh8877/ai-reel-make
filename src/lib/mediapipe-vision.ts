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

let faceDetectorPromise: Promise<FaceDetector> | null = null;
let segmenterPromise: Promise<ImageSegmenter> | null = null;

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
