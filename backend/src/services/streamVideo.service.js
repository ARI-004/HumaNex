import { StreamClient } from "@stream-io/node-sdk";
import { ENV } from "../lib/env.js";

let streamClient;

export function isStreamConfigured() {
  const isUsableCredential = (value) => typeof value === "string"
    && value.trim().length > 0
    && !/^(?:replace(?:_|\s)|your(?:_|\s)|change(?:_|\s)?me|example\b|<)/i.test(value.trim());
  return isUsableCredential(ENV.STREAM_API_KEY) && isUsableCredential(ENV.STREAM_API_SECRET);
}

export function getStreamClient() {
  if (!isStreamConfigured()) {
    const error = new Error("Stream Video is not configured.");
    error.code = "STREAM_NOT_CONFIGURED";
    throw error;
  }

  if (!streamClient) {
    streamClient = new StreamClient(ENV.STREAM_API_KEY, ENV.STREAM_API_SECRET, { timeout: 5000 });
  }
  return streamClient;
}

export function toStreamUserId(mysqlUserId) {
  return `humanex_user_${mysqlUserId}`;
}

function safeField(value, maxLength = 160) {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const result = String(value).replace(/[\r\n\t]/g, " ").trim();
  return result ? result.slice(0, maxLength) : null;
}

function sanitizeProviderMessage(message) {
  if (typeof message !== "string") return null;
  let result = message
    .replace(/\bBearer\s+[^\s,;]+/gi, "Bearer [REDACTED]")
    .replace(/\beyJ[a-zA-Z0-9_-]{8,}\.[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+\b/g, "[REDACTED_TOKEN]")
    .replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g, "[REDACTED_EMAIL]")
    .replace(/humanex_user_[\w-]+/g, "[REDACTED_USER_ID]")
    .replace(/(api[_ -]?(?:key|secret)|authorization|token)(\s*[=:]\s*)[^\s,;]+/gi, "$1$2[REDACTED]");

  for (const credential of [ENV.STREAM_API_KEY, ENV.STREAM_API_SECRET]) {
    if (credential && credential.length >= 4) result = result.replaceAll(credential, "[REDACTED_CREDENTIAL]");
  }
  return safeField(result);
}

export function getStreamFailureDetails(error, { stage, callType }) {
  const headers = error?.metadata?.responseHeaders || error?.response?.headers;
  let requestId = null;
  for (const header of ["x-request-id", "x-stream-request-id", "x-client-request-id"]) {
    const value = typeof headers?.get === "function" ? headers.get(header) : headers?.[header];
    if (value) {
      requestId = safeField(value, 128);
      break;
    }
  }

  const providerCode = error?.apiError?.code ?? error?.code;
  return {
    stage: safeField(stage, 64),
    callType: safeField(callType, 64),
    errorName: safeField(error?.name, 64) || "Error",
    errorMessage: sanitizeProviderMessage(error?.apiError?.message || error?.message),
    httpStatus: Number.isInteger(error?.metadata?.responseCode)
      ? error.metadata.responseCode
      : Number.isInteger(error?.response?.status) ? error.response.status : null,
    providerErrorCode: safeField(providerCode, 64),
    requestId,
  };
}

async function runStreamRequest(request, { missingIsSuccess = false, stage, callType } = {}) {
  try {
    return await request();
  } catch (error) {
    const status = error?.metadata?.responseCode ?? error?.response?.status;
    if (missingIsSuccess && Number(status) === 404) return { alreadyMissing: true };
    const serviceError = new Error("Stream Video request failed.");
    serviceError.code = "STREAM_REQUEST_FAILED";
    serviceError.streamDiagnostic = getStreamFailureDetails(error, { stage, callType });
    throw serviceError;
  }
}

export async function upsertStreamParticipants(participants, { callType } = {}) {
  const client = getStreamClient();
  await runStreamRequest(() => client.upsertUsers(participants.map((user) => ({
    id: toStreamUserId(user.id),
    name: user.name,
    role: "user",
    custom: { app_role: user.role },
  }))), { stage: "upsert_users", callType });
}

export function generateStreamUserToken(user) {
  const client = getStreamClient();
  return client.generateUserToken({
    user_id: toStreamUserId(user.id),
    validity_in_seconds: 60 * 60,
  });
}

export async function getOrCreateStreamCall({ appointmentId, callId, callType, doctor, patient }) {
  const client = getStreamClient();
  const call = client.video.call(callType, callId);
  await runStreamRequest(() => call.getOrCreate({
    data: {
      created_by_id: toStreamUserId(doctor.id),
      members: [
        { user_id: toStreamUserId(patient.id), role: "call_member" },
        { user_id: toStreamUserId(doctor.id), role: "call_member" },
      ],
      custom: { appointment_id: String(appointmentId) },
    },
  }), { stage: "get_or_create_call", callType });
  // getOrCreate does not update members on an existing call. Reconcile the
  // expected pair explicitly so retries repair partial remote state.
  await runStreamRequest(() => call.updateCallMembers({
    update_members: [
      { user_id: toStreamUserId(patient.id), role: "call_member" },
      { user_id: toStreamUserId(doctor.id), role: "call_member" },
    ],
  }), { stage: "update_call_members", callType });
  return call;
}

export async function endStreamCall(callType, callId) {
  const client = getStreamClient();
  const call = client.video.call(callType, callId);
  await runStreamRequest(() => call.end(), { missingIsSuccess: true, stage: "end_call", callType });
}

export async function cancelStreamCall(callType, callId) {
  const client = getStreamClient();
  const call = client.video.call(callType, callId);
  await runStreamRequest(() => call.delete({ hard: false }), {
    missingIsSuccess: true,
    stage: "cancel_call",
    callType,
  });
}
