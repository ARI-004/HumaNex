import { pool } from "../../auth/config/db.js";
import { randomUUID } from "node:crypto";
import { VideoCallJobModel } from "./videoCallJob.model.js";

const APPOINTMENT_PARTICIPANTS_SELECT = `
  SELECT
    a.id AS appointmentId,
    a.patient_user_id AS patientId,
    patient.name AS patientName,
    patient.role AS patientRole,
    a.doctor_user_id AS doctorId,
    doctor.name AS doctorName,
    doctor.role AS doctorRole,
    a.status AS appointmentStatus
  FROM appointments a
  INNER JOIN users patient ON patient.id = a.patient_user_id
  INNER JOIN users doctor ON doctor.id = a.doctor_user_id
`;

export const VideoCallModel = {
  async findAppointment(appointmentId) {
    const [rows] = await pool.execute(
      `${APPOINTMENT_PARTICIPANTS_SELECT} WHERE a.id = ? LIMIT 1`,
      [appointmentId]
    );
    return rows[0] || null;
  },

  async findSession(appointmentId) {
    const [rows] = await pool.execute(
      `SELECT id, appointment_id AS appointmentId, stream_call_type AS streamCallType,
              stream_call_id AS streamCallId, status, created_by_user_id AS createdByUserId,
              started_at AS startedAt, ended_at AS endedAt
       FROM video_calls WHERE appointment_id = ? LIMIT 1`,
      [appointmentId]
    );
    return rows[0] || null;
  },

  async findCallContext(videoCallId) {
    const [rows] = await pool.execute(
      `SELECT vc.id, vc.appointment_id AS appointmentId,
              vc.stream_call_type AS streamCallType, vc.stream_call_id AS streamCallId,
              vc.status AS callStatus, a.status AS appointmentStatus,
              a.patient_user_id AS patientId, patient.name AS patientName,
              patient.role AS patientRole, a.doctor_user_id AS doctorId,
              doctor.name AS doctorName, doctor.role AS doctorRole
       FROM video_calls vc
       INNER JOIN appointments a ON a.id = vc.appointment_id
       INNER JOIN users patient ON patient.id = a.patient_user_id
       INNER JOIN users doctor ON doctor.id = a.doctor_user_id
       WHERE vc.id = ? LIMIT 1`,
      [videoCallId]
    );
    return rows[0] || null;
  },

  /** The appointment row lock serializes session creation and cancellation. */
  async reserveSession({ appointmentId, doctorId, callType }) {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const [appointmentRows] = await connection.execute(
        `${APPOINTMENT_PARTICIPANTS_SELECT} WHERE a.id = ? LIMIT 1 FOR UPDATE`,
        [appointmentId]
      );
      const appointment = appointmentRows[0];
      if (!appointment) return await rollbackWith(connection, { kind: "not_found" });
      if (Number(appointment.doctorId) !== Number(doctorId)) {
        return await rollbackWith(connection, { kind: "forbidden" });
      }
      if (appointment.patientRole !== "patient" || appointment.doctorRole !== "doctor") {
        return await rollbackWith(connection, { kind: "invalid_participants" });
      }
      if (appointment.appointmentStatus !== "booked") {
        return await rollbackWith(connection, { kind: "appointment_not_booked" });
      }

      const [sessionRows] = await connection.execute(
        `SELECT id, appointment_id AS appointmentId, stream_call_type AS streamCallType,
                stream_call_id AS streamCallId, status, created_by_user_id AS createdByUserId,
                started_at AS startedAt, ended_at AS endedAt
         FROM video_calls WHERE appointment_id = ? FOR UPDATE`,
        [appointmentId]
      );
      let session = sessionRows[0];
      if (session?.status === "ended") return await rollbackWith(connection, { kind: "already_ended" });
      if (session?.status === "ending") return await rollbackWith(connection, { kind: "ending", session });

      let jobId = null;
      if (!session) {
        const streamCallId = randomUUID();
        const [result] = await connection.execute(
          `INSERT INTO video_calls
            (appointment_id, stream_call_type, stream_call_id, status, created_by_user_id)
           VALUES (?, ?, ?, 'creating', ?)`,
          [appointmentId, callType, streamCallId, doctorId]
        );
        session = {
          id: result.insertId,
          appointmentId,
          streamCallType: callType,
          streamCallId,
          status: "creating",
          createdByUserId: doctorId,
          startedAt: null,
          endedAt: null,
        };
      }
      if (session.status === "creating") {
        jobId = await VideoCallJobModel.enqueue(connection, session.id, "ENSURE_CALL");
      }

      await connection.commit();
      return { kind: "reserved", appointment, session, jobId };
    } catch (error) {
      try { await connection.rollback(); } catch { /* Preserve the original database error. */ }
      throw error;
    } finally {
      connection.release();
    }
  },

  async requestDoctorEnd({ appointmentId, doctorId }) {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const [appointmentRows] = await connection.execute(
        `SELECT a.doctor_user_id AS doctorId, a.status AS appointmentStatus,
                doctor.role AS doctorRole
         FROM appointments a INNER JOIN users doctor ON doctor.id = a.doctor_user_id
         WHERE a.id = ? LIMIT 1 FOR UPDATE`,
        [appointmentId]
      );
      const appointment = appointmentRows[0];
      if (!appointment) return await rollbackWith(connection, { kind: "not_found" });
      if (Number(appointment.doctorId) !== Number(doctorId) || appointment.doctorRole !== "doctor") {
        return await rollbackWith(connection, { kind: "forbidden" });
      }
      if (appointment.appointmentStatus !== "booked") {
        return await rollbackWith(connection, { kind: "appointment_not_booked" });
      }

      const [callRows] = await connection.execute(
        `SELECT id, status FROM video_calls WHERE appointment_id = ? LIMIT 1 FOR UPDATE`,
        [appointmentId]
      );
      const call = callRows[0];
      if (!call) return await rollbackWith(connection, { kind: "not_found" });
      if (call.status === "ended") {
        await connection.commit();
        return { kind: "ended" };
      }
      if (call.status === "creating") return await rollbackWith(connection, { kind: "not_active" });

      if (call.status === "active") {
        await connection.execute(
          "UPDATE video_calls SET status = 'ending' WHERE id = ? AND status = 'active'",
          [call.id]
        );
      }
      const jobId = await VideoCallJobModel.enqueue(connection, call.id, "END_CALL");
      await connection.commit();
      return { kind: "ending", jobId };
    } catch (error) {
      try { await connection.rollback(); } catch { /* Preserve the original database error. */ }
      throw error;
    } finally {
      connection.release();
    }
  },

  async reconcileOutstandingCalls() {
    let cursor = 0;
    let reconciled = 0;
    while (true) {
      const [calls] = await pool.execute(
        `SELECT vc.id
         FROM video_calls vc INNER JOIN appointments a ON a.id = vc.appointment_id
         WHERE vc.id > ? AND (
           vc.status IN ('creating', 'ending')
           OR (a.status = 'cancelled' AND vc.status IN ('active', 'creating', 'ended')
               AND NOT EXISTS (
                 SELECT 1 FROM video_call_jobs cleanup
                 WHERE cleanup.video_call_id = vc.id
                   AND cleanup.operation_type = 'CANCEL_CALL'
                   AND cleanup.status = 'completed'
               ))
         )
         ORDER BY vc.id LIMIT 500`,
        [cursor]
      );
      if (calls.length === 0) break;

      for (const call of calls) {
        const connection = await pool.getConnection();
        try {
          await connection.beginTransaction();
          const [rows] = await connection.execute(
            `SELECT vc.status AS callStatus, a.status AS appointmentStatus
             FROM video_calls vc INNER JOIN appointments a ON a.id = vc.appointment_id
             WHERE vc.id = ? FOR UPDATE`,
            [call.id]
          );
          const current = rows[0];
          if (current?.appointmentStatus === "cancelled" && ["active", "creating", "ended"].includes(current.callStatus)) {
            if (current.callStatus !== "ended") {
              await connection.execute("UPDATE video_calls SET status = 'ending' WHERE id = ?", [call.id]);
            }
            await VideoCallJobModel.enqueue(connection, call.id, "CANCEL_CALL");
          } else if (current?.callStatus === "creating") {
            await VideoCallJobModel.enqueue(connection, call.id, "ENSURE_CALL");
          } else if (current?.callStatus === "ending") {
            await VideoCallJobModel.enqueue(
              connection,
              call.id,
              current.appointmentStatus === "cancelled" ? "CANCEL_CALL" : "END_CALL"
            );
          }
          await connection.commit();
        } catch (error) {
          try { await connection.rollback(); } catch { /* Keep the original error. */ }
          throw error;
        } finally {
          connection.release();
        }
      }
      cursor = calls.at(-1).id;
      reconciled += calls.length;
    }
    return reconciled;
  },
};

async function rollbackWith(connection, result) {
  await connection.rollback();
  return result;
}
