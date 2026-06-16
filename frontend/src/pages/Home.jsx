import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  clearSession,
  createRoom,
  getApiError,
  getRecentRooms,
  getSession,
  joinRoom,
  loginUser,
  registerUser,
} from "../services/api";
import { disconnectSocket } from "../services/socket";

export default function Home() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [session, setSession] = useState(getSession());
  const [authMode, setAuthMode] = useState("login");
  const [authForm, setAuthForm] = useState({ name: "", email: "", password: "" });
  const [roomId, setRoomId] = useState(searchParams.get("room") || "");
  const [roomName, setRoomName] = useState("");
  const [roomPassword, setRoomPassword] = useState("");
  const [mode, setMode] = useState(searchParams.get("room") ? "join" : "join");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [history, setHistory] = useState([]);

  useEffect(() => {
    if (!session) return;
    getRecentRooms()
      .then(setHistory)
      .catch((requestError) => setError(getApiError(requestError, "Could not load recent rooms")));
  }, [session]);

  const handleAuth = async () => {
    setLoading(true);
    setError("");
    try {
      const action = authMode === "login" ? loginUser : registerUser;
      const nextSession = await action(authForm);
      disconnectSocket();
      setSession(nextSession);
    } catch (requestError) {
      setError(getApiError(requestError, "Authentication failed"));
    } finally {
      setLoading(false);
    }
  };

  const enterRoom = (room) => {
    navigate(`/room/${room.roomId}`);
  };

  const handleCreate = async () => {
    setLoading(true);
    setError("");
    try {
      enterRoom(await createRoom({
        name: roomName.trim() || "Untitled Room",
        password: roomPassword,
      }));
    } catch (requestError) {
      setError(getApiError(requestError, "Failed to create room"));
    } finally {
      setLoading(false);
    }
  };

  const handleJoin = async (targetRoomId = roomId, password = roomPassword) => {
    const cleanRoomId = targetRoomId.trim();
    if (!cleanRoomId) return setError("Enter room ID");

    setLoading(true);
    setError("");
    try {
      enterRoom(await joinRoom(cleanRoomId, password));
    } catch (requestError) {
      setError(getApiError(requestError, "Failed to join room"));
    } finally {
      setLoading(false);
    }
  };

  const logout = () => {
    clearSession();
    disconnectSocket();
    setSession(null);
    setHistory([]);
  };

  if (!session) {
    return (
      <div style={s.page}>
        <div style={s.glow} />
        <div style={s.card}>
          <Brand />
          {error && <div style={s.error}>{error}</div>}
          {authMode === "register" && (
            <input
              style={s.input}
              placeholder="Your name"
              value={authForm.name}
              onChange={(event) => setAuthForm({ ...authForm, name: event.target.value })}
            />
          )}
          <input
            style={s.input}
            type="email"
            placeholder="Email"
            value={authForm.email}
            onChange={(event) => setAuthForm({ ...authForm, email: event.target.value })}
          />
          <input
            style={s.input}
            type="password"
            placeholder="Password"
            value={authForm.password}
            onChange={(event) => setAuthForm({ ...authForm, password: event.target.value })}
            onKeyDown={(event) => event.key === "Enter" && handleAuth()}
          />
          <button style={s.btn} onClick={handleAuth} disabled={loading}>
            {loading ? "Please wait..." : authMode === "login" ? "Login" : "Create Account"}
          </button>
          <button
            style={s.linkBtn}
            onClick={() => {
              setAuthMode(authMode === "login" ? "register" : "login");
              setError("");
            }}
          >
            {authMode === "login" ? "New here? Create an account" : "Already registered? Login"}
          </button>
        </div>
        <style>{css}</style>
      </div>
    );
  }

  return (
    <div style={s.page}>
      <div style={s.glow} />
      <div style={s.card}>
        <Brand />
        <div style={s.accountRow}>
          <span>Signed in as <strong>{session.user.name}</strong></span>
          <button style={s.linkBtn} onClick={logout}>Logout</button>
        </div>
        {error && <div style={s.error}>{error}</div>}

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
            <input style={s.input} placeholder="Room ID" value={roomId} onChange={(event) => setRoomId(event.target.value)} />
            <input
              style={s.input}
              type="password"
              placeholder="Room password (if required)"
              value={roomPassword}
              onChange={(event) => setRoomPassword(event.target.value)}
              onKeyDown={(event) => event.key === "Enter" && handleJoin()}
            />
            <button style={s.btn} onClick={() => handleJoin()} disabled={loading}>
              {loading ? "Joining..." : "Join Room"}
            </button>
          </>
        ) : (
          <>
            <input style={s.input} placeholder="Room name" value={roomName} onChange={(event) => setRoomName(event.target.value)} />
            <input
              style={s.input}
              type="password"
              placeholder="Room password (optional)"
              value={roomPassword}
              onChange={(event) => setRoomPassword(event.target.value)}
            />
            <button style={s.btn} onClick={handleCreate} disabled={loading}>
              {loading ? "Creating..." : "Create Room"}
            </button>
          </>
        )}

        <p style={s.hint}>Invite teammates with the share link from inside the room.</p>
        {history.length > 0 && (
          <div style={s.historyWrap}>
            <p style={s.historyTitle}>Recent Rooms</p>
            {history.map((room) => (
              <button key={room.roomId} type="button" className="history-item" style={s.historyItem} onClick={() => handleJoin(room.roomId, "")}>
                <div style={{ flex: 1 }}>
                  <p style={s.historyName}>{room.name}</p>
                  <p style={s.historyId}>
                    {room.roomId} {room.hasPassword ? " / protected" : ""} {room.isOwner ? " / owner" : ""}
                  </p>
                </div>
                <span style={s.historyArrow}>-&gt;</span>
              </button>
            ))}
          </div>
        )}
      </div>
      <style>{css}</style>
    </div>
  );
}

function Brand() {
  return (
    <>
      <div style={s.logoRow}>
        <span style={s.logo}>{"</>"}</span>
        <span style={s.logoText}>CodeSync</span>
      </div>
      <p style={s.tagline}>Real-time collaborative code editor</p>
    </>
  );
}

const s = {
  page: { minHeight: "100vh", background: "#0d0d14", display: "flex", alignItems: "center", justifyContent: "center", padding: "20px", position: "relative", overflow: "hidden" },
  glow: { position: "fixed", top: "50%", left: "50%", transform: "translate(-50%,-50%)", width: "500px", height: "500px", borderRadius: "50%", background: "radial-gradient(circle, rgba(0,217,255,0.06) 0%, transparent 70%)", pointerEvents: "none" },
  card: { background: "#12121e", border: "1px solid #1e1e30", borderRadius: "20px", padding: "36px", width: "100%", maxWidth: "440px", display: "flex", flexDirection: "column", gap: "14px" },
  logoRow: { display: "flex", alignItems: "center", gap: "10px", justifyContent: "center" },
  logo: { fontSize: "26px", color: "#00d9ff", fontWeight: "800", fontFamily: "monospace" },
  logoText: { fontSize: "22px", fontWeight: "800", color: "#e2e8f0", fontFamily: "monospace" },
  tagline: { fontSize: "13px", color: "#555", textAlign: "center", marginBottom: "8px" },
  accountRow: { display: "flex", alignItems: "center", justifyContent: "space-between", color: "#777", fontSize: "12px" },
  error: { background: "rgba(255,94,125,0.1)", border: "1px solid rgba(255,94,125,0.3)", borderRadius: "8px", padding: "10px 14px", fontSize: "13px", color: "#ff5e7d" },
  input: { background: "#0d0d14", border: "1px solid #1e1e30", borderRadius: "10px", padding: "12px 14px", color: "#e2e8f0", fontFamily: "monospace", fontSize: "14px", outline: "none", width: "100%", boxSizing: "border-box" },
  toggle: { display: "flex", background: "#0d0d14", border: "1px solid #1e1e30", borderRadius: "10px", padding: "3px", gap: "3px" },
  toggleBtn: { flex: 1, background: "transparent", border: "none", borderRadius: "8px", padding: "8px", color: "#555", fontFamily: "monospace", fontSize: "13px", cursor: "pointer" },
  toggleActive: { background: "#1e1e30", color: "#00d9ff" },
  btn: { background: "linear-gradient(135deg, #00d9ff, #7b61ff)", border: "none", borderRadius: "10px", padding: "13px", color: "#0d0d14", fontFamily: "monospace", fontSize: "14px", fontWeight: "700", cursor: "pointer", width: "100%" },
  linkBtn: { background: "transparent", border: "none", color: "#7b61ff", cursor: "pointer", fontFamily: "monospace", fontSize: "12px" },
  hint: { fontSize: "12px", color: "#444", textAlign: "center", lineHeight: 1.5 },
  historyWrap: { borderTop: "1px solid #1e1e30", paddingTop: "16px", display: "flex", flexDirection: "column", gap: "8px" },
  historyTitle: { fontSize: "11px", color: "#555", textTransform: "uppercase", letterSpacing: "0.1em" },
  historyItem: { display: "flex", alignItems: "center", gap: "12px", padding: "10px 12px", width: "100%", background: "#0d0d14", border: "1px solid #1e1e30", borderRadius: "10px", cursor: "pointer", textAlign: "left", fontFamily: "inherit" },
  historyName: { fontSize: "13px", color: "#e2e8f0", margin: 0, fontWeight: "600" },
  historyId: { fontSize: "11px", color: "#555", margin: "2px 0 0", fontFamily: "monospace" },
  historyArrow: { fontSize: "14px", color: "#555" },
};

const css = `
  input:focus { border-color: rgba(0,217,255,0.4) !important; }
  button:hover:not(:disabled) { opacity: 0.85; }
  button:disabled { cursor: not-allowed; opacity: 0.6; }
  .history-item:hover { border-color: #2a2a40 !important; background: #1a1a2e !important; }
`;
