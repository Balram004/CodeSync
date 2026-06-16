/* eslint-disable complexity, sonarjs/cognitive-complexity */
import { useEffect, useRef, useState } from "react";
import { getAppConfig } from "../services/api";

const DEFAULT_ICE_SERVERS = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
];

export default function VideoCall({ socket, roomId, users, mySocketId, isDark, hidden = false, onIncomingCall = () => {} }) {
  const [callActive, setCallActive] = useState(false);
  const [muted, setMuted] = useState(false);
  const [videoOff, setVideoOff] = useState(false);
  const [incomingCall, setIncomingCall] = useState(null);
  const [status, setStatus] = useState("");

  useEffect(() => {
    onIncomingCall(Boolean(incomingCall));
  }, [incomingCall, onIncomingCall]);
  const [iceServers, setIceServers] = useState(DEFAULT_ICE_SERVERS);

  const localStreamRef = useRef(null);
  const localVideoRef = useRef(null);
  const peersRef = useRef({});
  const remoteVideosRef = useRef({});
  const socketRef = useRef(socket);

  // keep socketRef in sync without re-registering events
  useEffect(() => { socketRef.current = socket; }, [socket]);

  useEffect(() => {
    getAppConfig()
      .then((config) => {
        if (Array.isArray(config.iceServers) && config.iceServers.length) {
          setIceServers(config.iceServers);
        }
      })
      .catch(() => {});
  }, []);

  // ── helpers ───────────────────────────────────────────────────────────────

  async function getLocalStream() {
    if (localStreamRef.current) return localStreamRef.current;
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
    localStreamRef.current = stream;
    if (localVideoRef.current) localVideoRef.current.srcObject = stream;
    return stream;
  }

  function stopLocalStream() {
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    localStreamRef.current = null;
    if (localVideoRef.current) localVideoRef.current.srcObject = null;
  }

  function createPeer(targetSocketId) {
    if (peersRef.current[targetSocketId]) return peersRef.current[targetSocketId];

    const pc = new RTCPeerConnection({ iceServers });

    localStreamRef.current?.getTracks().forEach((track) =>
      pc.addTrack(track, localStreamRef.current)
    );

    pc.onicecandidate = ({ candidate }) => {
      if (candidate) socketRef.current?.emit("webrtc-ice", { targetSocketId, candidate });
    };

    pc.ontrack = ({ streams }) => {
      const video = remoteVideosRef.current[targetSocketId];
      if (video && streams[0]) video.srcObject = streams[0];
    };

    peersRef.current[targetSocketId] = pc;
    return pc;
  }

  function closePeer(socketId) {
    peersRef.current[socketId]?.close();
    delete peersRef.current[socketId];
    const video = remoteVideosRef.current[socketId];
    if (video) video.srcObject = null;
  }

  function closeAllPeers() {
    Object.keys(peersRef.current).forEach(closePeer);
  }

  // ── actions ───────────────────────────────────────────────────────────────

  async function startCall() {
    try {
      setStatus("Getting camera & mic...");
      await getLocalStream();
      setCallActive(true);

      const others = users.filter((u) => u.socketId && u.socketId !== mySocketId);
      if (!others.length) {
        setStatus("You're the only one here");
        return;
      }
      others.forEach((u) =>
        socketRef.current?.emit("call-user", { roomId, targetSocketId: u.socketId })
      );
      setStatus("Calling others...");
    } catch {
      setStatus("Camera/mic access denied");
    }
  }

  async function acceptCall() {
    const from = incomingCall;
    setIncomingCall(null);
    try {
      await getLocalStream();
      setCallActive(true);
      socketRef.current?.emit("call-accepted", { targetSocketId: from.fromSocketId });
      setStatus("Connecting...");
    } catch {
      setStatus("Camera/mic access denied");
    }
  }

  function rejectCall() {
    socketRef.current?.emit("call-rejected", { targetSocketId: incomingCall.fromSocketId });
    setIncomingCall(null);
  }

  function endCall() {
    closeAllPeers();
    stopLocalStream();
    setCallActive(false);
    setStatus("");
    // guard: only emit if socket still alive
    if (socketRef.current?.connected) {
      socketRef.current.emit("call-ended", { roomId });
    }
  }

  function toggleMute() {
    localStreamRef.current?.getAudioTracks().forEach((t) => { t.enabled = !t.enabled; });
    setMuted((m) => !m);
  }

  function toggleVideo() {
    localStreamRef.current?.getVideoTracks().forEach((t) => { t.enabled = !t.enabled; });
    setVideoOff((v) => !v);
  }

  // ── socket event listeners (register once, use ref for socket) ────────────

  useEffect(() => {
    // handlers use socketRef so they're always fresh without re-registering

    async function onIncomingCall(data) {
      setIncomingCall(data);
    }

    async function onCallAccepted({ fromSocketId }) {
      const pc = createPeer(fromSocketId);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      socketRef.current?.emit("webrtc-offer", { roomId, targetSocketId: fromSocketId, offer });
      setStatus("Connecting...");
    }

    function onCallRejected() {
      setStatus("Call declined");
      setTimeout(() => setStatus(""), 2500);
    }

    async function onOffer({ fromSocketId, offer }) {
      const pc = createPeer(fromSocketId);
      await pc.setRemoteDescription(new RTCSessionDescription(offer));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      socketRef.current?.emit("webrtc-answer", { targetSocketId: fromSocketId, answer });
      setStatus("Connected");
    }

    async function onAnswer({ fromSocketId, answer }) {
      const pc = peersRef.current[fromSocketId];
      if (pc) await pc.setRemoteDescription(new RTCSessionDescription(answer));
      setStatus("Connected");
    }

    async function onIce({ fromSocketId, candidate }) {
      const pc = peersRef.current[fromSocketId];
      try {
        if (pc) await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {
        setStatus("Connection issue");
      }
    }

    function onCallEnded({ fromSocketId }) {
      closePeer(fromSocketId);
      if (!Object.keys(peersRef.current).length) {
        stopLocalStream();
        setCallActive(false);
        setStatus("Call ended");
        setTimeout(() => setStatus(""), 2500);
      }
    }

    // We listen on a stable reference — the socket object itself rarely changes
    // but we use socketRef.current inside handlers so they're always fresh
    const s = socketRef.current;
    if (!s) return;

    s.on("incoming-call", onIncomingCall);
    s.on("call-accepted", onCallAccepted);
    s.on("call-rejected", onCallRejected);
    s.on("webrtc-offer", onOffer);
    s.on("webrtc-answer", onAnswer);
    s.on("webrtc-ice", onIce);
    s.on("call-ended", onCallEnded);

    return () => {
      s.off("incoming-call", onIncomingCall);
      s.off("call-accepted", onCallAccepted);
      s.off("call-rejected", onCallRejected);
      s.off("webrtc-offer", onOffer);
      s.off("webrtc-answer", onAnswer);
      s.off("webrtc-ice", onIce);
      s.off("call-ended", onCallEnded);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [socket]); // re-register only if socket instance itself changes

  // cleanup on page leave — NO socket.emit here
  useEffect(() => {
    return () => {
      closeAllPeers();
      stopLocalStream();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── styles ────────────────────────────────────────────────────────────────

  const border = isDark ? "#1a1a2e" : "#d0d4e8";
  const text = isDark ? "#e2e8f0" : "#1a1a2e";
  const subtle = isDark ? "#555" : "#888";
  const videoBg = isDark ? "#12121e" : "#d8daf0";

  const remoteUsers = users.filter((u) => u.socketId && u.socketId !== mySocketId);

  // ── render ────────────────────────────────────────────────────────────────

  return (
    <div style={{ position: "relative", display: "flex", flexDirection: "column", height: "100%", overflowY: "auto" }}>

      {hidden && incomingCall && (
        <div style={{
          position: "fixed",
          top: 16,
          right: 16,
          zIndex: 999,
          width: 320,
          padding: "12px 14px",
          borderRadius: 10,
          background: isDark ? "#0e1320" : "#f8fbff",
          border: `1px solid ${isDark ? "#1f2a44" : "#cdd5ea"}`,
          boxShadow: "0 12px 30px rgba(0,0,0,0.15)",
        }}>
          <span style={{ fontSize: 11, color: isDark ? "#f0f7ff" : "#1b243d" }}>
            <strong style={{ color: incomingCall.fromColor || "#00d9ff" }}>
              {incomingCall.fromName}
            </strong>{" "}is calling...
          </span>
          <div style={{ display: "flex", gap: 6, marginTop: 10 }}>
            <button onClick={acceptCall} style={btn("#00e5a0", "#0d0d14")}>Accept</button>
            <button onClick={rejectCall} style={btn("#ff5e7d", "#0d0d14")}>Decline</button>
          </div>
        </div>
      )}

      <div style={{ display: hidden ? "none" : "flex", flexDirection: "column", height: "100%", overflowY: "auto" }}>

      {/* incoming call banner */}
      {incomingCall && !hidden && (
        <div style={{
          margin: 10, padding: "10px 14px", borderRadius: 10,
          background: "rgba(0,217,255,0.08)", border: "1px solid rgba(0,217,255,0.3)",
          display: "flex", flexDirection: "column", gap: 8,
        }}>
          <span style={{ fontSize: 12, color: text }}>
            <strong style={{ color: incomingCall.fromColor || "#00d9ff" }}>
              {incomingCall.fromName}
            </strong>{" "}is calling...
          </span>
          <div style={{ display: "flex", gap: 6 }}>
            <button onClick={acceptCall} style={btn("#00e5a0", "#0d0d14")}>Accept</button>
            <button onClick={rejectCall} style={btn("#ff5e7d", "#0d0d14")}>Decline</button>
          </div>
        </div>
      )}

      {/* local video */}
      <div style={{ padding: "10px 10px 0", display: "flex", flexDirection: "column", gap: 8 }}>
        <div style={{
          background: videoBg, borderRadius: 10, overflow: "hidden",
          aspectRatio: "16/9", position: "relative", border: `1px solid ${border}`,
        }}>
          <video ref={localVideoRef} autoPlay muted playsInline
            style={{ width: "100%", height: "100%", objectFit: "cover",
              display: callActive && !videoOff ? "block" : "none" }} />
          {(!callActive || videoOff) && (
            <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center" }}>
              <span style={{ fontSize: callActive ? 28 : 11, color: subtle }}>
                {callActive ? "📷" : "Camera preview"}
              </span>
            </div>
          )}
          <span style={{
            position: "absolute", bottom: 6, left: 8, fontSize: 10,
            color: "#fff", background: "rgba(0,0,0,0.5)", borderRadius: 4, padding: "2px 6px",
          }}>You</span>
        </div>

        {/* call controls */}
        {callActive ? (
          <div style={{ display: "flex", gap: 6 }}>
            <button onClick={toggleMute} style={btn(muted ? "#ff9f43" : border, muted ? "#0d0d14" : text)}>
              {muted ? "🔇 Unmute" : "🎙 Mute"}
            </button>
            <button onClick={toggleVideo} style={btn(videoOff ? "#ff9f43" : border, videoOff ? "#0d0d14" : text)}>
              {videoOff ? "📵 Show" : "📷 Hide"}
            </button>
            <button onClick={endCall} style={{ ...btn("#ff5e7d", "#0d0d14"), flex: 1 }}>
              End
            </button>
          </div>
        ) : (
          <button onClick={startCall}
            style={btn("linear-gradient(135deg,#00d9ff,#7b61ff)", "#0d0d14")}>
            📞 Start Call
          </button>
        )}

        {status && (
          <span style={{ fontSize: 11, color: subtle, textAlign: "center" }}>{status}</span>
        )}
      </div>
      </div>

      {/* remote videos */}
      {callActive && remoteUsers.map((user) => (
        <div key={user.socketId} style={{ padding: "8px 10px 0" }}>
          <div style={{
            background: videoBg, borderRadius: 10, overflow: "hidden",
            aspectRatio: "16/9", position: "relative", border: `1px solid ${border}`,
          }}>
            <video autoPlay playsInline muted
              ref={(el) => { if (el) remoteVideosRef.current[user.socketId] = el; }}
              style={{ width: "100%", height: "100%", objectFit: "cover" }}>
              <track kind="captions" label="Remote user video" />
            </video>
            <span style={{
              position: "absolute", bottom: 6, left: 8, fontSize: 10,
              color: "#fff", background: "rgba(0,0,0,0.5)", borderRadius: 4, padding: "2px 6px",
            }}>{user.name}</span>
            <span style={{
              position: "absolute", top: 6, left: 8, width: 8, height: 8,
              borderRadius: "50%", background: user.color, display: "block",
            }} />
          </div>
        </div>
      ))}

      <div style={{ height: 10 }} />
    </div>
  );
}

function btn(background, color) {
  return {
    background, color, border: "none", borderRadius: 8,
    padding: "7px 10px", fontFamily: "inherit", fontSize: 11,
    fontWeight: 700, cursor: "pointer", flex: 1,
  };
}
