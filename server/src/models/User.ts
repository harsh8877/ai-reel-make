import mongoose, { Schema, type InferSchemaType, type HydratedDocument } from "mongoose";

const userSchema = new Schema(
  {
    firebaseUid: {
      type: String,
      required: true,
      unique: true,
      index: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    displayName: {
      type: String,
      trim: true,
    },
    dailyUploadCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    dailyResetAt: {
      type: Date,
      required: true,
      default: () => getNextUtcMidnight(),
    },
    favourites: {
      subtitles: { type: [String], default: [] },
      colours: { type: [String], default: [] },
      effects: { type: [String], default: [] },
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

export function getNextUtcMidnight(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
}

export type UserRecord = InferSchemaType<typeof userSchema>;
export type UserDocument = HydratedDocument<UserRecord>;

export const User: mongoose.Model<UserRecord> =
  (mongoose.models.User as mongoose.Model<UserRecord> | undefined) ??
  mongoose.model<UserRecord>("User", userSchema);
