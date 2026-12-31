import mongoose, { Schema, type HydratedDocument, type InferSchemaType } from "mongoose";
import { SOCIAL_PLATFORMS } from "./SocialPost.js";

const socialConnectionSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    platform: {
      type: String,
      enum: SOCIAL_PLATFORMS,
      required: true,
    },
    /** External IG user ID or YouTube channel ID */
    accountId: {
      type: String,
      required: true,
      trim: true,
    },
    /** Human-readable handle or channel name shown in Settings */
    accountLabel: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    /** AES-256-GCM encrypted OAuth access token */
    accessTokenEnc: {
      type: String,
      required: true,
    },
    /** Optional AES-256-GCM encrypted OAuth refresh token */
    refreshTokenEnc: {
      type: String,
    },
    expiresAt: {
      type: Date,
    },
    connectedAt: {
      type: Date,
      default: () => new Date(),
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

socialConnectionSchema.index({ userId: 1, platform: 1 }, { unique: true });

export type SocialConnectionRecord = InferSchemaType<typeof socialConnectionSchema>;
export type SocialConnectionDocument = HydratedDocument<SocialConnectionRecord>;

export const SocialConnection: mongoose.Model<SocialConnectionRecord> =
  (mongoose.models.SocialConnection as mongoose.Model<SocialConnectionRecord> | undefined) ??
  mongoose.model<SocialConnectionRecord>("SocialConnection", socialConnectionSchema);
