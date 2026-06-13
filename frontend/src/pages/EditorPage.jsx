import { useEffect, useRef, useState, useCallback } from "react";
import { useParams, useLocation, useNavigate } from "react-router-dom";
import Editor from "@monaco-editor/react";
import { getSocket, disconnectSocket } from "../services/socket";
import { getRoom } from "../services/api";

const LANGUAGES = ["javascript", "python", "cpp", "java", "typescript", "html", "css"];

export default function EditorPage() {
  const { roomId } = useParams();
  const { state } = useLocation();
  const navigate = useNavigate();
  const username = state?.username;

  const [code, setCode] = useState("// Start coding here...\n");
  const [language, setLanguage] = useState("javascript");
  const [users, setUsers] = useState([]);
  const [messages, setMessages] = useState([]);
  const [msg, setMsg] = useState("");
  const [activeTab, setActiveTab] = useState("chat");
  const [output, setOutput] = useState("");
  const [running, setRunning] = useState(false);
  const [copied, setCopied] = useState(false);
  const [connected, setConnected] = useState(false);

  const editorRef = useRef(null);
  const socketRef = useRef(null);
  const codeRef = useRef(code);
  const msgEndRef = useRef(null);

  useEffect(() => {
    if (!username) return navigate("/");

    const socket = getSocket();
    socketRef.current = socket;

    socket.on("connect", () => setConnected(true));
    socket.on("disconnect", () => setConnected(false));

    socket.emit("join-room", { roomId, username });

    socket.on("room-data", ({ code, language, messages }) => {
      setCode(code);
      codeRef.current = code;
      setLanguage(language);
      setMessages(messages.map(m => ({ ...m, time: new Date(m.time) })));
    });

    socket.on("code-update", (newCode) => {
      if (newCode !== codeRef.current) {
        codeRef.current = newCode;
        setCode(newCode);
      }
    });

    socket.on("language-update", setLanguage);
    socket.on("users-update", setUsers);

    socket.on("new-message", (message) => {
      setMessages(prev => [...prev, { ...message, time: new Date(message.time) }]);
    });

    socket.on("user-joined", ({ name }) => {
      setMessages(prev => [...prev, { system: true, text: `${name} joined the room`, time: new Date() }]);
    });

    socket.on("user-left", ({ name }) => {
      setMessages(prev => [...prev, { system: true, text: `${name} left the room`, time: new Date() }]);
    });

    return () => {
      socket.off("connect");
      socket.off("disconnect");
      socket.off("room-data");
      socket.off("code-update");
      socket.off("language-update");
      socket.off("users-update");
      socket.off("new-message");
      socket.off("user-joined");
      socket.off("user-left");
      disconnectSocket();
    };
  }, [roomId, username]);

  useEffect(() => {
    msgEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleCodeChange = useCallback((value) => {
    codeRef.current = value;
    setCode(value);
    socketRef.current?.emit("code-change", { roomId, code: value });
  }, [roomId]);

  const handleLanguageChange = (e) => {
    const lang = e.target.value;
    setLanguage(lang);
    socketRef.current?.emit("language-change", { roomId, language: lang });
  };

  const handleSendMessage = () => {
    if (!msg.trim()) return;
    socketRef.current?.emit("send-message", { roomId, text: msg.trim() });
    setMsg("");
  };

  const handleRun = async () => {
  setRunning(true);
  setActiveTab("output");
  setOutput("Running...");
  try {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${import.meta.env.VITE_GROQ_KEY}`,
      },
      body: JSON.stringify({
        model: "llama-3.3-70b-versatile",
        messages: [{
          role: "user",
          content: `Execute this ${language} code and show ONLY the output, nothing else:\n\n${codeRef.current}`,
        }],
        max_tokens: 500,
        temperature: 0,
      }),
    });
    const data = await res.json();
    setOutput(data.choices?.[0]?.message?.content || "No output");
  } catch {
    setOutput("// Error running code");
  } finally {
    setRunning(false);
  }
};

  const copyRoomId = () => {
    navigator.clipboard.writeText(roomId);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const formatTime = (date) => {
    if (!date) return "";
    return new Date(date).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
  };

  return (
    <div style={s.app}>
      {/* Topbar */}
      <div style={s.topbar}>
        <div style={s.topLeft}>
          <span style={s.logo} onClick={() => navigate("/")} title="Home">⟨/⟩</span>
          <span style={s.logoText}>CodeSync</span>
          <div style={s.roomBadge}>
            <span style={s.roomLabel}>ROOM</span>
            <span style={s.roomId}>{roomId}</span>
            <button
              style={{ ...s.copyBtn, color: copied ? "#00e5a0" : "#666" }}
              onClick={copyRoomId}
              title="Copy Room ID"
            >
              {copied ? "✓ Copied" : "⎘ Copy"}
            </button>
          </div>
          <div style={{ ...s.dot, background: connected ? "#00e5a0" : "#ff5e7d" }} title={connected ? "Connected" : "Disconnected"} />
        </div>

        <div style={s.topCenter}>
          <select style={s.langSelect} value={language} onChange={handleLanguageChange}>
            {LANGUAGES.map(l => <option key={l} value={l}>{l}</option>)}
          </select>
        </div>

        <div style={s.topRight}>
          <div style={s.avatars}>
            {users.slice(0, 4).map((u, i) => (
              <div key={i} style={{ ...s.avatar, background: u.color, marginLeft: i === 0 ? 0 : "-8px" }} title={u.name}>
                {u.name?.[0]?.toUpperCase()}
              </div>
            ))}
            {users.length > 0 && <span style={s.onlineCount}>{users.length} online</span>}
          </div>
          <button style={{ ...s.runBtn, opacity: running ? 0.7 : 1 }} onClick={handleRun} disabled={running}>
            {running ? "⏳ Running..." : "▶ Run"}
          </button>
        </div>
      </div>

      {/* Main */}
      <div style={s.main}>
        {/* Editor */}
        <div style={s.editorWrap}>
          <Editor
            height="100%"
            language={language}
            value={code}
            onChange={handleCodeChange}
            onMount={(editor) => { editorRef.current = editor; }}
            theme="vs-dark"
            options={{
              fontSize: 14,
              fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
              minimap: { enabled: false },
              scrollBeyondLastLine: false,
              wordWrap: "on",
              lineNumbers: "on",
              renderLineHighlight: "all",
              cursorBlinking: "smooth",
              smoothScrolling: true,
              padding: { top: 16 },
            }}
          />
        </div>

        {/* Right Panel */}
        <div style={s.rightPanel}>
          <div style={s.tabs}>
            {[
              { id: "chat", label: "💬 Chat" },
              { id: "output", label: "⚡ Output" },
              { id: "users", label: `👥 ${users.length}` },
            ].map(tab => (
              <button
                key={tab.id}
                style={{ ...s.tab, ...(activeTab === tab.id ? s.tabActive : {}) }}
                onClick={() => setActiveTab(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Chat */}
          {activeTab === "chat" && (
            <div style={s.chatWrap}>
              <div style={s.messages}>
                {messages.map((m, i) => (
                  m.system ? (
                    <div key={i} style={s.systemMsg}>{m.text}</div>
                  ) : (
                    <div key={i} style={s.message}>
                      <div style={s.msgHeader}>
                        <span style={{ ...s.msgUser, color: m.color || "#00d9ff" }}>{m.user}</span>
                        <span style={s.msgTime}>{formatTime(m.time)}</span>
                      </div>
                      <p style={s.msgText}>{m.text}</p>
                    </div>
                  )
                ))}
                <div ref={msgEndRef} />
              </div>
              <div style={s.chatInput}>
                <input
                  style={s.msgInput}
                  placeholder="Message..."
                  value={msg}
                  onChange={e => setMsg(e.target.value)}
                  onKeyDown={e => e.key === "Enter" && handleSendMessage()}
                />
                <button style={s.sendBtn} onClick={handleSendMessage}>→</button>
              </div>
            </div>
          )}

          {/* Output */}
          {activeTab === "output" && (
            <div style={s.outputWrap}>
              {output ? (
                <pre style={s.outputText}>{output}</pre>
              ) : (
                <p style={s.emptyOutput}>Run your code to see output ▶</p>
              )}
            </div>
          )}

          {/* Users */}
          {activeTab === "users" && (
            <div style={s.usersWrap}>
              {users.map((u, i) => (
                <div key={i} style={s.userRow}>
                  <div style={{ ...s.userAvatar, background: u.color }}>{u.name?.[0]?.toUpperCase()}</div>
                  <div>
                    <p style={s.userName}>{u.name} {u.name === username && <span style={s.youTag}>(you)</span>}</p>
                    <p style={s.userOnline}>● Online</p>
                  </div>
                </div>
              ))}
              {users.length === 0 && <p style={s.emptyOutput}>No users yet</p>}
            </div>
          )}
        </div>
      </div>

      <style>{css}</style>
    </div>
  );
}

const s = {
  app: { background: "#0d0d14", height: "100vh", display: "flex", flexDirection: "column", fontFamily: "'JetBrains Mono', monospace", color: "#e2e8f0", overflow: "hidden" },
  topbar: { display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 20px", borderBottom: "1px solid #1a1a2e", background: "#0a0a12", gap: "12px", flexShrink: 0 },
  topLeft: { display: "flex", alignItems: "center", gap: "12px" },
  logo: { fontSize: "20px", color: "#00d9ff", fontWeight: "800", cursor: "pointer" },
  logoText: { fontSize: "15px", fontWeight: "700", color: "#e2e8f0" },
  roomBadge: { display: "flex", alignItems: "center", gap: "8px", background: "#1a1a2e", border: "1px solid #2a2a40", borderRadius: "8px", padding: "5px 12px" },
  roomLabel: { fontSize: "10px", color: "#444", letterSpacing: "0.1em" },
  roomId: { fontSize: "13px", color: "#7b61ff", fontWeight: "600" },
  copyBtn: { background: "transparent", border: "none", cursor: "pointer", fontSize: "12px", padding: "2px 6px", borderRadius: "4px", transition: "color 0.2s" },
  dot: { width: "8px", height: "8px", borderRadius: "50%", flexShrink: 0 },
  topCenter: { flex: 1, display: "flex", justifyContent: "center" },
  langSelect: { background: "#1a1a2e", border: "1px solid #2a2a40", borderRadius: "8px", padding: "6px 14px", color: "#e2e8f0", fontSize: "13px", cursor: "pointer", outline: "none" },
  topRight: { display: "flex", alignItems: "center", gap: "14px" },
  avatars: { display: "flex", alignItems: "center", gap: "0" },
  avatar: { width: "28px", height: "28px", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "11px", fontWeight: "700", color: "#0d0d14", border: "2px solid #0a0a12" },
  onlineCount: { fontSize: "11px", color: "#555", marginLeft: "8px" },
  runBtn: { background: "linear-gradient(135deg, #00d9ff, #7b61ff)", border: "none", borderRadius: "8px", padding: "8px 18px", color: "#0d0d14", fontWeight: "700", fontSize: "13px", cursor: "pointer" },
  main: { display: "flex", flex: 1, overflow: "hidden" },
  editorWrap: { flex: 1, overflow: "hidden" },
  rightPanel: { width: "280px", borderLeft: "1px solid #1a1a2e", display: "flex", flexDirection: "column", background: "#0a0a12", flexShrink: 0 },
  tabs: { display: "flex", borderBottom: "1px solid #1a1a2e", flexShrink: 0 },
  tab: { flex: 1, padding: "10px 4px", background: "transparent", border: "none", color: "#444", fontSize: "12px", cursor: "pointer", transition: "all 0.2s", borderBottom: "2px solid transparent" },
  tabActive: { color: "#00d9ff", borderBottom: "2px solid #00d9ff" },
  chatWrap: { flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" },
  messages: { flex: 1, padding: "12px", display: "flex", flexDirection: "column", gap: "12px", overflowY: "auto" },
  systemMsg: { fontSize: "11px", color: "#333", textAlign: "center", padding: "4px 0" },
  message: { display: "flex", flexDirection: "column", gap: "3px" },
  msgHeader: { display: "flex", justifyContent: "space-between", alignItems: "center" },
  msgUser: { fontSize: "12px", fontWeight: "700" },
  msgTime: { fontSize: "10px", color: "#333" },
  msgText: { fontSize: "13px", color: "#888", lineHeight: 1.5 },
  chatInput: { display: "flex", gap: "8px", padding: "10px", borderTop: "1px solid #1a1a2e", flexShrink: 0 },
  msgInput: { flex: 1, background: "#1a1a2e", border: "1px solid #2a2a40", borderRadius: "8px", padding: "8px 10px", color: "#e2e8f0", fontSize: "13px", outline: "none", fontFamily: "inherit" },
  sendBtn: { background: "#7b61ff", border: "none", borderRadius: "8px", padding: "8px 12px", color: "#fff", cursor: "pointer", fontSize: "15px" },
  outputWrap: { flex: 1, padding: "16px", overflowY: "auto" },
  outputText: { fontSize: "12px", color: "#00e5a0", lineHeight: 1.8, margin: 0, whiteSpace: "pre-wrap", wordBreak: "break-word" },
  emptyOutput: { fontSize: "12px", color: "#333", textAlign: "center", marginTop: "40px" },
  usersWrap: { flex: 1, padding: "12px", display: "flex", flexDirection: "column", gap: "10px", overflowY: "auto" },
  userRow: { display: "flex", alignItems: "center", gap: "12px", padding: "10px", background: "#1a1a2e", borderRadius: "10px" },
  userAvatar: { width: "34px", height: "34px", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "13px", fontWeight: "700", color: "#0d0d14", flexShrink: 0 },
  userName: { fontSize: "13px", fontWeight: "600", color: "#e2e8f0", margin: 0 },
  youTag: { fontSize: "11px", color: "#555" },
  userOnline: { fontSize: "11px", color: "#00e5a0", margin: "2px 0 0" },
};

const css = `
  * { box-sizing: border-box; margin: 0; padding: 0; }
  ::-webkit-scrollbar { width: 4px; }
  ::-webkit-scrollbar-thumb { background: #2a2a40; border-radius: 4px; }
  input:focus { border-color: rgba(0,217,255,0.4) !important; }
  button:hover:not(:disabled) { opacity: 0.85; }
  select option { background: #1a1a2e; }
`;