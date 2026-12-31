import { Queue } from "bullmq";
import { Redis } from "ioredis";
import { env } from "../config/env.js";

export const REEL_QUEUE_NAME = "reel-processing";
export const EXPORT_QUEUE_NAME = "reel-export";
export const GENERATION_QUEUE_NAME = "media-generation";

export interface ReelProcessingJobData {
  jobDocId: string;
  projectId: string;
  userId: string;
}

export type ExportAspectRatio = "9:16" | "1:1" | "4:5" | "16:9";
export type ExportQuality = "1080p" | "4k";
export type ExportFps = 30 | 60;

export interface ExportClipJobData {
  jobDocId: string;
  projectId: string;
  clipId: string;
  userId: string;
  aspectRatio?: ExportAspectRatio;
  quality?: ExportQuality;
  fps?: ExportFps;
  showWatermark?: boolean;
  priority?: number;
}

export interface MediaGenerationJobData {
  generationId: string;
  userId: string;
}

/**
 * BullMQ requires `maxRetriesPerRequest: null` on the Redis client connection.
 */
export function createRedisConnection(): Redis {
  return new Redis(env.REDIS_URL, {
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
  });
}

let reelQueueInstance: Queue<ReelProcessingJobData> | null = null;
let exportQueueInstance: Queue<ExportClipJobData> | null = null;
let generationQueueInstance: Queue<MediaGenerationJobData> | null = null;

export function getReelQueue(): Queue<ReelProcessingJobData> {
  if (!reelQueueInstance) {
    reelQueueInstance = new Queue<ReelProcessingJobData>(REEL_QUEUE_NAME, {
      connection: createRedisConnection(),
      defaultJobOptions: {
        attempts: 3,
        backoff: {
          type: "exponential",
          delay: 3000,
        },
        removeOnComplete: { age: 24 * 3600, count: 500 },
        removeOnFail: { age: 7 * 24 * 3600, count: 1000 },
      },
    });
  }
  return reelQueueInstance;
}

export function getExportQueue(): Queue<ExportClipJobData> {
  if (!exportQueueInstance) {
    exportQueueInstance = new Queue<ExportClipJobData>(EXPORT_QUEUE_NAME, {
      connection: createRedisConnection(),
      defaultJobOptions: {
        attempts: 2,
        backoff: {
          type: "exponential",
          delay: 4000,
        },
        removeOnComplete: { age: 24 * 3600, count: 500 },
        removeOnFail: { age: 7 * 24 * 3600, count: 1000 },
      },
    });
  }
  return exportQueueInstance;
}

/**
 * Enqueues a confirmed video upload for background ingest & reel creation.
 */
export async function enqueueProcessingJob(data: ReelProcessingJobData): Promise<void> {
  await getReelQueue().add("process-video", data, {
    jobId: data.jobDocId,
  });
}

/**
 * Enqueues a clip export job rendered via `@remotion/renderer` and returns its 1-based queue position.
 */
export async function enqueueExportJob(
  data: ExportClipJobData
): Promise<{ queuePosition: number }> {
  const queue = getExportQueue();
  await queue.add("export-clip", data, {
    jobId: data.jobDocId,
    priority: data.priority ?? 10, // Lower number = higher BullMQ priority (Pro=1, Free=10)
  });
  const position = await getExportQueuePosition(data.jobDocId);
  return { queuePosition: position ?? 1 };
}

/**
 * Returns the 1-based position of an export job among waiting/delayed jobs, or null if active/done.
 */
export async function getExportQueuePosition(jobDocId: string): Promise<number | null> {
  try {
    const queue = getExportQueue();
    const waitingJobs = await queue.getJobs(["waiting", "delayed"], 0, 200, true);
    const index = waitingJobs.findIndex((j) => j?.id === jobDocId);
    return index >= 0 ? index + 1 : null;
  } catch {
    return null;
  }
}

export function getGenerationQueue(): Queue<MediaGenerationJobData> {
  if (!generationQueueInstance) {
    generationQueueInstance = new Queue<MediaGenerationJobData>(GENERATION_QUEUE_NAME, {
      connection: createRedisConnection(),
      defaultJobOptions: {
        attempts: 1, // Avoid double-charging paid generation APIs on automatic retries
        removeOnComplete: { age: 24 * 3600, count: 500 },
        removeOnFail: { age: 7 * 24 * 3600, count: 1000 },
      },
    });
  }
  return generationQueueInstance;
}

export async function enqueueGenerationJob(
  data: MediaGenerationJobData
): Promise<{ queuePosition: number }> {
  const queue = getGenerationQueue();
  await queue.add("generate-media", data, {
    jobId: data.generationId,
  });
  const position = await getGenerationQueuePosition(data.generationId);
  return { queuePosition: position ?? 1 };
}

export async function getGenerationQueuePosition(
  generationId: string
): Promise<number | null> {
  try {
    const queue = getGenerationQueue();
    const waitingJobs = await queue.getJobs(["waiting", "delayed"], 0, 200, true);
    const index = waitingJobs.findIndex((j) => j?.id === generationId);
    return index >= 0 ? index + 1 : null;
  } catch {
    return null;
  }
}

export async function closeQueue(): Promise<void> {
  await Promise.allSettled([
    reelQueueInstance?.close(),
    exportQueueInstance?.close(),
    generationQueueInstance?.close(),
  ]);
  reelQueueInstance = null;
  exportQueueInstance = null;
  generationQueueInstance = null;
}
