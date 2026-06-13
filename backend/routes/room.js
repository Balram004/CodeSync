import express from "express";
import { v4 as uuidv4 } from "uuid";
import Room from "../services/Room.js";

const router = express.Router();

// Create new room
router.post("/create", async (req, res) => {
  try {
    const roomId = uuidv4().slice(0, 8);
    const room = await Room.create({ roomId, name: req.body.name || "Untitled Room" });
    res.json({ roomId: room.roomId, name: room.name });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get room data
router.get("/:roomId", async (req, res) => {
  try {
    const room = await Room.findOne({ roomId: req.params.roomId });
    if (!room) return res.status(404).json({ error: "Room not found" });
    res.json(room);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;