import { Router } from "express";
import {
  getDashboardOverview,
  createMonitor,
  getMonitorDetails,
  triggerManualPing,
  toggleMonitorActive,
  deleteMonitor,
} from "../controllers/monitorController.js";
import { createMonitorSchema, validateBody } from "../middleware/validate.js";

const router = Router();

router.get("/overview", getDashboardOverview);
router.post("/", validateBody(createMonitorSchema), createMonitor);
router.get("/:id", getMonitorDetails);
router.post("/:id/ping", triggerManualPing);
router.patch("/:id/toggle", toggleMonitorActive);
router.delete("/:id", deleteMonitor);

export default router;
