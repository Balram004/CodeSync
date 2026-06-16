import { useEffect, useRef, useState } from "react";

export default function Whiteboard({ socket, roomId, isDark }) {
  const canvasRef = useRef(null);
  const drawingRef = useRef(false);
  const lastPointRef = useRef(null);
  const [color, setColor] = useState("#00d9ff");
  const [size, setSize] = useState(3);

  const drawLine = ({ from, to, color: strokeColor, size: strokeSize }) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!ctx) return;
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = strokeSize;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(from.x * canvas.width, from.y * canvas.height);
    ctx.lineTo(to.x * canvas.width, to.y * canvas.height);
    ctx.stroke();
  };

  const clear = (broadcast = true) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (broadcast) socket?.emit("whiteboard-clear", { roomId });
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const resize = () => {
      const image = canvas.toDataURL();
      const rect = canvas.getBoundingClientRect();
      canvas.width = Math.max(1, Math.floor(rect.width * window.devicePixelRatio));
      canvas.height = Math.max(1, Math.floor(rect.height * window.devicePixelRatio));
      const img = new Image();
      img.onload = () => canvas.getContext("2d")?.drawImage(img, 0, 0, canvas.width, canvas.height);
      img.src = image;
    };

    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);

  useEffect(() => {
    if (!socket) return;
    const onDraw = (stroke) => drawLine(stroke);
    const onClear = () => clear(false);
    socket.on("whiteboard-draw", onDraw);
    socket.on("whiteboard-clear", onClear);
    return () => {
      socket.off("whiteboard-draw", onDraw);
      socket.off("whiteboard-clear", onClear);
    };
  }, [socket]);

  const pointFromEvent = (event) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const touch = event.touches?.[0];
    const clientX = touch?.clientX ?? event.clientX;
    const clientY = touch?.clientY ?? event.clientY;
    return {
      x: (clientX - rect.left) / rect.width,
      y: (clientY - rect.top) / rect.height,
    };
  };

  const start = (event) => {
    event.preventDefault();
    drawingRef.current = true;
    lastPointRef.current = pointFromEvent(event);
  };

  const move = (event) => {
    if (!drawingRef.current) return;
    event.preventDefault();
    const from = lastPointRef.current;
    const to = pointFromEvent(event);
    const stroke = { roomId, from, to, color, size };
    drawLine(stroke);
    socket?.emit("whiteboard-draw", stroke);
    lastPointRef.current = to;
  };

  const stop = () => {
    drawingRef.current = false;
    lastPointRef.current = null;
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
      <div style={{
        display: "flex", alignItems: "center", gap: 8, padding: 10,
        borderBottom: `1px solid ${isDark ? "#1a1a2e" : "#d0d4e8"}`,
      }}>
        <input type="color" value={color} onChange={(event) => setColor(event.target.value)} />
        <input
          type="range"
          min="1"
          max="12"
          value={size}
          onChange={(event) => setSize(Number(event.target.value))}
          style={{ flex: 1 }}
        />
        <button
          onClick={() => clear(true)}
          style={{
            background: isDark ? "#151522" : "#fff",
            border: `1px solid ${isDark ? "#2a2a40" : "#c0c4d8"}`,
            borderRadius: 7,
            color: isDark ? "#aaa" : "#555",
            cursor: "pointer",
            fontFamily: "inherit",
            fontSize: 11,
            padding: "7px 10px",
          }}
        >
          Clear
        </button>
      </div>
      <canvas
        ref={canvasRef}
        onMouseDown={start}
        onMouseMove={move}
        onMouseUp={stop}
        onMouseLeave={stop}
        onTouchStart={start}
        onTouchMove={move}
        onTouchEnd={stop}
        style={{
          flex: 1,
          minHeight: 0,
          width: "100%",
          background: isDark ? "#11111c" : "#fff",
          cursor: "crosshair",
          touchAction: "none",
        }}
      />
    </div>
  );
}
