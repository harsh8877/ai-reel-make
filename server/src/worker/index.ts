import { Worker } from "bullmq";
import { connectDatabase, disconnectDatabase } from "../config/db.js";
import { env } from "../config/env.js";
import {
  closeQueue,
  createRedisConnection,
  EXPORT_QUEUE_NAME,
  GENERATION_QUEUE_NAME,
  REEL_QUEUE_NAME,
  type ExportClipJobData,
  type MediaGenerationJobData,
  type ReelProcessingJobData,
} from "./queue.js";
import { processReelJob } from "./processor.js";
import { processExportJob } from "./export-processor.js";
import { processGenerationJob } from "./generation-processor.js";
import { cleanupExpiredExports, cleanupExpiredGenerations } from "./cleanup.js";
import { processDueSocialPosts } from "./social-publisher.js";

const CLEANUP_INTERVAL_MS = 60 * 60 * 1000; // Hourly 7-day expiry sweep
const SOCIAL_PUBLISH_INTERVAL_MS = 60 * 1000; // Every minute scheduled post publisher

async function startWorker(): Promise<void> {
  await connectDatabase();

  const ingestConnection = createRedisConnection();
  const exportConnection = createRedisConnection();
  const genConnection = createRedisConnection();

  const ingestWorker = new Worker<ReelProcessingJobData>(
    REEL_QUEUE_NAME,
    processReelJob,
    {
      connection: ingestConnection,
      concurrency: env.WORKER_CONCURRENCY,
    }
  );

  const exportWorker = new Worker<ExportClipJobData>(
    EXPORT_QUEUE_NAME,
    processExportJob,
    {
      connection: exportConnection,
      concurrency: env.EXPORT_CONCURRENCY,
    }
  );

  const generationWorker = new Worker<MediaGenerationJobData>(
    GENERATION_QUEUE_NAME,
    processGenerationJob,
    {
      connection: genConnection,
      concurrency: env.GEN_CONCURRENCY,
    }
  );

  ingestWorker.on("ready", () => {
    console.log(
      `[worker] Ingest queue "${REEL_QUEUE_NAME}" ready (concurrency=${env.WORKER_CONCURRENCY}, mode=${env.AI_PROVIDER_MODE})`
    );
  });

  exportWorker.on("ready", () => {
    console.log(
      `[worker] Export queue "${EXPORT_QUEUE_NAME}" ready (concurrency=${env.EXPORT_CONCURRENCY}, retention=${env.EXPORT_RETENTION_DAYS}d)`
    );
  });

  generationWorker.on("ready", () => {
    console.log(
      `[worker] Generation queue "${GENERATION_QUEUE_NAME}" ready (concurrency=${env.GEN_CONCURRENCY}, retention=${env.GEN_RETENTION_DAYS}d)`
    );
  });

  ingestWorker.on("completed", (job, result) => {
    console.log(`[worker] Ingest job ${job.id} completed (${result.clipsCreated} clips)`);
  });

  exportWorker.on("completed", (job, result) => {
    console.log(`[worker] Export job ${job.id} completed (${result.outputKey})`);
  });

  ingestWorker.on("failed", (job, err) => {
    console.error(`[worker] Ingest job ${job?.id ?? "unknown"} failed: ${err.message}`);
  });

  exportWorker.on("failed", (job, err) => {
    console.error(`[worker] Export job ${job?.id ?? "unknown"} failed: ${err.message}`);
  });

  generationWorker.on("completed", (job, result) => {
    console.log(`[worker] Generation job ${job.id} completed (${result.outputKey})`);
  });

  generationWorker.on("failed", (job, err) => {
    console.error(`[worker] Generation job ${job?.id ?? "unknown"} failed: ${err.message}`);
  });

  // Run 7-day expiration cleanup immediately at startup, then hourly
  void cleanupExpiredExports().catch((err) => {
    console.error("[cleanup] Initial export sweep failed:", err);
  });
  void cleanupExpiredGenerations().catch((err) => {
    console.error("[cleanup] Initial generation sweep failed:", err);
  });
  const cleanupTimer = setInterval(() => {
    void cleanupExpiredExports().catch((err) => {
      console.error("[cleanup] Scheduled export sweep failed:", err);
    });
    void cleanupExpiredGenerations().catch((err) => {
      console.error("[cleanup] Scheduled generation sweep failed:", err);
    });
  }, CLEANUP_INTERVAL_MS);

  // Run per-user OAuth scheduled social post auto-publisher every 60 seconds
  const socialTimer = setInterval(() => {
    void processDueSocialPosts()
      .then((stats) => {
        if (stats.processed > 0) {
          console.log(
            `[social-publisher] Processed ${stats.processed} posts (published=${stats.published}, failed=${stats.failed})`
          );
        }
      })
      .catch((err) => {
        console.error("[social-publisher] Sweep failed:", err);
      });
  }, SOCIAL_PUBLISH_INTERVAL_MS);

  const shutdown = async (signal: string) => {
    console.log(`[worker] Received ${signal}. Closing gracefully...`);
    clearInterval(cleanupTimer);
    clearInterval(socialTimer);
    await Promise.allSettled([
      ingestWorker.close(),
      exportWorker.close(),
      generationWorker.close(),
    ]);
    await closeQueue();
    await Promise.allSettled([
      ingestConnection.quit(),
      exportConnection.quit(),
      genConnection.quit(),
    ]);
    await disconnectDatabase();
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

startWorker().catch((err) => {
  console.error("[worker] Fatal startup error:", err);
  process.exit(1);
});
