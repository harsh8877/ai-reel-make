import mongoose, { Schema, type HydratedDocument, type InferSchemaType } from "mongoose";

const reviewCommentSchema = new Schema(
  {
    id: { type: String, required: true, trim: true },
    authorName: { type: String, required: true, trim: true, maxlength: 60 },
    text: { type: String, required: true, trim: true, maxlength: 500 },
    frame: { type: Number, required: true, min: 0 },
    timeSec: { type: Number, required: true, min: 0 },
    resolved: { type: Boolean, default: false },
    createdAt: { type: Date, default: () => new Date() },
  },
  { _id: false }
);

const reviewLinkSchema = new Schema(
  {
    token: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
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
    allowComments: {
      type: Boolean,
      default: true,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    comments: {
      type: [reviewCommentSchema],
      default: [],
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

reviewLinkSchema.index({ userId: 1, clipId: 1 });

export type ReviewLinkRecord = InferSchemaType<typeof reviewLinkSchema>;
export type ReviewLinkDocument = HydratedDocument<ReviewLinkRecord>;

export const ReviewLink: mongoose.Model<ReviewLinkRecord> =
  (mongoose.models.ReviewLink as mongoose.Model<ReviewLinkRecord> | undefined) ??
  mongoose.model<ReviewLinkRecord>("ReviewLink", reviewLinkSchema);
