import { authStorage } from "./auth.js";

const API_ROOT = (import.meta.env.VITE_API_URL || "http://localhost:5000").replace(/\/+$/, "");
const VIDEO_URL = `${API_ROOT}/api/video`;

async function videoRequest(path, options = {}) {
  const token = authStorage.getToken();
  const headers = { Accept: "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;

  let response;
  try {
    response = await fetch(`${VIDEO_URL}${path}`, {
      ...options,
      headers: { ...headers, ...options.headers },
      credentials: "include",
    });
  } catch (error) {
    if (error?.name === "AbortError") throw error;
    throw new Error("Could not reach the HumaNex server. Check your connection and try again.");
  }

  let data = {};
  try {
    data = await response.json();
  } catch {
    // Return a useful fallback for non-JSON responses.
  }
  if (!response.ok) {
    const error = new Error(data.message || `Request failed (${response.status}).`);
    error.status = response.status;
    error.code = data.code;
    throw error;
  }
  return data;
}

function appointmentPath(appointmentId, action) {
  return `/appointments/${encodeURIComponent(appointmentId)}/${action}`;
}

export function startVideoCall(appointmentId, options = {}) {
  return videoRequest(appointmentPath(appointmentId, "start"), { method: "POST", signal: options.signal });
}

export function joinVideoCall(appointmentId, options = {}) {
  return videoRequest(appointmentPath(appointmentId, "join"), { method: "POST", signal: options.signal });
}

export function getVideoCallStatus(appointmentId, options = {}) {
  return videoRequest(appointmentPath(appointmentId, "status"), { method: "GET", signal: options.signal });
}

export function endVideoCall(appointmentId, options = {}) {
  return videoRequest(appointmentPath(appointmentId, "end"), { method: "POST", signal: options.signal });
}

function wait(milliseconds, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Request cancelled.", "AbortError"));
      return;
    }
    const onAbort = () => {
      window.clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      reject(new DOMException("Request cancelled.", "AbortError"));
    };
    const timer = window.setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, milliseconds);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

export async function waitForVideoCallActive(appointmentId, { signal, attempts = 15, intervalMs = 2000 } = {}) {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const data = await getVideoCallStatus(appointmentId, { signal });
    if (data.status === "active") return data;
    if (["ending", "ended"].includes(data.status)) {
      throw new Error(data.status === "ended"
        ? "This consultation has already ended."
        : "This consultation is ending and cannot be joined.");
    }
    if (attempt < attempts - 1) await wait(intervalMs, signal);
  }
  const error = new Error("The consultation is still being prepared. Refresh the appointment to check again.");
  error.code = "VIDEO_CALL_PENDING";
  throw error;
}
