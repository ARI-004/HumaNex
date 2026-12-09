import test from "node:test";
import assert from "node:assert/strict";
import { retryDelaySeconds } from "../src/models/videoCallJob.model.js";
import {
  executeVideoCallJob,
  processClaimedVideoCallJob,
} from "../src/services/videoCallWorker.service.js";

const callContext = {
  id: 7,
  appointmentId: 42,
  streamCallType: "humanex_consultation",
  streamCallId: "persisted-call-id",
  callStatus: "creating",
  appointmentStatus: "booked",
  patientId: 10,
  patientName: "Patient",
  patientRole: "patient",
  doctorId: 11,
  doctorName: "Doctor",
  doctorRole: "doctor",
};

function fakeModels(context = callContext) {
  const calls = [];
  return {
    calls,
    callModel: {
      async findCallContext(id) {
        calls.push(["findCallContext", id]);
        return context;
      },
    },
    jobModel: {
      async completeEnsure(job) { calls.push(["completeEnsure", job.id]); return { kind: "active" }; },
      async completeCleanup(job) { calls.push(["completeCleanup", job.id]); return true; },
      async markRetry(job, code) { calls.push(["markRetry", job.id, code]); },
    },
  };
}

test("ensure uses the persisted call identity and completes only after Stream setup", async () => {
  const fakes = fakeModels();
  const stream = {
    async upsertStreamParticipants(users) { fakes.calls.push(["upsert", users.map((u) => u.id)]); },
    async getOrCreateStreamCall(input) { fakes.calls.push(["getOrCreate", input.callId, input.callType]); },
  };
  await executeVideoCallJob(
    { id: 1, videoCallId: 7, operationType: "ENSURE_CALL", lockToken: "lease" },
    { ...fakes, stream }
  );
  assert.deepEqual(fakes.calls.map(([name]) => name), [
    "findCallContext", "upsert", "getOrCreate", "completeEnsure",
  ]);
  assert.deepEqual(fakes.calls[2], ["getOrCreate", "persisted-call-id", "humanex_consultation"]);
  assert.deepEqual(fakes.calls[1][1], [10, 11]);
});

test("ensure skips Stream creation if cancellation already won the race", async () => {
  const fakes = fakeModels({ ...callContext, appointmentStatus: "cancelled", callStatus: "ending" });
  await executeVideoCallJob(
    { id: 2, videoCallId: 7, operationType: "ENSURE_CALL", lockToken: "lease" },
    { ...fakes, stream: {} }
  );
  assert.deepEqual(fakes.calls.map(([name]) => name), ["findCallContext", "completeEnsure"]);
});

test("cancel jobs call the injected soft-delete operation and complete cleanup", async () => {
  const fakes = fakeModels({ ...callContext, appointmentStatus: "cancelled", callStatus: "ending" });
  const stream = {
    async cancelStreamCall(type, id) { fakes.calls.push(["cancel", type, id]); },
  };
  await executeVideoCallJob(
    { id: 3, videoCallId: 7, operationType: "CANCEL_CALL", lockToken: "lease" },
    { ...fakes, stream }
  );
  assert.deepEqual(fakes.calls.slice(-2), [
    ["cancel", "humanex_consultation", "persisted-call-id"],
    ["completeCleanup", 3],
  ]);
});

test("Stream errors leave a sanitized retry marker instead of completing the job", async () => {
  const fakes = fakeModels({ ...callContext, appointmentStatus: "cancelled", callStatus: "ending" });
  const oldError = console.error;
  console.error = () => {};
  try {
    const result = await processClaimedVideoCallJob(
      { id: 4, videoCallId: 7, operationType: "CANCEL_CALL", attempts: 3, lockToken: "lease" },
      {
        ...fakes,
        stream: {
          async cancelStreamCall() {
            const error = new Error("sensitive provider response");
            error.code = "STREAM_REQUEST_FAILED";
            throw error;
          },
        },
      }
    );
    assert.equal(result, "retry");
    assert.deepEqual(fakes.calls.at(-1), ["markRetry", 4, "STREAM_REQUEST_FAILED"]);
  } finally {
    console.error = oldError;
  }
});

test("Stream creation followed by an activation database error remains retryable", async () => {
  const fakes = fakeModels();
  const oldError = console.error;
  console.error = () => {};
  try {
    const result = await processClaimedVideoCallJob(
      { id: 5, videoCallId: 7, operationType: "ENSURE_CALL", attempts: 2, lockToken: "lease" },
      {
        ...fakes,
        jobModel: {
          ...fakes.jobModel,
          async completeEnsure() {
            fakes.calls.push(["completeEnsure"]);
            throw new Error("database unavailable");
          },
        },
        stream: {
          async upsertStreamParticipants() { fakes.calls.push(["upsert"]); },
          async getOrCreateStreamCall(input) { fakes.calls.push(["getOrCreate", input.callId]); },
        },
      }
    );
    assert.equal(result, "retry");
    assert.deepEqual(fakes.calls.map(([name]) => name), [
      "findCallContext", "upsert", "getOrCreate", "completeEnsure", "markRetry",
    ]);
    assert.deepEqual(fakes.calls.at(-1), ["markRetry", 5, "OPERATION_FAILED"]);
  } finally {
    console.error = oldError;
  }
});

test("retry delay grows exponentially and is capped", () => {
  assert.equal(retryDelaySeconds(1), 2);
  assert.equal(retryDelaySeconds(4), 16);
  assert.ok(retryDelaySeconds(99) <= 60 * 60);
});
