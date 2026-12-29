import mongoose, { Schema, type InferSchemaType } from "mongoose";

const backupEntrySchema = new Schema(
  {
    r2Key: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    triggeredBy: {
      type: String,
      enum: ["admin", "cli", "schedule"],
      default: "admin",
    },
    adminUserId: {
      type: Schema.Types.ObjectId,
      ref: "User",
    },
    sizeBytes: {
      type: Number,
      required: true,
      min: 0,
    },
    documentCounts: {
      type: Schema.Types.Mixed,
      required: true,
    },
    status: {
      type: String,
      enum: ["completed", "failed"],
      default: "completed",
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

backupEntrySchema.index({ createdAt: -1 });

export type BackupEntryRecord = InferSchemaType<typeof backupEntrySchema>;

export const BackupEntry: mongoose.Model<BackupEntryRecord> =
  (mongoose.models.BackupEntry as mongoose.Model<BackupEntryRecord> | undefined) ??
  mongoose.model<BackupEntryRecord>("BackupEntry", backupEntrySchema);
