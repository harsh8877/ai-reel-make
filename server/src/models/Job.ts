import mongoose, { Schema, type InferSchemaType, type HydratedDocument } from "mongoose";

export const JOB_STATUSES = [
  "pending",
  "queued",
  "processing",
  "completed",
  "failed",
] as const;

export const JOB_STEPS = [
  "uploading",
  "transcribing",
  "finding_moments",
  "creating_reels",
  "bundling",
  "rendering",
  "export_upload",
  "done",
] as const;

const jobSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    projectId: {
      type: Schema.Types.ObjectId,
      ref: "Project",
      required: true,
      index: true,
    },
    clipId: {
      type: Schema.Types.ObjectId,
      ref: "Clip",
      index: true,
    },
    type: {
      type: String,
      enum: ["ingest_and_generate", "export_clip"],
      default: "ingest_and_generate",
    },
    status: {
      type: String,
      enum: JOB_STATUSES,
      default: "pending",
      index: true,
    },
    step: {
      type: String,
      enum: JOB_STEPS,
      default: "uploading",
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
      default: "Awaiting upload confirmation",
    },
    errorMessage: {
      type: String,
      trim: true,
    },
    outputKey: {
      type: String,
      trim: true,
    },
    expiresAt: {
      type: Date,
      index: true,
    },
    deletedAt: {
      type: Date,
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

jobSchema.index({ userId: 1, projectId: 1, createdAt: -1 });
jobSchema.index({ type: 1, expiresAt: 1, deletedAt: 1 });

export type JobRecord = InferSchemaType<typeof jobSchema>;
export type JobDocument = HydratedDocument<JobRecord>;

export const Job: mongoose.Model<JobRecord> =
  (mongoose.models.Job as mongoose.Model<JobRecord> | undefined) ??
  mongoose.model<JobRecord>("Job", jobSchema);
