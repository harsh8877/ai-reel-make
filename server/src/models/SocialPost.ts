import mongoose, { Schema, type HydratedDocument, type InferSchemaType } from "mongoose";

export const SOCIAL_PLATFORMS = ["instagram_reels", "youtube_shorts"] as const;
export const SOCIAL_POST_STATUSES = [
  "scheduled",
  "publishing",
  "published",
  "failed",
] as const;

const socialPostSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    clipId: {
      type: Schema.Types.ObjectId,
      ref: "Clip",
      required: true,
      index: true,
    },
    projectId: {
      type: Schema.Types.ObjectId,
      ref: "Project",
      required: true,
    },
    platform: {
      type: String,
      enum: SOCIAL_PLATFORMS,
      required: true,
    },
    title: {
      type: String,
      trim: true,
      default: "",
      maxlength: 160,
    },
    caption: {
      type: String,
      trim: true,
      default: "",
      maxlength: 2200,
    },
    hashtags: {
      type: [String],
      default: [],
    },
    scheduledAt: {
      type: Date,
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: SOCIAL_POST_STATUSES,
      default: "scheduled",
    },
    externalPostId: {
      type: String,
      trim: true,
    },
    externalNote: {
      type: String,
      trim: true,
      maxlength: 300,
    },
    publishedAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

socialPostSchema.index({ userId: 1, clipId: 1, createdAt: -1 });

export type SocialPostRecord = InferSchemaType<typeof socialPostSchema>;
export type SocialPostDocument = HydratedDocument<SocialPostRecord>;

export const SocialPost: mongoose.Model<SocialPostRecord> =
  (mongoose.models.SocialPost as mongoose.Model<SocialPostRecord> | undefined) ??
  mongoose.model<SocialPostRecord>("SocialPost", socialPostSchema);
