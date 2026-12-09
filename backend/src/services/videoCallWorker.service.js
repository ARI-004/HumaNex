import { VideoCallJobModel } from "../models/videoCallJob.model.js";
import { VideoCallModel } from "../models/videoCall.model.js";
import {
  cancelStreamCall,
  endStreamCall,
  getOrCreateStreamCall,
  upsertStreamParticipants,
} from "./streamVideo.service.js";

const WORKER_IDLE_DELAY_MS = 3000;
const WORKER_ERROR_DELAY_MS = 10000;
const WORKER_BATCH_LIMIT = 20;

function sanitizedErrorCode(error) {
  if (error?.code === "STREAM_REQUEST_FAILED") return "STREAM_REQUEST_FAILED";
  if (error?.message === "VIDEO_CALL_NOT_FOUND") return "VIDEO_CALL_NOT_FOUND";
  return "OPERATION_FAILED";
}

export async function executeVideoCallJob(job, {
  jobModel = VideoCallJobModel,
  callModel = VideoCallModel,
  stream = { cancelStreamCall, endStreamCall, getOrCreateStreamCall, upsertStreamParticipants },
} = {}) {
  const context = await callModel.findCallContext(job.videoCallId);
  if (!context) throw Object.assign(new Error("VIDEO_CALL_NOT_FOUND"), { code: "VIDEO_CALL_NOT_FOUND" });

  if (job.operationType === "ENSURE_CALL") {
    if (context.appointmentStatus !== "booked" || context.callStatus !== "creating") {
      return jobModel.completeEnsure(job);
    }
    if (context.patientRole !== "patient" || context.doctorRole !== "doctor") {
      throw Object.assign(new Error("INVALID_PARTICIPANTS"), { code: "INVALID_PARTICIPANTS" });
    }
    const patient = { id: context.patientId, name: context.patientName, role: context.patientRole };
    const doctor = { id: context.doctorId, name: context.doctorName, role: context.doctorRole };
    await stream.upsertStreamParticipants([patient, doctor], { callType: context.streamCallType });
    await stream.getOrCreateStreamCall({
      appointmentId: context.appointmentId,
      callId: context.streamCallId,
      callType: context.streamCallType,
      doctor,
      patient,
    });
    return jobModel.completeEnsure(job);
  }

  if (job.operationType === "END_CALL") {
    await stream.endStreamCall(context.streamCallType, context.streamCallId);
    return jobModel.completeCleanup(job);
  }

  if (job.operationType === "CANCEL_CALL") {
    await stream.cancelStreamCall(context.streamCallType, context.streamCallId);
    return jobModel.completeCleanup(job);
  }

  throw Object.assign(new Error("UNSUPPORTED_OPERATION"), { code: "UNSUPPORTED_OPERATION" });
}

export async function processClaimedVideoCallJob(job, dependencies = {}) {
  const jobModel = dependencies.jobModel || VideoCallJobModel;
  try {
    await executeVideoCallJob(job, dependencies);
    return "completed";
  } catch (error) {
    try {
      await jobModel.markRetry(job, sanitizedErrorCode(error));
    } catch {
      // If MySQL is unavailable, the lease expires and another worker can reclaim it.
    }
    if (error?.code === "STREAM_REQUEST_FAILED") {
      console.error("Stream Video operation failed.", JSON.stringify({
        jobId: job.id,
        operationType: job.operationType,
        ...error.streamDiagnostic,
      }));
    } else {
      console.error("Video call job failed; retry scheduled or lease will expire.", JSON.stringify({
        jobId: job.id,
        operationType: job.operationType,
        errorCode: sanitizedErrorCode(error),
      }));
    }
    return "retry";
  }
}

export async function processVideoCallJobNow(jobId) {
  const job = await VideoCallJobModel.claim(jobId);
  if (!job) {
    const status = await VideoCallJobModel.getJobState(jobId);
    return status === "completed" ? "completed" : "pending";
  }
  return processClaimedVideoCallJob(job);
}

let workerStarted = false;
let workerBusy = false;
let workerTimer;
let nextReconciliationAt = 0;

async function runWorkerCycle() {
  if (!workerStarted || workerBusy) return;
  workerBusy = true;
  let processed = 0;
  let failed = false;
  try {
    if (Date.now() >= nextReconciliationAt) {
      await VideoCallModel.reconcileOutstandingCalls();
      nextReconciliationAt = Date.now() + 60_000;
    }
    while (processed < WORKER_BATCH_LIMIT) {
      const job = await VideoCallJobModel.claim();
      if (!job) break;
      await processClaimedVideoCallJob(job);
      processed += 1;
    }
  } catch (error) {
    failed = true;
    console.error("Video call worker cycle failed; it will retry.", sanitizedErrorCode(error));
  } finally {
    workerBusy = false;
    const delay = failed ? WORKER_ERROR_DELAY_MS : processed === 0 ? WORKER_IDLE_DELAY_MS : 0;
    workerTimer = setTimeout(runWorkerCycle, delay);
    workerTimer.unref?.();
  }
}

export async function startVideoCallWorker() {
  if (workerStarted) return;
  workerStarted = true;
  nextReconciliationAt = 0;
  void runWorkerCycle();
}

export function stopVideoCallWorker() {
  workerStarted = false;
  clearTimeout(workerTimer);
}
