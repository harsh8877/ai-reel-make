import mongoose, { Schema, type InferSchemaType } from "mongoose";

const errorEventSchema = new Schema(
  {
    source: {
      type: String,
      enum: ["api", "worker", "client", "backup"],
      required: true,
      index: true,
    },
    level: {
      type: String,
      enum: ["error", "warn", "fatal"],
      default: "error",
      index: true,
    },
    code: {
      type: String,
      trim: true,
      maxlength: 80,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1200,
    },
    route: {
      type: String,
      trim: true,
      maxlength: 300,
    },
    requestId: {
      type: String,
      trim: true,
      maxlength: 80,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      index: true,
    },
    stackSnippet: {
      type: String,
      maxlength: 2000,
    },
    resolved: {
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

errorEventSchema.index({ createdAt: -1 });

export type ErrorEventRecord = InferSchemaType<typeof errorEventSchema>;

export const ErrorEvent: mongoose.Model<ErrorEventRecord> =
  (mongoose.models.ErrorEvent as mongoose.Model<ErrorEventRecord> | undefined) ??
  mongoose.model<ErrorEventRecord>("ErrorEvent", errorEventSchema);
