import mongoose, { Schema, type InferSchemaType } from "mongoose";

const webhookEventSchema = new Schema(
  {
    eventId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    eventType: {
      type: String,
      required: true,
      trim: true,
    },
    razorpayOrderId: {
      type: String,
      trim: true,
    },
    razorpayPaymentId: {
      type: String,
      trim: true,
    },
    processedAt: {
      type: Date,
      default: () => new Date(),
    },
  },
  {
    timestamps: false,
    versionKey: false,
  }
);

export type WebhookEventRecord = InferSchemaType<typeof webhookEventSchema>;

export const WebhookEvent: mongoose.Model<WebhookEventRecord> =
  (mongoose.models.WebhookEvent as mongoose.Model<WebhookEventRecord> | undefined) ??
  mongoose.model<WebhookEventRecord>("WebhookEvent", webhookEventSchema);
