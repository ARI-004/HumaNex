import { StreamVideoClient } from "@stream-io/video-react-sdk";

const sessions = new Map();
const DISPOSE_DELAY_MS = 250;

function sessionKey(credentials) {
  return JSON.stringify([
    credentials.apiKey,
    credentials.user.id,
    credentials.token,
    credentials.call.type,
    credentials.call.id,
  ]);
}

function releaseRecord(key, record) {
  record.references = Math.max(0, record.references - 1);
  if (record.references !== 0) return;
  record.disposeTimer = window.setTimeout(async () => {
    if (record.references !== 0 || sessions.get(key) !== record) return;
    sessions.delete(key);
    try { await record.initPromise; } catch { /* Join failure is shown by the caller. */ }
    try {
      if (record.leavePromise) await record.leavePromise;
      else await record.call.leave();
    } catch { /* A failed or already-left call is safe to clean up. */ }
    try { await record.client.disconnectUser(); } catch { /* Never log client credentials or tokens. */ }
  }, DISPOSE_DELAY_MS);
}

export async function acquireStreamSession(credentials) {
  const key = sessionKey(credentials);
  let record = sessions.get(key);
  if (!record) {
    const client = new StreamVideoClient({
      apiKey: credentials.apiKey,
      user: credentials.user,
      token: credentials.token,
    });
    const call = client.call(credentials.call.type, credentials.call.id);
    record = {
      client,
      call,
      references: 0,
      disposeTimer: null,
      leavePromise: null,
      initPromise: call.join({ create: false }),
    };
    sessions.set(key, record);
  }

  window.clearTimeout(record.disposeTimer);
  record.references += 1;
  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    releaseRecord(key, record);
  };

  try {
    await record.initPromise;
  } catch (error) {
    release();
    throw error;
  }

  return {
    client: record.client,
    call: record.call,
    leave: () => {
      if (!record.leavePromise) {
        record.leavePromise = record.call.leave().catch(() => {});
      }
      return record.leavePromise;
    },
    release,
  };
}

export function isStreamTokenError(error) {
  const message = [error?.name, error?.message, error?.code]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return /token|expired|unauthori[sz]ed|authentication|jwt/.test(message);
}
