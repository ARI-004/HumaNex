import { authStorage } from "./auth.js";

const API_ROOT = (import.meta.env.VITE_API_URL || "http://localhost:5000").replace(/\/+$/, "");
const APPOINTMENTS_URL = `${API_ROOT}/api/appointments`;

async function appointmentRequest(path = "", options = {}) {
  const token = authStorage.getToken();
  const headers = { Accept: "application/json", ...options.headers };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (options.body !== undefined) headers["Content-Type"] = "application/json";

  let response;
  try {
    response = await fetch(`${APPOINTMENTS_URL}${path}`, {
      ...options,
      headers,
      credentials: "include",
    });
  } catch {
    throw new Error("Could not reach the HumaNex server. Check your connection and try again.");
  }

  let data = {};
  try {
    data = await response.json();
  } catch {
    // A non-JSON server response is handled with the generic status message below.
  }
  if (!response.ok) {
    throw new Error(data.message || `Request failed (${response.status}).`);
  }
  return data;
}

export async function fetchDoctors() {
  const data = await appointmentRequest("/doctors");
  return data.doctors || [];
}

export async function fetchAppointments() {
  const data = await appointmentRequest();
  return data.appointments || [];
}

export async function bookAppointment({ doctorId, appointmentDateTime, reason }) {
  const data = await appointmentRequest("", {
    method: "POST",
    body: JSON.stringify({ doctorId, appointmentDateTime, reason }),
  });
  return data.appointment;
}

export async function setAppointmentStatus(appointmentId, status) {
  const data = await appointmentRequest(`/${encodeURIComponent(appointmentId)}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
  return data.videoCleanupPending === undefined
    ? data.appointment
    : { ...data.appointment, videoCleanupPending: data.videoCleanupPending };
}
