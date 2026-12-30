import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  CORS_ORIGINS: z.string().default("http://localhost:3000"),

  MONGODB_URI: z.string().min(1, "MONGODB_URI is required"),

  FIREBASE_PROJECT_ID: z.string().min(1, "FIREBASE_PROJECT_ID is required"),
  FIREBASE_CLIENT_EMAIL: z.string().email("FIREBASE_CLIENT_EMAIL must be a valid email"),
  FIREBASE_PRIVATE_KEY: z.string().min(1, "FIREBASE_PRIVATE_KEY is required"),

  R2_ACCOUNT_ID: z.string().min(1, "R2_ACCOUNT_ID is required"),
  R2_ACCESS_KEY_ID: z.string().min(1, "R2_ACCESS_KEY_ID is required"),
  R2_SECRET_ACCESS_KEY: z.string().min(1, "R2_SECRET_ACCESS_KEY is required"),
  R2_BUCKET_NAME: z.string().min(1, "R2_BUCKET_NAME is required"),
  /** Optional custom S3 endpoint (e.g. Supabase Storage S3 or MinIO). Defaults to Cloudflare R2. */
  R2_ENDPOINT: z.string().url().optional(),
  /** Optional S3 region (e.g. "ap-south-1" for Supabase). Defaults to "auto" for Cloudflare R2. */
  R2_REGION: z.string().default("auto"),
  R2_PRESIGN_EXPIRES_SEC: z.coerce.number().int().min(60).max(3600).default(900),

  MAX_UPLOAD_BYTES: z.coerce.number().int().positive().default(500 * 1024 * 1024),
  MAX_DURATION_SEC: z.coerce.number().positive().default(600),
  DAILY_UPLOAD_LIMIT: z.coerce.number().int().positive().default(10),

  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(15 * 60 * 1000),
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(120),
  UPLOAD_RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(20),

  // Optional explicit path to ffprobe/ffmpeg binaries
  FFPROBE_PATH: z.string().default("ffprobe"),
  FFMPEG_PATH: z.string().default("ffmpeg"),

  // Redis / BullMQ
  REDIS_URL: z.string().default("redis://127.0.0.1:6379"),
  WORKER_CONCURRENCY: z.coerce.number().int().min(1).max(16).default(2),
  EXPORT_CONCURRENCY: z.coerce.number().int().min(1).max(8).default(1),

  // Remotion Export & 7-Day R2 Retention
  REMOTION_ENTRY_PATH: z.string().optional(),
  EXPORT_RETENTION_DAYS: z.coerce.number().int().min(1).max(30).default(7),
  EXPORT_DOWNLOAD_EXPIRES_SEC: z.coerce.number().int().min(300).max(86400).default(3600),

  // AI Providers (behind interfaces)
  AI_PROVIDER_MODE: z.enum(["live", "mock"]).default("live"),
  WHISPER_BASE_URL: z.string().url().default("https://api.openai.com/v1"),
  WHISPER_API_KEY: z.string().optional(),
  WHISPER_MODEL: z.string().default("whisper-1"),
  LLM_BASE_URL: z.string().url().default("https://api.openai.com/v1"),
  LLM_API_KEY: z.string().optional(),
  LLM_MODEL: z.string().default("gpt-4o-mini"),

  // Official Google Gemini API for /generate (Veo 3.1 GA video + Gemini 3.1 Flash Image)
  // Verified 2026 pricing defaults:
  //   veo-3.1-fast-generate-001 (720p w/ audio): ~$0.10/sec
  //   veo-3.1-generate-001 (720p/1080p w/ audio): ~$0.40/sec
  //   gemini-3.1-flash-image (1K): ~$0.067/image
  //   gemini-3-pro-image (1K/2K): ~$0.134/image
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_API_BASE_URL: z.string().url().default("https://generativelanguage.googleapis.com/v1beta"),
  GEMINI_VIDEO_MODEL: z.string().default("veo-3.1-fast-generate-001"),
  GEMINI_IMAGE_MODEL: z.string().default("gemini-3.1-flash-image"),
  /** Video generation backend: "gemini" (paid Veo/Omni API) or "free-motion" (free FLUX.1 + FFmpeg Ken Burns MP4) */
  VIDEO_PROVIDER: z.enum(["gemini", "free-motion"]).default("gemini"),
  /** Image generation backend: "gemini" (paid), "cloudflare" (FLUX.1 free 10k neurons/day), or "pollinations" (keyless sana) */
  IMAGE_PROVIDER: z.enum(["gemini", "cloudflare", "pollinations"]).default("gemini"),
  CLOUDFLARE_ACCOUNT_ID: z.string().optional(),
  CLOUDFLARE_API_TOKEN: z.string().optional(),
  CLOUDFLARE_IMAGE_MODEL: z.string().default("@cf/black-forest-labs/flux-1-schnell"),
  GEN_VIDEO_COST_PER_SEC_USD: z.coerce.number().positive().default(0.1),
  GEN_IMAGE_COST_USD: z.coerce.number().positive().default(0.067),
  GEN_USER_DAILY_SPEND_LIMIT_USD: z.coerce.number().positive().default(2.0),
  GEN_USER_DAILY_COUNT_LIMIT: z.coerce.number().int().positive().default(10),
  GEN_USER_DAILY_IMAGE_LIMIT: z.coerce.number().int().positive().default(10),
  GEN_USER_DAILY_VIDEO_LIMIT: z.coerce.number().int().positive().default(10),
  GEN_SITE_DAILY_SPEND_LIMIT_USD: z.coerce.number().positive().default(25.0),
  GEN_RETENTION_DAYS: z.coerce.number().int().min(1).max(30).default(7),
  GEN_CONCURRENCY: z.coerce.number().int().min(1).max(8).default(2),

  // Plans, Credits & Storage Limits (enforced server-side)
  FREE_MONTHLY_CREDITS: z.coerce.number().int().positive().default(20),
  PRO_MONTHLY_CREDITS: z.coerce.number().int().positive().default(300),
  FREE_STORAGE_LIMIT_BYTES: z.coerce.number().int().positive().default(2 * 1024 * 1024 * 1024), // 2 GB
  PRO_STORAGE_LIMIT_BYTES: z.coerce.number().int().positive().default(50 * 1024 * 1024 * 1024), // 50 GB
  CREDIT_COST_UPLOAD_PROJECT: z.coerce.number().int().min(0).default(5),
  CREDIT_COST_EXPORT_CLIP: z.coerce.number().int().min(0).default(2),
  CREDIT_COST_GEN_IMAGE: z.coerce.number().int().min(0).default(2),
  CREDIT_COST_GEN_VIDEO: z.coerce.number().int().min(0).default(10),

  // Razorpay Checkout (Test Mode: rzp_test_...) & Verified Webhooks
  RAZORPAY_KEY_ID: z.string().optional(),
  RAZORPAY_KEY_SECRET: z.string().optional(),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional(),
  RAZORPAY_PRO_AMOUNT_PAISE: z.coerce.number().int().positive().default(49900), // INR 499.00
  RAZORPAY_PRO_CURRENCY: z.string().default("INR"),

  // Admin Bootstrap (comma-separated lowercase emails automatically granted admin role)
  ADMIN_EMAILS: z.string().default(""),
  BACKUP_PREFIX: z.string().default("backups"),
});

export type EnvConfig = z.infer<typeof envSchema>;

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("Invalid environment variables:", parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env: EnvConfig = parsed.data;

export const ALLOWED_ORIGINS: string[] = env.CORS_ORIGINS.split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

export const ALLOWED_VIDEO_MIME_TYPES = [
  "video/mp4",
  "video/quicktime",
  "video/webm",
] as const;

export const ALLOWED_VIDEO_EXTENSIONS = [".mp4", ".mov", ".webm"] as const;
