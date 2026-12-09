import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { ENV } from "./lib/env.js";
import authRoutes from "./routes/auth.route.js";
import appointmentsRoutes from "./routes/appointments.route.js";
import videoRoutes from "./routes/video.route.js";
import { initializeVideoCallsTable } from "./db/videoCalls.schema.js";
import { startVideoCallWorker } from "./services/videoCallWorker.service.js";
import { initDB } from "../auth/config/db.js";

const app = express();
const PORT = ENV.PORT;

// Middleware
app.use(
  cors({
    origin: [ENV.FRONTEND_URL, "http://localhost:5173", "http://127.0.0.1:5173"],
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Health Check
app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    service: "HumaNex Auth & Healthcare Backend",
    timestamp: new Date().toISOString(),
  });
});

// Mount Authentication & Authorization Routes
app.use("/api/auth", authRoutes);
app.use("/api/appointments", appointmentsRoutes);
app.use("/api/video", videoRoutes);

// Global Error Handler
app.use((err, req, res, next) => {
  console.error("Server Error:", err);
  res.status(500).json({
    success: false,
    message: err.message || "An unexpected server error occurred.",
  });
});

async function startServer() {
  const databaseReady = await initDB();
  if (!databaseReady) {
    console.error(" Database initialization did not complete; database-backed routes may be unavailable.");
  } else {
    const videoSchemaReady = await initializeVideoCallsTable();
    if (videoSchemaReady) await startVideoCallWorker();
  }

  app.listen(PORT, () => {
  console.log(` HumaNex backend server is running on port ${PORT}`);
  console.log(` Frontend URL: ${ENV.FRONTEND_URL}`);
  });
}

startServer();

export default app;
