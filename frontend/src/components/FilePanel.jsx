export default function FilePanel({
  files,
  activeFileId,
  onSelectFile,
  onCreateFile,
  onDeleteFile,
  canEdit,
  isDark,
}) {
  const s = {
    filePanel: { width: "185px", background: isDark ? "#0a0a12" : "#e8eaf2", borderRight: `1px solid ${isDark ? "#1a1a2e" : "#d0d4e8"}`, padding: "10px 8px", overflowY: "auto" },
    fileHeader: { display: "flex", justifyContent: "space-between", alignItems: "center", color: "#555", fontSize: "10px", letterSpacing: ".12em", padding: "0 6px 8px" },
    iconBtn: { background: isDark ? "#25253a" : "#d8daf0", border: "none", borderRadius: "6px", color: "#00d9ff", cursor: "pointer", padding: "5px 8px", fontFamily: "inherit" },
    fileRow: { display: "flex", alignItems: "center", borderRadius: "6px", marginBottom: "2px" },
    fileActive: { background: isDark ? "#1a1a2e" : "#d0d4e8" },
    fileName: { flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", textAlign: "left", background: "transparent", border: "none", color: isDark ? "#aaa" : "#444", padding: "8px", cursor: "pointer", fontFamily: "inherit", fontSize: "12px" },
    deleteFileBtn: { background: "transparent", border: "none", color: "#555", cursor: "pointer", padding: "6px" },
  };

  return (
    <aside style={s.filePanel}>
      <div style={s.fileHeader}>
        <span>FILES</span>
        <button style={s.iconBtn} onClick={onCreateFile} disabled={!canEdit} title="New file">+</button>
      </div>
      {files.map((file) => (
        <div key={file.fileId} style={{ ...s.fileRow, ...(file.fileId === activeFileId ? s.fileActive : {}) }}>
          <button style={s.fileName} onClick={() => onSelectFile(file.fileId)}>{file.name}</button>
          {files.length > 1 && canEdit && (
            <button style={s.deleteFileBtn} onClick={() => onDeleteFile(file.fileId)} title="Delete file">x</button>
          )}
        </div>
      ))}
    </aside>
  );
}
