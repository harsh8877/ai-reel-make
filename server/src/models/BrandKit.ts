import mongoose, { Schema, type HydratedDocument, type InferSchemaType } from "mongoose";

export const WATERMARK_POSITIONS = [
  "top-left",
  "top-right",
  "bottom-left",
  "bottom-right",
] as const;

const brandKitSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 60,
    },
    isDefault: {
      type: Boolean,
      default: false,
    },
    logoAssetId: {
      type: String,
      trim: true,
      default: null,
    },
    primaryColor: {
      type: String,
      trim: true,
      default: "#FF7A45",
      match: /^#[0-9a-fA-F]{6}$/,
    },
    accentColor: {
      type: String,
      trim: true,
      default: "#FF3D77",
      match: /^#[0-9a-fA-F]{6}$/,
    },
    subtitlePreset: {
      type: String,
      trim: true,
      default: "gradient",
    },
    subtitleFontSize: {
      type: Number,
      min: 20,
      max: 140,
      default: 64,
    },
    subtitleTextColor: {
      type: String,
      trim: true,
      default: "#F4F4F6",
      match: /^#[0-9a-fA-F]{6}$/,
    },
    subtitleUppercase: {
      type: Boolean,
      default: false,
    },
    defaultSkillId: {
      type: String,
      trim: true,
      default: null,
    },
    colourPreset: {
      type: String,
      trim: true,
      default: "natural",
    },
    introText: {
      type: String,
      trim: true,
      default: "",
      maxlength: 80,
    },
    outroText: {
      type: String,
      trim: true,
      default: "",
      maxlength: 80,
    },
    targetLufs: {
      type: Number,
      enum: [-14, -16, -23],
      default: -14,
    },
    watermarkPosition: {
      type: String,
      enum: WATERMARK_POSITIONS,
      default: "top-right",
    },
    watermarkOpacity: {
      type: Number,
      min: 0.1,
      max: 1,
      default: 0.85,
    },
    watermarkScale: {
      type: Number,
      min: 0.08,
      max: 0.4,
      default: 0.16,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

brandKitSchema.index({ userId: 1, createdAt: -1 });

export type BrandKitRecord = InferSchemaType<typeof brandKitSchema>;
export type BrandKitDocument = HydratedDocument<BrandKitRecord>;

export const BrandKit: mongoose.Model<BrandKitRecord> =
  (mongoose.models.BrandKit as mongoose.Model<BrandKitRecord> | undefined) ??
  mongoose.model<BrandKitRecord>("BrandKit", brandKitSchema);
