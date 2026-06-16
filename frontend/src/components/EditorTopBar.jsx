export default function EditorTopBar({
  roomName,
  connected,
  saveStatus,
  isReadOnly,
  isOwner,
  isMobile,
  activeFile,
  canEdit,
  theme,
  copied,
  showControls,
  languages,
  onLanguageChange,
  onTemplate,
  onCopyRoomId,
  onCopyShare,
  onToggleTheme,
  onDownload,
  onRun,
  onToggleControls,
  onToggleReadOnly,
  onPasswordChange,
  onDeleteRoom,
  onNavigateHome,
}) {
  const isDark = theme === "dark";
  const s = {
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
  };

  return (
    <>
      <header style={s.topbar}>
        <div style={s.topLeft}>
          <button style={s.logoBtn} onClick={onNavigateHome}>{"</>"}</button>
          <div>
            <strong style={s.logoText}>{roomName}</strong>
            <div style={s.metaRow}>
              <span style={{ color: connected ? "#00e5a0" : "#ff5e7d" }}>{connected ? "Connected" : "Disconnected"}</span>
              <span>{saveStatus}</span>
              {isReadOnly && <span style={{ color: "#ff9f43" }}>Read-only</span>}
            </div>
          </div>
        </div>

        <div style={s.topCenter}>
          <select style={s.select} value={activeFile?.language || "javascript"} onChange={(e) => onLanguageChange(e.target.value)} disabled={!canEdit}>
            {languages.map((language) => <option key={language} value={language}>{language}</option>)}
          </select>
          <button style={s.secondaryBtn} disabled={!canEdit} onClick={onTemplate}>Template</button>
        </div>

        <div style={s.topRight}>
          {isMobile && (
            <select style={{ ...s.select, fontSize: "11px", padding: "5px 6px" }} value={activeFile?.language || "javascript"} onChange={(e) => onLanguageChange(e.target.value)} disabled={!canEdit}>
              {languages.map((language) => <option key={language} value={language}>{language}</option>)}
            </select>
          )}
          {!isMobile && <button style={s.secondaryBtn} onClick={onCopyRoomId}>{copied === "id" ? "Copied" : "Room ID"}</button>}
          {!isMobile && <button style={s.secondaryBtn} onClick={onCopyShare}>{copied === "share" ? "Copied" : "Share Link"}</button>}
          {!isMobile && isOwner && <button style={s.secondaryBtn} onClick={onToggleControls}>Controls</button>}
          {!isMobile && <button style={s.secondaryBtn} onClick={onDownload}>Save</button>}
          <button style={s.secondaryBtn} onClick={onToggleTheme} title="Toggle theme">
            {isDark ? "☀️" : "🌙"}
          </button>
          <button style={s.runBtn} onClick={onRun}>{"Run"}</button>
        </div>
      </header>

      {showControls && isOwner && (
        <div style={s.controlBar}>
          <span>Owner controls</span>
          <button style={s.secondaryBtn} onClick={onToggleReadOnly}>
            {isReadOnly ? "Enable editing" : "Make read-only"}
          </button>
          <button style={s.secondaryBtn} onClick={onPasswordChange}>Change password</button>
          <button style={s.dangerBtn} onClick={onDeleteRoom}>Delete room</button>
        </div>
      )}
    </>
  );
}
