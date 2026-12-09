import logoImg from "../assets/logo.jpg";
import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  AreaChart, Area, LineChart, Line, ResponsiveContainer, XAxis, YAxis, Tooltip,
} from "recharts";
import {
  Heart, Droplet, Thermometer, Activity, Bell, Pill, MessageSquare, Users, User,
  Search, ChevronRight, Send, AlertTriangle, CheckCircle2, Stethoscope,
  Video, ShoppingBag, ClipboardList, TrendingUp, Home, Settings, LogOut,
  Sparkles, FileText, Building2, UserPlus,
  Calendar, CalendarDays, Wrench, Package, Truck, MapPin, BarChart3, Filter, PlusCircle,
  ChevronDown, Boxes, AlertCircle, Clock, Circle, RefreshCw, ShieldCheck,
  ToggleLeft, ToggleRight, Check, X, ArrowLeft, Mic, MicOff, CameraOff,
  PhoneOff, Mail, Phone, Pencil, Trash2, Lock, ClipboardCheck, Eye,
} from "lucide-react";

import {
  C, serif, sans, useFonts, btn, withIcon, inputStyle, Field, TextField, TextAreaField, SelectField, BackBar, Modal, Tabs, genTrend, patients, statusColor, statusBg, statusLabel, initialMedications, initialAlerts, aiSuggestions, aiRespond, departments, genBeds, beds, bedStatusColor, equipment, equipStatusColor, equipStatusBg, initialInventory, invStatusColor, invStatusBg, invStatusLabel, invStatusOf, orders, orderStatusColor, orderStatusBg, orderStatusLabel, deliverySteps, orderStepIndex, ecgPath, Waveform, Sparkline, Badge, Avatar, IconBtn, AppFooterBar
} from '../components/Shared';
import { bookAppointment, fetchAppointments, fetchDoctors, setAppointmentStatus } from "../api/appointments";
import { joinVideoCall } from "../api/video.js";
import { useVideoCallStatuses } from "../hooks/useVideoCallStatuses.js";
const VideoConsultation = React.lazy(() => import("../components/video/VideoConsultation.jsx")
  .then((module) => ({ default: module.VideoConsultation })));




export function VitalCard({ icon: Icon, label, value, unit, trend, color, status }) {
  return (
    <div style={{ background: C.panel, border: `1px solid ${C.line}`, borderRadius: 12, padding: "18px 20px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 10 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Icon size={16} color={color} strokeWidth={2} />
          <span style={{ fontSize: 13, color: C.inkSoft, fontFamily: sans }}>{label}</span>
        </div>
        {status && <div style={{ width: 7, height: 7, borderRadius: "50%", background: status === "high" ? C.signal : C.teal }} />}
      </div>
      <div style={{ fontFamily: serif, fontSize: 28, fontWeight: 600, marginBottom: 8 }}>
        {value}<span style={{ fontSize: 13, fontWeight: 400, color: C.inkSoft, fontFamily: sans, marginLeft: 3 }}>{unit}</span>
      </div>
      <Sparkline data={trend} color={color} />
    </div>
  );
}

export function MedicationStatusBadge({ status }) {
  if (status === "taken") return <Badge bg={C.tealPale} fg={C.tealDark}>Taken</Badge>;
  if (status === "missed") return <Badge bg={C.signalPale} fg={C.signal}>Missed</Badge>;
  return <Badge bg={C.paperDim} fg={C.inkSoft}>Upcoming</Badge>;
}

export function MedicationsPage({ meds, setMeds, filter, setFilter }) {
  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState({ name: "", dose: "", freq: "Once daily", time: "" });
  const filtered = filter === "All" ? meds : meds.filter((m) => m.status === filter.toLowerCase());
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
        <Tabs options={["All", "Taken", "Upcoming", "Missed"]} active={filter} onChange={setFilter} />
        <button onClick={() => setAddOpen(true)} style={withIcon(btn.primary)}><PlusCircle size={15} /> Add medication</button>
      </div>

      {addOpen && (
        <Modal title="Add a medication" onClose={() => setAddOpen(false)} width={420}>
          <TextField label="Medicine name" placeholder="e.g. Losartan" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <TextField label="Dosage" placeholder="e.g. 50mg" half value={form.dose} onChange={(e) => setForm({ ...form, dose: e.target.value })} />
          <TextField label="Time" type="time" half value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} />
          <SelectField label="Frequency" options={["Once daily", "Twice daily", "Three times daily", "As needed"]} value={form.freq} onChange={(e) => setForm({ ...form, freq: e.target.value })} />
          <button style={{ ...btn.primary, width: "100%", marginTop: 6 }} onClick={() => {
            if (!form.name) return;
            setMeds([...meds, { id: Date.now(), name: form.name, dose: form.dose || "\u2014", freq: form.freq, time: form.time || "\u2014", status: "upcoming" }]);
            setForm({ name: "", dose: "", freq: "Once daily", time: "" });
            setAddOpen(false);
          }}>Save medication</button>
        </Modal>
      )}

      <div style={{ background: C.panel, border: `1px solid ${C.line}`, borderRadius: 12, padding: "6px 22px" }}>
        {filtered.length === 0 && <div style={{ padding: "24px 0", color: C.inkSoft, fontSize: 13.5 }}>No medications in this filter.</div>}
        {filtered.map((m, i) => (
          <div key={m.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "15px 0", borderTop: i > 0 ? `1px solid ${C.line}` : "none" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
              <div style={{ width: 34, height: 34, borderRadius: 8, background: C.tealPale, display: "flex", alignItems: "center", justifyContent: "center" }}>
                <Pill size={15} color={C.tealDark} strokeWidth={1.8} />
              </div>
              <div>
                <div style={{ fontSize: 14, fontWeight: 600 }}>{m.name} <span style={{ fontWeight: 400, color: C.inkSoft }}>&middot; {m.dose}</span></div>
                <div style={{ fontSize: 12.5, color: C.inkSoft }}>{m.freq} &middot; {m.time}</div>
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              {m.status !== "taken" && (
                <button onClick={() => setMeds(meds.map((x) => x.id === m.id ? { ...x, status: "taken" } : x))} style={{ ...btn.outline, padding: "6px 12px", fontSize: 12.5 }}>Mark taken</button>
              )}
              <MedicationStatusBadge status={m.status} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ConsultationsPage() {
  const [bookOpen, setBookOpen] = useState(false);
  const [form, setForm] = useState({ doctorId: "", date: "", time: "", reason: "" });
  const [doctors, setDoctors] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [doctorsLoading, setDoctorsLoading] = useState(true);
  const [appointmentsLoading, setAppointmentsLoading] = useState(true);
  const [doctorsError, setDoctorsError] = useState("");
  const [appointmentsError, setAppointmentsError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [actionError, setActionError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [actionId, setActionId] = useState(null);
  const [videoBusyId, setVideoBusyId] = useState(null);
  const [videoError, setVideoError] = useState("");
  const [videoSession, setVideoSession] = useState(null);
  const videoRequestRef = useRef(null);
  const videoActionLockRef = useRef(false);
  const { statuses: videoStatuses, errors: videoStatusErrors, refresh: refreshVideoStatuses } = useVideoCallStatuses(appointments, videoBusyId);

  useEffect(() => () => videoRequestRef.current?.abort(), []);

  useEffect(() => {
    let active = true;
    fetchDoctors()
      .then((items) => { if (active) { setDoctors(items); setDoctorsError(""); } })
      .catch((error) => { if (active) setDoctorsError(error.message); })
      .finally(() => { if (active) setDoctorsLoading(false); });
    fetchAppointments()
      .then((items) => { if (active) { setAppointments(items); setAppointmentsError(""); } })
      .catch((error) => { if (active) setAppointmentsError(error.message); })
      .finally(() => { if (active) setAppointmentsLoading(false); });
    return () => { active = false; };
  }, []);

  async function reloadAppointments() {
    setAppointmentsLoading(true);
    setAppointmentsError("");
    try {
      setAppointments(await fetchAppointments());
    } catch (error) {
      setAppointmentsError(error.message);
      throw error;
    } finally {
      setAppointmentsLoading(false);
    }
  }

  async function submitBooking(event) {
    event.preventDefault();
    setSubmitError("");
    setSuccessMessage("");
    if (!form.doctorId || !form.date || !form.time) {
      setSubmitError("Choose a doctor, date and time before booking.");
      return;
    }

    const localDateTime = new Date(`${form.date}T${form.time}`);
    if (!Number.isFinite(localDateTime.getTime()) || localDateTime <= new Date()) {
      setSubmitError("Choose a valid future date and time.");
      return;
    }
    if (
      localDateTime.getFullYear() !== Number(form.date.slice(0, 4)) ||
      localDateTime.getMonth() + 1 !== Number(form.date.slice(5, 7)) ||
      localDateTime.getDate() !== Number(form.date.slice(8, 10)) ||
      `${String(localDateTime.getHours()).padStart(2, "0")}:${String(localDateTime.getMinutes()).padStart(2, "0")}` !== form.time
    ) {
      setSubmitError("That local date and time is not valid. Choose another time.");
      return;
    }

    setSubmitting(true);
    try {
      await bookAppointment({
        doctorId: Number(form.doctorId),
        appointmentDateTime: localDateTime.toISOString(),
        reason: form.reason.trim() || undefined,
      });
      setSuccessMessage("Appointment booked successfully.");
      setBookOpen(false);
      setForm({ doctorId: "", date: "", time: "", reason: "" });
      try {
        await reloadAppointments();
      } catch {
        // The booking succeeded; the list error remains visible with a retry option.
      }
    } catch (error) {
      setSubmitError(error.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function cancelAppointment(appointmentId) {
    setActionId(appointmentId);
    setActionError("");
    setSuccessMessage("");
    try {
      const result = await setAppointmentStatus(appointmentId, "cancelled");
      setSuccessMessage(result?.videoCleanupPending
        ? "Appointment cancelled. Video call cleanup is still pending."
        : "Appointment cancelled.");
      await reloadAppointments();
    } catch (error) {
      setActionError(error.message);
    } finally {
      setActionId(null);
    }
  }

  function videoStatusLabel(appointmentId) {
    if (videoStatusErrors[appointmentId]) return "Unable to check consultation status";
    return ({
      checking: "Checking consultation status…",
      not_started: "Waiting for doctor",
      creating: "Preparing consultation...",
      active: "Consultation active",
      ending: "Consultation is ending...",
      ended: "Consultation ended",
    })[videoStatuses[appointmentId] || "checking"];
  }

  function renderVideoAction(appointment) {
    if (appointment.status !== "booked") return null;
    const status = videoStatuses[appointment.id] || "checking";
    const hasError = Boolean(videoStatusErrors[appointment.id]);
    return (
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <span role={hasError ? "alert" : "status"} style={{ color: hasError ? C.signal : C.inkSoft, fontSize: 12.5 }}>
          {videoStatusLabel(appointment.id)}
        </span>
        {hasError && <button onClick={refreshVideoStatuses} style={{ ...btn.ghost, padding: "5px 7px", fontSize: 12 }}>Retry</button>}
        {!hasError && status === "active" && <button
          disabled={videoBusyId !== null}
          onClick={() => joinConsultation(appointment)}
          style={{ ...withIcon(btn.primary), padding: "8px 12px", opacity: videoBusyId !== null ? 0.65 : 1 }}
        ><Video size={14} /> {videoBusyId === appointment.id ? "Joining…" : "Join video consultation"}</button>}
      </div>
    );
  }

  async function joinConsultation(appointment) {
    if (videoActionLockRef.current || videoBusyId !== null || videoStatusErrors[appointment.id] || videoStatuses[appointment.id] !== "active") return;
    videoActionLockRef.current = true;
    const controller = new AbortController();
    videoRequestRef.current?.abort();
    videoRequestRef.current = controller;
    setVideoBusyId(appointment.id);
    setVideoError("");
    try {
      const credentials = await joinVideoCall(appointment.id, { signal: controller.signal });
      setVideoSession({ credentials, appointment, viewerRole: "patient" });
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

  const upcoming = appointments
    .filter((appointment) => appointment.status === "booked" && new Date(appointment.appointmentDateTime).getTime() >= Date.now())
    .sort((a, b) => new Date(a.appointmentDateTime) - new Date(b.appointmentDateTime));
  const past = appointments.filter((appointment) => !upcoming.includes(appointment));
  const formatDateTime = (value) => {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "Date unavailable" : date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  };
  const statusStyle = (status) => status === "completed"
    ? { bg: C.tealPale, fg: C.tealDark }
    : status === "cancelled"
      ? { bg: C.signalPale, fg: C.signal }
      : { bg: C.amberPale, fg: C.amber };

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 18, flexWrap: "wrap" }}>
        <div style={{ fontSize: 13, color: C.inkSoft }}>Appointments are linked to your account.</div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button onClick={refreshVideoStatuses} disabled={appointmentsLoading || appointments.length === 0} style={{ ...btn.ghost, padding: "8px 10px" }}>Refresh consultation status</button>
          <button onClick={() => { setSubmitError(""); setBookOpen(true); }} disabled={doctorsLoading || !!doctorsError || doctors.length === 0} style={{ ...withIcon(btn.primary), opacity: doctorsLoading || !!doctorsError || doctors.length === 0 ? 0.55 : 1 }}><PlusCircle size={15} /> Book a consultation</button>
        </div>
      </div>

      {doctorsLoading && <div role="status" style={{ color: C.inkSoft, fontSize: 13, marginBottom: 14 }}>Loading registered doctors…</div>}
      {doctorsError && <div role="alert" style={{ color: C.signal, fontSize: 13, marginBottom: 14 }}>Could not load doctors: {doctorsError} <button onClick={() => { setDoctorsLoading(true); setDoctorsError(""); fetchDoctors().then(setDoctors).catch((error) => setDoctorsError(error.message)).finally(() => setDoctorsLoading(false)); }} style={{ ...btn.ghost, padding: 4 }}>Retry</button></div>}
      {!doctorsLoading && !doctorsError && doctors.length === 0 && <div style={{ color: C.inkSoft, fontSize: 13, marginBottom: 14 }}>No registered doctors are available to book right now.</div>}
      {successMessage && <div role="status" style={{ color: C.tealDark, fontSize: 13, marginBottom: 14 }}>{successMessage}</div>}
      {actionError && <div role="alert" style={{ color: C.signal, fontSize: 13, marginBottom: 14 }}>Could not update appointment: {actionError}</div>}
      {videoError && <div role="alert" style={{ color: C.signal, fontSize: 13, marginBottom: 14 }}>Video consultation: {videoError}</div>}

      {bookOpen && (
        <Modal title="Book a consultation" onClose={() => { if (!submitting) setBookOpen(false); }} width={440}>
          <form onSubmit={submitBooking}>
            <Field label="Doctor">
              <select required style={inputStyle} value={form.doctorId} onChange={(e) => setForm({ ...form, doctorId: e.target.value })}>
                <option value="">Select a registered doctor</option>
                {doctors.map((doctor) => <option key={doctor.id} value={doctor.id}>{doctor.name}</option>)}
              </select>
            </Field>
            <TextField label="Date" type="date" half required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
            <TextField label="Time" type="time" half required value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} />
            <TextAreaField label="Reason for visit" placeholder="Briefly describe what you'd like to discuss" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
            {submitError && <div role="alert" style={{ color: C.signal, fontSize: 13, marginBottom: 12 }}>{submitError}</div>}
            <div style={{ display: "flex", gap: 10, marginTop: 6 }}>
              <button type="button" disabled={submitting} onClick={() => setBookOpen(false)} style={btn.outline}>Cancel</button>
              <button type="submit" disabled={submitting || doctors.length === 0} style={{ ...btn.primary, flex: 1, opacity: submitting ? 0.65 : 1 }}>{submitting ? "Booking…" : "Confirm booking"}</button>
            </div>
          </form>
        </Modal>
      )}

      <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 12 }}>Upcoming</div>
      <div style={{ background: C.panel, border: `1px solid ${C.line}`, borderRadius: 12, padding: "6px 22px", marginBottom: 26 }}>
        {appointmentsLoading && <div role="status" style={{ padding: "20px 0", color: C.inkSoft, fontSize: 13.5 }}>Loading appointments…</div>}
        {appointmentsError && <div role="alert" style={{ padding: "20px 0", color: C.signal, fontSize: 13.5 }}>Could not load appointments: {appointmentsError} <button onClick={() => reloadAppointments().catch(() => {})} style={{ ...btn.ghost, padding: 4 }}>Retry</button></div>}
        {!appointmentsLoading && !appointmentsError && upcoming.length === 0 && <div style={{ padding: "20px 0", color: C.inkSoft, fontSize: 13.5 }}>No upcoming booked appointments.</div>}
        {!appointmentsLoading && !appointmentsError && upcoming.map((appointment, i) => (
          <div key={appointment.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14, padding: "15px 0", borderTop: i > 0 ? `1px solid ${C.line}` : "none" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
              <Avatar initials={appointment.doctor.name.split(" ").map((part) => part[0]).slice(0, 2).join("")} />
              <div>
                <div style={{ fontSize: 14, fontWeight: 600 }}>{appointment.doctor.name}</div>
                <div style={{ fontSize: 12.5, color: C.inkSoft }}>{formatDateTime(appointment.appointmentDateTime)} &middot; Appointment #{appointment.id}</div>
                {appointment.reason && <div style={{ fontSize: 12.5, color: C.inkSoft, marginTop: 3 }}>{appointment.reason}</div>}
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", justifyContent: "flex-end" }}>
              <Badge bg={statusStyle(appointment.status).bg} fg={statusStyle(appointment.status).fg}>{appointment.status}</Badge>
              {renderVideoAction(appointment)}
              <button disabled={actionId !== null} onClick={() => cancelAppointment(appointment.id)} style={{ ...btn.outline, padding: "8px 12px", color: C.signal }}>{actionId === appointment.id ? "Cancelling…" : "Cancel"}</button>
            </div>
          </div>
        ))}
      </div>

      <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 12 }}>Past</div>
      <div style={{ background: C.panel, border: `1px solid ${C.line}`, borderRadius: 12, padding: "6px 22px" }}>
        {!appointmentsLoading && !appointmentsError && past.length === 0 && <div style={{ padding: "20px 0", color: C.inkSoft, fontSize: 13.5 }}>No past or cancelled appointments.</div>}
        {!appointmentsLoading && !appointmentsError && past.map((appointment, i) => (
          <div key={appointment.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "15px 0", borderTop: i > 0 ? `1px solid ${C.line}` : "none" }}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 600 }}>{appointment.doctor.name}</div>
              <div style={{ fontSize: 12.5, color: C.inkSoft }}>{formatDateTime(appointment.appointmentDateTime)} &middot; Appointment #{appointment.id}</div>
              {appointment.reason && <div style={{ fontSize: 12.5, color: C.inkSoft, marginTop: 3 }}>{appointment.reason}</div>}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", justifyContent: "flex-end" }}>
              <Badge bg={statusStyle(appointment.status).bg} fg={statusStyle(appointment.status).fg}>{appointment.status}</Badge>
              {renderVideoAction(appointment)}
              {appointment.status === "booked" && <button disabled={actionId !== null} onClick={() => cancelAppointment(appointment.id)} style={{ ...btn.outline, padding: "7px 10px", color: C.signal }}>{actionId === appointment.id ? "Cancelling…" : "Cancel"}</button>}
            </div>
          </div>
        ))}
      </div>
    {videoSession && <React.Suspense fallback={<div role="status">Loading secure video controls…</div>}><VideoConsultation
      credentials={videoSession.credentials}
      appointment={videoSession.appointment}
      viewerRole="patient"
      onClose={() => {
        setVideoSession(null);
        setVideoError("");
        refreshVideoStatuses();
      }}
      onRetry={retryVideoJoin}
    /></React.Suspense>}
    </div>
  );
}

export function PharmacyPatientPage() {
  const myOrders = orders.filter((o) => o.patient === "Ananya Roy");
  const [cart, setCart] = useState({});
  return (
    <div>
      <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 12 }}>Browse medicines</div>
      <div style={{ background: C.panel, border: `1px solid ${C.line}`, borderRadius: 12, padding: "6px 22px", marginBottom: 26 }}>
        {initialInventory.map((it, i) => {
          const st = invStatusOf(it.stock, it.threshold);
          const inCart = cart[it.name];
          return (
            <div key={it.name} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 0", borderTop: i > 0 ? `1px solid ${C.line}` : "none" }}>
              <div>
                <div style={{ fontSize: 14, fontWeight: 600 }}>{it.name}</div>
                <div style={{ fontSize: 12, color: C.inkSoft }}>Ships from nearest partner pharmacy</div>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <Badge bg={invStatusBg[st]} fg={invStatusColor[st]}>{invStatusLabel[st]}</Badge>
                <button disabled={st === "out"} onClick={() => setCart({ ...cart, [it.name]: true })} style={{ ...btn.outline, padding: "7px 14px", fontSize: 12.5, opacity: st === "out" ? 0.5 : 1, cursor: st === "out" ? "not-allowed" : "pointer" }}>
                  {inCart ? "Added" : "Order"}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 12 }}>Your orders</div>
      <div style={{ background: C.panel, border: `1px solid ${C.line}`, borderRadius: 12, padding: "20px 22px" }}>
        {myOrders.map((o, i) => (
          <div key={o.id} style={{ padding: "12px 0", borderTop: i > 0 ? `1px solid ${C.line}` : "none" }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 10 }}>
              <div>
                <div style={{ fontSize: 13.5, fontWeight: 600 }}>{o.id}</div>
                <div style={{ fontSize: 12, color: C.inkSoft }}>{o.items}</div>
              </div>
              <Badge bg={orderStatusBg[o.status]} fg={orderStatusColor[o.status]}>{orderStatusLabel[o.status]}</Badge>
            </div>
            <div style={{ display: "flex", alignItems: "center" }}>
              {deliverySteps.map((s, si) => {
                const done = si <= orderStepIndex[o.status];
                return (
                  <React.Fragment key={s}>
                    <div style={{ width: 16, height: 16, borderRadius: "50%", background: done ? C.teal : C.paperDim, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                      {done && <Check size={9} color="#fff" strokeWidth={3} />}
                    </div>
                    {si < deliverySteps.length - 1 && <div style={{ flex: 1, height: 2, background: si < orderStepIndex[o.status] ? C.teal : C.line }} />}
                  </React.Fragment>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AIAssistantPage({ chat, setChat }) {
  const [input, setInput] = useState("");
  const endRef = useRef(null);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [chat]);

  function send(text) {
    const q = (text ?? input).trim();
    if (!q) return;
    setChat((c) => [...c, { role: "user", text: q }]);
    setInput("");
    setTimeout(() => setChat((c) => [...c, { role: "ai", text: aiRespond(q) }]), 500);
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", height: 520, background: C.panel, border: `1px solid ${C.line}`, borderRadius: 12 }}>
      <div style={{ padding: "16px 20px", borderBottom: `1px solid ${C.line}`, display: "flex", alignItems: "center", gap: 9 }}>
        <Sparkles size={16} color={C.tealDark} />
        <span style={{ fontSize: 14.5, fontWeight: 600 }}>Ask HumaNex</span>
      </div>
      <div style={{ flex: 1, overflowY: "auto", padding: "18px 20px", display: "flex", flexDirection: "column", gap: 12 }}>
        {chat.map((m, i) => (
          <div key={i} style={{ display: "flex", justifyContent: m.role === "user" ? "flex-end" : "flex-start" }}>
            {m.role === "ai" && (
              <div style={{ width: 24, height: 24, borderRadius: "50%", background: C.tealPale, display: "flex", alignItems: "center", justifyContent: "center", marginRight: 8, flexShrink: 0 }}>
                <Sparkles size={12} color={C.tealDark} />
              </div>
            )}
            <div style={{
              background: m.role === "user" ? C.ink : C.paperDim, color: m.role === "user" ? "#fff" : C.ink,
              borderRadius: m.role === "user" ? "12px 12px 2px 12px" : "12px 12px 12px 2px", padding: "10px 15px", fontSize: 13.5, lineHeight: 1.55, maxWidth: 400,
            }}>{m.text}</div>
          </div>
        ))}
        <div ref={endRef} />
      </div>
      <div style={{ padding: "12px 16px", borderTop: `1px solid ${C.line}` }}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
          {aiSuggestions.map((s) => (
            <span key={s} onClick={() => send(s)} style={{ fontSize: 12, color: C.tealDark, background: C.tealPale, padding: "5px 11px", borderRadius: 20, cursor: "pointer" }}>{s}</span>
          ))}
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <input value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => e.key === "Enter" && send()} placeholder="Ask about your health record" style={{ ...inputStyle, flex: 1 }} />
          <button onClick={() => send()} style={{ width: 38, height: 38, borderRadius: 8, border: "none", background: C.teal, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", flexShrink: 0 }}>
            <Send size={15} color="#fff" />
          </button>
        </div>
      </div>
    </div>
  );
}

export function SettingsPage() {
  const [notif, setNotif] = useState({ critical: true, reminders: true, weekly: false });
  const [thresh, setThresh] = useState({ hrHigh: 110, hrLow: 50, spo2Low: 94, bpHigh: 140 });
  return (
    <div style={{ maxWidth: 640 }}>
      <div style={{ background: C.panel, border: `1px solid ${C.line}`, borderRadius: 12, padding: "20px 22px", marginBottom: 16 }}>
        <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 16 }}>Profile information</div>
        <div>
          <TextField label="Full name" half defaultValue="Ananya Roy" />
          <TextField label="Email" half defaultValue="ananya.roy@mail.com" />
          <TextField label="Phone" half defaultValue="+91 98300 11223" />
          <TextField label="Date of birth" half defaultValue="14 Mar 1997" />
        </div>
        <button style={withIcon(btn.outline)}><Check size={14} /> Save changes</button>
      </div>

      <div style={{ background: C.panel, border: `1px solid ${C.line}`, borderRadius: 12, padding: "20px 22px", marginBottom: 16 }}>
        <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 16 }}>Notification preferences</div>
        {[["critical", "Critical vital alerts"], ["reminders", "Medication reminders"], ["weekly", "Weekly health summary email"]].map(([k, l]) => (
          <div key={k} onClick={() => setNotif({ ...notif, [k]: !notif[k] })} style={{ display: "flex", alignItems: "center", gap: 10, padding: "9px 0", cursor: "pointer" }}>
            {notif[k] ? <ToggleRight size={30} color={C.teal} /> : <ToggleLeft size={30} color={C.inkSoft} />}
            <span style={{ fontSize: 13.5 }}>{l}</span>
          </div>
        ))}
      </div>

      <div style={{ background: C.panel, border: `1px solid ${C.line}`, borderRadius: 12, padding: "20px 22px", marginBottom: 16 }}>
        <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 4 }}>Vital reading thresholds</div>
        <div style={{ fontSize: 12.5, color: C.inkSoft, marginBottom: 16 }}>Alerts are generated when a reading crosses these configured limits.</div>
        <div>
          <TextField label="Heart rate, high (bpm)" half type="number" value={thresh.hrHigh} onChange={(e) => setThresh({ ...thresh, hrHigh: e.target.value })} />
          <TextField label="Heart rate, low (bpm)" half type="number" value={thresh.hrLow} onChange={(e) => setThresh({ ...thresh, hrLow: e.target.value })} />
          <TextField label="SpO2, low (%)" half type="number" value={thresh.spo2Low} onChange={(e) => setThresh({ ...thresh, spo2Low: e.target.value })} />
          <TextField label="Blood pressure, high (systolic)" half type="number" value={thresh.bpHigh} onChange={(e) => setThresh({ ...thresh, bpHigh: e.target.value })} />
        </div>
      </div>

      <div style={{ background: C.panel, border: `1px solid ${C.signalPale}`, borderRadius: 12, padding: "20px 22px" }}>
        <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 4, color: C.signal }}>Danger zone</div>
        <div style={{ fontSize: 12.5, color: C.inkSoft, marginBottom: 14 }}>Permanently delete your account and all associated health records.</div>
        <button style={withIcon(btn.danger)}><Trash2 size={14} /> Delete account</button>
      </div>
    </div>
  );
}

export function AlertsPage({ alerts, setAlerts, filter, setFilter }) {
  const filtered = filter === "All" ? alerts : alerts.filter((a) => a.level === filter.toLowerCase());
  return (
    <div>
      <Tabs options={["All", "Critical", "Info"]} active={filter} onChange={setFilter} />
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {filtered.map((a) => (
          <div key={a.id} style={{
            borderLeft: `3px solid ${a.level === "critical" ? C.signal : C.teal}`,
            background: a.level === "critical" ? C.signalPale : C.tealPale,
            padding: "14px 16px", borderRadius: "0 10px 10px 0", opacity: a.read ? 0.55 : 1,
            display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 14,
          }}>
            <div>
              <div style={{ display: "flex", gap: 7, marginBottom: 5, alignItems: "center" }}>
                {a.level === "critical" ? <AlertTriangle size={14} color={C.signal} /> : <CheckCircle2 size={14} color={C.tealDark} />}
                <span style={{ fontSize: 12, fontWeight: 600, color: a.level === "critical" ? C.signal : C.tealDark }}>{a.time}</span>
              </div>
              <div style={{ fontSize: 13.5, lineHeight: 1.5, color: C.ink }}>{a.text}</div>
            </div>
            {!a.read && (
              <button onClick={() => setAlerts(alerts.map((x) => x.id === a.id ? { ...x, read: true } : x))} style={{ ...btn.outline, padding: "6px 12px", fontSize: 12, flexShrink: 0 }}>Mark read</button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export function ProfilePage({ onEdit }) {
  const p = patients[0];
  const rows = [
    ["Date of birth", p.dob], ["Gender", p.gender], ["Blood group", p.bloodGroup],
    ["Phone", p.phone], ["Email", p.email], ["Address", p.address],
  ];
  return (
    <div style={{ maxWidth: 640 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 18, marginBottom: 22 }}>
        <Avatar initials={p.initials} size={64} bg={statusBg[p.status]} fg={statusColor[p.status]} />
        <div>
          <div style={{ fontFamily: serif, fontSize: 22, fontWeight: 600 }}>{p.name}</div>
          <div style={{ fontSize: 13, color: C.inkSoft }}>Patient ID: HMX-{1000 + p.id} &middot; {p.age} years</div>
        </div>
        <button style={{ ...withIcon(btn.outline), marginLeft: "auto" }}><Pencil size={13} /> Edit profile</button>
      </div>

      <div style={{ background: C.panel, border: `1px solid ${C.line}`, borderRadius: 12, padding: "20px 22px", marginBottom: 16 }}>
        <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 14 }}>Personal details</div>
        {rows.map(([l, v], i) => (
          <div key={l} style={{ display: "flex", justifyContent: "space-between", padding: "9px 0", borderTop: i > 0 ? `1px solid ${C.line}` : "none", fontSize: 13.5 }}>
            <span style={{ color: C.inkSoft }}>{l}</span><span style={{ fontWeight: 600 }}>{v}</span>
          </div>
        ))}
      </div>

      <div style={{ background: C.panel, border: `1px solid ${C.line}`, borderRadius: 12, padding: "20px 22px", marginBottom: 16 }}>
        <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 12 }}>Allergies</div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {p.allergies.map((a) => <Badge key={a} bg={C.signalPale} fg={C.signal}>{a}</Badge>)}
        </div>
      </div>

      <div style={{ background: C.panel, border: `1px solid ${C.line}`, borderRadius: 12, padding: "20px 22px" }}>
        <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 4 }}>Emergency contact</div>
        <div style={{ fontSize: 13.5, color: C.inkSoft }}>{p.emergency}</div>
      </div>
    </div>
  );
}

export function PatientDashboard({ onSignOut, user }) {
  const hrTrend = useMemo(() => genTrend(78, 4), []);
  const spo2Trend = useMemo(() => genTrend(97, 1.5), []);
  const bpTrend = useMemo(() => genTrend(120, 5), []);
  const tempTrend = useMemo(() => genTrend(98.3, 0.4), []);
  const weekTrend = useMemo(() => genTrend(78, 5, 30), []);

  const [section, setSection] = useState("overview");
  const [meds, setMeds] = useState(initialMedications);
  const [medsFilter, setMedsFilter] = useState("All");
  const [alertsList, setAlertsList] = useState(initialAlerts);
  const [alertsFilter, setAlertsFilter] = useState("All");
  const [chat, setChat] = useState([{ role: "ai", text: "Hi Ananya, ask me anything about your health record." }]);
  const [logoutConfirm, setLogoutConfirm] = useState(false);

  const unreadAlerts = alertsList.filter((a) => !a.read).length;

  const navItems = [
    { id: "overview", icon: Home, label: "Overview" },
    { id: "medications", icon: Pill, label: "Medications" },
    { id: "consultations", icon: Video, label: "Consultations" },
    { id: "pharmacy", icon: ShoppingBag, label: "Pharmacy" },
    { id: "ai", icon: MessageSquare, label: "AI assistant" },
  ];

  const pageTitles = {
    medications: ["Medications", "Your schedule, adherence and reminders"],
    consultations: ["Consultations", "Book, join and review visits with your care team"],
    pharmacy: ["Pharmacy", "Order medicine and track deliveries"],
    ai: ["AI assistant", "Ask about anything already in your record"],
    settings: ["Settings", "Account, notifications and alert thresholds"],
    alerts: ["Alerts", "Everything flagged by the analytics engine"],
    profile: ["Your profile", "Personal and medical details on file"],
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", background: C.paper, fontFamily: sans, color: C.ink }}>
    <div style={{ display: "flex", minHeight: 680 }}>
      {/* ICON RAIL */}
      <div style={{ width: 68, background: C.panel, borderRight: `1px solid ${C.line}`, display: "flex", flexDirection: "column", alignItems: "center", padding: "20px 0", gap: 6 }}>
        <img src={logoImg} alt="HumaNex Logo" style={{ width: 30, height: 30, borderRadius: 8, objectFit: "cover", marginBottom: 20 }} />
        {navItems.map((n) => (
          <IconBtn key={n.id} icon={n.icon} label={n.label} active={section === n.id} onClick={() => setSection(n.id)} />
        ))}
        <div style={{ flex: 1 }} />
        <IconBtn icon={Settings} label="Settings" active={section === "settings"} onClick={() => setSection("settings")} />
        <IconBtn icon={LogOut} label="Sign out" onClick={() => setLogoutConfirm(true)} />
      </div>

      <div style={{ flex: 1, padding: "26px 34px" }}>
        {section === "overview" ? (
          <>
            {/* TOP BAR */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 28 }}>
              <div>
                <div style={{ fontFamily: serif, fontSize: 24, fontWeight: 600 }}>Good evening, Ananya</div>
                <div style={{ fontSize: 13.5, color: C.inkSoft, marginTop: 2 }}>Thursday, September 10 &middot; your vitals are within range</div>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
                <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
                  <Search size={15} color={C.inkSoft} style={{ position: "absolute", left: 12 }} />
                  <input placeholder="Search records" style={{ width: 200, padding: "9px 12px 9px 34px", borderRadius: 8, border: `1px solid ${C.line}`, fontFamily: sans, fontSize: 13.5, outline: "none" }} />
                </div>
                <div style={{ position: "relative", cursor: "pointer" }} onClick={() => setSection("alerts")}>
                  <Bell size={19} color={C.inkSoft} strokeWidth={1.8} />
                  {unreadAlerts > 0 && <div style={{ position: "absolute", top: -3, right: -3, width: 8, height: 8, borderRadius: "50%", background: C.signal }} />}
                </div>
                <div style={{ cursor: "pointer" }} onClick={() => setSection("profile")}>
                  <Avatar initials="AR" />
                </div>
              </div>
            </div>

            {/* VITALS ROW */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 16, marginBottom: 20 }}>
              <VitalCard icon={Heart} label="Heart rate" value={78} unit="bpm" trend={hrTrend} color={C.teal} />
              <VitalCard icon={Droplet} label="Blood oxygen" value={97} unit="% SpO2" trend={spo2Trend} color={C.teal} />
              <VitalCard icon={Activity} label="Blood pressure" value={122} unit="/80 mmHg" trend={bpTrend} color={C.amber} status="high" />
              <VitalCard icon={Thermometer} label="Temperature" value={98.4} unit="\u00b0F" trend={tempTrend} color={C.teal} />
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr", gap: 16 }}>
              {/* LEFT COLUMN */}
              <div>
                <div style={{ background: C.panel, border: `1px solid ${C.line}`, borderRadius: 12, padding: "20px 22px", marginBottom: 16 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 12 }}>
                    <div style={{ fontSize: 15, fontWeight: 600 }}>Heart rate, last 30 days</div>
                    <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 13, color: C.teal, fontWeight: 600 }}>
                      <TrendingUp size={14} /> Trending steady
                    </div>
                  </div>
                  <div style={{ height: 170 }}>
                    <ResponsiveContainer>
                      <AreaChart data={weekTrend}>
                        <defs>
                          <linearGradient id="hr-fill" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor={C.teal} stopOpacity={0.18} />
                            <stop offset="100%" stopColor={C.teal} stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <XAxis dataKey="day" hide />
                        <YAxis hide domain={["dataMin - 5", "dataMax + 5"]} />
                        <Tooltip contentStyle={{ fontFamily: sans, fontSize: 12.5, border: `1px solid ${C.line}`, borderRadius: 8 }} />
                        <Area type="monotone" dataKey="value" stroke={C.teal} strokeWidth={2} fill="url(#hr-fill)" />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div style={{ background: C.panel, border: `1px solid ${C.line}`, borderRadius: 12, padding: "20px 22px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 14 }}>
                    <div style={{ fontSize: 15, fontWeight: 600 }}>Today's medication</div>
                    <span onClick={() => setSection("medications")} style={{ fontSize: 13, color: C.teal, fontWeight: 600, cursor: "pointer" }}>View schedule</span>
                  </div>
                  {meds.slice(0, 3).map((m, i) => (
                    <div key={m.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "13px 0", borderTop: i > 0 ? `1px solid ${C.line}` : "none" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                        <Pill size={16} color={C.inkSoft} strokeWidth={1.8} />
                        <div>
                          <div style={{ fontSize: 14, fontWeight: 600 }}>{m.name} <span style={{ fontWeight: 400, color: C.inkSoft }}>&middot; {m.dose}</span></div>
                          <div style={{ fontSize: 12.5, color: C.inkSoft }}>{m.time}</div>
                        </div>
                      </div>
                      <MedicationStatusBadge status={m.status} />
                    </div>
                  ))}
                </div>
              </div>

              {/* RIGHT COLUMN */}
              <div>
                <div style={{ background: C.panel, border: `1px solid ${C.line}`, borderRadius: 12, padding: "18px 20px", marginBottom: 16 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 12 }}>
                    <div style={{ fontSize: 15, fontWeight: 600 }}>Alerts</div>
                    <span onClick={() => setSection("alerts")} style={{ fontSize: 12.5, color: C.teal, fontWeight: 600, cursor: "pointer" }}>View all</span>
                  </div>
                  {alertsList.slice(0, 2).map((a, i) => (
                    <div key={a.id} style={{
                      borderLeft: `3px solid ${a.level === "critical" ? C.signal : C.teal}`,
                      background: a.level === "critical" ? C.signalPale : C.tealPale,
                      padding: "10px 12px", marginBottom: i < 1 ? 10 : 0, borderRadius: "0 8px 8px 0",
                    }}>
                      <div style={{ display: "flex", gap: 7, marginBottom: 4 }}>
                        {a.level === "critical" ? <AlertTriangle size={14} color={C.signal} /> : <CheckCircle2 size={14} color={C.tealDark} />}
                        <span style={{ fontSize: 12, fontWeight: 600, color: a.level === "critical" ? C.signal : C.tealDark }}>{a.time}</span>
                      </div>
                      <div style={{ fontSize: 13, lineHeight: 1.5, color: C.ink }}>{a.text}</div>
                    </div>
                  ))}
                </div>

                <div style={{ background: C.ink, borderRadius: 12, padding: "18px 20px", color: "#fff" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
                    <Sparkles size={15} color="#9FE1CB" />
                    <span style={{ fontSize: 14.5, fontWeight: 600 }}>Ask HumaNex</span>
                  </div>
                  <div style={{ fontSize: 13, lineHeight: 1.6, color: "#C7D6D2", marginBottom: 14 }}>
                    "What medicines are scheduled today?" &middot; "Show my recent alerts" &middot; "Summarize the last 7 days"
                  </div>
                  <button onClick={() => setSection("ai")} style={{ display: "flex", width: "100%", gap: 8, border: "none", background: C.teal, color: "#fff", padding: "10px 14px", borderRadius: 8, fontFamily: sans, fontSize: 13.5, fontWeight: 600, cursor: "pointer", alignItems: "center", justifyContent: "center" }}>
                    <MessageSquare size={14} /> Open assistant
                  </button>
                </div>
              </div>
            </div>
          </>
        ) : (
          <>
            <BackBar title={pageTitles[section][0]} sub={pageTitles[section][1]} onBack={() => setSection("overview")} />
            {section === "medications" && <MedicationsPage meds={meds} setMeds={setMeds} filter={medsFilter} setFilter={setMedsFilter} />}
            {section === "consultations" && user?.role === "patient" && <ConsultationsPage />}
            {section === "pharmacy" && <PharmacyPatientPage />}
            {section === "ai" && <AIAssistantPage chat={chat} setChat={setChat} />}
            {section === "settings" && <SettingsPage />}
            {section === "alerts" && <AlertsPage alerts={alertsList} setAlerts={setAlertsList} filter={alertsFilter} setFilter={setAlertsFilter} />}
            {section === "profile" && <ProfilePage />}
          </>
        )}
      </div>
    </div>
    <AppFooterBar />

    {logoutConfirm && (
      <Modal title="Sign out" onClose={() => setLogoutConfirm(false)} width={360}>
        <p style={{ fontSize: 13.5, color: C.inkSoft, lineHeight: 1.6, marginBottom: 20 }}>
          Are you sure you want to sign out of HumaNex? You'll need to sign in again to see your dashboard.
        </p>
        <div style={{ display: "flex", gap: 10 }}>
          <button onClick={() => setLogoutConfirm(false)} style={{ ...btn.outline, flex: 1 }}>Cancel</button>
          <button onClick={() => { setLogoutConfirm(false); onSignOut(); }} style={{ ...btn.danger, flex: 1 }}>Sign out</button>
        </div>
      </Modal>
    )}

    </div>
  );
}

import logoImg from "../assets/logo.jpg";
import { useState, useEffect, useMemo, useRef } from "react";
import {
  AreaChart, Area, ResponsiveContainer, XAxis, YAxis, Tooltip,
} from "recharts";
import {
  Heart, Droplet, Thermometer, Activity, Bell, Pill, MessageSquare,
  Search, Send, AlertTriangle, CheckCircle2,
  Video, TrendingUp, Home, Settings, LogOut,
  Sparkles,
  PlusCircle,

  ToggleLeft, ToggleRight, Check, X,
  Pencil, Trash2,
  FileText,
  FileHeart,
  FileHeartIcon,
  ClipboardPlus,
} from "lucide-react";

import {
  C, serif, sans, btn, withIcon, inputStyle, TextField, TextAreaField, SelectField, BackBar, Modal, Tabs, genTrend, patients, statusColor, statusBg, initialMedications, initialAlerts, initialConsultations, aiSuggestions, aiRespond, doctorsRoster, Sparkline, Badge, Avatar, IconBtn, CallOverlay, AppFooterBar
} from '../components/Shared';




export function VitalCard({ icon: Icon, label, value, unit, trend, color, status }) {
  return (
    <div style={{ background: C.panel, border: `1px solid ${C.line}`, borderRadius: 12, padding: "18px 20px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 10 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Icon size={16} color={color} strokeWidth={2} />
          <span style={{ fontSize: 13, color: C.inkSoft, fontFamily: sans }}>{label}</span>
        </div>
        {status && <div style={{ width: 7, height: 7, borderRadius: "50%", background: status === "high" ? C.signal : C.teal }} />}
      </div>
      <div style={{ fontFamily: serif, fontSize: 28, fontWeight: 600, marginBottom: 8 }}>
        {value}<span style={{ fontSize: 13, fontWeight: 400, color: C.inkSoft, fontFamily: sans, marginLeft: 3 }}>{unit}</span>
      </div>
      <Sparkline data={trend} color={color} />
    </div>
  );
}

export function MedicationStatusBadge({ status }) {
  if (status === "taken") return <Badge bg={C.tealPale} fg={C.tealDark}>Taken</Badge>;
  if (status === "missed") return <Badge bg={C.signalPale} fg={C.signal}>Missed</Badge>;
  return <Badge bg={C.paperDim} fg={C.inkSoft}>Upcoming</Badge>;
}

export function MedicationsPage({ meds, setMeds, filter, setFilter }) {
  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState({ name: "", dose: "", freq: "Once daily", time: "" });
  const filtered = filter === "All" ? meds : meds.filter((m) => m.status === filter.toLowerCase());
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
        <Tabs options={["All", "Taken", "Upcoming", "Missed"]} active={filter} onChange={setFilter} />
        <button onClick={() => setAddOpen(true)} style={withIcon(btn.primary)}><PlusCircle size={15} /> Add medication</button>
      </div>

      {addOpen && (
        <Modal title="Add a medication" onClose={() => setAddOpen(false)} width={420}>
          <TextField label="Medicine name" placeholder="e.g. Losartan" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <TextField label="Dosage" placeholder="e.g. 50mg" half value={form.dose} onChange={(e) => setForm({ ...form, dose: e.target.value })} />
          <TextField label="Time" type="time" half value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} />
          <SelectField label="Frequency" options={["Once daily", "Twice daily", "Three times daily", "As needed"]} value={form.freq} onChange={(e) => setForm({ ...form, freq: e.target.value })} />
          <button style={{ ...btn.primary, width: "100%", marginTop: 6 }} onClick={() => {
            if (!form.name) return;
            setMeds([...meds, { id: Date.now(), name: form.name, dose: form.dose || "\u2014", freq: form.freq, time: form.time || "\u2014", status: "upcoming" }]);
            setForm({ name: "", dose: "", freq: "Once daily", time: "" });
            setAddOpen(false);
          }}>Save medication</button>
        </Modal>
      )}

      <div style={{ background: C.panel, border: `1px solid ${C.line}`, borderRadius: 12, padding: "6px 22px" }}>
        {filtered.length === 0 && <div style={{ padding: "24px 0", color: C.inkSoft, fontSize: 13.5 }}>No medications in this filter.</div>}
        {filtered.map((m, i) => (
          <div key={m.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "15px 0", borderTop: i > 0 ? `1px solid ${C.line}` : "none" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
              <div style={{ width: 34, height: 34, borderRadius: 8, background: C.tealPale, display: "flex", alignItems: "center", justifyContent: "center" }}>
                <Pill size={15} color={C.tealDark} strokeWidth={1.8} />
              </div>
              <div>
                <div style={{ fontSize: 14, fontWeight: 600 }}>{m.name} <span style={{ fontWeight: 400, color: C.inkSoft }}>&middot; {m.dose}</span></div>
                <div style={{ fontSize: 12.5, color: C.inkSoft }}>{m.freq} &middot; {m.time}</div>
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              {m.status !== "taken" && (
                <button onClick={() => setMeds(meds.map((x) => x.id === m.id ? { ...x, status: "taken" } : x))} style={{ ...btn.outline, padding: "6px 12px", fontSize: 12.5 }}>Mark taken</button>
              )}
              <MedicationStatusBadge status={m.status} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ConsultationsPage({ data, setData, onJoinCall }) {
  const [bookOpen, setBookOpen] = useState(false);
  const [form, setForm] = useState({ doctor: doctorsRoster[0].name, date: "", time: "", reason: "" });
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 18 }}>
        <button onClick={() => setBookOpen(true)} style={withIcon(btn.primary)}><PlusCircle size={15} /> Book a consultation</button>
      </div>

      {bookOpen && (
        <Modal title="Book a consultation" onClose={() => setBookOpen(false)} width={440}>
          <SelectField label="Doctor" options={doctorsRoster.map((d) => d.name)} value={form.doctor} onChange={(e) => setForm({ ...form, doctor: e.target.value })} />
          <TextField label="Date" type="date" half value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
          <TextField label="Time" type="time" half value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} />
          <TextAreaField label="Reason for visit" placeholder="Briefly describe what you'd like to discuss" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
          <button style={{ ...btn.primary, width: "100%", marginTop: 6 }} onClick={() => {
            const doc = doctorsRoster.find((d) => d.name === form.doctor);
            setData({ ...data, upcoming: [...data.upcoming, { id: Date.now(), doctor: form.doctor, dept: doc ? doc.dept : "", date: form.date || "TBD", time: form.time || "TBD", mode: "Video" }] });
            setBookOpen(false);
          }}>Confirm booking</button>
        </Modal>
      )}

      <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 12 }}>Upcoming</div>
      <div style={{ background: C.panel, border: `1px solid ${C.line}`, borderRadius: 12, padding: "6px 22px", marginBottom: 26 }}>
        {data.upcoming.length === 0 && <div style={{ padding: "20px 0", color: C.inkSoft, fontSize: 13.5 }}>No upcoming consultations.</div>}
        {data.upcoming.map((c, i) => (
          <div key={c.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "15px 0", borderTop: i > 0 ? `1px solid ${C.line}` : "none" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
              <Avatar initials={c.doctor.split(" ").slice(-1)[0][0] + "D"} />
              <div>
                <div style={{ fontSize: 14, fontWeight: 600 }}>{c.doctor}</div>
                <div style={{ fontSize: 12.5, color: C.inkSoft }}>{c.dept} &middot; {c.date} at {c.time} &middot; {c.mode}</div>
              </div>
            </div>
            <button onClick={() => onJoinCall(c.doctor)} style={withIcon(btn.primary)}><Video size={14} /> Join call</button>
          </div>
        ))}
      </div>

      <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 12 }}>Past</div>
      <div style={{ background: C.panel, border: `1px solid ${C.line}`, borderRadius: 12, padding: "6px 22px" }}>
        {data.past.map((c, i) => (
          <div key={c.id} style={{ padding: "15px 0", borderTop: i > 0 ? `1px solid ${C.line}` : "none" }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
              <div style={{ fontSize: 14, fontWeight: 600 }}>{c.doctor} <span style={{ fontWeight: 400, color: C.inkSoft }}>&middot; {c.dept}</span></div>
              <div style={{ fontSize: 12.5, color: C.inkSoft }}>{c.date}</div>
            </div>
            <div style={{ fontSize: 13, color: C.inkSoft, lineHeight: 1.5 }}>{c.summary}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function PrescriptionAnalyzerPanel() {
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [selectedForPharmacy, setSelectedForPharmacy] = useState({});
  const [medFilter, setMedFilter] = useState("all");
  const [medSearch, setMedSearch] = useState("");

  const API_URL = "http://127.0.0.1:8000";
  const MAX_FILE_SIZE = 10 * 1024 * 1024;
  const allowedTypes = [
    "application/pdf",
    "image/jpeg",
    "image/png",
    "image/webp",
  ];

  const handleFileChange = (event) => {
    const selected = event.target.files?.[0];

    setError("");
    setResult(null);
    setSelectedForPharmacy({});
    setMedFilter("all");
    setMedSearch("");

    if (!selected) {
      setFile(null);
      return;
    }

    const validExtension = /\.(pdf|jpg|jpeg|png|webp)$/i.test(selected.name);
    if (!allowedTypes.includes(selected.type) && !validExtension) {
      setFile(null);
      setError("Please upload a PDF, JPG, JPEG, PNG, or WEBP file.");
      return;
    }

    if (selected.size > MAX_FILE_SIZE) {
      setFile(null);
      setError("File size must not exceed 10 MB.");
      return;
    }

    setFile(selected);
  };

  const analyzePrescription = async () => {
    if (!file) {
      setError("Please select a prescription first.");
      return;
    }

    setLoading(true);
    setError("");
    setResult(null);
    setSelectedForPharmacy({});
    setMedFilter("all");
    setMedSearch("");

    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch(`${API_URL}/analyze-prescription`, {
        method: "POST",
        body: formData,
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Prescription analysis failed.");
      }

      setResult(data.prescription || null);
      if (!data.prescription) {
        throw new Error("The server returned an empty prescription result.");
      }
    } catch (err) {
      setError(err.message || "Unable to connect to the HumaNex AI backend.");
    } finally {
      setLoading(false);
    }
  };

  const resetAnalyzer = () => {
    setFile(null);
    setResult(null);
    setError("");
    setSelectedForPharmacy({});
    setMedFilter("all");
    setMedSearch("");
    const input = document.getElementById("hnx-prescription-upload");
    if (input) input.value = "";
  };

  const medicines = Array.isArray(result?.medicines) ? result.medicines : [];
  const generalInstructions = Array.isArray(result?.general_instructions)
    ? result.general_instructions
    : [];
  const warnings = Array.isArray(result?.warnings) ? result.warnings : [];

  const isMedDanger = (m) =>
    (Array.isArray(m.uncertain_fields) && m.uncertain_fields.length > 0) ||
    !m.medicine_name;

  const needsReviewCount = medicines.filter(isMedDanger).length;
  const clearCount = medicines.length - needsReviewCount;

  const normalizedQuery = medSearch.trim().toLowerCase();
  const indexedMedicines = medicines.map((medicine, originalIndex) => ({
    medicine,
    originalIndex,
    isDanger: isMedDanger(medicine),
  }));

  const filteredMedicines = indexedMedicines.filter(({ medicine, isDanger }) => {
    if (medFilter === "danger" && !isDanger) return false;
    if (medFilter === "clear" && isDanger) return false;
    if (normalizedQuery) {
      const nameMatch = (medicine.medicine_name || "").toLowerCase().includes(normalizedQuery);
      const origMatch = (medicine.original_text || "").toLowerCase().includes(normalizedQuery);
      const expMatch = (medicine.patient_explanation || "").toLowerCase().includes(normalizedQuery);
      if (!nameMatch && !origMatch && !expMatch) return false;
    }
    return true;
  });

  return (
    <div className="hnx-prescription-page">
      <style>{`
        .hnx-prescription-page {
          color: ${C.ink};
          font-family: ${sans};
          width: 100%;
        }
        .hnx-prescription-page * { box-sizing: border-box; }
        .hnx-prescription-header {
          display: flex; justify-content: space-between; align-items: flex-start;
          gap: 16px; margin-bottom: 20px; flex-wrap: wrap;
        }
        .hnx-prescription-eyebrow {
          color: ${C.tealDark}; font-size: 11px; font-weight: 700;
          letter-spacing: 1.2px; margin-bottom: 6px;
        }
        .hnx-prescription-title {
          font-family: ${serif}; font-size: 25px; font-weight: 600;
          margin: 0 0 6px;
        }
        .hnx-prescription-subtitle {
          color: ${C.inkSoft}; font-size: 13px; line-height: 1.6; margin: 0;
        }
        .hnx-prescription-tag {
          background: ${C.tealPale}; color: ${C.tealDark}; border-radius: 20px;
          padding: 7px 12px; font-size: 11px; font-weight: 700; white-space: nowrap;
        }
        .hnx-prescription-panel {
          background: ${C.panel}; border: 1px solid ${C.line};
          border-radius: 12px; padding: 20px 22px; margin-bottom: 18px;
        }
        .hnx-prescription-panel h3 {
          font-size: 15px; font-weight: 650; margin: 0 0 6px;
        }
        .hnx-prescription-muted {
          color: ${C.inkSoft}; font-size: 12.5px; line-height: 1.6; margin: 0;
        }
        .hnx-prescription-upload-row {
          display: flex; align-items: center; gap: 12px; flex-wrap: wrap; margin-top: 16px;
        }
        .hnx-prescription-file {
          flex: 1; min-width: 220px; padding: 11px; border: 1px dashed ${C.line};
          border-radius: 8px; background: ${C.paper}; color: ${C.inkSoft}; font-size: 12.5px;
        }
        .hnx-prescription-primary {
          border: 0; border-radius: 8px; padding: 11px 17px; background: ${C.teal};
          color: white; font-family: ${sans}; font-size: 13px; font-weight: 650;
          cursor: pointer;
        }
        .hnx-prescription-primary:disabled {
          opacity: .5; cursor: not-allowed;
        }
        .hnx-prescription-secondary {
          border: 1px solid ${C.line}; border-radius: 8px; padding: 10px 15px;
          background: ${C.panel}; color: ${C.ink}; font-family: ${sans};
          font-size: 12.5px; cursor: pointer;
        }
        .hnx-prescription-error {
          margin-top: 13px; border-radius: 8px; padding: 11px 13px;
          color: #b42318; background: #feeceb; font-size: 12.5px;
        }
        .hnx-prescription-loading {
          margin-top: 13px; color: ${C.tealDark}; font-size: 12.5px;
        }

        /* Summary & Legend */
        .hnx-rx-summary-card {
          border: 1px solid ${C.line}; border-left: 4px solid ${C.teal};
          border-radius: 10px; background: ${C.panel}; padding: 16px 20px;
          margin-bottom: 18px;
        }
        .hnx-rx-summary-top {
          display: flex; justify-content: space-between; align-items: center;
          flex-wrap: wrap; gap: 10px; margin-bottom: 8px;
        }
        .hnx-rx-summary-label {
          color: ${C.tealDark}; font-size: 11px; font-weight: 750; letter-spacing: 1px;
        }
        .hnx-rx-pills {
          display: flex; gap: 8px; flex-wrap: wrap;
        }
        .hnx-rx-pill-green {
          background: #eaf7ef; color: #107c41; border: 1px solid #bce3cb;
          font-size: 11.5px; font-weight: 650; padding: 4px 10px; border-radius: 20px;
        }
        .hnx-rx-pill-red {
          background: #feeceb; color: #d92d20; border: 1px solid #f9c6c2;
          font-size: 11.5px; font-weight: 650; padding: 4px 10px; border-radius: 20px;
        }
        .hnx-rx-summary-card p {
          margin: 0; font-size: 13.5px; line-height: 1.65; color: ${C.ink};
        }

        /* Unified Table & Search/Filter Controls */
        .hnx-rx-table-header {
          display: flex; justify-content: space-between; align-items: center;
          flex-wrap: wrap; gap: 12px; margin-bottom: 14px;
        }
        .hnx-rx-table-controls {
          display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
        }
        .hnx-rx-search-wrap {
          position: relative; display: inline-flex; align-items: center;
        }
        .hnx-rx-search-icon {
          position: absolute; left: 10px; color: ${C.inkSoft}; pointer-events: none;
        }
        .hnx-rx-search-input {
          border: 1px solid ${C.line}; background: ${C.paper}; color: ${C.ink};
          border-radius: 20px; padding: 5px 26px 5px 28px; font-family: ${sans}; font-size: 12px;
          width: 190px; outline: none; transition: border-color 0.15s ease, background 0.15s ease;
        }
        .hnx-rx-search-input:focus {
          border-color: ${C.teal}; background: ${C.panel};
        }
        .hnx-rx-search-clear {
          position: absolute; right: 7px; border: none; background: transparent; color: ${C.inkSoft};
          cursor: pointer; padding: 2px; display: flex; align-items: center; justify-content: center;
        }
        .hnx-rx-search-clear:hover { color: ${C.ink}; }
        .hnx-rx-filter-group {
          display: inline-flex; gap: 6px; flex-wrap: wrap;
        }
        .hnx-rx-filter-btn {
          border: 1px solid ${C.line}; background: ${C.paper}; color: ${C.inkSoft};
          border-radius: 20px; padding: 5px 11px; font-family: ${sans}; font-size: 11.5px;
          font-weight: 650; cursor: pointer; transition: all 0.15s ease;
        }
        .hnx-rx-filter-btn:hover { border-color: ${C.inkSoft}; color: ${C.ink}; }
        .hnx-rx-filter-btn.active-all {
          background: ${C.ink}; color: #ffffff; border-color: ${C.ink};
        }
        .hnx-rx-filter-btn.active-danger {
          background: #feeceb; color: #d92d20; border-color: #f9c6c2;
        }
        .hnx-rx-filter-btn.active-clear {
          background: #eaf7ef; color: #107c41; border-color: #bce3cb;
        }

        .hnx-rx-table-wrap {
          width: 100%; overflow-x: auto; border: 1px solid ${C.line}; border-radius: 10px;
        }
        .hnx-rx-table {
          width: 100%; border-collapse: collapse; min-width: 720px; font-size: 13px;
        }
        .hnx-rx-table th {
          background: ${C.paper}; color: ${C.inkSoft}; font-size: 11px;
          font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px;
          text-align: left; padding: 12px 14px; border-bottom: 1px solid ${C.line};
        }
        .hnx-rx-table td {
          padding: 14px; border-bottom: 1px solid ${C.line}; vertical-align: top;
          line-height: 1.5;
        }
        .hnx-rx-table tr:last-child td {
          border-bottom: none;
        }

        /* Row Color Coding */
        .hnx-rx-row-normal {
          background: #ffffff;
        }
        .hnx-rx-row-normal:hover {
          background: #f6fbf8;
        }
        .hnx-rx-row-danger {
          background: #fff8f8;
        }
        .hnx-rx-row-danger:hover {
          background: #fff1f0;
        }

        .hnx-rx-med-title {
          font-weight: 700; font-size: 14px; display: flex; align-items: center; gap: 8px;
        }
        .hnx-rx-med-num {
          width: 22px; height: 22px; border-radius: 6px; font-size: 11px; font-weight: 700;
          display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0;
        }
        .hnx-rx-row-normal .hnx-rx-med-title { color: #0f5132; }
        .hnx-rx-row-normal .hnx-rx-med-num { background: #eaf7ef; color: #107c41; }
        .hnx-rx-row-danger .hnx-rx-med-title { color: #b42318; }
        .hnx-rx-row-danger .hnx-rx-med-num { background: #feeceb; color: #d92d20; }

        .hnx-rx-raw-text {
          font-size: 11.5px; color: ${C.inkSoft}; margin-top: 4px;
        }
        .hnx-rx-val-normal {
          color: #107c41; font-weight: 600;
        }
        .hnx-rx-val-danger {
          color: #d92d20; font-weight: 600;
        }
        .hnx-rx-sub {
          display: block; font-size: 12px; color: ${C.inkSoft}; font-weight: 400; margin-top: 2px;
        }
        .hnx-rx-explain {
          font-size: 12.5px; color: ${C.ink}; max-width: 240px;
        }
        .hnx-rx-uncertain-note {
          margin-top: 6px; font-size: 11.5px; color: #b42318; background: #feeceb;
          padding: 6px 8px; border-radius: 6px;
        }
        .hnx-rx-badge-green {
          display: inline-flex; align-items: center; gap: 4px;
          background: #eaf7ef; color: #107c41; border: 1px solid #bce3cb;
          padding: 4px 10px; border-radius: 20px; font-size: 11.5px; font-weight: 700;
          white-space: nowrap;
        }
        .hnx-rx-badge-red {
          display: inline-flex; align-items: center; gap: 4px;
          background: #feeceb; color: #d92d20; border: 1px solid #f9c6c2;
          padding: 4px 10px; border-radius: 20px; font-size: 11.5px; font-weight: 700;
          white-space: nowrap;
        }
        .hnx-rx-check-cell {
          display: flex; align-items: center; gap: 7px; font-size: 12px;
          color: ${C.inkSoft}; cursor: pointer; white-space: nowrap;
        }
        .hnx-rx-check-cell input {
          accent-color: ${C.teal}; width: 15px; height: 15px; cursor: pointer;
        }

        /* Two-column notes */
        .hnx-rx-notes-grid {
          display: grid; grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 16px; margin-bottom: 18px;
        }
        .hnx-rx-notes-grid.single {
          grid-template-columns: 1fr;
        }
        .hnx-rx-list {
          margin: 10px 0 0; padding-left: 18px;
        }
        .hnx-rx-list li {
          font-size: 13px; line-height: 1.6; margin-bottom: 6px; color: ${C.ink};
        }
        .hnx-rx-warn-item {
          background: #feeceb; color: #b42318; border-left: 3px solid #d92d20;
          padding: 10px 12px; border-radius: 0 8px 8px 0; font-size: 12.5px;
          line-height: 1.55; margin-top: 10px;
        }
        .hnx-prescription-disclaimer {
          border: 1px solid ${C.line}; border-radius: 10px;
          padding: 14px 16px; background: ${C.paperDim}; margin-top: 16px;
        }
        .hnx-prescription-disclaimer strong {
          display: block; font-size: 12.5px; margin-bottom: 4px;
        }
        .hnx-prescription-disclaimer p {
          color: ${C.inkSoft}; font-size: 12px; line-height: 1.6; margin: 0;
        }
        @media (max-width: 760px) {
          .hnx-rx-notes-grid { grid-template-columns: 1fr; }
          .hnx-prescription-panel { padding: 16px; }
          .hnx-prescription-primary, .hnx-prescription-secondary { width: 100%; }
          .hnx-rx-search-input { width: 100%; }
        }
      `}</style>

      <div className="hnx-prescription-header">
        <div>
          <div className="hnx-prescription-eyebrow">HUMANEX · PRESCRIPTION SUPPORT</div>
          <h2 className="hnx-prescription-title">Prescription Analyzer</h2>
          <p className="hnx-prescription-subtitle">
            Upload a doctor's prescription to view all medicines, dosages, and instructions in one simple table.
          </p>
        </div>
        <span className="hnx-prescription-tag">AI-ASSISTED</span>
      </div>

      <section className="hnx-prescription-panel">
        <h3>Upload your prescription</h3>
        <p className="hnx-prescription-muted">
          Supported formats: PDF, JPG, JPEG, PNG, and WEBP (Max 10 MB).
        </p>
        <div className="hnx-prescription-upload-row">
          <input
            id="hnx-prescription-upload"
            className="hnx-prescription-file"
            type="file"
            accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
            onChange={handleFileChange}
          />
          <button
            className="hnx-prescription-primary"
            onClick={analyzePrescription}
            disabled={!file || loading}
          >
            {loading ? "Analyzing..." : "Analyze prescription"}
          </button>
        </div>
        {file && (
          <p className="hnx-prescription-muted" style={{ marginTop: 10 }}>
            Selected file: <strong>{file.name}</strong>
          </p>
        )}
        {error && <div className="hnx-prescription-error">{error}</div>}
        {loading && (
          <div className="hnx-prescription-loading">
            Reading the prescription and organizing medicine details...
          </div>
        )}
      </section>

      {result && (
        <>
          <section className="hnx-rx-summary-card">
            <div className="hnx-rx-summary-top">
              <span className="hnx-rx-summary-label">PRESCRIPTION SUMMARY</span>
              {medicines.length > 0 && (
                <div className="hnx-rx-pills">
                  <span className="hnx-rx-pill-green">✓ {clearCount} Clear</span>
                  {needsReviewCount > 0 && (
                    <span className="hnx-rx-pill-red">⚠ {needsReviewCount} Needs Check</span>
                  )}
                </div>
              )}
            </div>
            <p>{result.prescription_summary || "No summary was returned."}</p>
          </section>

          <section className="hnx-prescription-panel">
            <div className="hnx-rx-table-header">
              <div>
                <h3>All Medicines ({medicines.length})</h3>
                <p className="hnx-prescription-muted">
                  Green rows are clearly read; red rows highlight details that need doctor or pharmacist verification.
                </p>
              </div>

              {medicines.length > 0 && (
                <div className="hnx-rx-table-controls">
                  <div className="hnx-rx-search-wrap">
                    <Search size={13} className="hnx-rx-search-icon" />
                    <input
                      type="text"
                      value={medSearch}
                      onChange={(e) => setMedSearch(e.target.value)}
                      placeholder="Search medicine..."
                      className="hnx-rx-search-input"
                    />
                    {medSearch && (
                      <button
                        type="button"
                        onClick={() => setMedSearch("")}
                        className="hnx-rx-search-clear"
                        aria-label="Clear medicine search"
                      >
                        <X size={12} />
                      </button>
                    )}
                  </div>
                  <div className="hnx-rx-filter-group">
                    <button
                      type="button"
                      onClick={() => setMedFilter("all")}
                      className={`hnx-rx-filter-btn ${medFilter === "all" ? "active-all" : ""}`}
                    >
                      All ({medicines.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setMedFilter("danger")}
                      className={`hnx-rx-filter-btn ${medFilter === "danger" ? "active-danger" : ""}`}
                    >
                      ⚠ Needs Check ({needsReviewCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => setMedFilter("clear")}
                      className={`hnx-rx-filter-btn ${medFilter === "clear" ? "active-clear" : ""}`}
                    >
                      ✓ Clear ({clearCount})
                    </button>
                  </div>
                </div>
              )}
            </div>

            {medicines.length === 0 ? (
              <div className="hnx-prescription-muted" style={{ padding: "12px 0" }}>
                No medicine entries were confidently extracted from this file.
              </div>
            ) : filteredMedicines.length === 0 ? (
              <div className="hnx-prescription-muted" style={{ padding: "12px 0" }}>
                {normalizedQuery
                  ? `No medicines matching "${medSearch.trim()}" in the current filter.`
                  : medFilter === "danger"
                    ? "All extracted medicines are clear and need no extra review."
                    : "No clear medicines found under this filter."}
              </div>
            ) : (
              <div className="hnx-rx-table-wrap">
                <table className="hnx-rx-table">
                  <thead>
                    <tr>
                      <th>Medicine</th>
                      <th>Strength &amp; Dose</th>
                      <th>Schedule</th>
                      <th>Duration &amp; Qty</th>
                      <th>What It Means</th>
                      <th>Status</th>
                      <th>Pharmacy Note</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredMedicines.map(({ medicine, originalIndex, isDanger }) => {
                      const uncertain = Array.isArray(medicine.uncertain_fields)
                        ? medicine.uncertain_fields
                        : [];

                      return (
                        <tr
                          key={`${medicine.medicine_name || "med"}-${originalIndex}`}
                          className={isDanger ? "hnx-rx-row-danger" : "hnx-rx-row-normal"}
                        >
                          <td>
                            <div className="hnx-rx-med-title">
                              <span className="hnx-rx-med-num">{originalIndex + 1}</span>
                              <span>{medicine.medicine_name || "Name unclear"}</span>
                            </div>
                            {medicine.original_text && (
                              <div className="hnx-rx-raw-text">
                                Written: "{medicine.original_text}"
                              </div>
                            )}
                          </td>

                          <td>
                            <span className={isDanger ? "hnx-rx-val-danger" : "hnx-rx-val-normal"}>
                              {medicine.strength || "Not specified"}
                            </span>
                            <span className="hnx-rx-sub">
                              Dose: {medicine.dosage || "Not specified"}
                            </span>
                          </td>

                          <td>
                            <span className={isDanger ? "hnx-rx-val-danger" : "hnx-rx-val-normal"}>
                              {medicine.frequency || "Not specified"}
                            </span>
                          </td>

                          <td>
                            <span className={isDanger ? "hnx-rx-val-danger" : "hnx-rx-val-normal"}>
                              {medicine.duration || "Not specified"}
                            </span>
                            <span className="hnx-rx-sub">
                              Qty: {medicine.quantity || "Not specified"}
                            </span>
                          </td>

                          <td>
                            <div className="hnx-rx-explain">
                              {medicine.patient_explanation || "Follow prescriber instructions."}
                            </div>
                            {uncertain.length > 0 && (
                              <div className="hnx-rx-uncertain-note">
                                <strong>Verify:</strong> {uncertain.join(", ")}
                              </div>
                            )}
                          </td>

                          <td>
                            {isDanger ? (
                              <span className="hnx-rx-badge-red">⚠ Check</span>
                            ) : (
                              <span className="hnx-rx-badge-green">✓ Clear</span>
                            )}
                          </td>

                          <td>
                            <label className="hnx-rx-check-cell">
                              <input
                                type="checkbox"
                                checked={!!selectedForPharmacy[originalIndex]}
                                onChange={(event) =>
                                  setSelectedForPharmacy((current) => ({
                                    ...current,
                                    [originalIndex]: event.target.checked,
                                  }))
                                }
                              />
                              <span>Ask pharmacist</span>
                            </label>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {(generalInstructions.length > 0 || warnings.length > 0) && (
            <div
              className={`hnx-rx-notes-grid ${generalInstructions.length === 0 || warnings.length === 0 ? "single" : ""
                }`}
            >
              {generalInstructions.length > 0 && (
                <section className="hnx-prescription-panel" style={{ marginBottom: 0 }}>
                  <h3 style={{ color: "#107c41" }}>✓ General Instructions</h3>
                  <ul className="hnx-rx-list">
                    {generalInstructions.map((instruction, index) => (
                      <li key={index}>{instruction}</li>
                    ))}
                  </ul>
                </section>
              )}

              {warnings.length > 0 && (
                <section className="hnx-prescription-panel" style={{ marginBottom: 0 }}>
                  <h3 style={{ color: "#d92d20" }}>⚠ Warnings &amp; Points to Verify</h3>
                  {warnings.map((warning, index) => (
                    <div className="hnx-rx-warn-item" key={index}>
                      {warning}
                    </div>
                  ))}
                </section>
              )}
            </div>
          )}

          <div className="hnx-prescription-disclaimer">
            <strong>Doctor or pharmacist verification required</strong>
            <p>
              This AI summary may misread handwriting, medicine names, or dosages. Always verify every item against the original prescription with your doctor or pharmacist before taking or purchasing any medicine.
            </p>
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 16 }}>
            <button className="hnx-prescription-secondary" onClick={resetAnalyzer}>
              Analyze another prescription
            </button>
          </div>
        </>
      )}
    </div>
  );
}


function MedicalReportAnalyzer() {
  const [file, setFile] = useState(null);
  const [summary, setSummary] = useState("");
  const [filename, setFilename] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [resultFilter, setResultFilter] = useState("all");
  const [paramSearch, setParamSearch] = useState("");

  const API_URL = "http://127.0.0.1:8000";
  const MAX_FILE_SIZE = 10 * 1024 * 1024;

  const handleReportFile = (event) => {
    const selected = event.target.files?.[0];
    setError("");
    setSummary("");
    setFilename("");
    setResultFilter("all");
    setParamSearch("");

    if (!selected) {
      setFile(null);
      return;
    }

    if (selected.type !== "application/pdf" &&
      !selected.name.toLowerCase().endsWith(".pdf")) {
      setFile(null);
      setError("Please select a PDF medical report.");
      return;
    }

    if (selected.size > MAX_FILE_SIZE) {
      setFile(null);
      setError("Maximum file size is 10 MB.");
      return;
    }

    setFile(selected);
  };

  const analyzeReport = async () => {
    if (!file) {
      setError("Please select a PDF report first.");
      return;
    }

    setLoading(true);
    setError("");
    setSummary("");
    setResultFilter("all");
    setParamSearch("");

    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch(`${API_URL}/summarize-report`, {
        method: "POST",
        body: formData,
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Report processing failed.");
      }

      setSummary(data.summary || "");
      setFilename(data.filename || file.name);
    } catch (err) {
      setError(err.message || "Unable to connect to the HumaNex AI backend.");
    } finally {
      setLoading(false);
    }
  };

  const resetReport = () => {
    setFile(null);
    setSummary("");
    setFilename("");
    setError("");
    setResultFilter("all");
    setParamSearch("");
    const input = document.getElementById("hnx-report-upload");
    if (input) input.value = "";
  };

  const clean = (value = "") => value
    .replace(/\*\*/g, "")
    .replace(/^[-*]\s*/, "")
    .trim();

  const parseSections = (value = "") => {
    const output = {};
    const headingRegex = /^\s*(?:#{1,4}\s*)?(\d+)\.\s*(.+)$/gm;
    const matches = [...value.matchAll(headingRegex)];

    matches.forEach((match, index) => {
      const start = match.index + match[0].length;
      const end = index + 1 < matches.length ? matches[index + 1].index : value.length;
      output[Number(match[1])] = {
        title: match[2].replace(/\*\*/g, "").trim(),
        content: value.slice(start, end).trim(),
      };
    });
    return output;
  };

  const parseResults = (sectionText = "") => sectionText
    .split("\n")
    .map(clean)
    .filter(line => line && !/^none reported\.?$/i.test(line))
    .map(line => {
      const match = line.match(
        /^(.+?):\s*(.+?)\s*\(?Reference(?: Range)?:\s*(.+?)\)?\s*$/i
      );
      return match
        ? { name: clean(match[1]), value: clean(match[2]), range: clean(match[3]) }
        : { name: line, value: "", range: "" };
    });

  const sections = parseSections(summary);
  const overview = sections[1]?.content || "";
  const keyResults = parseResults(sections[2]?.content || "");
  const abnormalResults = parseResults(sections[3]?.content || "");
  const normalResults = parseResults(sections[4]?.content || "");
  const observations = sections[5]?.content || "";
  const verification = sections[6]?.content || "";
  const isNoneReported = (value = "") =>
    /none reported|no abnormal|no values outside/i.test(value);
  const hasAbnormal = abnormalResults.length > 0 &&
    !isNoneReported(sections[3]?.content || "");

  const unifiedResults = [
    ...(hasAbnormal ? abnormalResults.map(item => ({ ...item, isDanger: true })) : []),
    ...normalResults.map(item => ({ ...item, isDanger: false })),
  ];

  const normalizedQuery = paramSearch.trim().toLowerCase();
  const filteredResults = unifiedResults.filter((item) => {
    if (resultFilter === "danger" && !item.isDanger) return false;
    if (resultFilter === "normal" && item.isDanger) return false;
    if (normalizedQuery && !item.name.toLowerCase().includes(normalizedQuery)) {
      return false;
    }
    return true;
  });

  const getKeyResultStatus = (item) => {
    const normName = item.name.toLowerCase();
    if (
      hasAbnormal &&
      abnormalResults.some(
        (ab) =>
          ab.name.toLowerCase().includes(normName) ||
          normName.includes(ab.name.toLowerCase())
      )
    ) {
      return "danger";
    }
    if (
      normalResults.some(
        (nm) =>
          nm.name.toLowerCase().includes(normName) ||
          normName.includes(nm.name.toLowerCase())
      )
    ) {
      return "normal";
    }
    const numVal = parseFloat(item.value);
    const rangeMatch = item.range.match(/([\d.]+)\s*[-–to]+\s*([\d.]+)/i);
    if (!Number.isNaN(numVal) && rangeMatch) {
      const low = parseFloat(rangeMatch[1]);
      const high = parseFloat(rangeMatch[2]);
      if (numVal < low || numVal > high) return "danger";
      return "normal";
    }
    return "normal";
  };

  const observationParts = observations.split(/AI[- ]Generated Observations?:/i);
  const laboratoryRemarks = (observationParts[0] || "")
    .replace(/Pathologist Remarks\s*\(Laboratory-provided\):/i, "").trim();
  const aiObservations = observationParts[1]?.trim() || "";

  return (
    <div className="hnx-report-page">
      <style>{`
        .hnx-report-page { color:${C.ink}; font-family:${sans}; width:100%; }
        .hnx-report-page * { box-sizing:border-box; }
        .hnx-report-intro { display:flex; justify-content:space-between; gap:14px; align-items:flex-start; flex-wrap:wrap; margin-bottom:18px; }
        .hnx-report-eyebrow { color:${C.tealDark}; font-size:10.5px; font-weight:750; letter-spacing:1.1px; margin-bottom:6px; }
        .hnx-report-title { font-family:${serif}; font-size:24px; font-weight:600; margin:0 0 6px; }
        .hnx-report-subtitle { color:${C.inkSoft}; font-size:12.5px; line-height:1.6; margin:0; }
        .hnx-report-panel { background:${C.panel}; border:1px solid ${C.line}; border-radius:12px; padding:18px 20px; margin-bottom:16px; }
        .hnx-report-panel h3 { font-size:14px; margin:0 0 6px; font-weight:650; }
        .hnx-report-muted { color:${C.inkSoft}; font-size:12px; line-height:1.6; margin:0; }
        .hnx-report-upload-row { display:flex; gap:10px; flex-wrap:wrap; margin-top:14px; align-items:center; }
        .hnx-report-file { flex:1; min-width:220px; padding:10px; border:1px dashed ${C.line}; border-radius:8px; background:${C.paper}; font-size:12px; color:${C.inkSoft}; }
        .hnx-report-button { border:0; border-radius:8px; padding:10px 15px; background:${C.teal}; color:#fff; font-family:${sans}; font-size:12.5px; font-weight:650; cursor:pointer; }
        .hnx-report-button:disabled { opacity:.5; cursor:not-allowed; }
        .hnx-report-secondary { border:1px solid ${C.line}; border-radius:8px; padding:9px 13px; background:${C.panel}; color:${C.ink}; font-family:${sans}; font-size:12px; cursor:pointer; }
        .hnx-report-error { margin-top:12px; padding:10px 12px; border-radius:8px; background:${C.signalPale}; color:${C.signal}; font-size:12px; }
        .hnx-report-loading { margin-top:12px; color:${C.tealDark}; font-size:12px; }
        .hnx-report-banner { display:flex; gap:12px; align-items:center; flex-wrap:wrap; padding:16px 18px; border:1px solid ${C.line}; border-radius:11px; margin-bottom:16px; }
        .hnx-report-banner.danger { background:${C.signalPale}; border-color:${C.signalPale}; }
        .hnx-report-banner.normal { background:${C.tealPale}; border-color:${C.tealPale}; }
        .hnx-report-banner-icon { width:30px; height:30px; display:flex; align-items:center; justify-content:center; border-radius:50%; background:${C.panel}; font-weight:800; }
        .hnx-report-banner span { display:block; font-size:9.5px; font-weight:750; letter-spacing:1px; color:${C.inkSoft}; margin-bottom:4px; }
        .hnx-report-banner h3 { margin:0 0 3px; font-size:15px; }
        .hnx-report-banner p { margin:0; font-size:11px; color:${C.inkSoft}; }
        .hnx-report-pill { margin-left:auto; font-size:10.5px; font-weight:700; padding:6px 10px; border-radius:20px; background:${C.panel}; }
        .hnx-report-section-title { font-size:14px; font-weight:700; margin:0 0 13px; }
        .hnx-report-overview p, .hnx-report-observation p { font-size:12.5px; line-height:1.7; margin:5px 0; }
        
        /* Key Results Metric Cards with Green & Red Color Coding */
        .hnx-report-metrics { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:10px; }
        .hnx-report-metric { min-width:0; border-radius:9px; padding:12px 13px; border:1px solid ${C.line}; }
        .hnx-report-metric.normal { background:#f6fbf8; border-color:#bce3cb; border-left:3.5px solid #107c41; }
        .hnx-report-metric.danger { background:#fff8f8; border-color:#f9c6c2; border-left:3.5px solid #d92d20; }
        .hnx-report-metric-top { display:flex; justify-content:space-between; align-items:flex-start; gap:6px; margin-bottom:7px; }
        .hnx-report-metric-top span { display:block; font-size:11.5px; font-weight:600; color:${C.ink}; }
        .hnx-report-metric-tag { font-size:10px; font-weight:700; padding:2px 7px; border-radius:12px; white-space:nowrap; }
        .hnx-report-metric.normal .hnx-report-metric-tag { background:#eaf7ef; color:#107c41; }
        .hnx-report-metric.danger .hnx-report-metric-tag { background:#feeceb; color:#d92d20; }
        .hnx-report-metric strong { display:block; font-size:17px; overflow-wrap:anywhere; }
        .hnx-report-metric.normal strong { color:#107c41; }
        .hnx-report-metric.danger strong { color:#d92d20; }
        .hnx-report-metric small { display:block; color:${C.inkSoft}; font-size:10.5px; margin-top:5px; }

        .hnx-report-status-grid, .hnx-report-observation-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px; }
        .hnx-report-status { border:1px solid ${C.line}; border-radius:9px; padding:14px; background:${C.paper}; }
        .hnx-report-status span { font-size:9.5px; font-weight:750; letter-spacing:.8px; color:${C.inkSoft}; }
        .hnx-report-status h3 { font-size:14px; margin:7px 0; }
        .hnx-report-status p { font-size:11.5px; line-height:1.6; color:${C.inkSoft}; margin:0; }

        /* Unified Result Table with Search & Filter Toggle */
        .hnx-report-table-head-bar { display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:13px; }
        .hnx-report-table-controls { display:flex; align-items:center; gap:8px; flex-wrap:wrap; }
        .hnx-report-search-wrap { position:relative; display:inline-flex; align-items:center; }
        .hnx-report-search-icon { position:absolute; left:10px; color:${C.inkSoft}; pointer-events:none; }
        .hnx-report-search-input {
          border:1px solid ${C.line}; background:${C.paper}; color:${C.ink};
          border-radius:20px; padding:5px 26px 5px 28px; font-family:${sans}; font-size:12px;
          width:190px; outline:none; transition:border-color 0.15s ease, background 0.15s ease;
        }
        .hnx-report-search-input:focus { border-color:${C.teal}; background:${C.panel}; }
        .hnx-report-search-clear {
          position:absolute; right:7px; border:none; background:transparent; color:${C.inkSoft};
          cursor:pointer; padding:2px; display:flex; align-items:center; justify-content:center;
        }
        .hnx-report-search-clear:hover { color:${C.ink}; }
        .hnx-report-filter-group { display:inline-flex; gap:6px; flex-wrap:wrap; }
        .hnx-report-filter-btn {
          border:1px solid ${C.line}; background:${C.paper}; color:${C.inkSoft};
          border-radius:20px; padding:5px 11px; font-family:${sans}; font-size:11.5px;
          font-weight:650; cursor:pointer; transition:all 0.15s ease;
        }
        .hnx-report-filter-btn:hover { border-color:${C.inkSoft}; color:${C.ink}; }
        .hnx-report-filter-btn.active-all {
          background:${C.ink}; color:#ffffff; border-color:${C.ink};
        }
        .hnx-report-filter-btn.active-danger {
          background:#feeceb; color:#d92d20; border-color:#f9c6c2;
        }
        .hnx-report-filter-btn.active-normal {
          background:#eaf7ef; color:#107c41; border-color:#bce3cb;
        }

        .hnx-report-table-wrap { overflow-x:auto; border:1px solid ${C.line}; border-radius:9px; }
        .hnx-report-table { width:100%; border-collapse:collapse; font-size:12px; min-width:480px; }
        .hnx-report-table th, .hnx-report-table td { text-align:left; padding:11px 12px; border-bottom:1px solid ${C.line}; }
        .hnx-report-table tr:last-child td { border-bottom:none; }
        .hnx-report-table th { background:${C.paper}; color:${C.inkSoft}; font-size:10.5px; font-weight:700; text-transform:uppercase; letter-spacing:0.4px; }
        
        .hnx-report-row-normal { background:#ffffff; }
        .hnx-report-row-normal:hover { background:#f6fbf8; }
        .hnx-report-row-danger { background:#fff8f8; }
        .hnx-report-row-danger:hover { background:#fff1f0; }

        .hnx-report-val-normal { color:#107c41; font-weight:700; }
        .hnx-report-val-danger { color:#d92d20; font-weight:700; }

        .hnx-report-badge-normal {
          display:inline-flex; align-items:center; gap:4px;
          background:#eaf7ef; color:#107c41; border:1px solid #bce3cb;
          padding:3px 9px; border-radius:20px; font-size:11px; font-weight:700; white-space:nowrap;
        }
        .hnx-report-badge-danger {
          display:inline-flex; align-items:center; gap:4px;
          background:#feeceb; color:#d92d20; border:1px solid #f9c6c2;
          padding:3px 9px; border-radius:20px; font-size:11px; font-weight:700; white-space:nowrap;
        }

        .hnx-report-observation { border:1px solid ${C.line}; border-radius:9px; padding:13px; background:${C.paper}; }
        .hnx-report-observation h4 { font-size:12px; margin:0 0 7px; }
        .hnx-report-verification { border:1px solid ${C.line}; border-radius:10px; padding:15px; background:${C.paperDim}; margin-bottom:14px; }
        .hnx-report-verification h3 { font-size:13px; margin:0 0 7px; }
        .hnx-report-verification p { font-size:11.5px; line-height:1.6; color:${C.inkSoft}; margin:6px 0 0; }
        @media(max-width:700px) { .hnx-report-metrics { grid-template-columns:repeat(2,minmax(0,1fr)); } .hnx-report-status-grid,.hnx-report-observation-grid { grid-template-columns:1fr; } .hnx-report-panel { padding:15px; } .hnx-report-button,.hnx-report-secondary { width:100%; } .hnx-report-search-input { width:100%; } }
        @media(max-width:420px) { .hnx-report-metrics { grid-template-columns:1fr; } .hnx-report-title { font-size:21px; } }
      `}</style>

      <div className="hnx-report-intro">
        <div>
          <div className="hnx-report-eyebrow">HUMANEX · MEDICAL REPORT SUPPORT</div>
          <h2 className="hnx-report-title">Medical Report Analyzer</h2>
          <p className="hnx-report-subtitle">Upload a laboratory report PDF to extract and understand the reported results.</p>
        </div>
        <span className="hnx-prescription-tag">AI-ASSISTED</span>
      </div>

      <section className="hnx-report-panel">
        <h3>Upload your medical report</h3>
        <p className="hnx-report-muted">PDF format only. Maximum file size: 10 MB.</p>
        <div className="hnx-report-upload-row">
          <input id="hnx-report-upload" className="hnx-report-file" type="file"
            accept=".pdf,application/pdf" onChange={handleReportFile} />
          <button className="hnx-report-button" onClick={analyzeReport} disabled={!file || loading}>
            {loading ? "Analyzing..." : "Generate report summary"}
          </button>
        </div>
        {file && <p className="hnx-report-muted" style={{ marginTop: 9 }}>Selected file: {file.name}</p>}
        {error && <div className="hnx-report-error">{error}</div>}
        {loading && <div className="hnx-report-loading">Extracting report information and generating summary...</div>}
      </section>

      {summary && (
        <>
          <section className={`hnx-report-banner ${hasAbnormal ? "danger" : "normal"}`}>
            <div className="hnx-report-banner-icon">{hasAbnormal ? "!" : "✓"}</div>
            <div>
              <span>MEDICAL REPORT SUMMARY</span>
              <h3>{hasAbnormal ? "Abnormal Values Detected" : "All Evaluated Values Within Supplied Ranges"}</h3>
              <p>{filename}</p>
            </div>
            <div className="hnx-report-pill">{hasAbnormal ? "Review required" : "No out-of-range values reported"}</div>
          </section>

          <section className="hnx-report-panel">
            <h3 className="hnx-report-section-title">Report overview</h3>
            <div className="hnx-report-overview">
              {overview.split("\n").filter(Boolean).map((line, i) => <p key={i}>{clean(line)}</p>)}
            </div>
          </section>

          <section className="hnx-report-panel">
            <h3 className="hnx-report-section-title">Key results</h3>
            <div className="hnx-report-metrics">
              {keyResults.map((item, i) => {
                const status = getKeyResultStatus(item);
                const isDanger = status === "danger";
                return (
                  <div className={`hnx-report-metric ${status}`} key={i}>
                    <div className="hnx-report-metric-top">
                      <span>{item.name}</span>
                      <div className="hnx-report-metric-tag">
                        {isDanger ? "⚠ Review" : "✓ Normal"}
                      </div>
                    </div>
                    <strong>{item.value || "See report"}</strong>
                    <small>Reference: {item.range || "Not supplied"}</small>
                  </div>
                );
              })}
            </div>
            {!keyResults.length && <p className="hnx-report-muted">No key results were returned in the summary.</p>}
          </section>

          <section className="hnx-report-status-grid" style={{ marginBottom: 16 }}>
            <div className="hnx-report-status">
              <span>OVERALL STATUS</span>
              <h3>{hasAbnormal ? "Review required" : "No out-of-range values reported"}</h3>
              <p>{hasAbnormal ? "One or more results are reported outside the supplied reference ranges." : "The evaluated results are within their supplied reference ranges."}</p>
            </div>
            <div className="hnx-report-status">
              <span>IMPORTANT NOTE</span>
              <h3>Clinical review matters</h3>
              <p>Reference ranges alone do not establish a diagnosis. Interpret results alongside the patient's clinical presentation.</p>
            </div>
          </section>

          <section className="hnx-report-panel">
            <div className="hnx-report-table-head-bar">
              <h3 className="hnx-report-section-title" style={{ margin: 0 }}>Detailed results</h3>
              {unifiedResults.length > 0 && (
                <div className="hnx-report-table-controls">
                  <div className="hnx-report-search-wrap">
                    <Search size={13} className="hnx-report-search-icon" />
                    <input
                      type="text"
                      value={paramSearch}
                      onChange={(e) => setParamSearch(e.target.value)}
                      placeholder="Search parameter..."
                      className="hnx-report-search-input"
                    />
                    {paramSearch && (
                      <button
                        type="button"
                        onClick={() => setParamSearch("")}
                        className="hnx-report-search-clear"
                        aria-label="Clear parameter search"
                      >
                        <X size={12} />
                      </button>
                    )}
                  </div>
                  <div className="hnx-report-filter-group">
                    <button
                      type="button"
                      onClick={() => setResultFilter("all")}
                      className={`hnx-report-filter-btn ${resultFilter === "all" ? "active-all" : ""}`}
                    >
                      All ({unifiedResults.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setResultFilter("danger")}
                      className={`hnx-report-filter-btn ${resultFilter === "danger" ? "active-danger" : ""}`}
                    >
                      ⚠ Out of Range ({hasAbnormal ? abnormalResults.length : 0})
                    </button>
                    <button
                      type="button"
                      onClick={() => setResultFilter("normal")}
                      className={`hnx-report-filter-btn ${resultFilter === "normal" ? "active-normal" : ""}`}
                    >
                      ✓ Normal ({normalResults.length})
                    </button>
                  </div>
                </div>
              )}
            </div>

            {unifiedResults.length === 0 ? (
              <p className="hnx-report-muted">No detailed results were returned in the supplied summary.</p>
            ) : filteredResults.length === 0 ? (
              <p className="hnx-report-muted">
                {normalizedQuery
                  ? `No parameters matching "${paramSearch.trim()}" in the current filter.`
                  : resultFilter === "danger"
                    ? "No out-of-range values were reported in this lab summary."
                    : "No normal values were listed in this lab summary."}
              </p>
            ) : (
              <ReportResultTable results={filteredResults} />
            )}
          </section>

          <section className="hnx-report-panel">
            <h3 className="hnx-report-section-title">Important observations</h3>
            <div className="hnx-report-observation-grid">
              <div className="hnx-report-observation">
                <h4>Laboratory-provided remarks</h4>
                <p>{clean(laboratoryRemarks) || "No laboratory remarks supplied."}</p>
              </div>
              <div className="hnx-report-observation">
                <h4>AI-generated observations</h4>
                <p>{clean(aiObservations) || "No separate AI observations supplied."}</p>
              </div>
            </div>
          </section>

          <section className="hnx-report-verification">
            <h3>⚠ Requires doctor verification</h3>
            <p>{clean(verification) || "Review the original report and correlate findings with clinical information."}</p>
            <p>This AI-generated summary is intended to assist healthcare professionals. Laboratory results have not been independently verified. Always check the original report.</p>
          </section>

          <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 18 }}>
            <button className="hnx-report-secondary" onClick={resetReport}>Upload another report</button>
          </div>
        </>
      )}
    </div>
  );
}

function ReportResultTable({ results }) {
  if (!results.length) return null;
  return (
    <div className="hnx-report-table-wrap">
      <table className="hnx-report-table">
        <thead>
          <tr>
            <th>Parameter</th>
            <th>Result</th>
            <th>Reference range</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {results.map((item, index) => (
            <tr
              key={index}
              className={item.isDanger ? "hnx-report-row-danger" : "hnx-report-row-normal"}
            >
              <td style={{ fontWeight: 600 }}>{item.name}</td>
              <td className={item.isDanger ? "hnx-report-val-danger" : "hnx-report-val-normal"}>
                {item.value || "—"}
              </td>
              <td style={{ color: C.inkSoft }}>{item.range || "Not supplied"}</td>
              <td>
                <span className={item.isDanger ? "hnx-report-badge-danger" : "hnx-report-badge-normal"}>
                  {item.isDanger ? "⚠ Review" : "✓ Reported normal"}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function PharmacyPatientPage() {
  const [activeTool, setActiveTool] = useState("prescription");

  return (
    <div style={{ width: "100%" }}>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 18, borderBottom: `1px solid ${C.line}`, paddingBottom: 12 }}>
        <button
          onClick={() => setActiveTool("report")}
          style={{
            border: `1px solid ${activeTool === "report" ? C.teal : C.line}`,
            background: activeTool === "report" ? C.tealPale : C.panel,
            color: activeTool === "report" ? C.tealDark : C.inkSoft,
            borderRadius: 8, padding: "9px 13px", fontFamily: sans, fontSize: 12.5,
            fontWeight: 650, cursor: "pointer"
          }}
        >Medical Report Analyzer</button>
        <button
          onClick={() => setActiveTool("prescription")}
          style={{
            border: `1px solid ${activeTool === "prescription" ? C.teal : C.line}`,
            background: activeTool === "prescription" ? C.tealPale : C.panel,
            color: activeTool === "prescription" ? C.tealDark : C.inkSoft,
            borderRadius: 8, padding: "9px 13px", fontFamily: sans, fontSize: 12.5,
            fontWeight: 650, cursor: "pointer"
          }}
        >Prescription Analyzer</button>
      </div>
      {activeTool === "report" ? <MedicalReportAnalyzer /> : <PrescriptionAnalyzerPanel />}
    </div>
  );
}

export function AIAssistantPage({ chat, setChat }) {
  const [input, setInput] = useState("");
  const endRef = useRef(null);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [chat]);

  function send(text) {
    const q = (text ?? input).trim();
    if (!q) return;
    setChat((c) => [...c, { role: "user", text: q }]);
    setInput("");
    setTimeout(() => setChat((c) => [...c, { role: "ai", text: aiRespond(q) }]), 500);
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", height: 520, background: C.panel, border: `1px solid ${C.line}`, borderRadius: 12 }}>
      <div style={{ padding: "16px 20px", borderBottom: `1px solid ${C.line}`, display: "flex", alignItems: "center", gap: 9 }}>
        <Sparkles size={16} color={C.tealDark} />
        <span style={{ fontSize: 14.5, fontWeight: 600 }}>Ask HumaNex</span>
      </div>
      <div style={{ flex: 1, overflowY: "auto", padding: "18px 20px", display: "flex", flexDirection: "column", gap: 12 }}>
        {chat.map((m, i) => (
          <div key={i} style={{ display: "flex", justifyContent: m.role === "user" ? "flex-end" : "flex-start" }}>
            {m.role === "ai" && (
              <div style={{ width: 24, height: 24, borderRadius: "50%", background: C.tealPale, display: "flex", alignItems: "center", justifyContent: "center", marginRight: 8, flexShrink: 0 }}>
                <Sparkles size={12} color={C.tealDark} />
              </div>
            )}
            <div style={{
              background: m.role === "user" ? C.ink : C.paperDim, color: m.role === "user" ? "#fff" : C.ink,
              borderRadius: m.role === "user" ? "12px 12px 2px 12px" : "12px 12px 12px 2px", padding: "10px 15px", fontSize: 13.5, lineHeight: 1.55, maxWidth: 400,
            }}>{m.text}</div>
          </div>
        ))}
        <div ref={endRef} />
      </div>
      <div style={{ padding: "12px 16px", borderTop: `1px solid ${C.line}` }}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
          {aiSuggestions.map((s) => (
            <span key={s} onClick={() => send(s)} style={{ fontSize: 12, color: C.tealDark, background: C.tealPale, padding: "5px 11px", borderRadius: 20, cursor: "pointer" }}>{s}</span>
          ))}
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <input value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => e.key === "Enter" && send()} placeholder="Ask about your health record" style={{ ...inputStyle, flex: 1 }} />
          <button onClick={() => send()} style={{ width: 38, height: 38, borderRadius: 8, border: "none", background: C.teal, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", flexShrink: 0 }}>
            <Send size={15} color="#fff" />
          </button>
        </div>
      </div>
    </div>
  );
}

export function SettingsPage() {
  const [notif, setNotif] = useState({ critical: true, reminders: true, weekly: false });
  const [thresh, setThresh] = useState({ hrHigh: 110, hrLow: 50, spo2Low: 94, bpHigh: 140 });
  return (
    <div style={{ maxWidth: 640 }}>
      <div style={{ background: C.panel, border: `1px solid ${C.line}`, borderRadius: 12, padding: "20px 22px", marginBottom: 16 }}>
        <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 16 }}>Profile information</div>
        <div>
          <TextField label="Full name" half defaultValue="Ananya Roy" />
          <TextField label="Email" half defaultValue="ananya.roy@mail.com" />
          <TextField label="Phone" half defaultValue="+91 98300 11223" />
          <TextField label="Date of birth" half defaultValue="14 Mar 1997" />
        </div>
        <button style={withIcon(btn.outline)}><Check size={14} /> Save changes</button>
      </div>

      <div style={{ background: C.panel, border: `1px solid ${C.line}`, borderRadius: 12, padding: "20px 22px", marginBottom: 16 }}>
        <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 16 }}>Notification preferences</div>
        {[["critical", "Critical vital alerts"], ["reminders", "Medication reminders"], ["weekly", "Weekly health summary email"]].map(([k, l]) => (
          <div key={k} onClick={() => setNotif({ ...notif, [k]: !notif[k] })} style={{ display: "flex", alignItems: "center", gap: 10, padding: "9px 0", cursor: "pointer" }}>
            {notif[k] ? <ToggleRight size={30} color={C.teal} /> : <ToggleLeft size={30} color={C.inkSoft} />}
            <span style={{ fontSize: 13.5 }}>{l}</span>
          </div>
        ))}
      </div>

      <div style={{ background: C.panel, border: `1px solid ${C.line}`, borderRadius: 12, padding: "20px 22px", marginBottom: 16 }}>
        <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 4 }}>Vital reading thresholds</div>
        <div style={{ fontSize: 12.5, color: C.inkSoft, marginBottom: 16 }}>Alerts are generated when a reading crosses these configured limits.</div>
        <div>
          <TextField label="Heart rate, high (bpm)" half type="number" value={thresh.hrHigh} onChange={(e) => setThresh({ ...thresh, hrHigh: e.target.value })} />
          <TextField label="Heart rate, low (bpm)" half type="number" value={thresh.hrLow} onChange={(e) => setThresh({ ...thresh, hrLow: e.target.value })} />
          <TextField label="SpO2, low (%)" half type="number" value={thresh.spo2Low} onChange={(e) => setThresh({ ...thresh, spo2Low: e.target.value })} />
          <TextField label="Blood pressure, high (systolic)" half type="number" value={thresh.bpHigh} onChange={(e) => setThresh({ ...thresh, bpHigh: e.target.value })} />
        </div>
      </div>

      <div style={{ background: C.panel, border: `1px solid ${C.signalPale}`, borderRadius: 12, padding: "20px 22px" }}>
        <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 4, color: C.signal }}>Danger zone</div>
        <div style={{ fontSize: 12.5, color: C.inkSoft, marginBottom: 14 }}>Permanently delete your account and all associated health records.</div>
        <button style={withIcon(btn.danger)}><Trash2 size={14} /> Delete account</button>
      </div>
    </div>
  );
}

export function AlertsPage({ alerts, setAlerts, filter, setFilter }) {
  const filtered = filter === "All" ? alerts : alerts.filter((a) => a.level === filter.toLowerCase());
  return (
    <div>
      <Tabs options={["All", "Critical", "Info"]} active={filter} onChange={setFilter} />
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {filtered.map((a) => (
          <div key={a.id} style={{
            borderLeft: `3px solid ${a.level === "critical" ? C.signal : C.teal}`,
            background: a.level === "critical" ? C.signalPale : C.tealPale,
            padding: "14px 16px", borderRadius: "0 10px 10px 0", opacity: a.read ? 0.55 : 1,
            display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 14,
          }}>
            <div>
              <div style={{ display: "flex", gap: 7, marginBottom: 5, alignItems: "center" }}>
                {a.level === "critical" ? <AlertTriangle size={14} color={C.signal} /> : <CheckCircle2 size={14} color={C.tealDark} />}
                <span style={{ fontSize: 12, fontWeight: 600, color: a.level === "critical" ? C.signal : C.tealDark }}>{a.time}</span>
              </div>
              <div style={{ fontSize: 13.5, lineHeight: 1.5, color: C.ink }}>{a.text}</div>
            </div>
            {!a.read && (
              <button onClick={() => setAlerts(alerts.map((x) => x.id === a.id ? { ...x, read: true } : x))} style={{ ...btn.outline, padding: "6px 12px", fontSize: 12, flexShrink: 0 }}>Mark read</button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export function ProfilePage({ onEdit }) {
  const p = patients[0];
  const rows = [
    ["Date of birth", p.dob], ["Gender", p.gender], ["Blood group", p.bloodGroup],
    ["Phone", p.phone], ["Email", p.email], ["Address", p.address],
  ];
  return (
    <div style={{ maxWidth: 640 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 18, marginBottom: 22 }}>
        <Avatar initials={p.initials} size={64} bg={statusBg[p.status]} fg={statusColor[p.status]} />
        <div>
          <div style={{ fontFamily: serif, fontSize: 22, fontWeight: 600 }}>{p.name}</div>
          <div style={{ fontSize: 13, color: C.inkSoft }}>Patient ID: HMX-{1000 + p.id} &middot; {p.age} years</div>
        </div>
        <button style={{ ...withIcon(btn.outline), marginLeft: "auto" }}><Pencil size={13} /> Edit profile</button>
      </div>

      <div style={{ background: C.panel, border: `1px solid ${C.line}`, borderRadius: 12, padding: "20px 22px", marginBottom: 16 }}>
        <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 14 }}>Personal details</div>
        {rows.map(([l, v], i) => (
          <div key={l} style={{ display: "flex", justifyContent: "space-between", padding: "9px 0", borderTop: i > 0 ? `1px solid ${C.line}` : "none", fontSize: 13.5 }}>
            <span style={{ color: C.inkSoft }}>{l}</span><span style={{ fontWeight: 600 }}>{v}</span>
          </div>
        ))}
      </div>

      <div style={{ background: C.panel, border: `1px solid ${C.line}`, borderRadius: 12, padding: "20px 22px", marginBottom: 16 }}>
        <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 12 }}>Allergies</div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {p.allergies.map((a) => <Badge key={a} bg={C.signalPale} fg={C.signal}>{a}</Badge>)}
        </div>
      </div>

      <div style={{ background: C.panel, border: `1px solid ${C.line}`, borderRadius: 12, padding: "20px 22px" }}>
        <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 4 }}>Emergency contact</div>
        <div style={{ fontSize: 13.5, color: C.inkSoft }}>{p.emergency}</div>
      </div>
    </div>
  );
}

export function PatientDashboard({ onSignOut }) {
  const hrTrend = useMemo(() => genTrend(78, 4), []);
  const spo2Trend = useMemo(() => genTrend(97, 1.5), []);
  const bpTrend = useMemo(() => genTrend(120, 5), []);
  const tempTrend = useMemo(() => genTrend(98.3, 0.4), []);
  const weekTrend = useMemo(() => genTrend(78, 5, 30), []);

  const [section, setSection] = useState("overview");
  const [meds, setMeds] = useState(initialMedications);
  const [medsFilter, setMedsFilter] = useState("All");
  const [alertsList, setAlertsList] = useState(initialAlerts);
  const [alertsFilter, setAlertsFilter] = useState("All");
  const [consultData, setConsultData] = useState(initialConsultations);
  const [chat, setChat] = useState([{ role: "ai", text: "Hi Ananya, ask me anything about your health record." }]);
  const [logoutConfirm, setLogoutConfirm] = useState(false);
  const [callWith, setCallWith] = useState(null);

  const unreadAlerts = alertsList.filter((a) => !a.read).length;

  const navItems = [
    { id: "overview", icon: Home, label: "Overview" },
    { id: "medications", icon: Pill, label: "Medications" },
    { id: "consultations", icon: Video, label: "Consultations" },
    { id: "pharmacy", icon: ClipboardPlus, label: "Healthcare Analysis & Assistance" },
    { id: "ai", icon: MessageSquare, label: "AI assistant" },
  ];

  const pageTitles = {
    medications: ["Medications", "Your schedule, adherence and reminders"],
    consultations: ["Consultations", "Book, join and review visits with your care team"],
    pharmacy: ["Healthcare Analysis & Assistance", "AI-Powered Medical Report and Prescription Analysis"],
    ai: ["AI assistant", "Ask about anything already in your record"],
    settings: ["Settings", "Account, notifications and alert thresholds"],
    alerts: ["Alerts", "Everything flagged by the analytics engine"],
    profile: ["Your profile", "Personal and medical details on file"],
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", background: C.paper, fontFamily: sans, color: C.ink }}>
      <div style={{ display: "flex", minHeight: 680 }}>
        {/* ICON RAIL */}
        <div style={{ width: 68, background: C.panel, borderRight: `1px solid ${C.line}`, display: "flex", flexDirection: "column", alignItems: "center", padding: "20px 0", gap: 6 }}>
          <img src={logoImg} alt="HumaNex Logo" style={{ width: 30, height: 30, borderRadius: 8, objectFit: "cover", marginBottom: 20 }} />
          {navItems.map((n) => (
            <IconBtn key={n.id} icon={n.icon} label={n.label} active={section === n.id} onClick={() => setSection(n.id)} />
          ))}
          <div style={{ flex: 1 }} />
          <IconBtn icon={Settings} label="Settings" active={section === "settings"} onClick={() => setSection("settings")} />
          <IconBtn icon={LogOut} label="Sign out" onClick={() => setLogoutConfirm(true)} />
        </div>

        <div style={{ flex: 1, padding: "26px 34px" }}>
          {section === "overview" ? (
            <>
              {/* TOP BAR */}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 28 }}>
                <div>
                  <div style={{ fontFamily: serif, fontSize: 24, fontWeight: 600 }}>Good evening, Ananya</div>
                  <div style={{ fontSize: 13.5, color: C.inkSoft, marginTop: 2 }}>Thursday, September 10 &middot; your vitals are within range</div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
                  <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
                    <Search size={15} color={C.inkSoft} style={{ position: "absolute", left: 12 }} />
                    <input placeholder="Search records" style={{ width: 200, padding: "9px 12px 9px 34px", borderRadius: 8, border: `1px solid ${C.line}`, fontFamily: sans, fontSize: 13.5, outline: "none" }} />
                  </div>
                  <div style={{ position: "relative", cursor: "pointer" }} onClick={() => setSection("alerts")}>
                    <Bell size={19} color={C.inkSoft} strokeWidth={1.8} />
                    {unreadAlerts > 0 && <div style={{ position: "absolute", top: -3, right: -3, width: 8, height: 8, borderRadius: "50%", background: C.signal }} />}
                  </div>
                  <div style={{ cursor: "pointer" }} onClick={() => setSection("profile")}>
                    <Avatar initials="AR" />
                  </div>
                </div>
              </div>

              {/* VITALS ROW */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 16, marginBottom: 20 }}>
                <VitalCard icon={Heart} label="Heart rate" value={78} unit="bpm" trend={hrTrend} color={C.teal} />
                <VitalCard icon={Droplet} label="Blood oxygen" value={97} unit="% SpO2" trend={spo2Trend} color={C.teal} />
                <VitalCard icon={Activity} label="Blood pressure" value={122} unit="/80 mmHg" trend={bpTrend} color={C.amber} status="high" />
                <VitalCard icon={Thermometer} label="Temperature" value={98.4} unit="\u00b0F" trend={tempTrend} color={C.teal} />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr", gap: 16 }}>
                {/* LEFT COLUMN */}
                <div>
                  <div style={{ background: C.panel, border: `1px solid ${C.line}`, borderRadius: 12, padding: "20px 22px", marginBottom: 16 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 12 }}>
                      <div style={{ fontSize: 15, fontWeight: 600 }}>Heart rate, last 30 days</div>
                      <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 13, color: C.teal, fontWeight: 600 }}>
                        <TrendingUp size={14} /> Trending steady
                      </div>
                    </div>
                    <div style={{ height: 170 }}>
                      <ResponsiveContainer>
                        <AreaChart data={weekTrend}>
                          <defs>
                            <linearGradient id="hr-fill" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor={C.teal} stopOpacity={0.18} />
                              <stop offset="100%" stopColor={C.teal} stopOpacity={0} />
                            </linearGradient>
                          </defs>
                          <XAxis dataKey="day" hide />
                          <YAxis hide domain={["dataMin - 5", "dataMax + 5"]} />
                          <Tooltip contentStyle={{ fontFamily: sans, fontSize: 12.5, border: `1px solid ${C.line}`, borderRadius: 8 }} />
                          <Area type="monotone" dataKey="value" stroke={C.teal} strokeWidth={2} fill="url(#hr-fill)" />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  <div style={{ background: C.panel, border: `1px solid ${C.line}`, borderRadius: 12, padding: "20px 22px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 14 }}>
                      <div style={{ fontSize: 15, fontWeight: 600 }}>Today's medication</div>
                      <span onClick={() => setSection("medications")} style={{ fontSize: 13, color: C.teal, fontWeight: 600, cursor: "pointer" }}>View schedule</span>
                    </div>
                    {meds.slice(0, 3).map((m, i) => (
                      <div key={m.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "13px 0", borderTop: i > 0 ? `1px solid ${C.line}` : "none" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                          <Pill size={16} color={C.inkSoft} strokeWidth={1.8} />
                          <div>
                            <div style={{ fontSize: 14, fontWeight: 600 }}>{m.name} <span style={{ fontWeight: 400, color: C.inkSoft }}>&middot; {m.dose}</span></div>
                            <div style={{ fontSize: 12.5, color: C.inkSoft }}>{m.time}</div>
                          </div>
                        </div>
                        <MedicationStatusBadge status={m.status} />
                      </div>
                    ))}
                  </div>
                </div>

                {/* RIGHT COLUMN */}
                <div>
                  <div style={{ background: C.panel, border: `1px solid ${C.line}`, borderRadius: 12, padding: "18px 20px", marginBottom: 16 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 12 }}>
                      <div style={{ fontSize: 15, fontWeight: 600 }}>Alerts</div>
                      <span onClick={() => setSection("alerts")} style={{ fontSize: 12.5, color: C.teal, fontWeight: 600, cursor: "pointer" }}>View all</span>
                    </div>
                    {alertsList.slice(0, 2).map((a, i) => (
                      <div key={a.id} style={{
                        borderLeft: `3px solid ${a.level === "critical" ? C.signal : C.teal}`,
                        background: a.level === "critical" ? C.signalPale : C.tealPale,
                        padding: "10px 12px", marginBottom: i < 1 ? 10 : 0, borderRadius: "0 8px 8px 0",
                      }}>
                        <div style={{ display: "flex", gap: 7, marginBottom: 4 }}>
                          {a.level === "critical" ? <AlertTriangle size={14} color={C.signal} /> : <CheckCircle2 size={14} color={C.tealDark} />}
                          <span style={{ fontSize: 12, fontWeight: 600, color: a.level === "critical" ? C.signal : C.tealDark }}>{a.time}</span>
                        </div>
                        <div style={{ fontSize: 13, lineHeight: 1.5, color: C.ink }}>{a.text}</div>
                      </div>
                    ))}
                  </div>

                  <div style={{ background: C.ink, borderRadius: 12, padding: "18px 20px", color: "#fff" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
                      <Sparkles size={15} color="#9FE1CB" />
                      <span style={{ fontSize: 14.5, fontWeight: 600 }}>Ask HumaNex</span>
                    </div>
                    <div style={{ fontSize: 13, lineHeight: 1.6, color: "#C7D6D2", marginBottom: 14 }}>
                      "What medicines are scheduled today?" &middot; "Show my recent alerts" &middot; "Summarize the last 7 days"
                    </div>
                    <button onClick={() => setSection("ai")} style={{ display: "flex", width: "100%", gap: 8, border: "none", background: C.teal, color: "#fff", padding: "10px 14px", borderRadius: 8, fontFamily: sans, fontSize: 13.5, fontWeight: 600, cursor: "pointer", alignItems: "center", justifyContent: "center" }}>
                      <MessageSquare size={14} /> Open assistant
                    </button>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <>
              <BackBar title={pageTitles[section][0]} sub={pageTitles[section][1]} onBack={() => setSection("overview")} />
              {section === "medications" && <MedicationsPage meds={meds} setMeds={setMeds} filter={medsFilter} setFilter={setMedsFilter} />}
              {section === "consultations" && <ConsultationsPage data={consultData} setData={setConsultData} onJoinCall={(name) => setCallWith(name)} />}
              {section === "pharmacy" && <PharmacyPatientPage />}
              {section === "ai" && <AIAssistantPage chat={chat} setChat={setChat} />}
              {section === "settings" && <SettingsPage />}
              {section === "alerts" && <AlertsPage alerts={alertsList} setAlerts={setAlertsList} filter={alertsFilter} setFilter={setAlertsFilter} />}
              {section === "profile" && <ProfilePage />}
            </>
          )}
        </div>
      </div>
      <AppFooterBar />

      {logoutConfirm && (
        <Modal title="Sign out" onClose={() => setLogoutConfirm(false)} width={360}>
          <p style={{ fontSize: 13.5, color: C.inkSoft, lineHeight: 1.6, marginBottom: 20 }}>
            Are you sure you want to sign out of HumaNex? You'll need to sign in again to see your dashboard.
          </p>
          <div style={{ display: "flex", gap: 10 }}>
            <button onClick={() => setLogoutConfirm(false)} style={{ ...btn.outline, flex: 1 }}>Cancel</button>
            <button onClick={() => { setLogoutConfirm(false); onSignOut(); }} style={{ ...btn.danger, flex: 1 }}>Sign out</button>
          </div>
        </Modal>
      )}

      {callWith && <CallOverlay name={callWith} sub="Video consultation" onClose={() => setCallWith(null)} />}
    </div>
  );
}

