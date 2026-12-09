import { isStreamConfigured } from "../services/streamVideo.service.js";

export function requireStreamConfigured(req, res, next) {
  if (!isStreamConfigured()) {
    return res.status(503).json({
      success: false,
      message: "Video consultations are temporarily unavailable because Stream Video is not configured.",
    });
  }
  return next();
}
