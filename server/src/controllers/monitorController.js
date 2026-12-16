import Monitor from "../models/Monitor.js";
import PingLog from "../models/PingLog.js";
import Incident from "../models/Incident.js";
import { executePing } from "../services/pollerService.js";
import {
  getFleetOverview,
  getMonitorDeepAnalytics,
} from "../services/analyticsService.js";
import { inspectTargets } from "../services/targetInspectorService.js";
import { parseDbTarget } from "../services/networkProbeService.js";
import {
  encryptSecret,
  maskSecret,
  redactSensitiveText,
} from "../utils/cryptoVault.js";

/**
 * Strips raw credentials from incoming payload, encrypts with AES-256-GCM,
 * and sanitizes any DB URI into a non-secret tcp://host:port URL.
 */
export function prepareMonitorPayload(rawBody) {
  const { credential, ...rest } = rawBody;
  const payload = { ...rest };

  if (credential) {
    payload.encryptedCredential = encryptSecret(credential);
    payload.maskedCredential = maskSecret(credential);

    if (payload.checkMode === "db_tcp") {
      try {
        const parsed = parseDbTarget(credential);
        payload.url = `tcp://${parsed.host}:${parsed.port}`;
      } catch {
        const parsedUrl = parseDbTarget(payload.url);
        payload.url = `tcp://${parsedUrl.host}:${parsedUrl.port}`;
      }
    }
  } else {
    payload.encryptedCredential = null;
    payload.maskedCredential = null;

    if (payload.checkMode === "db_tcp") {
      const parsedUrl = parseDbTarget(payload.url);
      payload.url = `tcp://${parsedUrl.host}:${parsedUrl.port}`;
    }
  }

  return payload;
}

export async function getDashboardOverview(req, res, next) {
  try {
    const data = await getFleetOverview();
    return res.json({ success: true, data });
  } catch (err) {
    return next(err);
  }
}

export async function inspectTargetsHandler(req, res, next) {
  try {
    const result = await inspectTargets(req.body);
    return res.json({ success: true, data: result });
  } catch (err) {
    if (!err.statusCode) {
      err.statusCode = 400;
    }
    err.message = redactSensitiveText(err.message);
    return next(err);
  }
}

export async function createMonitor(req, res, next) {
  try {
    const safePayload = prepareMonitorPayload(req.body);
    const monitor = await Monitor.create(safePayload);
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

export async function createMonitorsBatch(req, res, next) {
  try {
    const items = Array.isArray(req.body)
      ? req.body
      : req.body.monitors || req.body.endpoints || [];

    const safePayloads = items.map((item) => prepareMonitorPayload(item));
    const createdMonitors = await Monitor.insertMany(safePayloads);

    const pingResults = await Promise.allSettled(
      createdMonitors.map((m) => executePing(m))
    );

    const monitors = pingResults.map((resItem, idx) =>
      resItem.status === "fulfilled"
        ? resItem.value.monitor
        : createdMonitors[idx]
    );

    return res.status(201).json({
      success: true,
      data: {
        monitors,
        count: monitors.length,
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
    const monitor = await Monitor.findById(req.params.id).select(
      "+encryptedCredential"
    );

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
