import VideoCall from "./VideoCall";
import Whiteboard from "./Whiteboard";

function formatTime(date) {
  return new Date(date).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
}

function getTabColor(activeTab, isDark, id) {
  if (activeTab === id) return "#00d9ff";
  return isDark ? "#555" : "#888";
}

function renderChatMobile({ messages, message, onMessageChange, onSendMessage, isDark }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
      <div style={{ flex: 1, overflowY: "auto", padding: 12, display: "flex", flexDirection: "column", gap: 10 }}>
        {messages.map((item, index) => {
          const key = `${item.user}-${item.time?.valueOf() || index}-${index}`;
          return item.system ? (
            <div key={key} style={{ textAlign: "center", color: "#888", fontSize: 10 }}>{item.text}</div>
          ) : (
            <div key={key}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, color: isDark ? "#444" : "#888" }}>
                <strong style={{ color: item.color || "#00d9ff" }}>{item.user}</strong>
                <span>{formatTime(item.time)}</span>
              </div>
              <p style={{ margin: "2px 0 0", fontSize: 12, color: isDark ? "#999" : "#555", overflowWrap: "anywhere" }}>{item.text}</p>
            </div>
          );
        })}
      </div>
      <div style={{ display: "flex", gap: 6, padding: 10, borderTop: `1px solid ${isDark ? "#1a1a2e" : "#d0d4e8"}` }}>
        <input
          style={{ flex: 1, background: isDark ? "#1a1a2e" : "#fff", border: `1px solid ${isDark ? "#2a2a40" : "#c0c4d8"}`, borderRadius: 7, padding: 8, color: isDark ? "#eee" : "#1a1a2e", outline: "none", fontFamily: "inherit", fontSize: 13 }}
          value={message}
          placeholder="Message..."
          onChange={(event) => onMessageChange(event.target.value)}
          onKeyDown={(event) => event.key === "Enter" && onSendMessage()}
        />
        <button style={{ background: isDark ? "#25253a" : "#d8daf0", border: "none", borderRadius: 7, color: "#00d9ff", cursor: "pointer", padding: "8px 12px", fontFamily: "inherit" }} onClick={onSendMessage}>→</button>
      </div>
    </div>
  );
}

function renderOutputMobile({ output, stdin, onStdinChange, isDark }) {
  return (
    <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column", gap: 10, padding: 10 }}>
      <textarea
        style={{ width: "100%", minHeight: 68, background: isDark ? "#11111c" : "#fff", border: `1px solid ${isDark ? "#2a2a40" : "#c0c4d8"}`, borderRadius: 7, padding: 10, color: isDark ? "#eee" : "#1a1a2e", outline: "none", fontFamily: "inherit", fontSize: 12 }}
        value={stdin}
        placeholder="stdin input..."
        onChange={(event) => onStdinChange(event.target.value)}
      />
      <pre style={{ flex: 1, overflow: "auto", margin: 0, color: "#00e5a0", fontSize: 12, lineHeight: 1.7, whiteSpace: "pre-wrap" }}>{output || "Run code to see output."}</pre>
    </div>
  );
}

function renderReviewMobile({ review, onReview, isDark }) {
  return (
    <div style={{ flex: 1, overflow: "auto", padding: 14, display: "flex", flexDirection: "column", gap: 10 }}>
      <button style={{ background: "linear-gradient(135deg,#00d9ff,#7b61ff)", border: "none", borderRadius: 8, padding: 10, color: "#0d0d14", fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }} onClick={onReview}>Review active file</button>
      <pre style={{ margin: 0, color: "#00e5a0", fontSize: 12, lineHeight: 1.7, whiteSpace: "pre-wrap" }}>{review || "Get an AI review."}</pre>
    </div>
  );
}

function renderUsersMobile({ users, socketInstance, isOwner, kickUser, isDark }) {
  return (
    <div style={{ flex: 1, overflowY: "auto", padding: 10, display: "flex", flexDirection: "column", gap: 8 }}>
      {users.map((user) => (
        <div key={user.socketId} style={{ display: "flex", alignItems: "center", gap: 9, background: isDark ? "#151522" : "#fff", padding: 9, borderRadius: 8, fontSize: 12 }}>
          <span style={{ width: 28, height: 28, borderRadius: "50%", background: user.color, display: "grid", placeItems: "center", color: "#0d0d14", fontWeight: 800 }}>{user.name?.[0]?.toUpperCase()}</span>
          <div style={{ flex: 1 }}><strong>{user.name}</strong>{user.userId === socketInstance?.id && <small style={{ color: "#555" }}> you</small>}</div>
          {isOwner && user.userId !== socketInstance?.id && (
            <button style={{ background: "transparent", border: "none", color: "#ff5e7d", cursor: "pointer", fontSize: 10 }} onClick={() => kickUser(user.userId)}>Remove</button>
          )}
        </div>
      ))}
    </div>
  );
}

function renderMobilePanelContent({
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
}) {
  if (activeTab === "chat") return renderChatMobile({ messages, message, onMessageChange, onSendMessage, isDark });
  if (activeTab === "output") return renderOutputMobile({ output, stdin, onStdinChange, isDark });
  if (activeTab === "review") return renderReviewMobile({ review, onReview, isDark });
  if (activeTab === "users") return renderUsersMobile({ users, socketInstance, isOwner, kickUser, isDark });
  if (activeTab === "whiteboard") return <Whiteboard socket={socketInstance} roomId={roomId} isDark={isDark} />;
  return (
    <VideoCall
      socket={socketInstance}
      roomId={roomId}
      users={users}
      mySocketId={socketInstance?.id}
      isDark={isDark}
      hidden={activeTab !== "call"}
      onIncomingCall={onIncomingCall}
    />
  );
}

export default function MobilePanel({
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
  showMobilePanel,
  setShowMobilePanel,
  isOwner,
  kickUser,
  hasIncomingCall,
  onIncomingCall,
}) {
  const tabItems = [
    ["chat", "Chat"],
    ["output", "Output"],
    ["users", `Users ${users.length}`],
    ["review", "AI"],
    ["call", "Call"],
    ["whiteboard", "Board"],
  ];

  if (!showMobilePanel) {
    return (
      <div style={{ position: "fixed", bottom: 0, left: 0, right: 0, height: "56px", zIndex: 100, display: "flex", background: isDark ? "#0a0a12" : "#e8f0ff", borderTop: `1px solid ${isDark ? "#2a2a40" : "#c0c4d8"}`, alignItems: "stretch" }}>
        {tabItems.map(([id, label]) => {
          const showBadge = id === "call" && hasIncomingCall && activeTab !== "call";
          return (
            <button
              key={id}
              onClick={() => { setActiveTab(id); setShowMobilePanel(true); }}
              style={{ flex: 1, padding: "8px 4px", background: "transparent", border: "none", borderTop: activeTab === id ? "3px solid #00d9ff" : "3px solid transparent", color: getTabColor(activeTab, isDark, id), cursor: "pointer", fontSize: "16px", display: "flex", alignItems: "center", justifyContent: "center" }}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                {label[0]}
                {showBadge && (
                  <span style={{ background: "#ff5e7d", color: "#fff", borderRadius: 999, padding: "1px 6px", fontSize: 10, lineHeight: 1 }}>
                    1
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div style={{ position: "fixed", bottom: 0, left: 0, right: 0, height: "70vh", maxHeight: "calc(100vh - 48px)", zIndex: 100, background: isDark ? "#0a0a12" : "#e8f4ff", borderTop: `2px solid ${isDark ? "#2a2a40" : "#c0c4d8"}`, borderRadius: "16px 16px 0 0", display: "flex", flexDirection: "column", boxShadow: "0 -2px 8px rgba(0,0,0,0.2)" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 14px 0" }}>
        <div style={{ width: 40, height: 4, borderRadius: 2, background: isDark ? "#2a2a40" : "#c0c4d8", margin: "0 auto" }} />
        <button
          onClick={() => setShowMobilePanel(false)}
          style={{ position: "absolute", right: 14, top: 10, background: "transparent", border: "none", color: isDark ? "#555" : "#888", fontSize: 18, cursor: "pointer" }}
        >
          ✕
        </button>
      </div>
      <div style={{ display: "flex", borderBottom: `1px solid ${isDark ? "#1a1a2e" : "#d0d4e8"}`, marginTop: 8 }}>
        {tabItems.map(([id, label]) => {
          const showBadge = id === "call" && hasIncomingCall && activeTab !== "call";
          return (
            <button
              key={id}
              onClick={() => setActiveTab(id)}
              style={{ flex: 1, padding: "8px 2px", background: "transparent", border: "none", borderBottom: activeTab === id ? "2px solid #00d9ff" : "2px solid transparent", color: getTabColor(activeTab, isDark, id), cursor: "pointer", fontSize: "10px", fontFamily: "inherit" }}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                {label}
                {showBadge && (
                  <span style={{ background: "#ff5e7d", color: "#fff", borderRadius: 999, padding: "1px 6px", fontSize: 10, lineHeight: 1 }}>
                    1
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
      <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column", overflowY: "auto" }}>
        {renderMobilePanelContent({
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
        })}
      </div>
    </div>
  );
}