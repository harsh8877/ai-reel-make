import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { promisify } from "node:util";
import { env } from "../config/env.js";
import { uploadFileToR2 } from "../config/r2.js";
import { AbuseReport } from "../models/AbuseReport.js";
import { Asset } from "../models/Asset.js";
import { BackupEntry } from "../models/BackupRecord.js";
import { BillingOrder } from "../models/BillingOrder.js";
import { Clip } from "../models/Clip.js";
import { ErrorEvent } from "../models/ErrorEvent.js";
import { Generation } from "../models/Generation.js";
import { Job } from "../models/Job.js";
import { Project } from "../models/Project.js";
import { SpendLedger } from "../models/SpendLedger.js";
import { User } from "../models/User.js";
import { logJson, recordErrorEvent } from "./logger.js";

const gzip = promisify(zlib.gzip);

/**
 * Exports a real gzipped JSON snapshot of all MongoDB collections to Cloudflare R2
 * under `backups/YYYY-MM-DD/snapshot-*.json.gz` and records metadata in `BackupEntry`.
 */
export async function runDatabaseBackup(params: {
  triggeredBy: "admin" | "cli" | "schedule";
  adminUserId?: string;
}) {
  const stamp = new Date().toISOString();
  const day = stamp.slice(0, 10);
  const safeStamp = stamp.replace(/[:.]/g, "-");
  const r2Key = `${env.BACKUP_PREFIX.replace(/\/+$/, "")}/${day}/snapshot-${safeStamp}.json.gz`;

  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "reelcraft-backup-"));
  const localPath = path.join(tempDir, "snapshot.json.gz");

  try {
    const [
      users,
      projects,
      clips,
      jobs,
      assets,
      generations,
      billingOrders,
      spendLedgers,
      abuseReports,
      errorEvents,
    ] = await Promise.all([
      User.find().lean(),
      Project.find().lean(),
      Clip.find().lean(),
      Job.find().lean(),
      Asset.find().lean(),
      Generation.find().lean(),
      BillingOrder.find().lean(),
      SpendLedger.find().lean(),
      AbuseReport.find().lean(),
      ErrorEvent.find().sort({ createdAt: -1 }).limit(500).lean(),
    ]);

    const documentCounts = {
      users: users.length,
      projects: projects.length,
      clips: clips.length,
      jobs: jobs.length,
      assets: assets.length,
      generations: generations.length,
      billingOrders: billingOrders.length,
      spendLedgers: spendLedgers.length,
      abuseReports: abuseReports.length,
      errorEvents: errorEvents.length,
    };

    const payload = JSON.stringify({
      exportedAt: stamp,
      version: 1,
      documentCounts,
      collections: {
        users,
        projects,
        clips,
        jobs,
        assets,
        generations,
        billingOrders,
        spendLedgers,
        abuseReports,
        errorEvents,
      },
    });

    const compressed = await gzip(Buffer.from(payload, "utf8"));
    await fs.writeFile(localPath, compressed);
    await uploadFileToR2(localPath, r2Key, "application/gzip");

    const entry = await BackupEntry.create({
      r2Key,
      triggeredBy: params.triggeredBy,
      adminUserId: params.adminUserId,
      sizeBytes: compressed.length,
      documentCounts,
      status: "completed",
    });

    logJson("info", "backup_completed", { r2Key, sizeBytes: compressed.length, documentCounts });
    return entry;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Backup failed";
    await recordErrorEvent({
      source: "backup",
      level: "error",
      code: "BACKUP_FAILED",
      message,
      stack: err instanceof Error ? err.stack : undefined,
      userId: params.adminUserId,
    });
    await BackupEntry.create({
      r2Key,
      triggeredBy: params.triggeredBy,
      adminUserId: params.adminUserId,
      sizeBytes: 0,
      documentCounts: {},
      status: "failed",
      errorMessage: message,
    }).catch(() => undefined);
    throw err;
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
  }
}
