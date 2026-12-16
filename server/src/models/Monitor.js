import mongoose from "mongoose";

const monitorSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    url: {
      type: String,
      required: true,
      trim: true,
    },
    method: {
      type: String,
      enum: ["GET", "HEAD", "POST"],
      default: "GET",
    },
    expectedStatus: {
      type: Number,
      default: 200,
      min: 100,
      max: 599,
    },
    maxLatencyMs: {
      type: Number,
      default: 800,
      min: 50,
      max: 10000,
    },
    intervalSeconds: {
      type: Number,
      default: 60,
      min: 15,
      max: 3600,
    },
    checkMode: {
      type: String,
      enum: ["http", "api_key", "db_tcp"],
      default: "http",
    },
    sourceLabel: {
      type: String,
      trim: true,
      default: null,
    },
    authType: {
      type: String,
      enum: ["none", "bearer", "header", "query"],
      default: "none",
    },
    headerName: {
      type: String,
      trim: true,
      default: null,
    },
    encryptedCredential: {
      type: String,
      default: null,
      select: false,
    },
    maskedCredential: {
      type: String,
      default: null,
    },
    status: {
      type: String,
      enum: ["UP", "DEGRADED", "DOWN", "PENDING"],
      default: "PENDING",
      index: true,
    },
    lastLatencyMs: {
      type: Number,
      default: null,
    },
    lastStatusCode: {
      type: Number,
      default: null,
    },
    lastCheckedAt: {
      type: Date,
      default: null,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

function stripEncryptedCredential(_doc, ret) {
  delete ret.encryptedCredential;
  return ret;
}

monitorSchema.set("toJSON", { transform: stripEncryptedCredential });
monitorSchema.set("toObject", { transform: stripEncryptedCredential });

export const Monitor = mongoose.model("Monitor", monitorSchema);
export const Endpoint = Monitor;
export default Monitor;
