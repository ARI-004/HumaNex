import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, CheckCircle2, Clock, RefreshCw, Video } from "lucide-react";
import { fetchAppointments, setAppointmentStatus } from "../api/appointments";
import { endVideoCall, joinVideoCall, startVideoCall, waitForVideoCallActive } from "../api/video.js";
import { useVideoCallStatuses } from "../hooks/useVideoCallStatuses.js";
import { AppFooterBar, Avatar, Badge, btn, C, serif, sans, withIcon } from "../components/Shared";

const VideoConsultation = React.lazy(() => import("../components/video/VideoConsultation.jsx")
  .then((module) => ({ default: module.VideoConsultation })));

function appointmentStatusStyle(status) {
  if (status === "completed") return { bg: C.tealPale, fg: C.tealDark };
  if (status === "cancelled") return { bg: C.signalPale, fg: C.signal };
  return { bg: C.amberPale, fg: C.amber };
}

function formatAppointmentDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Date unavailable"
    : date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

export function DoctorDashboard({ user } = {}) {
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [actionSuccess, setActionSuccess] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [updatingId, setUpdatingId] = useState(null);
  const [videoBusyId, setVideoBusyId] = useState(null);
  const [videoError, setVideoError] = useState("");
  const [videoNotice, setVideoNotice] = useState("");
  const [videoSession, setVideoSession] = useState(null);
  const videoRequestRef = useRef(null);
  const videoActionLockRef = useRef(false);
  const { statuses: videoStatuses, errors: videoStatusErrors, refresh: refreshVideoStatuses } = useVideoCallStatuses(appointments, videoBusyId);

  const loadAppointments = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const items = await fetchAppointments();
      setAppointments(items);
      setSelectedId((current) => items.some((item) => item.id === current) ? current : (items[0]?.id ?? null));
    } catch (error) {
      setLoadError(error.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAppointments();
  }, [loadAppointments, user?.id]);

  useEffect(() => () => videoRequestRef.current?.abort(), []);

  const orderedAppointments = useMemo(
    () => [...appointments].sort((a, b) => new Date(a.appointmentDateTime) - new Date(b.appointmentDateTime)),
    [appointments]
  );
  const selected = orderedAppointments.find((appointment) => appointment.id === selectedId) || orderedAppointments[0] || null;

  async function completeAppointment(appointmentId) {
    setUpdatingId(appointmentId);
    setActionError("");
    setActionSuccess("");
    try {
      await setAppointmentStatus(appointmentId, "completed");
      setActionSuccess("Appointment marked completed.");
      await loadAppointments();
    } catch (error) {
      setActionError(error.message);
    } finally {
      setUpdatingId(null);
    }
  }

  function appointmentVideoStatus(appointmentId) {
    return videoStatuses[appointmentId] || "checking";
  }

  function videoStatusLabel(appointmentId) {
    if (videoStatusErrors[appointmentId]) return "Status unavailable";
    return ({
      checking: "Checking consultation…",
      not_started: "Not started",
      creating: "Creating consultation…",
      active: "Consultation active",
      ending: "Ending consultation…",
      ended: "Consultation ended",
    })[appointmentVideoStatus(appointmentId)];
  }

  async function handleVideoAction(appointment) {
    if (videoActionLockRef.current || videoBusyId !== null) return;
    const status = appointmentVideoStatus(appointment.id);
    if (!["not_started", "active"].includes(status)) return;

    videoActionLockRef.current = true;
    const controller = new AbortController();
    videoRequestRef.current?.abort();
    videoRequestRef.current = controller;
    setVideoBusyId(appointment.id);
    setVideoError("");
    setVideoNotice("");
    try {
      if (status === "not_started") {
        await startVideoCall(appointment.id, { signal: controller.signal });
        await waitForVideoCallActive(appointment.id, { signal: controller.signal });
      }
      const credentials = await joinVideoCall(appointment.id, { signal: controller.signal });
      setVideoSession({ credentials, appointment, viewerRole: "doctor" });
    } catch (error) {
      if (error.name !== "AbortError") setVideoError(error.message);
    } finally {
      if (videoRequestRef.current === controller) videoRequestRef.current = null;
      videoActionLockRef.current = false;
      setVideoBusyId(null);
      refreshVideoStatuses();
    }
  }

  async function retryVideoJoin() {
    if (!videoSession || videoActionLockRef.current || videoBusyId !== null) return;
    videoActionLockRef.current = true;
    const current = videoSession;
    setVideoBusyId(current.appointment.id);
    setVideoError("");
    try {
      const credentials = await joinVideoCall(current.appointment.id);
      setVideoSession({ ...current, credentials });
      return true;
    } catch (error) {
      setVideoError(error.message);
      return false;
    } finally {
      videoActionLockRef.current = false;
      setVideoBusyId(null);
      refreshVideoStatuses();
    }
  }

  async function endConsultation() {
    if (!videoSession || videoActionLockRef.current || videoBusyId !== null) return;
    videoActionLockRef.current = true;
    const current = videoSession;
    setVideoBusyId(current.appointment.id);
    setVideoError("");
    try {
      const result = await endVideoCall(current.appointment.id);
      setVideoSession(null);
      setVideoNotice(result.status === "ending"
        ? "Consultation ended request accepted. Cleanup is still pending."
        : "Consultation ended for both participants.");
      refreshVideoStatuses();
      await loadAppointments();
    } catch (error) {
      setVideoError(error.message);
    } finally {
      videoActionLockRef.current = false;
      setVideoBusyId(null);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", background: C.paper, fontFamily: sans, color: C.ink }}>
      <div style={{ display: "flex", minHeight: 680 }}>
        <aside style={{ width: 320, flexShrink: 0, background: C.panel, borderRight: `1px solid ${C.line}`, padding: "22px 0" }}>
          <div style={{ padding: "0 20px", marginBottom: 16 }}>
            <div style={{ fontFamily: serif, fontSize: 19, fontWeight: 600, marginBottom: 8 }}>Appointments</div>
            <div style={{ fontSize: 12.5, color: C.inkSoft }}>
              {loading ? "Loading assigned appointments…" : `${appointments.length} assigned appointment${appointments.length === 1 ? "" : "s"}`}
            </div>
          </div>

          {loading && <div role="status" style={{ padding: "18px 20px", color: C.inkSoft, fontSize: 13 }}>Loading appointments…</div>}
          {loadError && <div role="alert" style={{ padding: "12px 20px", color: C.signal, fontSize: 13 }}>
            Could not load appointments: {loadError}
            <button onClick={loadAppointments} style={{ ...btn.ghost, display: "block", padding: "6px 0" }}>Retry</button>
          </div>}
          {!loading && !loadError && appointments.length === 0 && <div style={{ padding: "18px 20px", color: C.inkSoft, fontSize: 13 }}>No appointments are assigned to your account.</div>}

          {!loading && !loadError && orderedAppointments.map((appointment) => {
            const active = selected?.id === appointment.id;
            const badge = appointmentStatusStyle(appointment.status);
            return (
              <button key={appointment.id} onClick={() => setSelectedId(appointment.id)} style={{
                width: "100%", display: "flex", alignItems: "center", gap: 11, textAlign: "left",
                padding: "12px 20px", cursor: "pointer", background: active ? C.paperDim : "transparent",
                border: "none", borderLeft: `3px solid ${active ? C.teal : "transparent"}`, color: C.ink,
              }}>
                <Avatar initials={appointment.patient.name.split(" ").map((part) => part[0]).slice(0, 2).join("")} size={36} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: "block", fontSize: 13.5, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{appointment.patient.name}</span>
                  <span style={{ display: "block", fontSize: 11.5, color: C.inkSoft, marginTop: 3 }}>{formatAppointmentDate(appointment.appointmentDateTime)}</span>
                  {appointment.status === "booked" && <span style={{ display: "block", fontSize: 10.5, color: C.tealDark, marginTop: 3 }}>{videoStatusLabel(appointment.id)}</span>}
                </span>
                <Badge bg={badge.bg} fg={badge.fg}>{appointment.status}</Badge>
              </button>
            );
          })}
        </aside>

        <main style={{ flex: 1, minWidth: 0, padding: "26px 34px" }}>
          <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16, marginBottom: 24 }}>
            <div>
              <div style={{ fontFamily: serif, fontSize: 24, fontWeight: 600 }}>Doctor dashboard</div>
              <div style={{ fontSize: 13, color: C.inkSoft, marginTop: 4 }}>Appointment and patient information from your assigned bookings</div>
            </div>
            <button onClick={loadAppointments} disabled={loading} style={withIcon(btn.outline)}><RefreshCw size={14} /> Refresh</button>
          </div>

          {actionError && <div role="alert" style={{ color: C.signal, fontSize: 13, marginBottom: 16 }}>Could not update appointment: {actionError}</div>}
          {actionSuccess && <div role="status" style={{ color: C.tealDark, fontSize: 13, marginBottom: 16 }}>{actionSuccess}</div>}
          {videoError && <div role="alert" style={{ color: C.signal, fontSize: 13, marginBottom: 16 }}>Video consultation: {videoError}</div>}
          {videoNotice && <div role="status" style={{ color: C.tealDark, fontSize: 13, marginBottom: 16 }}>{videoNotice}</div>}
          {selected?.status === "booked" && videoStatusErrors[selected.id] && <div role="alert" style={{ color: C.signal, fontSize: 13, marginBottom: 16 }}>
            Could not check consultation status: {videoStatusErrors[selected.id]} <button onClick={refreshVideoStatuses} style={{ ...btn.ghost, padding: 4 }}>Retry</button>
          </div>}

          {selected && !loadError && (
            <section style={{ background: C.panel, border: `1px solid ${C.line}`, borderRadius: 12, padding: "22px 24px", maxWidth: 760 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 22 }}>
                <Avatar initials={selected.patient.name.split(" ").map((part) => part[0]).slice(0, 2).join("")} size={52} />
                <div style={{ flex: 1 }}>
                  <div style={{ fontFamily: serif, fontSize: 21, fontWeight: 600 }}>{selected.patient.name}</div>
                  <div style={{ color: C.inkSoft, fontSize: 12.5, marginTop: 3 }}>Patient account ID: {selected.patient.id}</div>
                </div>
                {(() => { const badge = appointmentStatusStyle(selected.status); return <Badge bg={badge.bg} fg={badge.fg}>{selected.status}</Badge>; })()}
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12, marginBottom: 18 }}>
                <div style={{ background: C.paperDim, borderRadius: 9, padding: "13px 15px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 7, color: C.inkSoft, fontSize: 12, marginBottom: 6 }}><CalendarDays size={14} /> Appointment time</div>
                  <div style={{ fontSize: 13.5, fontWeight: 600 }}>{formatAppointmentDate(selected.appointmentDateTime)}</div>
                </div>
                <div style={{ background: C.paperDim, borderRadius: 9, padding: "13px 15px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 7, color: C.inkSoft, fontSize: 12, marginBottom: 6 }}><Clock size={14} /> Appointment ID</div>
                  <div style={{ fontSize: 13.5, fontWeight: 600 }}>#{selected.id}</div>
                </div>
              </div>

              <div style={{ fontSize: 13, color: C.inkSoft, marginBottom: 20 }}>
                <strong style={{ color: C.ink }}>Reason:</strong> {selected.reason || "No reason provided"}
              </div>
              <div style={{ borderTop: `1px solid ${C.line}`, paddingTop: 14, fontSize: 12.5, color: C.inkSoft, marginBottom: 18 }}>
                This view contains appointment information only. Clinical history and vitals are not included in the appointment API.
              </div>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                {selected.status === "booked" && <button onClick={() => completeAppointment(selected.id)} disabled={updatingId === selected.id} style={{ ...withIcon(btn.primary), opacity: updatingId === selected.id ? 0.65 : 1 }}>
                  <CheckCircle2 size={15} /> {updatingId === selected.id ? "Updating…" : "Mark completed"}
                </button>}
                {selected.status === "booked" && (
                  <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                    {appointmentVideoStatus(selected.id) === "not_started" && <button
                      onClick={() => handleVideoAction(selected)}
                      disabled={videoBusyId !== null}
                      style={withIcon(btn.primary)}
                    ><Video size={15} /> {videoBusyId === selected.id ? "Preparing consultation…" : "Start consultation"}</button>}
                    {appointmentVideoStatus(selected.id) === "active" && <button
                      onClick={() => handleVideoAction(selected)}
                      disabled={videoBusyId !== null}
                      style={withIcon(btn.primary)}
                    ><Video size={15} /> {videoBusyId === selected.id ? "Joining…" : "Join consultation"}</button>}
                    {["checking", "creating", "ending", "ended"].includes(appointmentVideoStatus(selected.id)) && (
                      <span role="status" style={{ color: C.inkSoft, fontSize: 13 }}>{videoStatusLabel(selected.id)}</span>
                    )}
                  </div>
                )}
              </div>
            </section>
          )}

          {!loading && !loadError && appointments.length === 0 && <div style={{ background: C.panel, border: `1px solid ${C.line}`, borderRadius: 12, padding: 22, color: C.inkSoft, fontSize: 13.5 }}>When an appointment is booked with you, it will appear here.</div>}
        </main>
      </div>
      <AppFooterBar />
      {videoSession && <React.Suspense fallback={<div role="status">Loading secure video controls…</div>}><VideoConsultation
        credentials={videoSession.credentials}
        appointment={videoSession.appointment}
        viewerRole="doctor"
        onClose={() => {
          setVideoSession(null);
          setVideoError("");
          refreshVideoStatuses();
        }}
        onEnd={endConsultation}
        onRetry={retryVideoJoin}
      /></React.Suspense>}
    </div>
  );
}
