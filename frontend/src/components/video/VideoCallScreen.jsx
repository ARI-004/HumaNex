import { useState } from "react";
import {
  AlertTriangle,
  Camera,
  CameraOff,
  LoaderCircle,
  Mic,
  MicOff,
  MonitorUp,
  PhoneOff,
  Radio,
  Wifi,
} from "lucide-react";
import {
  CallingState,
  SpeakerLayout,
  useCallStateHooks,
} from "@stream-io/video-react-sdk";

function describeDeviceError(error, deviceName) {
  if (["NotAllowedError", "PermissionDeniedError"].includes(error?.name)) {
    return `Allow ${deviceName.toLowerCase()} access in your browser settings, then try again.`;
  }
  if (["NotFoundError", "DevicesNotFoundError"].includes(error?.name)) {
    return `No ${deviceName.toLowerCase()} is available. Connect one or continue without it.`;
  }
  return `Could not change the ${deviceName.toLowerCase()} setting. Check browser permissions and try again.`;
}

function VideoControls({ viewerRole, onLeave, onEnd, ending }) {
  const {
    useCameraState,
    useMicrophoneState,
    useScreenShareState,
    useHasPermissions,
  } = useCallStateHooks();
  const cameraState = useCameraState();
  const microphoneState = useMicrophoneState();
  const screenShareState = useScreenShareState();
  const canPublishAudio = useHasPermissions("send-audio");
  const canPublishVideo = useHasPermissions("send-video");
  const canShareScreen = useHasPermissions("screenshare");
  const [deviceError, setDeviceError] = useState("");
  const [busyControl, setBusyControl] = useState("");

  async function toggleDevice(action, label) {
    if (busyControl) return;
    setBusyControl(label);
    setDeviceError("");
    try {
      await action();
    } catch (error) {
      if (label === "Screen sharing" && error?.name === "AbortError") {
        setDeviceError("");
      } else if (label === "Screen sharing" && ["NotAllowedError", "PermissionDeniedError"].includes(error?.name)) {
        setDeviceError("Screen sharing was cancelled or blocked by browser permission settings.");
      } else {
        setDeviceError(describeDeviceError(error, label));
      }
    } finally {
      setBusyControl("");
    }
  }

  const screenSharingSupported = typeof navigator !== "undefined"
    && Boolean(navigator.mediaDevices?.getDisplayMedia);
  const screenShareUnavailableReason = !canShareScreen
    ? "Screen sharing is not permitted for this call."
    : !screenSharingSupported ? "Screen sharing is not supported by this browser." : "";
  const deviceNotices = [
    !cameraState.devices.length ? "No camera is available." : "",
    !microphoneState.devices.length ? "No microphone is available." : "",
    !canPublishVideo ? "Camera publishing is not permitted for this call." : "",
    !canPublishAudio ? "Microphone publishing is not permitted for this call." : "",
    screenShareUnavailableReason,
  ].filter(Boolean).join(" ");

  return (
    <div className="hn-video-controls-wrap">
      {(deviceError || deviceNotices) && (
        <div className="hn-video-device-alert" role="status">
          <AlertTriangle size={15} />
          {deviceError || deviceNotices}
        </div>
      )}
      <div className="hn-video-controls" aria-label="Call controls">
        <button
          type="button"
          className={`hn-video-control ${microphoneState.isMute ? "is-off" : ""}`}
          aria-label={microphoneState.isMute ? "Turn microphone on" : "Turn microphone off"}
          aria-pressed={!microphoneState.isMute}
          aria-busy={busyControl === "Microphone"}
          title={!canPublishAudio ? "Microphone publishing is not permitted for this call." : microphoneState.isMute ? "Turn microphone on" : "Turn microphone off"}
          disabled={!canPublishAudio || busyControl !== "" || (!microphoneState.devices.length && microphoneState.isMute)}
          onClick={() => toggleDevice(() => microphoneState.microphone.toggle(), "Microphone")}
        >
          {busyControl === "Microphone" ? <LoaderCircle className="hn-video-spin" size={19} /> : microphoneState.isMute ? <MicOff size={19} /> : <Mic size={19} />}
        </button>
        <button
          type="button"
          className={`hn-video-control ${cameraState.isMute ? "is-off" : ""}`}
          aria-label={cameraState.isMute ? "Turn camera on" : "Turn camera off"}
          aria-pressed={!cameraState.isMute}
          aria-busy={busyControl === "Camera"}
          title={!canPublishVideo ? "Camera publishing is not permitted for this call." : cameraState.isMute ? "Turn camera on" : "Turn camera off"}
          disabled={!canPublishVideo || busyControl !== "" || (!cameraState.devices.length && cameraState.isMute)}
          onClick={() => toggleDevice(() => cameraState.camera.toggle(), "Camera")}
        >
          {busyControl === "Camera" ? <LoaderCircle className="hn-video-spin" size={19} /> : cameraState.isMute ? <CameraOff size={19} /> : <Camera size={19} />}
        </button>
        <button
          type="button"
          className={`hn-video-control ${screenShareState.isEnabled ? "is-on" : ""}`}
          aria-label={screenShareState.isEnabled ? "Stop screen sharing" : "Share screen"}
          aria-pressed={screenShareState.isEnabled}
          aria-busy={busyControl === "Screen sharing"}
          title={screenShareUnavailableReason || (screenShareState.isEnabled ? "Stop screen sharing" : "Share screen")}
          disabled={Boolean(screenShareUnavailableReason) || busyControl !== ""}
          onClick={() => toggleDevice(() => screenShareState.screenShare.toggle(), "Screen sharing")}
        >
          {busyControl === "Screen sharing" ? <LoaderCircle className="hn-video-spin" size={19} /> : <MonitorUp size={19} />}
        </button>
        <button
          type="button"
          className="hn-video-control hn-video-leave"
          aria-label="Leave call"
          title="Leave call"
          onClick={onLeave}
        >
          <PhoneOff size={19} />
        </button>
        {viewerRole === "doctor" && (
          <button type="button" className="hn-video-end" disabled={ending} aria-busy={ending} onClick={onEnd}>
            {ending ? <LoaderCircle className="hn-video-spin" size={16} /> : <PhoneOff size={16} />}
            {ending ? "Ending consultation…" : "End consultation"}
          </button>
        )}
      </div>
    </div>
  );
}

export function VideoCallScreen({ appointment, viewerRole, onClose, onEnd }) {
  const {
    useCallCallingState,
    useRemoteParticipants,
    useCallEndedAt,
  } = useCallStateHooks();
  const callingState = useCallCallingState();
  const remoteParticipants = useRemoteParticipants();
  const callEndedAt = useCallEndedAt();
  const [ending, setEnding] = useState(false);
  const participant = viewerRole === "doctor" ? appointment.patient : appointment.doctor;
  const hasEnded = Boolean(callEndedAt);

  function confirmEnd() {
    if (ending || !window.confirm("End this consultation for both participants?")) return;
    setEnding(true);
    Promise.resolve(onEnd()).finally(() => setEnding(false));
  }

  let connectionLabel = "Connected";
  let connectionClass = "connected";
  if (callingState === CallingState.JOINING) {
    connectionLabel = "Joining consultation";
    connectionClass = "connecting";
  } else if ([CallingState.RECONNECTING, CallingState.MIGRATING, CallingState.OFFLINE].includes(callingState)) {
    connectionLabel = "Reconnecting";
    connectionClass = "connecting";
  } else if (hasEnded) {
    connectionLabel = "Consultation ended";
    connectionClass = "ended";
  } else if ([CallingState.LEFT, CallingState.RECONNECTING_FAILED].includes(callingState)) {
    connectionLabel = "Connection interrupted";
    connectionClass = "connecting";
  } else if (callingState !== CallingState.JOINED) {
    connectionLabel = "Connection interrupted";
    connectionClass = "connecting";
  }

  return (
    <div className="hn-video-screen">
      <header className="hn-video-header">
        <div className="hn-video-brand">
          <span className="hn-video-brand-mark"><Radio size={17} /></span>
          <div>
            <strong>HumaNex consultation</strong>
            <span>Appointment #{appointment.id}</span>
          </div>
        </div>
        <div className="hn-video-participant-heading">
          <span className="hn-video-eyebrow">{viewerRole === "doctor" ? "PATIENT" : "DOCTOR"}</span>
          <strong>{participant?.name || "Consultation participant"}</strong>
        </div>
        <div className={`hn-video-connection ${connectionClass}`} role="status">
          {connectionClass === "connecting" ? <LoaderCircle className="hn-video-spin" size={15} /> : <Wifi size={15} />}
          {connectionLabel}
        </div>
      </header>

      <main className="hn-video-stage">
        <SpeakerLayout participantsBarPosition="bottom" participantsBarLimit={2} />
        {!hasEnded && callingState === CallingState.JOINED && remoteParticipants.length === 0 && (
          <div className="hn-video-waiting" role="status">
            <div className="hn-video-waiting-icon"><Radio size={18} /></div>
            <strong>Waiting for {participant?.name || "the other participant"}</strong>
            <span>They can join from their appointment dashboard.</span>
          </div>
        )}
        {[CallingState.RECONNECTING_FAILED, CallingState.LEFT].includes(callingState) && !hasEnded && (
          <div className="hn-video-network-alert" role="alert">
            <AlertTriangle size={17} /> The connection was interrupted. Leave and rejoin to get a fresh session.
          </div>
        )}
        {hasEnded && (
          <div className="hn-video-ended-card" role="status">
            <strong>Consultation ended</strong>
            <span>This call has been ended by the doctor.</span>
            <button className="hn-video-primary" onClick={onClose}>Return to appointments</button>
          </div>
        )}
      </main>

      <footer className="hn-video-footer">
        <div className="hn-video-footer-info">
          <span>{appointment.appointmentDateTime ? new Date(appointment.appointmentDateTime).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "Scheduled consultation"}</span>
          <span aria-hidden="true">·</span>
          <span>{remoteParticipants.length > 0 ? "Both participants are connected" : "Waiting for the other participant"}</span>
        </div>
        {ending && <div className="hn-video-ending-note" role="status">Ending consultation…</div>}
        {hasEnded
          ? <button type="button" className="hn-video-secondary" onClick={onClose}>Return to appointments</button>
          : <VideoControls viewerRole={viewerRole} onLeave={onClose} onEnd={confirmEnd} ending={ending} />}
      </footer>
    </div>
  );
}
