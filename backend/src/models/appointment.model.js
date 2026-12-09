import { pool } from "../../auth/config/db.js";
import { VideoCallJobModel } from "./videoCallJob.model.js";

const APPOINTMENT_SELECT = `
  SELECT
    a.id,
    a.patient_user_id AS patientId,
    patient.name AS patientName,
    a.doctor_user_id AS doctorId,
    doctor.name AS doctorName,
    DATE_FORMAT(a.appointment_datetime, '%Y-%m-%dT%H:%i:%sZ') AS appointmentDateTime,
    a.status,
    a.reason,
    a.created_at AS createdAt,
    a.updated_at AS updatedAt
  FROM appointments a
  INNER JOIN users patient ON patient.id = a.patient_user_id
  INNER JOIN users doctor ON doctor.id = a.doctor_user_id
`;

function toAppointment(row) {
  if (!row) return null;
  return {
    id: row.id,
    patient: { id: row.patientId, name: row.patientName },
    doctor: { id: row.doctorId, name: row.doctorName },
    appointmentDateTime: row.appointmentDateTime,
    status: row.status,
    reason: row.reason,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export const AppointmentModel = {
  async listDoctors() {
    const [rows] = await pool.query(
      "SELECT id, name FROM users WHERE role = 'doctor' ORDER BY name ASC"
    );
    return rows;
  },

  async doctorExists(doctorId) {
    const [rows] = await pool.execute(
      "SELECT id FROM users WHERE id = ? AND role = 'doctor' LIMIT 1",
      [doctorId]
    );
    return rows.length > 0;
  },

  async create({ patientId, doctorId, appointmentDateTime, reason }) {
    const [result] = await pool.execute(
      `INSERT INTO appointments
        (patient_user_id, doctor_user_id, appointment_datetime, reason)
       VALUES (?, ?, ?, ?)`,
      [patientId, doctorId, appointmentDateTime, reason]
    );
    return this.findById(result.insertId);
  },

  async findById(id) {
    const [rows] = await pool.execute(
      `${APPOINTMENT_SELECT} WHERE a.id = ? LIMIT 1`,
      [id]
    );
    return toAppointment(rows[0]);
  },

  async listForUser(userId, role) {
    const ownerColumn = role === "patient" ? "a.patient_user_id" : "a.doctor_user_id";
    const [rows] = await pool.execute(
      `${APPOINTMENT_SELECT} WHERE ${ownerColumn} = ? ORDER BY a.appointment_datetime DESC, a.id DESC`,
      [userId]
    );
    return rows.map(toAppointment);
  },

  async updateStatus({ appointmentId, userId, role, status }) {
    const connection = await pool.getConnection();
    let released = false;
    let videoCleanupJobId = null;
    try {
      await connection.beginTransaction();
      const [rows] = await connection.execute(
        `SELECT id, patient_user_id AS patientId, doctor_user_id AS doctorId, status
         FROM appointments WHERE id = ? FOR UPDATE`,
        [appointmentId]
      );
      const appointment = rows[0];

      if (!appointment) {
        await connection.rollback();
        return { kind: "not_found" };
      }

      const isPatient = role === "patient" && appointment.patientId === userId;
      const isDoctor = role === "doctor" && appointment.doctorId === userId;
      if (!isPatient && !isDoctor) {
        await connection.rollback();
        return { kind: "forbidden" };
      }

      if (appointment.status !== "booked") {
        await connection.rollback();
        return { kind: "invalid_transition" };
      }

      if (status === "completed" && !isDoctor) {
        await connection.rollback();
        return { kind: "forbidden" };
      }

      await connection.execute(
        "UPDATE appointments SET status = ? WHERE id = ? AND status = 'booked'",
        [status, appointmentId]
      );

      if (status === "cancelled") {
        const [videoCalls] = await connection.execute(
          `SELECT id, status FROM video_calls WHERE appointment_id = ? LIMIT 1 FOR UPDATE`,
          [appointmentId]
        );
        const videoCall = videoCalls[0];
        if (videoCall) {
          if (["creating", "active", "ending"].includes(videoCall.status)) {
            await connection.execute(
              `UPDATE video_calls SET status = 'ending'
               WHERE id = ? AND status IN ('creating', 'active', 'ending')`,
              [videoCall.id]
            );
          }
          videoCleanupJobId = await VideoCallJobModel.enqueue(connection, videoCall.id, "CANCEL_CALL");
        }
      }

      await connection.commit();
      connection.release();
      released = true;
      return {
        kind: "updated",
        appointment: await this.findById(appointmentId),
        videoCleanupJobId,
      };
    } catch (error) {
      try {
        await connection.rollback();
      } catch {
        // Preserve the original database error; the connection is released below.
      }
      throw error;
    } finally {
      if (!released) connection.release();
    }
  },
};
