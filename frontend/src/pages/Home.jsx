import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { createRoom } from "../services/api";

export default function Home() {
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [roomId, setRoomId] = useState("");
  const [roomName, setRoomName] = useState("");
  const [mode, setMode] = useState("join"); // "join" | "create"
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleCreate = async () => {
    if (!username.trim()) return setError("Enter your name first");
    setLoading(true);
    try {
      const room = await createRoom(roomName || "Untitled Room");
      navigate(`/room/${room.roomId}`, { state: { username } });
    } catch {
      setError("Failed to create room");
    } finally {
      setLoading(false);
    }
  };

  const handleJoin = () => {
    if (!username.trim()) return setError("Enter your name first");
    if (!roomId.trim()) return setError("Enter room ID");
    navigate(`/room/${roomId.trim()}`, { state: { username } });
  };

  return (
    <div style={s.page}>
      <div style={s.glow} />
      <div style={s.card}>
        <div style={s.logoRow}>
          <span style={s.logo}>⟨/⟩</span>
          <span style={s.logoText}>CodeSync</span>
        </div>
        <p style={s.tagline}>Real-time collaborative code editor</p>

        {error && <div style={s.error}>{error}</div>}

        <input
          style={s.input}
          placeholder="Your name *"
          value={username}
          onChange={e => { setUsername(e.target.value); setError(""); }}
        />

        <div style={s.toggle}>
          <button style={{ ...s.toggleBtn, ...(mode === "join" ? s.toggleActive : {}) }} onClick={() => setMode("join")}>
            Join Room
          </button>
          <button style={{ ...s.toggleBtn, ...(mode === "create" ? s.toggleActive : {}) }} onClick={() => setMode("create")}>
            Create Room
          </button>
        </div>

        {mode === "join" ? (
          <>
            <input
              style={s.input}
              placeholder="Room ID *"
              value={roomId}
              onChange={e => { setRoomId(e.target.value); setError(""); }}
              onKeyDown={e => e.key === "Enter" && handleJoin()}
            />
            <button style={s.btn} onClick={handleJoin}>Join →</button>
          </>
        ) : (
          <>
            <input
              style={s.input}
              placeholder="Room name (optional)"
              value={roomName}
              onChange={e => setRoomName(e.target.value)}
            />
            <button style={{ ...s.btn, opacity: loading ? 0.6 : 1 }} onClick={handleCreate} disabled={loading}>
              {loading ? "Creating..." : "Create Room →"}
            </button>
          </>
        )}

        <p style={s.hint}>Share the Room ID with teammates to collaborate live ⚡</p>
      </div>
      <style>{css}</style>
    </div>
  );
}

const s = {
  page: { minHeight: "100vh", background: "#0d0d14", display: "flex", alignItems: "center", justifyContent: "center", padding: "20px", position: "relative", overflow: "hidden" },
  glow: { position: "fixed", top: "50%", left: "50%", transform: "translate(-50%,-50%)", width: "500px", height: "500px", borderRadius: "50%", background: "radial-gradient(circle, rgba(0,217,255,0.06) 0%, transparent 70%)", pointerEvents: "none" },
  card: { background: "#12121e", border: "1px solid #1e1e30", borderRadius: "20px", padding: "40px", width: "100%", maxWidth: "420px", display: "flex", flexDirection: "column", gap: "14px" },
  logoRow: { display: "flex", alignItems: "center", gap: "10px", justifyContent: "center", marginBottom: "4px" },
  logo: { fontSize: "28px", color: "#00d9ff", fontWeight: "800", fontFamily: "monospace" },
  logoText: { fontSize: "22px", fontWeight: "800", color: "#e2e8f0", fontFamily: "monospace" },
  tagline: { fontSize: "13px", color: "#555", textAlign: "center", marginBottom: "8px" },
  error: { background: "rgba(255,94,125,0.1)", border: "1px solid rgba(255,94,125,0.3)", borderRadius: "8px", padding: "10px 14px", fontSize: "13px", color: "#ff5e7d" },
  input: { background: "#0d0d14", border: "1px solid #1e1e30", borderRadius: "10px", padding: "12px 14px", color: "#e2e8f0", fontFamily: "monospace", fontSize: "14px", outline: "none", width: "100%", boxSizing: "border-box" },
  toggle: { display: "flex", background: "#0d0d14", border: "1px solid #1e1e30", borderRadius: "10px", padding: "3px", gap: "3px" },
  toggleBtn: { flex: 1, background: "transparent", border: "none", borderRadius: "8px", padding: "8px", color: "#555", fontFamily: "monospace", fontSize: "13px", cursor: "pointer", transition: "all 0.2s" },
  toggleActive: { background: "#1e1e30", color: "#00d9ff" },
  btn: { background: "linear-gradient(135deg, #00d9ff, #7b61ff)", border: "none", borderRadius: "10px", padding: "13px", color: "#0d0d14", fontFamily: "monospace", fontSize: "15px", fontWeight: "700", cursor: "pointer", width: "100%" },
  hint: { fontSize: "12px", color: "#333", textAlign: "center", lineHeight: 1.5 },
};

const css = `input:focus { border-color: rgba(0,217,255,0.4) !important; } button:hover:not(:disabled) { opacity: 0.85; }`;