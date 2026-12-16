import Incident from "../models/Incident.js";

export async function listIncidents(req, res, next) {
  try {
    const filter = {};
    if (req.query.status === "OPEN" || req.query.status === "RESOLVED") {
      filter.status = req.query.status;
    }

    const incidents = await Incident.find(filter)
      .sort({ startedAt: -1 })
      .limit(50)
      .lean();

    return res.json({ success: true, data: incidents });
  } catch (err) {
    return next(err);
  }
}

export async function resolveIncidentManually(req, res, next) {
  try {
    const incident = await Incident.findById(req.params.id);

    if (!incident) {
      return res.status(404).json({
        success: false,
        message: "Incident not found",
      });
    }

    if (incident.status === "RESOLVED") {
      return res.json({ success: true, data: incident });
    }

    const now = new Date();
    incident.status = "RESOLVED";
    incident.resolvedAt = now;
    incident.durationMs = Math.max(1000, now - incident.startedAt);
    await incident.save();

    return res.json({ success: true, data: incident });
  } catch (err) {
    return next(err);
  }
}
