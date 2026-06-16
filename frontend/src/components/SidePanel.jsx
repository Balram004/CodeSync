import VideoCall from "./VideoCall";
import Whiteboard from "./Whiteboard";

function formatTime(date) {
  return new Date(date).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
}

function getTabColor(activeTab, isDark, id) {
  if (activeTab === id) return "#00d9ff";
  return isDark ? "#555" : "#888";
}

function renderPanelContent({
  activeTab,
  messages,
  message,
  onMessageChange,
  onSendMessage,
  output,
  stdin,
  onStdinChange,
  review,
  onReview,
  users,
  socketInstance,
  roomId,
  isDark,
  isOwner,
  kickUser,
  hasIncomingCall,
  onIncomingCall,
  s,
}) {
  if (activeTab === "chat") {
    return (
      <div style={s.panelBody}>
        <div style={s.messages}>
          {messages.map((item, index) => {
            const key = `${item.user}-${item.time?.valueOf() || index}-${index}`;
            return item.system ? (
              <div key={key} style={s.systemMessage}>{item.text}</div>
            ) : (
              <div key={key} style={s.message}>
                <div style={s.messageHeader}>
                  <strong style={{ color: item.color || "#00d9ff" }}>{item.user}</strong>
                  <span>{formatTime(item.time)}</span>
                </div>
                <p style={s.messageText}>{item.text}</p>
              </div>
            );
          })}
        </div>
        <div style={s.chatInput}>
          <input
            style={s.messageInput}
            value={message}
            placeholder="Message..."
            onChange={(e) => onMessageChange(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && onSendMessage()}
          />
          <button style={s.avatar} onClick={onSendMessage}>→</button>
        </div>
      </div>
    );
  }

  if (activeTab === "output") {
    return (
      <div style={s.reviewPanel}>
        <textarea
          style={s.stdinInput}
          value={stdin}
          placeholder="stdin input..."
          onChange={(event) => onStdinChange(event.target.value)}
        />
        <pre style={s.output}>{output || "Run the active file to see output."}</pre>
      </div>
    );
  }

  if (activeTab === "review") {
    return (
      <div style={s.reviewPanel}>
        <button style={s.runBtn} onClick={onReview}>Review active file</button>
        <pre style={s.output}>{review || "No AI review yet."}</pre>
      </div>
    );
  }

  if (activeTab === "users") {
    return (
      <div style={s.usersPanel}>
        {users.map((user) => (
          <div key={user.socketId} style={s.userRow}>
            <span style={{ ...s.avatar, background: user.color }}>{user.name?.[0]?.toUpperCase()}</span>
            <div style={{ flex: 1 }}>
              <strong>{user.name}</strong>
              {user.userId === socketInstance?.id && <small style={s.you}> you</small>}
            </div>
            {isOwner && user.userId !== socketInstance?.id && (
              <button style={s.kickBtn} onClick={() => kickUser(user.userId)}>Remove</button>
            )}
          </div>
        ))}
      </div>
    );
  }

  return (
    <>
      <div style={{ display: activeTab === "call" ? "flex" : "none", flexDirection: "column", flex: activeTab === "call" ? 1 : 0, minHeight: activeTab === "call" ? 0 : "auto" }}>
        <VideoCall
          socket={socketInstance}
          roomId={roomId}
          users={users}
          mySocketId={socketInstance?.id}
          isDark={isDark}
          hidden={activeTab !== "call"}
          onIncomingCall={onIncomingCall}
        />
      </div>
      {activeTab === "whiteboard" && (
        <Whiteboard socket={socketInstance} roomId={roomId} isDark={isDark} />
      )}
    </>
  );
}

export default function SidePanel({
  activeTab,
  setActiveTab,
  users,
  messages,
  message,
  onMessageChange,
  onSendMessage,
  output,
  stdin,
  onStdinChange,
  review,
  onReview,
  socketInstance,
  roomId,
  isDark,
  isOwner,
  kickUser,
  hasIncomingCall,
  onIncomingCall,
}) {
  const s = {
    panel: { width: "300px", borderLeft: `1px solid ${isDark ? "#1a1a2e" : "#d0d4e8"}`, background: isDark ? "#0a0a12" : "#e8eaf2", display: "flex", flexDirection: "column" },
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

  const tabs = [
    ["chat", "Chat"],
    ["output", "Output"],
    ["users", `Users ${users.length}`],
    ["review", "AI Review"],
    ["whiteboard", "Board"],
    ["call", "📞 Call"],
  ];

  return (
    <aside style={s.panel}>
      <div style={s.tabs}>
        {tabs.map(([id, label]) => {
          const tabColor = getTabColor(activeTab, isDark, id);
          const showBadge = id === "call" && hasIncomingCall && activeTab !== "call";
          return (
            <button
              key={id}
              style={{ ...s.tab, ...(activeTab === id ? s.tabActive : {}), color: tabColor }}
              onClick={() => setActiveTab(id)}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                {label}
                {showBadge && (
                  <span style={{ background: "#ff5e7d", color: "#fff", borderRadius: 999, padding: "2px 6px", fontSize: 10, lineHeight: 1 }}>
                    1
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
      <div style={s.panelBody}>
        {renderPanelContent({
          activeTab,
          messages,
          message,
          onMessageChange,
          onSendMessage,
          output,
          stdin,
          onStdinChange,
          review,
          onReview,
          users,
          socketInstance,
          roomId,
          isDark,
          isOwner,
          kickUser,
          s,
        })}
      </div>
    </aside>
  );
}
