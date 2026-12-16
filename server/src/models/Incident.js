import mongoose from "mongoose";

const incidentSchema = new mongoose.Schema(
  {
    monitorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Monitor",
      required: true,
      index: true,
    },
    monitorName: {
      type: String,
      required: true,
    },
    type: {
      type: String,
      enum: ["DOWNTIME", "LATENCY_SPIKE"],
      required: true,
    },
    status: {
      type: String,
      enum: ["OPEN", "RESOLVED"],
      default: "OPEN",
      index: true,
    },
    reason: {
      type: String,
      required: true,
    },
    startedAt: {
      type: Date,
      default: Date.now,
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
    durationMs: {
      type: Number,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

export const Incident = mongoose.model("Incident", incidentSchema);
export default Incident;
