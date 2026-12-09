import { randomUUID } from "node:crypto";
import { pool } from "../../auth/config/db.js";

export const VIDEO_JOB_LEASE_SECONDS = 60;
export const VIDEO_JOB_MAX_RETRY_SECONDS = 60 * 60;

export function retryDelaySeconds(attempts) {
  return Math.min(VIDEO_JOB_MAX_RETRY_SECONDS, 2 ** Math.min(Math.max(attempts, 1), 12));
}

export const VideoCallJobModel = {
  async enqueue(connection, videoCallId, operationType) {
    await connection.execute(
      `INSERT IGNORE INTO video_call_jobs (video_call_id, operation_type)
       VALUES (?, ?)`,
      [videoCallId, operationType]
    );
    const [rows] = await connection.execute(
      `SELECT id FROM video_call_jobs WHERE video_call_id = ? AND operation_type = ? LIMIT 1`,
      [videoCallId, operationType]
    );
    return rows[0]?.id;
  },

  async findByCallAndOperation(videoCallId, operationType) {
    const [rows] = await pool.execute(
      `SELECT id, status FROM video_call_jobs
       WHERE video_call_id = ? AND operation_type = ? LIMIT 1`,
      [videoCallId, operationType]
    );
    return rows[0] || null;
  },

  async claim(jobId = null) {
    const lockToken = randomUUID();
    const idCondition = jobId === null ? "" : "AND j.id = ?";
    const params = jobId === null ? [] : [jobId];
    const [rows] = await pool.execute(
      `SELECT j.id, j.video_call_id AS videoCallId, j.operation_type AS operationType,
              j.attempts
       FROM video_call_jobs j
       WHERE ((j.status IN ('pending', 'retry') AND j.next_attempt_at <= CURRENT_TIMESTAMP)
           OR (j.status = 'processing' AND j.locked_until < CURRENT_TIMESTAMP))
         ${idCondition}
         AND NOT EXISTS (
           SELECT 1 FROM video_call_jobs prior
           WHERE prior.video_call_id = j.video_call_id
             AND prior.id < j.id
             AND prior.status <> 'completed'
         )
       ORDER BY j.id LIMIT 1`,
      params
    );
    const candidate = rows[0];
    if (!candidate) return null;

    // Compare-and-set leasing works across worker instances and does not rely
    // on MySQL SKIP LOCKED support.
    const [claimed] = await pool.execute(
      `UPDATE video_call_jobs
       SET status = 'processing', attempts = attempts + 1,
           locked_until = DATE_ADD(CURRENT_TIMESTAMP, INTERVAL ? SECOND),
           lock_token = ?, last_error = NULL
       WHERE id = ? AND (
         (status IN ('pending', 'retry') AND next_attempt_at <= CURRENT_TIMESTAMP)
         OR (status = 'processing' AND locked_until < CURRENT_TIMESTAMP)
       )`,
      [VIDEO_JOB_LEASE_SECONDS, lockToken, candidate.id]
    );
    if (claimed.affectedRows !== 1) return null;
    return { ...candidate, attempts: candidate.attempts + 1, lockToken };
  },

  async markRetry(job, errorCode) {
    const delay = retryDelaySeconds(job.attempts);
    const sanitizedCode = /^[A-Z0-9_]{1,80}$/.test(errorCode || "")
      ? errorCode
      : "OPERATION_FAILED";
    const [result] = await pool.execute(
      `UPDATE video_call_jobs
       SET status = 'retry', next_attempt_at = DATE_ADD(CURRENT_TIMESTAMP, INTERVAL ? SECOND),
           locked_until = NULL, lock_token = NULL, last_error = ?
       WHERE id = ? AND status = 'processing' AND lock_token = ?`,
      [delay, sanitizedCode, job.id, job.lockToken]
    );
    return result.affectedRows === 1;
  },

  async completeEnsure(job) {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const [callRefs] = await connection.execute(
        "SELECT appointment_id AS appointmentId FROM video_calls WHERE id = ? LIMIT 1",
        [job.videoCallId]
      );
      if (!callRefs[0]) throw new Error("VIDEO_CALL_NOT_FOUND");
      const [appointmentRows] = await connection.execute(
        "SELECT status AS appointmentStatus FROM appointments WHERE id = ? FOR UPDATE",
        [callRefs[0].appointmentId]
      );
      const [callRows] = await connection.execute(
        "SELECT status AS callStatus FROM video_calls WHERE id = ? FOR UPDATE",
        [job.videoCallId]
      );
      const [jobRows] = await connection.execute(
        `SELECT id FROM video_call_jobs
         WHERE id = ? AND status = 'processing' AND lock_token = ? FOR UPDATE`,
        [job.id, job.lockToken]
      );
      if (!jobRows[0]) {
        await connection.rollback();
        return { kind: "lease_lost" };
      }

      const state = appointmentRows[0] && callRows[0]
        ? { appointmentStatus: appointmentRows[0].appointmentStatus, callStatus: callRows[0].callStatus }
        : null;
      if (!state) {
        throw new Error("VIDEO_CALL_NOT_FOUND");
      }

      let activated = false;
      if (state.appointmentStatus === "booked" && state.callStatus === "creating") {
        const [update] = await connection.execute(
          `UPDATE video_calls SET status = 'active', started_at = COALESCE(started_at, CURRENT_TIMESTAMP)
           WHERE id = ? AND status = 'creating'`,
          [job.videoCallId]
        );
        activated = update.affectedRows === 1;
      }

      await connection.execute(
        `UPDATE video_call_jobs
         SET status = 'completed', locked_until = NULL, lock_token = NULL, last_error = NULL
         WHERE id = ? AND lock_token = ?`,
        [job.id, job.lockToken]
      );
      await connection.commit();
      return { kind: activated || state.callStatus === "active" ? "active" : "not_eligible" };
    } catch (error) {
      try { await connection.rollback(); } catch { /* Keep the original error. */ }
      throw error;
    } finally {
      connection.release();
    }
  },

  async completeCleanup(job) {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const [jobRows] = await connection.execute(
        `SELECT id FROM video_call_jobs
         WHERE id = ? AND status = 'processing' AND lock_token = ? FOR UPDATE`,
        [job.id, job.lockToken]
      );
      if (!jobRows[0]) {
        await connection.rollback();
        return false;
      }
      await connection.execute(
        `UPDATE video_calls SET status = 'ended', ended_at = COALESCE(ended_at, CURRENT_TIMESTAMP)
         WHERE id = ? AND status IN ('creating', 'active', 'ending')`,
        [job.videoCallId]
      );
      await connection.execute(
        `UPDATE video_call_jobs
         SET status = 'completed', locked_until = NULL, lock_token = NULL, last_error = NULL
         WHERE id = ? AND lock_token = ?`,
        [job.id, job.lockToken]
      );
      await connection.commit();
      return true;
    } catch (error) {
      try { await connection.rollback(); } catch { /* Keep the original error. */ }
      throw error;
    } finally {
      connection.release();
    }
  },

  async getJobState(jobId) {
    const [rows] = await pool.execute(
      `SELECT status FROM video_call_jobs WHERE id = ? LIMIT 1`,
      [jobId]
    );
    return rows[0]?.status || null;
  },
};
