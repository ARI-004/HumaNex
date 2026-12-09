import express from "express";
import { authenticateToken, authorizeRoles } from "../../auth/middleware/auth.middleware.js";
import { AppointmentController } from "../controllers/appointment.controller.js";
import { requireCurrentUser } from "../middleware/requireCurrentUser.js";

const router = express.Router();
const requirePatientOrDoctor = authorizeRoles("patient", "doctor");

// Re-fetch current role/account after JWT verification so appointment access
// fails closed if the existing auth middleware fell back to stale token claims.
router.use(authenticateToken, requireCurrentUser);

router.get(
  "/doctors",
  authorizeRoles("patient"),
  AppointmentController.listDoctors
);
router.post(
  "/",
  authorizeRoles("patient"),
  AppointmentController.create
);
router.get(
  "/",
  requirePatientOrDoctor,
  AppointmentController.list
);
router.patch(
  "/:appointmentId/status",
  requirePatientOrDoctor,
  AppointmentController.updateStatus
);

export default router;
