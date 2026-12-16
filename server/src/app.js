import express from "express";
import cors from "cors";
import monitorRoutes from "./routes/monitorRoutes.js";
import incidentRoutes from "./routes/incidentRoutes.js";
import { notFoundHandler, errorHandler } from "./middleware/errorHandler.js";

const app = express();

const allowedOrigins = (process.env.CLIENT_URL || "http://localhost:5173")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      const corsError = new Error(`Origin not allowed by CORS: ${origin}`);
      corsError.statusCode = 403;
      return callback(corsError);
    },
  })
);
app.use(express.json());

app.get("/api/health", (req, res) => {
  return res.json({
    success: true,
    service: "pulsewatch-api",
    timestamp: new Date().toISOString(),
  });
});

app.use("/api/monitors", monitorRoutes);
app.use("/api/endpoints", monitorRoutes);
app.use("/api/incidents", incidentRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export { app };
export default app;
