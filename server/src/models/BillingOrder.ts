import mongoose, { Schema, type InferSchemaType } from "mongoose";

export const BILLING_ORDER_STATUSES = ["created", "paid", "failed", "refunded"] as const;

const billingOrderSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    razorpayOrderId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    razorpayPaymentId: {
      type: String,
      trim: true,
      sparse: true,
      unique: true,
    },
    plan: {
      type: String,
      enum: ["pro"],
      default: "pro",
    },
    amount: {
      type: Number,
      required: true,
      min: 1,
    },
    currency: {
      type: String,
      required: true,
      default: "INR",
      trim: true,
    },
    creditsGranted: {
      type: Number,
      required: true,
      min: 1,
    },
    receipt: {
      type: String,
      required: true,
      trim: true,
    },
    idempotencyKey: {
      type: String,
      trim: true,
      sparse: true,
      unique: true,
    },
    status: {
      type: String,
      enum: BILLING_ORDER_STATUSES,
      default: "created",
      index: true,
    },
    verifiedBy: {
      type: String,
      enum: ["checkout", "webhook"],
    },
    failureReason: {
      type: String,
      trim: true,
    },
    paidAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

billingOrderSchema.index({ userId: 1, createdAt: -1 });

export type BillingOrderRecord = InferSchemaType<typeof billingOrderSchema>;

export const BillingOrder: mongoose.Model<BillingOrderRecord> =
  (mongoose.models.BillingOrder as mongoose.Model<BillingOrderRecord> | undefined) ??
  mongoose.model<BillingOrderRecord>("BillingOrder", billingOrderSchema);
