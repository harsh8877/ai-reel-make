import fs from "node:fs";
import { pipeline } from "node:stream/promises";
import type { Readable } from "node:stream";
import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { env } from "./env.js";

export const r2Client = new S3Client({
  region: env.R2_REGION || "auto",
  endpoint: env.R2_ENDPOINT || `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  // Supabase Storage S3 & MinIO require path-style addressing
  forcePathStyle: Boolean(env.R2_ENDPOINT),
  credentials: {
    accessKeyId: env.R2_ACCESS_KEY_ID,
    secretAccessKey: env.R2_SECRET_ACCESS_KEY,
  },
});

export interface PresignedUploadInput {
  key: string;
  contentType: string;
  contentLength: number;
}

/**
 * Generates a short-lived presigned PUT URL locked to content type and byte size.
 */
export async function createPresignedUploadUrl(
  input: PresignedUploadInput
): Promise<{ uploadUrl: string; expiresInSec: number }> {
  const command = new PutObjectCommand({
    Bucket: env.R2_BUCKET_NAME,
    Key: input.key,
    ContentType: input.contentType,
    ContentLength: input.contentLength,
  });

  const uploadUrl = await getSignedUrl(r2Client, command, {
    expiresIn: env.R2_PRESIGN_EXPIRES_SEC,
  });

  return {
    uploadUrl,
    expiresInSec: env.R2_PRESIGN_EXPIRES_SEC,
  };
}

/**
 * Generates a short-lived presigned GET URL (used by ffprobe and playback).
 */
export async function createPresignedReadUrl(
  key: string,
  expiresInSec = 600
): Promise<string> {
  const command = new GetObjectCommand({
    Bucket: env.R2_BUCKET_NAME,
    Key: key,
  });

  return getSignedUrl(r2Client, command, { expiresIn: expiresInSec });
}

export async function headR2Object(key: string): Promise<{
  contentType: string | undefined;
  contentLength: number | undefined;
  etag: string | undefined;
}> {
  const response = await r2Client.send(
    new HeadObjectCommand({
      Bucket: env.R2_BUCKET_NAME,
      Key: key,
    })
  );

  return {
    contentType: response.ContentType,
    contentLength: response.ContentLength,
    etag: response.ETag,
  };
}

export async function deleteR2Object(key: string): Promise<void> {
  await r2Client.send(
    new DeleteObjectCommand({
      Bucket: env.R2_BUCKET_NAME,
      Key: key,
    })
  );
}

/**
 * Copies an R2 object server-side inside the same bucket (e.g. promoting a 7-day
 * generated image into the permanent editor Asset library).
 */
export async function copyR2Object(sourceKey: string, destinationKey: string): Promise<void> {
  await r2Client.send(
    new CopyObjectCommand({
      Bucket: env.R2_BUCKET_NAME,
      CopySource: `${env.R2_BUCKET_NAME}/${sourceKey.split("/").map(encodeURIComponent).join("/")}`,
      Key: destinationKey,
    })
  );
}

/**
 * Streams an R2 object directly to a local temp file path.
 */
export async function downloadR2ObjectToFile(key: string, destPath: string): Promise<void> {
  const response = await r2Client.send(
    new GetObjectCommand({
      Bucket: env.R2_BUCKET_NAME,
      Key: key,
    })
  );

  if (!response.Body) {
    throw new Error(`R2 object "${key}" returned an empty body`);
  }

  await pipeline(response.Body as Readable, fs.createWriteStream(destPath));
}

/**
 * Uploads a local file (e.g. cut 9:16 MP4 or thumbnail JPG) to R2.
 */
export async function uploadFileToR2(
  localPath: string,
  key: string,
  contentType: string
): Promise<void> {
  const stat = await fs.promises.stat(localPath);
  const stream = fs.createReadStream(localPath);
  await r2Client.send(
    new PutObjectCommand({
      Bucket: env.R2_BUCKET_NAME,
      Key: key,
      Body: stream,
      ContentLength: stat.size,
      ContentType: contentType,
    })
  );
}
