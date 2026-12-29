import mongoose, { Schema, type InferSchemaType } from "mongoose";

export const REPORT_CATEGORIES = [
  "copyright",
  "harassment",
  "explicit_content",
  "violence",
  "fraud_spam",
  "security",
  "support",
  "other",
] as const;

export const REPORT_STATUSES = ["open", "reviewing", "resolved", "dismissed"] as const;

const abuseReportSchema = new Schema(
  {
    reporterUserId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      index: true,
    },
    reporterEmail: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 180,
    },
    category: {
      type: String,
      enum: REPORT_CATEGORIES,
      required: true,
      index: true,
    },
    targetType: {
      type: String,
      enum: ["project", "clip", "user", "generation", "general"],
      default: "general",
    },
    targetId: {
      type: String,
      trim: true,
      maxlength: 120,
    },
    subject: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    details: {
      type: String,
      required: true,
      trim: true,
      maxlength: 3000,
    },
    status: {
      type: String,
      enum: REPORT_STATUSES,
      default: "open",
      index: true,
    },
    resolutionNote: {
      type: String,
      trim: true,
      maxlength: 800,
    },
    resolvedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
    },
    resolvedAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

abuseReportSchema.index({ status: 1, createdAt: -1 });

export type AbuseReportRecord = InferSchemaType<typeof abuseReportSchema>;

export const AbuseReport: mongoose.Model<AbuseReportRecord> =
  (mongoose.models.AbuseReport as mongoose.Model<AbuseReportRecord> | undefined) ??
  mongoose.model<AbuseReportRecord>("AbuseReport", abuseReportSchema);
