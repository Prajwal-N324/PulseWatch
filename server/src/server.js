import "dotenv/config";
import app from "./app.js";
import { connectDB } from "./config/db.js";
import { startPollerScheduler } from "./services/pollerService.js";

const PORT = process.env.PORT || 5000;

try {
  await connectDB();
  startPollerScheduler();

  app.listen(PORT, () => {
    console.log(`[Server] PulseWatch API listening on http://localhost:${PORT}`);
  });
} catch (err) {
  console.error("[Server] Failed to start:", err);
  process.exit(1);
}
