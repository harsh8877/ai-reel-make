import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import mongoose from "mongoose";
import type { Job as BullJob } from "bullmq";
import { downloadR2ObjectToFile, uploadFileToR2 } from "../config/r2.js";
import { Project } from "../models/Project.js";
import { Job } from "../models/Job.js";
import { Clip } from "../models/Clip.js";
import type { EditDoc, WordCue } from "../types/edit-doc.js";
import { createAIProviders } from "./providers/index.js";
import { snapMomentsToSentences } from "./snap.js";
import {
  cutVerticalCenterCrop,
  extractAudioToMp3,
  extractFilmstripThumbnails,
  extractThumbnailJpg,
} from "./ffmpeg.js";
import type { ReelProcessingJobData } from "./queue.js";

const EDITOR_FPS = 30 as const;

type JobStep =
  | "uploading"
  | "transcribing"
  | "finding_moments"
  | "creating_reels"
  | "done";

async function reportProgress(
  bullJob: BullJob<ReelProcessingJobData>,
  jobDocId: string,
  step: JobStep,
  progress: number,
  message: string
): Promise<void> {
  await bullJob.updateProgress(progress);
  await Job.findByIdAndUpdate(jobDocId, {
    $set: {
      status: progress >= 100 ? "completed" : "processing",
      step,
      progress,
      message,
      ...(progress >= 100 ? { completedAt: new Date() } : {}),
    },
  });
}

function buildInitialEditDoc(params: {
  clipId: string;
  startSec: number;
  endSec: number;
  words: Array<{ word: string; start: number; end: number }>;
}): EditDoc {
  const durationFrames = Math.max(30, Math.round((params.endSec - params.startSec) * EDITOR_FPS));

  const relativeWords: WordCue[] = params.words
    .filter((w) => w.end >= params.startSec && w.start <= params.endSec)
    .map((w) => {
      const from = Math.max(0, Math.round((w.start - params.startSec) * EDITOR_FPS));
      const to = Math.min(
        durationFrames,
        Math.max(from + 2, Math.round((w.end - params.startSec) * EDITOR_FPS))
      );
      return { text: w.word, from, to };
    });

  return {
    clipId: params.clipId,
    fps: EDITOR_FPS,
    trim: { from: 0, to: durationFrames },
    segments: [{ id: `seg-${params.clipId}-0`, from: 0, to: durationFrames }],
    markers: [],
    words: relativeWords,
    subtitleStyle: {
      preset: "gradient",
      fontSize: 64,
      accentColor: "#FF7A45",
      textColor: "#F4F4F6",
      positionY: 70,
      uppercase: false,
    },
    effects: [
      {
        id: "fx-punch-intro",
        type: "punch-zoom",
        from: 10,
        to: Math.min(75, durationFrames),
        params: { scale: 1.16 },
      },
      {
        id: "fx-progress-full",
        type: "progress-bar",
        from: 0,
        to: durationFrames,
        params: { height: 14, color: "#FF7A45" },
      },
    ],
    colour: {
      strength: 100,
      brightness: 100,
      contrast: 100,
      saturation: 100,
      temperature: 0,
      exposure: 0,
      preset: "natural",
    },
  };
}

/**
 * Full 5-stage BullMQ video processing pipeline:
 * 1. Download source & extract audio with FFmpeg
 * 2. Transcribe with word-level timestamps (Whisper-compatible provider)
 * 3. Select 3–5 self-contained 30–60s moments via LLM, validate with Zod, snap to sentence boundaries
 * 4. Cut & center-crop each moment to 9:16 with FFmpeg and upload to R2
 * 5. Save Clip records with initial frame-based EditDoc JSON
 * Guarantees temp directory cleanup in `finally`.
 */
export async function processReelJob(
  bullJob: BullJob<ReelProcessingJobData>
): Promise<{ clipsCreated: number }> {
  const { jobDocId, projectId, userId } = bullJob.data;
  const providers = createAIProviders();

  const project = await Project.findOne({ _id: projectId, userId });
  if (!project) {
    throw new Error(`Project "${projectId}" not found for user "${userId}"`);
  }

  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), `reelcraft-${projectId}-`));
  const sourceVideoPath = path.join(tempDir, `source-${project.fileName}`);
  const extractedAudioPath = path.join(tempDir, "audio.mp3");

  try {
    // 1. Download source video from R2 & extract audio via FFmpeg
    await reportProgress(
      bullJob,
      jobDocId,
      "transcribing",
      10,
      "Downloading source video for audio extraction…"
    );
    await downloadR2ObjectToFile(project.r2Key, sourceVideoPath);

    await reportProgress(
      bullJob,
      jobDocId,
      "transcribing",
      22,
      "Extracting mono 16kHz audio with FFmpeg…"
    );
    await extractAudioToMp3(sourceVideoPath, extractedAudioPath);

    // 2. Transcribe with word-level timestamps
    await reportProgress(
      bullJob,
      jobDocId,
      "transcribing",
      36,
      `Transcribing with ${providers.transcription.name}…`
    );
    const transcript = await providers.transcription.transcribe(extractedAudioPath);
    const videoDurationSec = project.durationSec ?? transcript.durationSec;

    // 3. LLM moment selection (3–5 moments, 30–60s, Zod-validated) + sentence boundary snap
    await reportProgress(
      bullJob,
      jobDocId,
      "finding_moments",
      54,
      `Selecting standout 30–60s moments with ${providers.momentSelection.name}…`
    );
    const rawMoments = await providers.momentSelection.selectMoments(
      transcript,
      videoDurationSec
    );
    const snappedMoments = snapMomentsToSentences(
      rawMoments,
      transcript,
      videoDurationSec
    );

    if (snappedMoments.length === 0) {
      throw new Error("No valid reel moments remained after sentence boundary snapping");
    }

    // 4 & 5. Cut each moment to 9:16, upload, and save Clip + initial EditDoc JSON
    const clipDocs = [];
    for (let i = 0; i < snappedMoments.length; i++) {
      const moment = snappedMoments[i]!;
      const clipObjectId = new mongoose.Types.ObjectId();
      const clipId = clipObjectId.toString();

      const localClipPath = path.join(tempDir, `clip-${i + 1}.mp4`);
      const localThumbPath = path.join(tempDir, `thumb-${i + 1}.jpg`);
      const localStripDir = path.join(tempDir, `strip-${i + 1}`);
      const r2ClipKey = `clips/${userId}/${projectId}/${clipId}.mp4`;
      const r2ThumbKey = `clips/${userId}/${projectId}/${clipId}.jpg`;

      const stageProgress = Math.round(62 + ((i + 0.5) / snappedMoments.length) * 30);
      await reportProgress(
        bullJob,
        jobDocId,
        "creating_reels",
        stageProgress,
        `Cutting & framing reel ${i + 1} of ${snappedMoments.length} to 9:16…`
      );

      await cutVerticalCenterCrop(sourceVideoPath, localClipPath, moment.start, moment.end);
      await extractThumbnailJpg(localClipPath, localThumbPath).catch(() => undefined);

      // Extract real FFmpeg filmstrip frames for timeline preview
      const clipDurationSec = Math.max(1, moment.end - moment.start);
      const localStripPaths = await extractFilmstripThumbnails(
        localClipPath,
        localStripDir,
        clipDurationSec,
        10
      ).catch(() => [] as string[]);

      await uploadFileToR2(localClipPath, r2ClipKey, "video/mp4");
      const thumbUploaded = await uploadFileToR2(localThumbPath, r2ThumbKey, "image/jpeg")
        .then(() => true)
        .catch(() => false);

      const filmstripKeys: string[] = [];
      for (let f = 0; f < localStripPaths.length; f++) {
        const key = `clips/${userId}/${projectId}/${clipId}/strip/frame-${String(f + 1).padStart(2, "0")}.jpg`;
        const ok = await uploadFileToR2(localStripPaths[f]!, key, "image/jpeg")
          .then(() => true)
          .catch(() => false);
        if (ok) filmstripKeys.push(key);
      }

      const editDoc = buildInitialEditDoc({
        clipId,
        startSec: moment.start,
        endSec: moment.end,
        words: transcript.words,
      });

      clipDocs.push({
        _id: clipObjectId,
        userId: project.userId,
        projectId: project._id,
        title: moment.title,
        startSec: moment.start,
        endSec: moment.end,
        durationSec: Number(clipDurationSec.toFixed(2)),
        whyThisMoment: moment.reason,
        viralScore: Math.max(78, 96 - i * 4),
        videoKey: r2ClipKey,
        thumbnailKey: thumbUploaded ? r2ThumbKey : undefined,
        filmstripKeys,
        status: "ready" as const,
        editDoc,
      });
    }

    // Replace any partial clips on retry so retries remain idempotent
    await Clip.deleteMany({ projectId: project._id, userId: project.userId });
    await Clip.insertMany(clipDocs);

    project.status = "ready";
    project.errorMessage = undefined;
    await project.save();

    await reportProgress(
      bullJob,
      jobDocId,
      "done",
      100,
      `Created ${clipDocs.length} vertical 9:16 reels ready to edit.`
    );

    return { clipsCreated: clipDocs.length };
  } catch (err) {
    const isFinalAttempt = bullJob.attemptsMade + 1 >= (bullJob.opts.attempts ?? 1);
    const errorMessage = err instanceof Error ? err.message : "Unknown worker error";

    if (isFinalAttempt) {
      await Project.findByIdAndUpdate(projectId, {
        $set: { status: "failed", errorMessage },
      });
      await Job.findByIdAndUpdate(jobDocId, {
        $set: {
          status: "failed",
          errorMessage,
          message: "Processing failed after retries.",
          completedAt: new Date(),
        },
      });
    } else {
      await Job.findByIdAndUpdate(jobDocId, {
        $set: {
          status: "queued",
          errorMessage,
          message: `Attempt ${bullJob.attemptsMade + 1} failed — retrying shortly…`,
        },
      });
    }

    throw err;
  } finally {
    // Always remove temp video, audio, clip, and thumbnail files
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
  }
}
