import { Router } from "express";
import {
  getDashboardOverview,
  inspectTargetsHandler,
  createMonitor,
  createMonitorsBatch,
  getMonitorDetails,
  triggerManualPing,
  toggleMonitorActive,
  deleteMonitor,
} from "../controllers/monitorController.js";
import {
  batchCreateMonitorSchema,
  createMonitorSchema,
  inspectTargetSchema,
  validateBody,
} from "../middleware/validate.js";

const router = Router();

router.get("/overview", getDashboardOverview);
router.post("/inspect", validateBody(inspectTargetSchema), inspectTargetsHandler);
router.post("/batch", validateBody(batchCreateMonitorSchema), createMonitorsBatch);
router.post("/", validateBody(createMonitorSchema), createMonitor);
router.get("/:id", getMonitorDetails);
router.post("/:id/ping", triggerManualPing);
router.patch("/:id/toggle", toggleMonitorActive);
router.delete("/:id", deleteMonitor);

export default router;
