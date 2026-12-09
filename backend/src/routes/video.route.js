import express from "express";
import { authenticateToken, authorizeRoles } from "../../auth/middleware/auth.middleware.js";
import { VideoController } from "../controllers/video.controller.js";
import { requireCurrentUser } from "../middleware/requireCurrentUser.js";
import { requireStreamConfigured } from "../middleware/requireStreamConfigured.js";

const router = express.Router();

router.use(
  authenticateToken,
  requireCurrentUser,
  authorizeRoles("patient", "doctor"),
  requireStreamConfigured
);

router.post(
  "/appointments/:appointmentId/start",
  authorizeRoles("doctor"),
  VideoController.start
);
router.post(
  "/appointments/:appointmentId/join",
  VideoController.join
);
router.get(
  "/appointments/:appointmentId/status",
  VideoController.status
);
router.post(
  "/appointments/:appointmentId/end",
  authorizeRoles("doctor"),
  VideoController.end
);

export default router;
