import mongoose, { Schema, type HydratedDocument, type InferSchemaType } from "mongoose";

const customSkillSchema = new Schema(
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
    category: {
      type: String,
      enum: ["Artistic", "Motion", "Retro", "Typography", "Cinematic"],
      default: "Cinematic",
    },
    description: {
      type: String,
      trim: true,
      default: "",
      maxlength: 240,
    },
    shareToken: {
      type: String,
      trim: true,
      unique: true,
      sparse: true,
    },
    isPublic: {
      type: Boolean,
      default: false,
    },
    baseSkillId: {
      type: String,
      trim: true,
      default: null,
    },
    thumbnailUrl: {
      type: String,
      trim: true,
      default: null,
    },
    effects: {
      type: [Schema.Types.Mixed],
      default: [],
    },
    colour: {
      type: Schema.Types.Mixed,
      required: true,
    },
    subtitleStyle: {
      type: Schema.Types.Mixed,
      required: true,
    },
    audioMix: {
      type: Schema.Types.Mixed,
      default: { speechVolume: 1, targetLufs: -14 },
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

customSkillSchema.index({ userId: 1, createdAt: -1 });

export type CustomSkillRecord = InferSchemaType<typeof customSkillSchema>;
export type CustomSkillDocument = HydratedDocument<CustomSkillRecord>;

export const CustomSkill: mongoose.Model<CustomSkillRecord> =
  (mongoose.models.CustomSkill as mongoose.Model<CustomSkillRecord> | undefined) ??
  mongoose.model<CustomSkillRecord>("CustomSkill", customSkillSchema);
