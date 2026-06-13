import Room from "../services/Room.js";

// Store active users per room: { roomId: { socketId: { name, color } } }
const roomUsers = {};

const COLORS = ["#00d9ff", "#ff5e7d", "#00e5a0", "#ff9f43", "#7b61ff", "#ff6b9d"];

export function handleSocket(io) {
  io.on("connection", (socket) => {
    console.log("User connected:", socket.id);

    // Join room
    socket.on("join-room", async ({ roomId, username }) => {
      socket.join(roomId);
      socket.roomId = roomId;
      socket.username = username;

      // Assign color
      if (!roomUsers[roomId]) roomUsers[roomId] = {};
      const colorIndex = Object.keys(roomUsers[roomId]).length % COLORS.length;
      roomUsers[roomId][socket.id] = { name: username, color: COLORS[colorIndex] };

      // Send existing room data
      try {
        const room = await Room.findOne({ roomId });
        if (room) {
          socket.emit("room-data", { code: room.code, language: room.language, messages: room.messages });
        }
      } catch {}

      // Notify others
      const users = Object.values(roomUsers[roomId]);
      io.to(roomId).emit("users-update", users);
      socket.to(roomId).emit("user-joined", { name: username, color: roomUsers[roomId][socket.id].color });

      console.log(`${username} joined room ${roomId}`);
    });

    // Code change
    socket.on("code-change", async ({ roomId, code }) => {
      socket.to(roomId).emit("code-update", code);
      // Save to DB (debounced via socket events)
      try {
        await Room.findOneAndUpdate({ roomId }, { code });
      } catch {}
    });

    // Language change
    socket.on("language-change", async ({ roomId, language }) => {
      io.to(roomId).emit("language-update", language);
      try {
        await Room.findOneAndUpdate({ roomId }, { language });
      } catch {}
    });

    // Cursor position
    socket.on("cursor-move", ({ roomId, line, column }) => {
      const user = roomUsers[roomId]?.[socket.id];
      if (user) {
        socket.to(roomId).emit("cursor-update", {
          socketId: socket.id,
          name: user.name,
          color: user.color,
          line,
          column,
        });
      }
    });

    // Chat message
    socket.on("send-message", async ({ roomId, text }) => {
      const user = roomUsers[roomId]?.[socket.id];
      if (!user) return;
      const message = { user: user.name, color: user.color, text, time: new Date() };
      io.to(roomId).emit("new-message", message);
      try {
        await Room.findOneAndUpdate({ roomId }, { $push: { messages: { user: user.name, text, time: new Date() } } });
      } catch {}
    });

    // Disconnect
    socket.on("disconnect", () => {
      const { roomId, username } = socket;
      if (roomId && roomUsers[roomId]) {
        delete roomUsers[roomId][socket.id];
        const users = Object.values(roomUsers[roomId]);
        io.to(roomId).emit("users-update", users);
        socket.to(roomId).emit("user-left", { name: username });
        if (users.length === 0) delete roomUsers[roomId];
      }
      console.log("User disconnected:", socket.id);
    });
  });
}