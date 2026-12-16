import Monitor from "../models/Monitor.js";
import PingLog from "../models/PingLog.js";
import Incident from "../models/Incident.js";
import { executePing } from "../services/pollerService.js";
import {
  getFleetOverview,
  getMonitorDeepAnalytics,
} from "../services/analyticsService.js";

export async function getDashboardOverview(req, res, next) {
  try {
    const data = await getFleetOverview();
    return res.json({ success: true, data });
  } catch (err) {
    return next(err);
  }
}

export async function createMonitor(req, res, next) {
  try {
    const monitor = await Monitor.create(req.body);
    const { monitor: checkedMonitor, pingLog } = await executePing(monitor);

    return res.status(201).json({
      success: true,
      data: {
        monitor: checkedMonitor,
        initialPing: pingLog,
      },
    });
  } catch (err) {
    return next(err);
  }
}

export async function getMonitorDetails(req, res, next) {
  try {
    const analytics = await getMonitorDeepAnalytics(req.params.id);

    if (!analytics) {
      return res.status(404).json({
        success: false,
        message: "Monitor not found",
      });
    }

    return res.json({ success: true, data: analytics });
  } catch (err) {
    return next(err);
  }
}

export async function triggerManualPing(req, res, next) {
  try {
    const monitor = await Monitor.findById(req.params.id);

    if (!monitor) {
      return res.status(404).json({
        success: false,
        message: "Monitor not found",
      });
    }

    const result = await executePing(monitor);
    return res.json({ success: true, data: result });
  } catch (err) {
    return next(err);
  }
}

export async function toggleMonitorActive(req, res, next) {
  try {
    const monitor = await Monitor.findById(req.params.id);

    if (!monitor) {
      return res.status(404).json({
        success: false,
        message: "Monitor not found",
      });
    }

    monitor.isActive = !monitor.isActive;
    await monitor.save();

    return res.json({ success: true, data: monitor });
  } catch (err) {
    return next(err);
  }
}

export async function deleteMonitor(req, res, next) {
  try {
    const monitor = await Monitor.findByIdAndDelete(req.params.id);

    if (!monitor) {
      return res.status(404).json({
        success: false,
        message: "Monitor not found",
      });
    }

    await Promise.all([
      PingLog.deleteMany({ monitorId: monitor._id }),
      Incident.deleteMany({ monitorId: monitor._id }),
    ]);

    return res.json({
      success: true,
      message: "Monitor and telemetry purged",
    });
  } catch (err) {
    return next(err);
  }
}
