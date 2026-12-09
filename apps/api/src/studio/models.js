import mongoose from "mongoose";

const { Schema, model } = mongoose;
const expiration = { type: Date, required: true, index: { expires: 0 } };
const ownerPhone = { type: String, required: true, index: true };
const id = { type: String, required: true, unique: true };
const options = { timestamps: true, versionKey: false };

export const StudioRules = model("StudioRules", new Schema({
  version: { type: Number, required: true, unique: true },
  rules: { type: Schema.Types.Mixed, required: true }, author: Schema.Types.ObjectId
}, options));

const analysisSchema = new Schema({
  id, ownerPhone, fingerprint: { type: String, required: true }, expiresAt: expiration,
  jpeg: { type: Buffer, select: false }, result: Schema.Types.Mixed, usage: Schema.Types.Mixed,
  state: { type: String, enum: ["running", "ready", "unsupported", "failed"] },
  elapsedMs: Number, hits: { type: Number, default: 0 }
}, options);
analysisSchema.index({ ownerPhone: 1, fingerprint: 1 }, { unique: true });
export const StudioAnalysis = model("StudioAnalysis", analysisSchema);

export const StudioQuote = model("StudioQuote", new Schema({
  id, ownerPhone, analysisId: String, productId: String, flavour: String, size: Number,
  version: Number, breakdown: Schema.Types.Mixed, expiresAt: expiration, status: String
}, options));
