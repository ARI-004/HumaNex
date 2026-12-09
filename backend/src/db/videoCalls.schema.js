import { pool } from "../../auth/config/db.js";

export async function initializeVideoCallsTable() {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS video_calls (
        id INT AUTO_INCREMENT PRIMARY KEY,
        appointment_id INT NOT NULL,
        stream_call_type VARCHAR(64) NOT NULL,
        stream_call_id VARCHAR(128) NOT NULL,
        status ENUM('creating', 'active', 'ending', 'ended') NOT NULL DEFAULT 'creating',
        created_by_user_id INT NOT NULL,
        started_at DATETIME NULL,
        ended_at DATETIME NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT fk_video_calls_appointment
          FOREIGN KEY (appointment_id) REFERENCES appointments(id) ON DELETE RESTRICT,
        CONSTRAINT fk_video_calls_creator
          FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON DELETE RESTRICT,
        UNIQUE KEY uq_video_calls_appointment (appointment_id),
        UNIQUE KEY uq_video_calls_stream_call (stream_call_type, stream_call_id),
        KEY idx_video_calls_status (status)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);

    // Idempotent upgrade for installations created before the ending state existed.
    await pool.query(`
      ALTER TABLE video_calls
      MODIFY status ENUM('creating', 'active', 'ending', 'ended') NOT NULL DEFAULT 'creating'
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS video_call_jobs (
        id BIGINT AUTO_INCREMENT PRIMARY KEY,
        video_call_id INT NOT NULL,
        operation_type ENUM('ENSURE_CALL', 'END_CALL', 'CANCEL_CALL') NOT NULL,
        status ENUM('pending', 'processing', 'retry', 'completed') NOT NULL DEFAULT 'pending',
        attempts INT UNSIGNED NOT NULL DEFAULT 0,
        next_attempt_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        locked_until DATETIME NULL,
        lock_token CHAR(36) NULL,
        last_error VARCHAR(96) NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT fk_video_call_jobs_call
          FOREIGN KEY (video_call_id) REFERENCES video_calls(id) ON DELETE RESTRICT,
        UNIQUE KEY uq_video_call_job_operation (video_call_id, operation_type),
        KEY idx_video_call_jobs_claim (status, next_attempt_at, locked_until, id),
        KEY idx_video_call_jobs_call_order (video_call_id, id, status)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);

    console.log(" Video calls and durable job tables are ready.");
    return true;
  } catch (error) {
    console.error(" Video call schema initialization failed:", error.message);
    return false;
  }
}
