import { AppointmentModel } from "../models/appointment.model.js";
import { VideoCallJobModel } from "../models/videoCallJob.model.js";
import { processVideoCallJobNow } from "../services/videoCallWorker.service.js";

const ISO_DATETIME_WITH_ZONE =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d{1,3})?(Z|[+-]\d{2}:\d{2})$/;

function normalizeFutureDateTime(value) {
  if (typeof value !== "string") return null;
  const match = ISO_DATETIME_WITH_ZONE.exec(value);
  if (!match) return null;

  const [, year, month, day, hour, minute, second = "0", zone] = match;
  const calendarDate = new Date(Date.UTC(+year, +month - 1, +day));
  if (
    calendarDate.getUTCFullYear() !== +year ||
    calendarDate.getUTCMonth() !== +month - 1 ||
    calendarDate.getUTCDate() !== +day ||
    +hour > 23 || +minute > 59 || +second > 59
  ) return null;

  if (zone !== "Z") {
    const [offsetHour, offsetMinute] = zone.slice(1).split(":").map(Number);
    if (offsetHour > 14 || offsetMinute > 59 || (offsetHour === 14 && offsetMinute !== 0)) return null;
  }

  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp) || timestamp <= Date.now()) return null;
  return new Date(timestamp).toISOString().slice(0, 19).replace("T", " ");
}

function parsePositiveId(value) {
  if (typeof value === "string" && !/^[1-9]\d*$/.test(value)) return null;
  if (typeof value !== "string" && typeof value !== "number") return null;
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function handleDatabaseError(res, error, operation) {
  console.error(`${operation} failed:`, error.message);
  return res.status(500).json({
    success: false,
    message: "The appointment request could not be completed.",
  });
}

export const AppointmentController = {
  async listDoctors(req, res) {
    try {
      const doctors = await AppointmentModel.listDoctors();
      return res.json({ success: true, doctors });
    } catch (error) {
      return handleDatabaseError(res, error, "Doctor listing");
    }
  },

  async create(req, res) {
    const allowedFields = new Set(["doctorId", "appointmentDateTime", "reason"]);
    if (!req.body || Object.keys(req.body).some((key) => !allowedFields.has(key))) {
      return res.status(400).json({ success: false, message: "The request contains unsupported fields." });
    }

    const doctorId = parsePositiveId(req.body.doctorId);
    const appointmentDateTime = normalizeFutureDateTime(req.body.appointmentDateTime);
    const reason = req.body.reason === undefined ? null : req.body.reason;

    if (!doctorId) {
      return res.status(400).json({ success: false, message: "A valid doctorId is required." });
    }
    if (!appointmentDateTime) {
      return res.status(400).json({
        success: false,
        message: "appointmentDateTime must be a valid future ISO 8601 date-time with a timezone.",
      });
    }
    if (reason !== null && (typeof reason !== "string" || reason.trim().length > 1000)) {
      return res.status(400).json({ success: false, message: "reason must be a string of at most 1000 characters." });
    }

    try {
      if (!(await AppointmentModel.doctorExists(doctorId))) {
        return res.status(404).json({ success: false, message: "Doctor not found." });
      }

      const appointment = await AppointmentModel.create({
        patientId: req.user.id,
        doctorId,
        appointmentDateTime,
        reason: reason?.trim() || null,
      });
      return res.status(201).json({ success: true, appointment });
    } catch (error) {
      return handleDatabaseError(res, error, "Appointment booking");
    }
  },

  async list(req, res) {
    try {
      const appointments = await AppointmentModel.listForUser(req.user.id, req.user.role);
      return res.json({ success: true, appointments });
    } catch (error) {
      return handleDatabaseError(res, error, "Appointment listing");
    }
  },

  async updateStatus(req, res) {
    const appointmentId = parsePositiveId(req.params.appointmentId);
    const status = req.body?.status;
    if (!appointmentId) {
      return res.status(400).json({ success: false, message: "A valid appointment ID is required." });
    }
    if (!["cancelled", "completed"].includes(status)) {
      return res.status(400).json({ success: false, message: "status must be cancelled or completed." });
    }

    try {
      const result = await AppointmentModel.updateStatus({
        appointmentId,
        userId: req.user.id,
        role: req.user.role,
        status,
      });

      if (result.kind === "not_found") {
        return res.status(404).json({ success: false, message: "Appointment not found." });
      }
      if (result.kind === "forbidden") {
        return res.status(403).json({ success: false, message: "You are not authorized to make this appointment change." });
      }
      if (result.kind === "invalid_transition") {
        return res.status(409).json({ success: false, message: "Only booked appointments can be updated." });
      }
      let videoCleanupPending = false;
      if (result.videoCleanupJobId) {
        try {
          await processVideoCallJobNow(result.videoCleanupJobId);
          videoCleanupPending = (await VideoCallJobModel.getJobState(result.videoCleanupJobId)) !== "completed";
        } catch {
          // The appointment cancellation already committed; the durable worker
          // will retry cleanup when MySQL is available again.
          videoCleanupPending = true;
        }
      }
      return res.json({
        success: true,
        appointment: result.appointment,
        ...(result.videoCleanupJobId ? { videoCleanupPending } : {}),
      });
    } catch (error) {
      return handleDatabaseError(res, error, "Appointment status update");
    }
  },
};
