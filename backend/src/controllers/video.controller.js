import { ENV } from "../lib/env.js";
import { VideoCallModel } from "../models/videoCall.model.js";
import {
  generateStreamUserToken,
  toStreamUserId,
} from "../services/streamVideo.service.js";
import { processVideoCallJobNow } from "../services/videoCallWorker.service.js";

function parseAppointmentId(value) {
  if (typeof value !== "string" || !/^[1-9]\d*$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) ? id : null;
}

function getParticipant(appointment, user) {
  if (user.role === "patient" && Number(user.id) === Number(appointment.patientId)) {
    return { id: appointment.patientId, name: appointment.patientName, role: appointment.patientRole };
  }
  if (user.role === "doctor" && Number(user.id) === Number(appointment.doctorId)) {
    return { id: appointment.doctorId, name: appointment.doctorName, role: appointment.doctorRole };
  }
  return null;
}

function sendVideoCredentials(res, { user, session, appointmentId }) {
  return res.json({
    success: true,
    apiKey: ENV.STREAM_API_KEY,
    token: generateStreamUserToken(user),
    user: { id: toStreamUserId(user.id), name: user.name },
    call: { id: session.streamCallId, type: session.streamCallType },
    appointmentId,
  });
}

function handleFailure(res, error, operation) {
  if (error?.code === "STREAM_REQUEST_FAILED") {
    return res.status(502).json({ success: false, message: "Stream Video could not complete the request." });
  }
  console.error(`${operation} failed:`, error?.name || "Error");
  return res.status(500).json({ success: false, message: "The video consultation request could not be completed." });
}

function handleReservationResult(res, result) {
  if (result.kind === "not_found") {
    res.status(404).json({ success: false, message: "Appointment not found." });
    return true;
  }
  if (result.kind === "forbidden") {
    res.status(403).json({ success: false, message: "Only the assigned doctor can start this consultation." });
    return true;
  }
  if (result.kind === "invalid_participants") {
    res.status(409).json({ success: false, message: "The appointment does not have valid patient and doctor accounts." });
    return true;
  }
  if (result.kind === "appointment_not_booked") {
    res.status(409).json({ success: false, message: "Only booked appointments can have a video consultation." });
    return true;
  }
  if (result.kind === "already_ended") {
    res.status(409).json({ success: false, message: "This appointment's video consultation has ended." });
    return true;
  }
  if (result.kind === "ending") {
    res.status(202).json({ success: true, status: "ending", cleanupPending: true });
    return true;
  }
  return false;
}

export const VideoController = {
  async start(req, res) {
    const appointmentId = parseAppointmentId(req.params.appointmentId);
    if (!appointmentId) {
      return res.status(400).json({ success: false, message: "A valid appointment ID is required." });
    }

    try {
      const reservation = await VideoCallModel.reserveSession({
        appointmentId,
        doctorId: req.user.id,
        callType: ENV.STREAM_CALL_TYPE,
      });
      if (handleReservationResult(res, reservation)) return;
      if (reservation.session.status === "active") {
        const doctor = {
          id: reservation.appointment.doctorId,
          name: reservation.appointment.doctorName,
          role: reservation.appointment.doctorRole,
        };
        return sendVideoCredentials(res, { user: doctor, session: reservation.session, appointmentId });
      }

      if (reservation.jobId) {
        try { await processVideoCallJobNow(reservation.jobId); } catch { /* Durable job remains recoverable. */ }
      }
      const [appointment, session] = await Promise.all([
        VideoCallModel.findAppointment(appointmentId),
        VideoCallModel.findSession(appointmentId),
      ]);
      if (!appointment || appointment.appointmentStatus !== "booked") {
        return res.status(409).json({ success: false, message: "The appointment is no longer booked." });
      }
      if (session?.status === "active") {
        const doctor = { id: appointment.doctorId, name: appointment.doctorName, role: appointment.doctorRole };
        return sendVideoCredentials(res, { user: doctor, session, appointmentId });
      }
      if (session?.status === "ending") {
        return res.status(202).json({ success: true, appointmentId, status: "ending", cleanupPending: true });
      }
      if (session?.status === "ended") {
        return res.status(409).json({ success: false, message: "This video consultation has ended." });
      }
      return res.status(202).json({ success: true, appointmentId, status: "creating", operationPending: true });
    } catch (error) {
      return handleFailure(res, error, "Video consultation start");
    }
  },

  async join(req, res) {
    const appointmentId = parseAppointmentId(req.params.appointmentId);
    if (!appointmentId) {
      return res.status(400).json({ success: false, message: "A valid appointment ID is required." });
    }

    try {
      const appointment = await VideoCallModel.findAppointment(appointmentId);
      if (!appointment) {
        return res.status(404).json({ success: false, message: "Appointment not found." });
      }
      const participant = getParticipant(appointment, req.user);
      if (!participant) {
        return res.status(403).json({ success: false, message: "You are not a participant in this appointment." });
      }
      if (appointment.patientRole !== "patient" || appointment.doctorRole !== "doctor") {
        return res.status(409).json({ success: false, message: "The appointment does not have valid patient and doctor accounts." });
      }
      if (appointment.appointmentStatus !== "booked") {
        return res.status(409).json({ success: false, message: "Only booked appointments can be joined." });
      }

      const session = await VideoCallModel.findSession(appointmentId);
      if (!session || session.status !== "active") {
        return res.status(409).json({
          success: false,
          message: session?.status === "ended" ? "This video consultation has ended." : "The doctor has not started this consultation yet.",
        });
      }

      return sendVideoCredentials(res, { user: participant, session, appointmentId });
    } catch (error) {
      return handleFailure(res, error, "Video consultation join");
    }
  },

  async status(req, res) {
    const appointmentId = parseAppointmentId(req.params.appointmentId);
    if (!appointmentId) {
      return res.status(400).json({ success: false, message: "A valid appointment ID is required." });
    }

    try {
      const appointment = await VideoCallModel.findAppointment(appointmentId);
      if (!appointment) {
        return res.status(404).json({ success: false, message: "Appointment not found." });
      }
      if (appointment.patientRole !== "patient" || appointment.doctorRole !== "doctor") {
        return res.status(409).json({ success: false, message: "The appointment does not have valid patient and doctor accounts." });
      }
      if (!getParticipant(appointment, req.user)) {
        return res.status(403).json({ success: false, message: "You are not a participant in this appointment." });
      }
      if (appointment.appointmentStatus !== "booked") {
        return res.status(409).json({ success: false, message: "Video status is unavailable for a non-booked appointment." });
      }

      const session = await VideoCallModel.findSession(appointmentId);
      return res.json({
        success: true,
        appointmentId,
        status: session?.status || "not_started",
      });
    } catch (error) {
      return handleFailure(res, error, "Video consultation status lookup");
    }
  },

  async end(req, res) {
    const appointmentId = parseAppointmentId(req.params.appointmentId);
    if (!appointmentId) {
      return res.status(400).json({ success: false, message: "A valid appointment ID is required." });
    }

    try {
      const appointment = await VideoCallModel.findAppointment(appointmentId);
      if (!appointment) {
        return res.status(404).json({ success: false, message: "Appointment not found." });
      }
      if (appointment.patientRole !== "patient" || appointment.doctorRole !== "doctor") {
        return res.status(409).json({ success: false, message: "The appointment does not have valid patient and doctor accounts." });
      }
      if (!getParticipant(appointment, req.user) || req.user.role !== "doctor") {
        return res.status(403).json({ success: false, message: "Only the assigned doctor can end this consultation." });
      }
      const result = await VideoCallModel.requestDoctorEnd({
        appointmentId,
        doctorId: req.user.id,
      });
      if (result.kind === "not_found") {
        return res.status(404).json({ success: false, message: "Active video consultation not found." });
      }
      if (result.kind === "forbidden") {
        return res.status(403).json({ success: false, message: "Only the assigned doctor can end this consultation." });
      }
      if (result.kind === "appointment_not_booked") {
        return res.status(409).json({ success: false, message: "Only booked appointments can be ended." });
      }
      if (result.kind === "not_active") {
        return res.status(409).json({ success: false, message: "The video consultation is not active." });
      }
      if (result.kind === "ended") {
        return res.json({ success: true, appointmentId, status: "ended" });
      }
      let session;
      try {
        await processVideoCallJobNow(result.jobId);
        session = await VideoCallModel.findSession(appointmentId);
      } catch {
        return res.status(202).json({ success: true, appointmentId, status: "ending", cleanupPending: true });
      }
      if (session?.status === "ended") {
        return res.json({ success: true, appointmentId, status: "ended" });
      }
      return res.status(202).json({ success: true, appointmentId, status: "ending", cleanupPending: true });
    } catch (error) {
      return handleFailure(res, error, "Video consultation end");
    }
  },
};
