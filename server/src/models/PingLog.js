import mongoose from "mongoose";

const pingLogSchema = new mongoose.Schema({
  monitorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Monitor",
    required: true,
    index: true,
  },
  statusCode: {
    type: Number,
    default: null,
  },
  latencyMs: {
    type: Number,
    required: true,
  },
  isSuccess: {
    type: Boolean,
    required: true,
  },
  isDegraded: {
    type: Boolean,
    default: false,
  },
  errorMessage: {
    type: String,
    default: null,
  },
  checkedAt: {
    type: Date,
    default: Date.now,
  },
});

pingLogSchema.index({ monitorId: 1, checkedAt: -1 });
pingLogSchema.index({ checkedAt: 1 }, { expireAfterSeconds: 604800 });

export const PingLog = mongoose.model("PingLog", pingLogSchema);
export const PingResult = PingLog;
export default PingLog;
