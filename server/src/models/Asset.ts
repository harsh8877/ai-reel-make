import mongoose, { Schema, type InferSchemaType } from "mongoose";

export const ASSET_KINDS = ["music", "sfx", "image", "video"] as const;

const assetSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    kind: {
      type: String,
      enum: ASSET_KINDS,
      required: true,
      index: true,
    },
    name: {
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
      trim: true,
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
    r2Key: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    uploaded: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

assetSchema.index({ userId: 1, kind: 1, createdAt: -1 });

export type AssetRecord = InferSchemaType<typeof assetSchema>;

export const Asset: mongoose.Model<AssetRecord> =
  (mongoose.models.Asset as mongoose.Model<AssetRecord> | undefined) ??
  mongoose.model<AssetRecord>("Asset", assetSchema);
