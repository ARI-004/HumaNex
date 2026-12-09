import React, { useEffect, useState } from "react";
import {
  StreamCall,
  StreamTheme,
  StreamVideo,
} from "@stream-io/video-react-sdk";
import { joinVideoCall } from "../../api/video.js";
import { acquireStreamSession, isStreamTokenError } from "./streamSession.js";
import { VideoCallScreen } from "./VideoCallScreen.jsx";
import "@stream-io/video-react-sdk/dist/css/styles.css";
import "./video-consultation.css";

function sanitizeRenderError(error) {
  return String(error?.message || "Unknown video rendering error")
    .replace(/\bBearer\s+[^\s,;]+/gi, "Bearer [REDACTED]")
    .replace(/\beyJ[a-zA-Z0-9_-]{8,}\.[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+\b/g, "[REDACTED_TOKEN]")
    .replace(/(api[_ -]?(?:key|secret)|authorization|token)(\s*[=:]\s*)[^\s,;]+/gi, "$1$2[REDACTED]")
    .replace(/humanex_user_[\w-]+/g, "[REDACTED_USER_ID]")
    .slice(0, 240);
}

class VideoRenderErrorBoundary extends React.Component {
  state = { hasError: false, message: "", retrying: false, retryMessage: "" };

  static getDerivedStateFromError(error) {
    return { hasError: true, message: sanitizeRenderError(error) };
  }

  componentDidCatch(error) {
    console.error("HumaNex video render failed.", JSON.stringify({
      name: /^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(error?.name || "") ? error.name : "Error",
      message: sanitizeRenderError(error),
    }));
    try { this.props.onRenderError?.(); } catch { /* Preserve the visible error fallback. */ }
  }

  componentDidUpdate(previousProps) {
    if (this.state.hasError && previousProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, message: "", retrying: false, retryMessage: "" });
    }
  }

  handleRetry = async () => {
    if (this.state.retrying || typeof this.props.onRetry !== "function") return;
    this.setState({ retrying: true, retryMessage: "" });
    try {
      const succeeded = await this.props.onRetry();
      if (succeeded === false) {
        this.setState({ retrying: false, retryMessage: "A fresh video session could not be created. Check the connection and retry." });
      } else {
        this.setState({ retrying: false, retryMessage: "Requesting a fresh video session…" });
      }
    } catch {
      this.setState({ retrying: false, retryMessage: "A fresh video session could not be created. Check the connection and retry." });
    }
  };

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <div className="hn-video-overlay" role="dialog" aria-modal="true" aria-label="Video consultation error">
        <section className="hn-video-error-card" role="alert">
          <div className="hn-video-error-mark" aria-hidden="true">!</div>
          <h2>Video consultation could not be displayed</h2>
          <p>Return to appointments or try a fresh, appointment-authorized Stream session.</p>
          {import.meta.env.DEV && <pre className="hn-video-debug-error">{this.state.message}</pre>}
          {this.state.retryMessage && <p role="status">{this.state.retryMessage}</p>}
          <div className="hn-video-error-actions">
            <button className="hn-video-secondary" onClick={this.props.onClose}>Back to appointments</button>
            {this.props.onRetry && <button className="hn-video-primary" disabled={this.state.retrying} onClick={this.handleRetry}>
              {this.state.retrying ? "Retrying…" : "Retry"}
            </button>}
          </div>
        </section>
      </div>
    );
  }
}

function connectionError(error) {
  if (error?.status === 409) return error.message;
  if (error?.name === "NotAllowedError" || error?.name === "PermissionDeniedError") {
    return "Browser permission was denied. Allow camera and microphone access, then retry.";
  }
  if (error?.name === "NotFoundError") return "A required camera or microphone could not be found.";
  if (isStreamTokenError(error)) return "The Stream session could not authenticate. Get a fresh session and try again.";
  return "Could not connect to the consultation. Check your network and try again.";
}

export function VideoConsultation({
  credentials,
  appointment,
  viewerRole,
  onClose,
  onEnd,
  onRetry,
}) {
  const [session, setSession] = useState(null);
  const [connecting, setConnecting] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    let acquiredSession;
    const controller = new AbortController();
    setConnecting(true);
    setError("");

    async function connect() {
      try {
        try {
          acquiredSession = await acquireStreamSession(credentials);
        } catch (firstError) {
          if (!active) return;
          if (!isStreamTokenError(firstError)) throw firstError;
          // Stream tokens are short-lived. Obtain a fresh, appointment-authorized
          // token from the backend once when Stream reports an auth/token error.
          const freshCredentials = await joinVideoCall(appointment.id, { signal: controller.signal });
          if (!active) return;
          acquiredSession = await acquireStreamSession(freshCredentials);
        }
        if (!active) {
          acquiredSession.release();
          return;
        }
        setSession({ ...acquiredSession, credentials });
        setConnecting(false);
      } catch (connectError) {
        if (!active) return;
        acquiredSession?.release();
        setError(connectionError(connectError));
        setConnecting(false);
      }
    }

    void connect();
    return () => {
      active = false;
      controller.abort();
      acquiredSession?.release();
    };
  }, [credentials, appointment.id]);

  if (error) {
    return (
      <div className="hn-video-overlay" role="dialog" aria-modal="true" aria-label="Video consultation connection error">
        <section className="hn-video-error-card" role="alert">
          <div className="hn-video-error-mark" aria-hidden="true">!</div>
          <h2>Could not join the consultation</h2>
          <p>{error}</p>
          <div className="hn-video-error-actions">
            <button className="hn-video-secondary" onClick={onClose}>Return to appointments</button>
            <button className="hn-video-primary" onClick={onRetry}>Try again</button>
          </div>
        </section>
      </div>
    );
  }

  if (connecting || !session || session.credentials !== credentials) {
    return (
      <div className="hn-video-overlay" role="dialog" aria-modal="true" aria-label="Connecting to video consultation">
        <div className="hn-video-loading">
          <div className="hn-video-spinner" aria-hidden="true" />
          <h2>Connecting securely</h2>
          <p>Joining your scheduled consultation…</p>
        </div>
      </div>
    );
  }

  async function leaveAndClose() {
    await session.leave();
    onClose();
  }

  return (
    <div className="hn-video-overlay" role="dialog" aria-modal="true" aria-label="Video consultation">
      <VideoRenderErrorBoundary
        resetKey={credentials}
        onRetry={onRetry}
        onClose={leaveAndClose}
        onRenderError={() => {
          void session.leave();
          session.release();
        }}
      >
        <StreamVideo client={session.client}>
          <StreamCall call={session.call}>
            <StreamTheme className="hn-video-theme">
              <VideoCallScreen
                appointment={appointment}
                viewerRole={viewerRole}
                onClose={leaveAndClose}
                onEnd={onEnd}
              />
            </StreamTheme>
          </StreamCall>
        </StreamVideo>
      </VideoRenderErrorBoundary>
    </div>
  );
}
