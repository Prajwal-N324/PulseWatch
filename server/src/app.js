import express from "express";
import cors from "cors";
import monitorRoutes from "./routes/monitorRoutes.js";
import incidentRoutes from "./routes/incidentRoutes.js";
import { notFoundHandler, errorHandler } from "./middleware/errorHandler.js";

const app = express();

app.use(cors({ origin: process.env.CLIENT_URL || "*" }));
app.use(express.json());

app.get("/api/health", (req, res) => {
  return res.json({
    success: true,
    service: "pulsewatch-api",
    timestamp: new Date().toISOString(),
  });
});

app.use("/api/monitors", monitorRoutes);
app.use("/api/incidents", incidentRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export { app };
export default app;
