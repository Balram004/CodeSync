import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import Editor from "@monaco-editor/react";
import {
  completeCode,
  deleteRoom,
  getApiError,
  getRoom,
  getSession,
  kickRoomUser,
  reviewCode,
  runCode,
  updateRoomSettings,
} from "../services/api";
import { disconnectSocket, getSocket } from "../services/socket";
import EditorTopBar from "../components/EditorTopBar";
import FilePanel from "../components/FilePanel";
import SidePanel from "../components/SidePanel";
import MobilePanel from "../components/MobilePanel";

const LANGUAGES = ["javascript", "python", "cpp", "java", "typescript", "go", "rust"];
const EXTENSIONS = {
  javascript: "js",
  python: "py",
  cpp: "cpp",
  java: "java",
  typescript: "ts",
  go: "go",
  rust: "rs",
};
const LANGUAGE_BY_EXTENSION = Object.fromEntries(
  Object.entries(EXTENSIONS).map(([language, extension]) => [extension, language])
);
const TEMPLATES = {
  javascript: `// Fibonacci\nfunction fibonacci(n) {\n  if (n <= 1) return n;\n  return fibonacci(n - 1) + fibonacci(n - 2);\n}\nconsole.log(fibonacci(10));`,
  python: `def bubble_sort(values):\n    for i in range(len(values)):\n        for j in range(0, len(values) - i - 1):\n            if values[j] > values[j + 1]:\n                values[j], values[j + 1] = values[j + 1], values[j]\n    return values\n\nprint(bubble_sort([64, 34, 25, 12]))`,
  cpp: `#include <iostream>\nusing namespace std;\n\nint main() {\n    cout << "Hello from CodeSync!" << endl;\n    return 0;\n}`,
  java: `public class Main {\n    public static void main(String[] args) {\n        System.out.println("Hello from CodeSync!");\n    }\n}`,
  typescript: `const greet = (name: string): string => \`Hello, \${name}!\`;\nconsole.log(greet("CodeSync"));`,
  go: `package main\n\nimport "fmt"\n\nfunc main() {\n    fmt.Println("Hello from CodeSync!")\n}`,
  rust: `fn main() {\n    println!("Hello from CodeSync!");\n}`,
};

export default function EditorPage() {
  const { roomId } = useParams();
  const navigate = useNavigate();
  const session = useMemo(() => getSession(), []);
  const [roomName, setRoomName] = useState("CodeSync Room");
  const [files, setFiles] = useState([]);
  const [activeFileId, setActiveFileId] = useState("");
  const [users, setUsers] = useState([]);
  const [messages, setMessages] = useState([]);
  const [message, setMessage] = useState("");
  const [activeTab, setActiveTab] = useState("chat");
  const [output, setOutput] = useState("");
  const [stdin, setStdin] = useState("");
  const [review, setReview] = useState("");
  const [running, setRunning] = useState(false);
  const [connected, setConnected] = useState(false);
  const [socketInstance, setSocketInstance] = useState(null);
  const [copied, setCopied] = useState("");
  const [saveStatus, setSaveStatus] = useState("Saved");
  const [isOwner, setIsOwner] = useState(false);
  const [isReadOnly, setIsReadOnly] = useState(false);
  const [hasIncomingCall, setHasIncomingCall] = useState(false);
  const [showControls, setShowControls] = useState(false);
  const [error, setError] = useState("");
  const [remoteCursors, setRemoteCursors] = useState({});
  const [theme, setTheme] = useState("dark");
  const isDark = theme === "dark";
  const [isMobile, setIsMobile] = useState(globalThis.innerWidth < 768);
  const [showMobilePanel, setShowMobilePanel] = useState(false);

  const socketRef = useRef(null);
  const editorRef = useRef(null);
  const monacoRef = useRef(null);
  const decorationsRef = useRef([]);
  const saveTimersRef = useRef({});
  const msgEndRef = useRef(null);
  const activeFileIdRef = useRef("");
  const activeFileRef = useRef(null);

  const activeFile = useMemo(
    () => files.find((file) => file.fileId === activeFileId) || files[0],
    [files, activeFileId]
  );
  const canEdit = !isReadOnly || isOwner;

  const notify = useCallback((title, body) => {
    if (!("Notification" in globalThis) || globalThis.document.visibilityState === "visible") return;
    if (Notification.permission === "granted") {
      new Notification(title, { body });
    } else if (Notification.permission === "default") {
      Notification.requestPermission().then((permission) => {
        if (permission === "granted") new Notification(title, { body });
      });
    }
  }, []);

  // keep activeFileRef in sync for use inside Monaco callbacks
  useEffect(() => { activeFileRef.current = activeFile; }, [activeFile]);

  useEffect(() => {
    const onResize = () => setIsMobile(globalThis.innerWidth < 768);
    globalThis.addEventListener("resize", onResize);
    return () => globalThis.removeEventListener("resize", onResize);
  }, []);

  async function fetchCodeCompletion(code, language, cursorLine) {
    try {
      const data = await completeCode({ code, language, cursorLine });
      return data.completion?.trim() || null;
    } catch {
      return null;
    }
  }

  useEffect(() => {
    activeFileIdRef.current = activeFileId;
  }, [activeFileId]);

  useEffect(() => {
    if (!session) {
      navigate(`/?room=${roomId}`, { replace: true });
      return undefined;
    }

    let mounted = true;
    getRoom(roomId).catch(() => {
      if (mounted) navigate(`/?room=${roomId}`, { replace: true });
    });

    const socket = getSocket();
    socketRef.current = socket;
    const saveTimers = saveTimersRef.current;

    const onConnect = () => {
      setConnected(true);
      setSocketInstance(socket);
      socket.emit("join-room", { roomId });
    };
    const onRoomData = (data) => {
      setRoomName(data.name);
      setFiles(data.files);
      setActiveFileId(data.activeFileId || data.files[0]?.fileId);
      setMessages(data.messages.map((item) => ({ ...item, time: new Date(item.time) })));
      setIsOwner(data.isOwner);
      setIsReadOnly(data.isReadOnly);
    };
    const onCodeUpdate = ({ fileId, code }) => {
      setFiles((current) => current.map((file) => (
        file.fileId === fileId ? { ...file, content: code } : file
      )));
    };
    const onLanguageUpdate = ({ fileId, language }) => {
      setFiles((current) => current.map((file) => (
        file.fileId === fileId ? { ...file, language } : file
      )));
    };
    const onFileCreated = (file) => {
      setFiles((current) => current.some((item) => item.fileId === file.fileId)
        ? current
        : [...current, file]);
      setActiveFileId(file.fileId);
    };
    const onFileDeleted = ({ fileId, activeFileId: nextFileId }) => {
      setFiles((current) => current.filter((file) => file.fileId !== fileId));
      setActiveFileId((current) => current === fileId ? nextFileId : current);
    };
    const onNewMessage = (item) => {
      setMessages((current) => [...current, { ...item, time: new Date(item.time) }]);
      notify(`Message from ${item.user}`, item.text);
    };
    const onSystemMessage = (text) => {
      setMessages((current) => [...current, { system: true, text, time: new Date() }]);
      notify("CodeSync", text);
    };
    const onCursorUpdate = (cursor) => {
      setRemoteCursors((current) => ({ ...current, [cursor.socketId]: cursor }));
    };
    const onUserLeft = ({ name, socketId }) => {
      onSystemMessage(`${name} left the room`);
      setRemoteCursors((current) => {
        const next = { ...current };
        delete next[socketId];
        return next;
      });
    };
    const onSettings = (settings) => {
      if (typeof settings.isReadOnly === "boolean") setIsReadOnly(settings.isReadOnly);
      if (settings.name) setRoomName(settings.name);
    };
    const onKicked = ({ userId }) => {
      if (userId === session.user.id) {
        disconnectSocket();
        navigate("/", { replace: true });
      }
    };

    socket.on("connect", onConnect);
    socket.on("disconnect", () => setConnected(false));
    socket.on("room-data", onRoomData);
    socket.on("code-update", onCodeUpdate);
    socket.on("language-update", onLanguageUpdate);
    socket.on("file-created", onFileCreated);
    socket.on("file-deleted", onFileDeleted);
    socket.on("file-saved", ({ fileId }) => {
      if (fileId === activeFileIdRef.current) setSaveStatus("Saved");
    });
    socket.on("save-error", () => setSaveStatus("Save failed"));
    socket.on("users-update", setUsers);
    socket.on("new-message", onNewMessage);
    socket.on("user-joined", ({ name }) => onSystemMessage(`${name} joined the room`));
    socket.on("user-left", onUserLeft);
    socket.on("cursor-update", onCursorUpdate);
    socket.on("room-settings", onSettings);
    socket.on("operation-error", setError);
    socket.on("room-error", setError);
    socket.on("user-kicked", onKicked);
    socket.on("room-deleted", () => navigate("/", { replace: true }));

    if (socket.connected) onConnect();

    return () => {
      mounted = false;
      Object.values(saveTimers).forEach(clearTimeout);
      disconnectSocket();
    };
  }, [navigate, notify, roomId, session]);

  useEffect(() => {
    msgEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    const editor = editorRef.current;
    const monaco = monacoRef.current;
    if (!editor || !monaco) return;

    const decorations = Object.values(remoteCursors)
      .filter((cursor) => cursor.fileId === activeFileId)
      .map((cursor) => ({
        range: new monaco.Range(cursor.line, cursor.column, cursor.line, cursor.column),
        options: {
          className: `remote-cursor cursor-${cursor.socketId.replace(/\W/g, "")}`,
          hoverMessage: { value: cursor.name },
        },
      }));
    decorationsRef.current = editor.deltaDecorations(decorationsRef.current, decorations);
  }, [activeFileId, remoteCursors]);

  const updateActiveFile = useCallback((changes) => {
    setFiles((current) => current.map((file) => (
      file.fileId === activeFileIdRef.current ? { ...file, ...changes } : file
    )));
  }, []);

  const handleCodeChange = useCallback((value = "") => {
    const fileId = activeFileIdRef.current;
    if (!canEdit || !fileId) return;
    updateActiveFile({ content: value });
    setSaveStatus("Saving...");
    clearTimeout(saveTimersRef.current[fileId]);
    saveTimersRef.current[fileId] = setTimeout(() => {
      socketRef.current?.emit("code-change", { roomId, fileId, code: value });
    }, 450);
  }, [canEdit, roomId, updateActiveFile]);

  const handleLanguageChange = (language) => {
    if (!canEdit || !activeFile) return;
    updateActiveFile({ language });
    socketRef.current?.emit("language-change", { roomId, fileId: activeFile.fileId, language });
  };

  const handleCreateFile = () => {
    if (!canEdit) return;
    const name = globalThis.prompt("File name, for example utils.py");
    if (!name?.trim()) return;
    const extension = name.trim().split(".").pop()?.toLowerCase();
    socketRef.current?.emit("file-create", {
      roomId,
      name: name.trim(),
      language: LANGUAGE_BY_EXTENSION[extension] || "javascript",
    });
  };

  const handleDeleteFile = (fileId) => {
    if (canEdit && globalThis.confirm("Delete this file?")) {
      socketRef.current?.emit("file-delete", { roomId, fileId });
    }
  };

  const handleSendMessage = () => {
    if (!message.trim()) return;
    socketRef.current?.emit("send-message", { roomId, text: message.trim() });
    setMessage("");
  };

  const copyText = async (text, label) => {
    await navigator.clipboard.writeText(text);
    setCopied(label);
    setTimeout(() => setCopied(""), 1800);
  };

  const shareUrl = `${globalThis.location.origin}/?room=${roomId}`;

  const handleRun = async () => {
    if (!activeFile) return;
    setRunning(true);
    setActiveTab("output");
    setOutput("Running...");
    try {
      const data = await runCode({
        language: activeFile.language,
        code: activeFile.content,
        stdin,
        fileName: activeFile.name,
      });
      const meta = [data.provider, data.status].filter(Boolean).join(" / ");
      setOutput(`${meta ? `${meta}\n\n` : ""}${data.output || "No output"}`);
    } catch (requestError) {
      setOutput(getApiError(requestError, "Error running code"));
    } finally {
      setRunning(false);
    }
  };

  const handleReview = async () => {
    if (!activeFile) return;
    setActiveTab("review");
    setReview("Analyzing your code...");
    try {
      const data = await reviewCode({
        language: activeFile.language,
        code: activeFile.content,
      });
      setReview(data.review || "No review");
    } catch (requestError) {
      setReview(getApiError(requestError, "Review failed"));
    }
  };

  const handleSetting = async (payload) => {
    try {
      const room = await updateRoomSettings(roomId, payload);
      setRoomName(room.name);
      setIsReadOnly(room.isReadOnly);
      setError("");
    } catch (requestError) {
      setError(getApiError(requestError, "Could not update room"));
    }
  };

  const handlePasswordChange = () => {
    const password = globalThis.prompt("New room password. Leave empty to remove it.");
    if (password !== null) handleSetting({ password });
  };

  const handleKick = async (userId) => {
    if (!globalThis.confirm("Remove this user from the room?")) return;
    try {
      await kickRoomUser(roomId, userId);
    } catch (requestError) {
      setError(getApiError(requestError, "Could not remove user"));
    }
  };

  const handleDeleteRoom = async () => {
    if (!globalThis.confirm("Delete this room permanently?")) return;
    try {
      await deleteRoom(roomId);
      navigate("/", { replace: true });
    } catch (requestError) {
      setError(getApiError(requestError, "Could not delete room"));
    }
  };

  const handleDownload = () => {
    if (!activeFile) return;
    const url = URL.createObjectURL(new Blob([activeFile.content], { type: "text/plain" }));
    const anchor = globalThis.document.createElement("a");
    anchor.href = url;
    anchor.download = activeFile.name || `code.${EXTENSIONS[activeFile.language] || "txt"}`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const cursorCss = Object.values(remoteCursors).map((cursor) => {
    const className = cursor.socketId.replace(/\W/g, "");
    return `.cursor-${className} { border-left: 2px solid ${cursor.color}; }`;
  }).join("\n");

  // ── Styles (inside component so isDark works) ──
  const s = {
    app: { background: isDark ? "#0d0d14" : "#f0f2f8", height: "100vh", display: "flex", flexDirection: "column", fontFamily: "'JetBrains Mono', monospace", color: isDark ? "#e2e8f0" : "#1a1a2e", overflow: "hidden" },
    topbar: { minHeight: isMobile ? "48px" : "58px", display: "flex", alignItems: "center", justifyContent: "space-between", padding: isMobile ? "6px 10px" : "8px 16px", borderBottom: `1px solid ${isDark ? "#1a1a2e" : "#d0d4e8"}`, background: isDark ? "#0a0a12" : "#e8eaf2", gap: "8px" },
    topLeft: { display: "flex", alignItems: "center", gap: "8px", minWidth: isMobile ? "auto" : "220px" },
    logoBtn: { background: "transparent", border: "none", color: "#00d9ff", fontWeight: "800", fontSize: "18px", cursor: "pointer" },
    logoText: { fontSize: isMobile ? "12px" : "14px" },
    metaRow: { display: "flex", gap: "8px", fontSize: "10px", color: "#666", marginTop: "2px" },
    topCenter: { display: isMobile ? "none" : "flex", gap: "8px", alignItems: "center" },
    topRight: { display: "flex", gap: "6px", alignItems: "center", justifyContent: "flex-end", flexWrap: "nowrap" },
    select: { background: isDark ? "#1a1a2e" : "#fff", border: `1px solid ${isDark ? "#2a2a40" : "#c0c4d8"}`, borderRadius: "7px", padding: "7px 10px", color: isDark ? "#e2e8f0" : "#1a1a2e", outline: "none" },
    secondaryBtn: { background: isDark ? "#151522" : "#fff", border: `1px solid ${isDark ? "#2a2a40" : "#c0c4d8"}`, borderRadius: "7px", padding: "7px 10px", color: isDark ? "#aaa" : "#555", cursor: "pointer", fontFamily: "inherit", fontSize: "11px" },
    runBtn: { background: "linear-gradient(135deg, #00d9ff, #7b61ff)", border: "none", borderRadius: "7px", padding: "8px 14px", color: "#0d0d14", fontWeight: "700", cursor: "pointer", fontFamily: "inherit" },
    dangerBtn: { background: "rgba(255,94,125,.12)", border: "1px solid rgba(255,94,125,.4)", color: "#ff5e7d", borderRadius: "7px", padding: "7px 10px", cursor: "pointer", fontFamily: "inherit" },
    errorBar: { background: "rgba(255,94,125,.12)", border: "none", borderBottom: "1px solid rgba(255,94,125,.3)", color: "#ff8aa1", padding: "8px", cursor: "pointer", fontFamily: "inherit" },
    controlBar: { display: "flex", alignItems: "center", justifyContent: "flex-end", gap: "8px", padding: "8px 16px", background: isDark ? "#10101a" : "#e0e2f0", borderBottom: `1px solid ${isDark ? "#1a1a2e" : "#d0d4e8"}`, fontSize: "11px", color: "#777", flexWrap: "wrap" },
    main: { display: "flex", flex: 1, minHeight: 0, position: "relative" },
    filePanel: { width: "185px", background: isDark ? "#0a0a12" : "#e8eaf2", borderRight: `1px solid ${isDark ? "#1a1a2e" : "#d0d4e8"}`, padding: "10px 8px", overflowY: "auto", display: isMobile ? "none" : "block" },
    fileHeader: { display: "flex", justifyContent: "space-between", alignItems: "center", color: "#555", fontSize: "10px", letterSpacing: ".12em", padding: "0 6px 8px" },
    iconBtn: { background: isDark ? "#25253a" : "#d8daf0", border: "none", borderRadius: "6px", color: "#00d9ff", cursor: "pointer", padding: "5px 8px", fontFamily: "inherit" },
    fileRow: { display: "flex", alignItems: "center", borderRadius: "6px", marginBottom: "2px" },
    fileActive: { background: isDark ? "#1a1a2e" : "#d0d4e8" },
    fileName: { flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", textAlign: "left", background: "transparent", border: "none", color: isDark ? "#aaa" : "#444", padding: "8px", cursor: "pointer", fontFamily: "inherit", fontSize: "12px" },
    deleteFileBtn: { background: "transparent", border: "none", color: "#555", cursor: "pointer", padding: "6px" },
    editorWrap: { flex: 1, minWidth: 0 },
    rightPanel: { ...(isMobile ? { position: "absolute", bottom: 0, left: 0, right: 0, width: "100%", height: "70vh", maxHeight: "calc(100vh - 48px)", zIndex: 50, borderTop: `2px solid ${isDark ? "#2a2a40" : "#c0c4d8"}`, borderLeft: "none", borderRadius: "16px 16px 0 0", display: showMobilePanel ? "flex" : "none", flexDirection: "column", background: isDark ? "#0a0a12" : "#e8eaf2", boxShadow: "0 -2px 8px rgba(0,0,0,0.2)" } : { width: "300px", borderLeft: `1px solid ${isDark ? "#1a1a2e" : "#d0d4e8"}`, background: isDark ? "#0a0a12" : "#e8eaf2", display: "flex", flexDirection: "column" }) },
    tabs: { display: "flex", borderBottom: `1px solid ${isDark ? "#1a1a2e" : "#d0d4e8"}` },
    tab: { flex: 1, padding: "10px 3px", background: "transparent", border: "none", borderBottom: "2px solid transparent", color: isDark ? "#555" : "#888", cursor: "pointer", fontSize: "10px" },
    tabActive: { color: "#00d9ff", borderBottomColor: "#00d9ff" },
    panelBody: { flex: 1, minHeight: 0, display: "flex", flexDirection: "column" },
    messages: { flex: 1, overflowY: "auto", padding: "12px", display: "flex", flexDirection: "column", gap: "12px" },
    systemMessage: { textAlign: "center", color: "#888", fontSize: "10px" },
    message: { display: "flex", flexDirection: "column", gap: "4px" },
    messageHeader: { display: "flex", justifyContent: "space-between", color: isDark ? "#444" : "#888", fontSize: "10px" },
    messageText: { color: isDark ? "#999" : "#555", fontSize: "12px", lineHeight: 1.5, margin: 0, overflowWrap: "anywhere" },
    chatInput: { display: "flex", gap: "6px", padding: "10px", borderTop: `1px solid ${isDark ? "#1a1a2e" : "#d0d4e8"}` },
    messageInput: { flex: 1, minWidth: 0, background: isDark ? "#1a1a2e" : "#fff", border: `1px solid ${isDark ? "#2a2a40" : "#c0c4d8"}`, borderRadius: "7px", padding: "8px", color: isDark ? "#eee" : "#1a1a2e", outline: "none", fontFamily: "inherit" },
    stdinInput: { width: "100%", minHeight: "82px", resize: "vertical", background: isDark ? "#11111c" : "#fff", border: `1px solid ${isDark ? "#2a2a40" : "#c0c4d8"}`, borderRadius: "7px", padding: "10px", color: isDark ? "#eee" : "#1a1a2e", outline: "none", fontFamily: "inherit", fontSize: "12px" },
    output: { flex: 1, overflow: "auto", margin: 0, padding: "16px", color: "#00e5a0", fontSize: "12px", lineHeight: 1.7, whiteSpace: "pre-wrap", overflowWrap: "anywhere" },
    reviewPanel: { flex: 1, overflow: "auto", padding: "14px", display: "flex", flexDirection: "column", gap: "12px" },
    usersPanel: { flex: 1, overflowY: "auto", padding: "10px", display: "flex", flexDirection: "column", gap: "8px" },
    userRow: { display: "flex", alignItems: "center", gap: "9px", background: isDark ? "#151522" : "#fff", padding: "9px", borderRadius: "8px", fontSize: "12px" },
    avatar: { width: "28px", height: "28px", borderRadius: "50%", display: "grid", placeItems: "center", color: "#0d0d14", fontWeight: "800" },
    you: { color: "#555" },
    kickBtn: { background: "transparent", border: "none", color: "#ff5e7d", cursor: "pointer", fontSize: "10px" },
  };

  const css = `
    * { box-sizing: border-box; }
    body { margin: 0; }
    button:hover:not(:disabled) { opacity: .82; }
    button:disabled { opacity: .45; cursor: not-allowed !important; }
    ::-webkit-scrollbar { width: 5px; height: 5px; }
    ::-webkit-scrollbar-thumb { background: #2a2a40; border-radius: 8px; }
    .remote-cursor { position: relative; }
  `;

  return (
    <div style={s.app}>
      <EditorTopBar
        roomName={roomName}
        connected={connected}
        saveStatus={saveStatus}
        isReadOnly={isReadOnly}
        isOwner={isOwner}
        isMobile={isMobile}
        activeFile={activeFile}
        canEdit={canEdit}
        theme={theme}
        copied={copied}
        showControls={showControls}
        languages={LANGUAGES}
        onLanguageChange={handleLanguageChange}
        onTemplate={() => handleCodeChange(TEMPLATES[activeFile?.language] || "")}
        onCopyRoomId={() => copyText(roomId, "id")}
        onCopyShare={() => copyText(shareUrl, "share")}
        onToggleTheme={() => setTheme(isDark ? "light" : "dark")}
        onDownload={handleDownload}
        onRun={handleRun}
        onToggleControls={() => setShowControls((v) => !v)}
        onToggleReadOnly={() => handleSetting({ isReadOnly: !isReadOnly })}
        onPasswordChange={handlePasswordChange}
        onDeleteRoom={handleDeleteRoom}
        onNavigateHome={() => navigate("/")}
      />

      {error && <button style={s.errorBar} onClick={() => setError("")}>{error} (dismiss)</button>}

      <main style={s.main}>
        <FilePanel
          files={files}
          activeFileId={activeFileId}
          onSelectFile={setActiveFileId}
          onCreateFile={handleCreateFile}
          onDeleteFile={handleDeleteFile}
          canEdit={canEdit}
          isDark={isDark}
        />

        <section style={s.editorWrap}>
          {activeFile && (
            <Editor
              height="100%"
              path={activeFile.fileId}
              language={activeFile.language}
              value={activeFile.content}
              onChange={handleCodeChange}
              onMount={(editor, monaco) => {
                editorRef.current = editor;
                monacoRef.current = monaco;

                // ── AI Autocomplete (Copilot-style ghost text) ──
                monaco.languages.registerInlineCompletionsProvider("*", {
                  provideInlineCompletions: async (model, position) => {
                    const file = activeFileRef.current;
                    if (!file || !canEdit) return { items: [] };

                    const code = model.getValue();
                    const suggestion = await fetchCodeCompletion(
                      code,
                      file.language,
                      position.lineNumber
                    );
                    if (!suggestion) return { items: [] };

                    return {
                      items: [{
                        insertText: suggestion,
                        range: new monaco.Range(
                          position.lineNumber,
                          position.column,
                          position.lineNumber,
                          position.column
                        ),
                      }],
                    };
                  },
                  freeInlineCompletions: () => {},
                });

                editor.onDidChangeCursorPosition(({ position }) => {
                  socketRef.current?.emit("cursor-move", {
                    roomId,
                    fileId: activeFileIdRef.current,
                    line: position.lineNumber,
                    column: position.column,
                  });
                });
              }}
              theme={isDark ? "vs-dark" : "light"}
              options={{
                readOnly: !canEdit,
                fontSize: 14,
                fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
                minimap: { enabled: false },
                scrollBeyondLastLine: false,
                wordWrap: "on",
                cursorBlinking: "smooth",
                smoothScrolling: true,
                padding: { top: 16 },
                inlineSuggest: { enabled: true },
              }}
            />
          )}
        </section>

        {!isMobile && (
          <SidePanel
            activeTab={activeTab}
            setActiveTab={setActiveTab}
            users={users}
            messages={messages}
            message={message}
            onMessageChange={setMessage}
            onSendMessage={handleSendMessage}
            output={output}
            stdin={stdin}
            onStdinChange={setStdin}
            review={review}
            onReview={handleReview}
            socketInstance={socketInstance}
            roomId={roomId}
            isDark={isDark}
            isOwner={isOwner}
            kickUser={handleKick}
            hasIncomingCall={hasIncomingCall}
            onIncomingCall={setHasIncomingCall}
          />
        )}
      </main>

      {isMobile && (
        <MobilePanel
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          showMobilePanel={showMobilePanel}
          setShowMobilePanel={setShowMobilePanel}
          users={users}
          messages={messages}
          message={message}
          onMessageChange={setMessage}
          onSendMessage={handleSendMessage}
          output={output}
          stdin={stdin}
          onStdinChange={setStdin}
          review={review}
          onReview={handleReview}
          socketInstance={socketInstance}
          roomId={roomId}
          isDark={isDark}
          isOwner={isOwner}
          kickUser={handleKick}
          hasIncomingCall={hasIncomingCall}
          onIncomingCall={setHasIncomingCall}
          session={session}
        />
      )}

      <style>{`
        ${css}
        ${cursorCss}
        ${isMobile ? `
          body { 
            padding-bottom: 56px !important; 
            overflow: hidden !important;
          }
          * { 
            box-sizing: border-box; 
          }
        ` : "body { overflow: hidden; }"}
      `}</style>
    </div>
  );
}

function formatTime(date) {
  return new Date(date).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
}
