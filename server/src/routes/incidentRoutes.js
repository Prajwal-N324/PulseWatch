import { Router } from "express";
import {
  listIncidents,
  resolveIncidentManually,
} from "../controllers/incidentController.js";

const router = Router();

router.get("/", listIncidents);
router.patch("/:id/resolve", resolveIncidentManually);

export default router;
