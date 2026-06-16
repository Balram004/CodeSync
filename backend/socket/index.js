import { v4 as uuidv4 } from "uuid";
import Room from "../services/Room.js";
import User from "../services/User.js";
import { readToken } from "../utils/auth.js";

const roomUsers = {};
const COLORS = ["#00d9ff", "#ff5e7d", "#00e5a0", "#ff9f43", "#7b61ff", "#ff6b9d"];

const isOwner = (room, userId) => room.owner?.toString() === userId;
const isMember = (room, userId) =>
  isOwner(room, userId) || room.members.some((member) => member.toString() === userId);

async function loadAccessibleRoom(roomId, userId) {
  const room = await Room.findOne({ roomId });
  return room && isMember(room, userId) ? room : null;
}

async function ensureFiles(room) {
  if (room.files.length) return;

  const fileId = uuidv4();
  room.files.push({
    fileId,
    name: `main.${room.language === "python" ? "py" : "js"}`,
    language: room.language || "javascript",
    content: room.code || "// Start coding here...\n",
  });
  room.activeFileId = fileId;
  await room.save();
}

export function handleSocket(io) {
  io.use(async (socket, next) => {
    try {
      const payload = readToken(socket.handshake.auth?.token);
      if (!payload) return next(new Error("Authentication required"));

      const user = await User.findById(payload.sub).select("_id name email");
      if (!user) return next(new Error("User not found"));
      socket.user = user;
      next();
    } catch {
      next(new Error("Authentication failed"));
    }
  });

  io.on("connection", (socket) => {
    socket.on("join-room", async ({ roomId }) => {
      const room = await loadAccessibleRoom(roomId, socket.user._id.toString());
      if (!room) {
        socket.emit("room-error", "You do not have access to this room");
        return;
      }

      await ensureFiles(room);
      socket.join(roomId);
      socket.roomId = roomId;

      if (!roomUsers[roomId]) roomUsers[roomId] = {};
      const colorIndex = Object.keys(roomUsers[roomId]).length % COLORS.length;
      roomUsers[roomId][socket.id] = {
        socketId: socket.id,
        userId: socket.user._id.toString(),
        name: socket.user.name,
        color: COLORS[colorIndex],
      };

      socket.emit("room-data", {
        name: room.name,
        files: room.files,
        activeFileId: room.activeFileId || room.files[0].fileId,
        messages: room.messages,
        isReadOnly: room.isReadOnly,
        isOwner: isOwner(room, socket.user._id.toString()),
      });

      const users = Object.values(roomUsers[roomId]);
      io.to(roomId).emit("users-update", users);
      socket.to(roomId).emit("user-joined", {
        name: socket.user.name,
        color: roomUsers[roomId][socket.id].color,
      });
    });

    socket.on("code-change", async ({ roomId, fileId, code }) => {
      const room = await loadAccessibleRoom(roomId, socket.user._id.toString());
      if (!room || (room.isReadOnly && !isOwner(room, socket.user._id.toString()))) {
        socket.emit("operation-error", "This room is read-only");
        return;
      }

      socket.to(roomId).emit("code-update", { fileId, code });
      try {
        await Room.updateOne(
          { roomId, "files.fileId": fileId },
          { $set: { "files.$.content": code, activeFileId: fileId } }
        );
        socket.emit("file-saved", { fileId, savedAt: new Date().toISOString() });
      } catch {
        socket.emit("save-error", { fileId });
      }
    });

    socket.on("language-change", async ({ roomId, fileId, language }) => {
      const room = await loadAccessibleRoom(roomId, socket.user._id.toString());
      if (!room || (room.isReadOnly && !isOwner(room, socket.user._id.toString()))) return;

      io.to(roomId).emit("language-update", { fileId, language });
      await Room.updateOne(
        { roomId, "files.fileId": fileId },
        { $set: { "files.$.language": language } }
      );
    });

    socket.on("file-create", async ({ roomId, name, language }) => {
      const room = await loadAccessibleRoom(roomId, socket.user._id.toString());
      if (!room || (room.isReadOnly && !isOwner(room, socket.user._id.toString()))) return;

      const cleanName = name?.trim().slice(0, 80);
      if (!cleanName || room.files.some((file) => file.name === cleanName)) {
        socket.emit("operation-error", "File name is empty or already exists");
        return;
      }

      const file = {
        fileId: uuidv4(),
        name: cleanName,
        language: language || "javascript",
        content: "",
      };
      room.files.push(file);
      room.activeFileId = file.fileId;
      await room.save();
      io.to(roomId).emit("file-created", file);
    });

    socket.on("file-delete", async ({ roomId, fileId }) => {
      const room = await loadAccessibleRoom(roomId, socket.user._id.toString());
      if (!room || (room.isReadOnly && !isOwner(room, socket.user._id.toString()))) return;
      if (room.files.length <= 1) {
        socket.emit("operation-error", "A room must contain at least one file");
        return;
      }

      room.files = room.files.filter((file) => file.fileId !== fileId);
      if (room.activeFileId === fileId) room.activeFileId = room.files[0].fileId;
      await room.save();
      io.to(roomId).emit("file-deleted", {
        fileId,
        activeFileId: room.activeFileId,
      });
    });

    socket.on("cursor-move", ({ roomId, fileId, line, column }) => {
      const user = roomUsers[roomId]?.[socket.id];
      if (!user) return;
      socket.to(roomId).emit("cursor-update", {
        socketId: socket.id,
        fileId,
        name: user.name,
        color: user.color,
        line,
        column,
      });
    });

    socket.on("send-message", async ({ roomId, text }) => {
      const user = roomUsers[roomId]?.[socket.id];
      if (!user || !text?.trim()) return;

      const message = {
        user: user.name,
        color: user.color,
        text: text.trim().slice(0, 1000),
        time: new Date(),
      };
      io.to(roomId).emit("new-message", message);
      await Room.findOneAndUpdate(
        { roomId },
        { $push: { messages: { user: user.name, text: message.text, time: message.time } } }
      );
    });

    // ── WebRTC signaling ──
    socket.on("webrtc-offer", ({ roomId, targetSocketId, offer }) => {
      socket.to(targetSocketId).emit("webrtc-offer", {
        fromSocketId: socket.id,
        fromName: roomUsers[roomId]?.[socket.id]?.name || "Someone",
        offer,
      });
    });

    socket.on("webrtc-answer", ({ targetSocketId, answer }) => {
      socket.to(targetSocketId).emit("webrtc-answer", {
        fromSocketId: socket.id,
        answer,
      });
    });

    socket.on("webrtc-ice", ({ targetSocketId, candidate }) => {
      socket.to(targetSocketId).emit("webrtc-ice", {
        fromSocketId: socket.id,
        candidate,
      });
    });

    socket.on("call-user", ({ roomId, targetSocketId }) => {
      const caller = roomUsers[roomId]?.[socket.id];
      if (!caller) return;
      socket.to(targetSocketId).emit("incoming-call", {
        fromSocketId: socket.id,
        fromName: caller.name,
        fromColor: caller.color,
      });
    });

    socket.on("call-accepted", ({ targetSocketId }) => {
      socket.to(targetSocketId).emit("call-accepted", { fromSocketId: socket.id });
    });

    socket.on("call-rejected", ({ targetSocketId }) => {
      socket.to(targetSocketId).emit("call-rejected", { fromSocketId: socket.id });
    });

    socket.on("call-ended", ({ roomId }) => {
      socket.to(roomId).emit("call-ended", { fromSocketId: socket.id });
    });

    socket.on("whiteboard-draw", ({ roomId, from, to, color, size }) => {
      if (!roomUsers[roomId]?.[socket.id]) return;
      socket.to(roomId).emit("whiteboard-draw", { from, to, color, size });
    });

    socket.on("whiteboard-clear", ({ roomId }) => {
      if (!roomUsers[roomId]?.[socket.id]) return;
      socket.to(roomId).emit("whiteboard-clear");
    });

    socket.on("disconnect", () => {
      const { roomId } = socket;
      const user = roomUsers[roomId]?.[socket.id];
      if (!roomId || !user) return;

      delete roomUsers[roomId][socket.id];
      const users = Object.values(roomUsers[roomId]);
      io.to(roomId).emit("users-update", users);
      socket.to(roomId).emit("user-left", { name: user.name, socketId: socket.id });
      if (!users.length) delete roomUsers[roomId];
    });
  });
}
