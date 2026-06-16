import express from "express";
import { v4 as uuidv4 } from "uuid";
import Room from "../services/Room.js";
import { hashPassword, requireAuth, verifyPassword } from "../utils/auth.js";

const router = express.Router();

const starterFile = () => ({
  fileId: uuidv4(),
  name: "main.js",
  language: "javascript",
  content: "// Start coding here...\n",
});

const isOwner = (room, userId) => room.owner?.toString() === userId.toString();
const isMember = (room, userId) =>
  isOwner(room, userId) || room.members.some((member) => member.toString() === userId.toString());

const publicRoom = (room, userId) => ({
  roomId: room.roomId,
  name: room.name,
  hasPassword: Boolean(room.passwordHash),
  isReadOnly: room.isReadOnly,
  isOwner: isOwner(room, userId),
  updatedAt: room.updatedAt,
});

router.use(requireAuth);

router.post("/create", async (req, res) => {
  try {
    const roomId = uuidv4().slice(0, 8);
    const file = starterFile();
    const password = req.body.password?.trim();
    const passwordData = password ? hashPassword(password) : {};

    const room = await Room.create({
      roomId,
      name: req.body.name?.trim() || "Untitled Room",
      owner: req.user._id,
      members: [req.user._id],
      passwordHash: passwordData.hash,
      passwordSalt: passwordData.salt,
      files: [file],
      activeFileId: file.fileId,
    });

    res.status(201).json(publicRoom(room, req.user._id));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get("/recent", async (req, res) => {
  try {
    const rooms = await Room.find({
      $or: [{ owner: req.user._id }, { members: req.user._id }],
    })
      .sort({ updatedAt: -1 })
      .limit(8)
      .select("roomId name owner passwordHash isReadOnly updatedAt");

    res.json(rooms.map((room) => publicRoom(room, req.user._id)));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post("/:roomId/join", async (req, res) => {
  try {
    const room = await Room.findOne({ roomId: req.params.roomId });
    if (!room) return res.status(404).json({ error: "Room not found" });

    let claimedLegacyRoom = false;
    if (!room.owner) {
      room.owner = req.user._id;
      room.members.addToSet(req.user._id);
      claimedLegacyRoom = true;
    }
    if (!isMember(room, req.user._id)) {
      if (
        room.passwordHash &&
        !verifyPassword(req.body.password || "", room.passwordHash, room.passwordSalt)
      ) {
        return res.status(403).json({ error: "Incorrect room password" });
      }
      room.members.addToSet(req.user._id);
      await room.save();
    } else if (claimedLegacyRoom) {
      await room.save();
    }

    res.json(publicRoom(room, req.user._id));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.patch("/:roomId/settings", async (req, res) => {
  try {
    const room = await Room.findOne({ roomId: req.params.roomId });
    if (!room) return res.status(404).json({ error: "Room not found" });
    if (!isOwner(room, req.user._id)) {
      return res.status(403).json({ error: "Only the room owner can change settings" });
    }

    if (typeof req.body.isReadOnly === "boolean") room.isReadOnly = req.body.isReadOnly;
    if (typeof req.body.name === "string" && req.body.name.trim()) {
      room.name = req.body.name.trim();
    }
    if (typeof req.body.password === "string") {
      const password = req.body.password.trim();
      const passwordData = password ? hashPassword(password) : {};
      room.passwordHash = passwordData.hash;
      room.passwordSalt = passwordData.salt;
    }

    await room.save();
    req.app.get("io")?.to(room.roomId).emit("room-settings", {
      isReadOnly: room.isReadOnly,
      name: room.name,
    });
    res.json(publicRoom(room, req.user._id));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post("/:roomId/kick", async (req, res) => {
  try {
    const room = await Room.findOne({ roomId: req.params.roomId });
    if (!room) return res.status(404).json({ error: "Room not found" });
    if (!isOwner(room, req.user._id)) {
      return res.status(403).json({ error: "Only the room owner can remove users" });
    }

    const targetUserId = req.body.userId;
    if (!targetUserId || targetUserId === req.user._id.toString()) {
      return res.status(400).json({ error: "Choose another user to remove" });
    }

    room.members.pull(targetUserId);
    await room.save();
    req.app.get("io")?.to(room.roomId).emit("user-kicked", { userId: targetUserId });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.delete("/:roomId", async (req, res) => {
  try {
    const room = await Room.findOne({ roomId: req.params.roomId });
    if (!room) return res.status(404).json({ error: "Room not found" });
    if (!isOwner(room, req.user._id)) {
      return res.status(403).json({ error: "Only the room owner can delete this room" });
    }

    await room.deleteOne();
    req.app.get("io")?.to(room.roomId).emit("room-deleted");
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get("/:roomId", async (req, res) => {
  try {
    const room = await Room.findOne({ roomId: req.params.roomId });
    if (!room) return res.status(404).json({ error: "Room not found" });
    if (!isMember(room, req.user._id)) {
      return res.status(403).json({
        error: "Join the room first",
        hasPassword: Boolean(room.passwordHash),
      });
    }
    res.json(publicRoom(room, req.user._id));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
