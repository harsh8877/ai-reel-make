import mongoose, { Schema, type InferSchemaType, type HydratedDocument } from "mongoose";

export const PROJECT_STATUSES = [
  "awaiting_upload",
  "processing",
  "ready",
  "failed",
] as const;

const projectSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    fileName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 255,
    },
    mimeType: {
      type: String,
      required: true,
      enum: ["video/mp4", "video/quicktime", "video/webm"],
    },
    fileSizeBytes: {
      type: Number,
      required: true,
      min: 1,
    },
    durationSec: {
      type: Number,
      min: 0,
    },
    resolution: {
      type: String,
      trim: true,
    },
    r2Key: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    uploadConfirmedAt: {
      type: Date,
    },
    status: {
      type: String,
      enum: PROJECT_STATUSES,
      default: "awaiting_upload",
      index: true,
    },
    moderationStatus: {
      type: String,
      enum: ["pending", "approved", "flagged", "removed"],
      default: "pending",
      index: true,
    },
    moderationReason: {
      type: String,
      trim: true,
      maxlength: 400,
    },
    moderatedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
    },
    moderatedAt: {
      type: Date,
    },
    errorMessage: {
      type: String,
      trim: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

projectSchema.index({ userId: 1, createdAt: -1 });

export type ProjectRecord = InferSchemaType<typeof projectSchema>;
export type ProjectDocument = HydratedDocument<ProjectRecord>;

export const Project: mongoose.Model<ProjectRecord> =
  (mongoose.models.Project as mongoose.Model<ProjectRecord> | undefined) ??
  mongoose.model<ProjectRecord>("Project", projectSchema);
