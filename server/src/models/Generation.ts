import mongoose, { Schema, type InferSchemaType, type HydratedDocument } from "mongoose";

export const GENERATION_TYPES = ["video", "image"] as const;
export const GENERATION_STATUSES = [
  "queued",
  "processing",
  "completed",
  "failed",
  "blocked",
] as const;

const generationSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: GENERATION_TYPES,
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: GENERATION_STATUSES,
      default: "queued",
      index: true,
    },
    prompt: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1200,
    },
    aspectRatio: {
      type: String,
      enum: ["16:9", "9:16", "1:1", "4:5"],
      required: true,
    },
    /** Video only: 4, 6, or 8 seconds */
    durationSec: {
      type: Number,
      enum: [4, 6, 8],
    },
    providerModel: {
      type: String,
      required: true,
      trim: true,
    },
    resolution: {
      type: String,
      required: true,
      trim: true,
    },
    dayKey: {
      type: String,
      required: true,
      index: true,
    },
    estimatedCostUsd: {
      type: Number,
      required: true,
      min: 0,
    },
    actualCostUsd: {
      type: Number,
      default: 0,
      min: 0,
    },
    creditsCharged: {
      type: Number,
      default: 0,
      min: 0,
    },
    /** True while this job's estimated cost is reserved in SpendLedger */
    costReserved: {
      type: Boolean,
      default: false,
    },
    referenceImageKey: {
      type: String,
      trim: true,
    },
    referenceImageMimeType: {
      type: String,
      trim: true,
    },
    outputKey: {
      type: String,
      trim: true,
    },
    thumbnailKey: {
      type: String,
      trim: true,
    },
    mimeType: {
      type: String,
      trim: true,
    },
    fileSizeBytes: {
      type: Number,
      min: 0,
    },
    progress: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
    message: {
      type: String,
      trim: true,
      default: "Queued for generation",
    },
    errorMessage: {
      type: String,
      trim: true,
    },
    safetyFlagged: {
      type: Boolean,
      default: false,
    },
    safetyReason: {
      type: String,
      trim: true,
    },
    providerOperationName: {
      type: String,
      trim: true,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: true,
    },
    deletedAt: {
      type: Date,
      index: true,
    },
    startedAt: {
      type: Date,
    },
    completedAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// Strictly enforce at most ONE queued/processing generation job per user at DB level
generationSchema.index(
  { userId: 1 },
  {
    name: "one_active_generation_per_user",
    unique: true,
    partialFilterExpression: { status: { $in: ["queued", "processing"] } },
  }
);

generationSchema.index({ userId: 1, deletedAt: 1, createdAt: -1 });
generationSchema.index({ expiresAt: 1, deletedAt: 1 });

export type GenerationRecord = InferSchemaType<typeof generationSchema>;
export type GenerationDocument = HydratedDocument<GenerationRecord>;

export const Generation: mongoose.Model<GenerationRecord> =
  (mongoose.models.Generation as mongoose.Model<GenerationRecord> | undefined) ??
  mongoose.model<GenerationRecord>("Generation", generationSchema);
