import mongoose, { Schema, type HydratedDocument, type InferSchemaType } from "mongoose";

export const NOTIFICATION_TYPES = [
  "export_ready",
  "batch_export_ready",
  "client_comment",
  "credits_low",
  "referral_bonus",
] as const;

const notificationSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: NOTIFICATION_TYPES,
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 300,
    },
    href: {
      type: String,
      trim: true,
      maxlength: 200,
    },
    read: {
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

notificationSchema.index({ userId: 1, createdAt: -1 });

export type NotificationRecord = InferSchemaType<typeof notificationSchema>;
export type NotificationDocument = HydratedDocument<NotificationRecord>;

export const Notification: mongoose.Model<NotificationRecord> =
  (mongoose.models.Notification as mongoose.Model<NotificationRecord> | undefined) ??
  mongoose.model<NotificationRecord>("Notification", notificationSchema);

export async function createNotification(params: {
  userId: mongoose.Types.ObjectId | string;
  type: (typeof NOTIFICATION_TYPES)[number];
  title: string;
  message: string;
  href?: string;
}): Promise<void> {
  await Notification.create(params).catch(() => undefined);
}
