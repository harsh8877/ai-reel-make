import mongoose, { Schema, type InferSchemaType, type HydratedDocument } from "mongoose";
import type { EditDoc } from "../types/edit-doc.js";

export const CLIP_STATUSES = ["draft", "ready", "exported"] as const;

const clipSchema = new Schema(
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
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    startSec: {
      type: Number,
      required: true,
      min: 0,
    },
    endSec: {
      type: Number,
      required: true,
      min: 0,
    },
    durationSec: {
      type: Number,
      required: true,
      min: 0,
    },
    whyThisMoment: {
      type: String,
      trim: true,
      default: "",
      maxlength: 400,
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
    viralScore: {
      type: Number,
      min: 0,
      max: 100,
      default: 0,
    },
    hookAnalysis: {
      totalScore: { type: Number, min: 0, max: 100 },
      hookStrength: { type: Number, min: 0, max: 100 },
      pacing: { type: Number, min: 0, max: 100 },
      clarity: { type: Number, min: 0, max: 100 },
      fillerDensity: { type: Number, min: 0, max: 100 },
      verdict: { type: String, trim: true, maxlength: 80 },
      summary: { type: String, trim: true, maxlength: 500 },
      suggestedHooks: { type: [String], default: [] },
      source: { type: String, enum: ["llm", "heuristic"] },
      analyzedAt: { type: Date },
    },
    thumbnailKey: {
      type: String,
      trim: true,
    },
    coverKey: {
      type: String,
      trim: true,
    },
    videoKey: {
      type: String,
      trim: true,
    },
    filmstripKeys: {
      type: [String],
      default: [],
    },
    maskKeys: {
      type: [String],
      default: [],
    },
    status: {
      type: String,
      enum: CLIP_STATUSES,
      default: "ready",
    },
    /** Canonical frame-based EditDoc JSON persisted verbatim in MongoDB */
    editDoc: {
      type: Schema.Types.Mixed,
      required: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

clipSchema.index({ userId: 1, projectId: 1, startSec: 1 });

export type ClipRecord = Omit<InferSchemaType<typeof clipSchema>, "editDoc"> & {
  editDoc: EditDoc;
};
export type ClipDocument = HydratedDocument<ClipRecord>;

export const Clip: mongoose.Model<ClipRecord> =
  (mongoose.models.Clip as mongoose.Model<ClipRecord> | undefined) ??
  mongoose.model<ClipRecord>("Clip", clipSchema);
