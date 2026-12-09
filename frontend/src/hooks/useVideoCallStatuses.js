import { useCallback, useEffect, useState } from "react";
import { getVideoCallStatus } from "../api/video.js";

const NOT_STARTED_POLL_MS = 10_000;
const PENDING_POLL_MS = 3_000;
const ERROR_RETRY_MS = 10_000;
const VIDEO_STATUSES = new Set(["not_started", "creating", "active", "ending", "ended"]);

export function useVideoCallStatuses(appointments, pausedAppointmentId = null) {
  const [statuses, setStatuses] = useState({});
  const [errors, setErrors] = useState({});
  const [refreshVersion, setRefreshVersion] = useState(0);

  useEffect(() => {
    let active = true;
    const timers = new Map();
    const inFlight = new Map();
    const controllerByAppointment = new Map();
    const booked = appointments.filter((appointment) => appointment.status === "booked");
    const bookedIds = new Set(booked.map((appointment) => String(appointment.id)));

    setStatuses((current) => Object.fromEntries(
      Object.entries(current).filter(([id]) => bookedIds.has(String(id)))
    ));
    setErrors((current) => Object.fromEntries(
      Object.entries(current).filter(([id]) => bookedIds.has(String(id)))
    ));

    function clearTimer(appointmentId) {
      const timer = timers.get(appointmentId);
      if (timer !== undefined) window.clearTimeout(timer);
      timers.delete(appointmentId);
    }

    function schedule(appointment, delay) {
      const appointmentId = appointment.id;
      clearTimer(appointmentId);
      if (!active || document.visibilityState !== "visible" || appointmentId === pausedAppointmentId) return;
      const timer = window.setTimeout(() => {
        timers.delete(appointmentId);
        void pollAppointment(appointment);
      }, delay);
      timers.set(appointmentId, timer);
    }

    async function pollAppointment(appointment) {
      const appointmentId = appointment.id;
      const currentController = controllerByAppointment.get(appointmentId);
      if (!active || document.visibilityState !== "visible" || appointmentId === pausedAppointmentId) return;
      if (inFlight.has(appointmentId) && !currentController?.signal.aborted) return;

      const controller = new AbortController();
      inFlight.set(appointmentId, true);
      controllerByAppointment.set(appointmentId, controller);
      try {
        const data = await getVideoCallStatus(appointmentId, { signal: controller.signal });
        if (!active || controller.signal.aborted) return;
        if (!VIDEO_STATUSES.has(data.status)) throw new Error("The consultation status response was invalid.");

        setStatuses((current) => ({ ...current, [appointmentId]: data.status }));
        setErrors((current) => {
          if (!current[appointmentId]) return current;
          const next = { ...current };
          delete next[appointmentId];
          return next;
        });

        if (data.status === "not_started") schedule(appointment, NOT_STARTED_POLL_MS);
        else if (["creating", "ending"].includes(data.status)) schedule(appointment, PENDING_POLL_MS);
        else clearTimer(appointmentId);
      } catch (error) {
        if (!active || controller.signal.aborted || error?.name === "AbortError") return;
        setErrors((current) => ({ ...current, [appointmentId]: error.message }));
        schedule(appointment, ERROR_RETRY_MS);
      } finally {
        if (controllerByAppointment.get(appointmentId) === controller) {
          controllerByAppointment.delete(appointmentId);
          inFlight.delete(appointmentId);
        }
      }
    }

    function clearTimers() {
      timers.forEach((timer) => window.clearTimeout(timer));
      timers.clear();
    }

    function handleVisibility() {
      if (document.visibilityState === "hidden") {
        clearTimers();
        controllerByAppointment.forEach((controller) => controller.abort());
        return;
      }
      booked.forEach((appointment) => void pollAppointment(appointment));
    }

    document.addEventListener("visibilitychange", handleVisibility);
    if (document.visibilityState === "visible") {
      booked.forEach((appointment) => void pollAppointment(appointment));
    }

    return () => {
      active = false;
      clearTimers();
      controllerByAppointment.forEach((controller) => controller.abort());
      controllerByAppointment.clear();
      inFlight.clear();
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [appointments, pausedAppointmentId, refreshVersion]);

  const refresh = useCallback(() => setRefreshVersion((version) => version + 1), []);
  return { statuses, errors, refresh };
}
