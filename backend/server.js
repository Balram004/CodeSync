import express from "express";
import http from "http";
import cors from "cors";
import dotenv from "dotenv";
import { Server } from "socket.io";
import mongoose from "mongoose";
import roomRouter from "./routes/room.js";
import authRouter from "./routes/auth.js";
import executionRouter from "./routes/execution.js";
import { getCorsOrigins, getIceServers, validateEnv } from "./config/env.js";
import { handleSocket } from "./socket/index.js";

dotenv.config();
validateEnv();

const app = express();
const server = http.createServer(app);
const corsOrigins = getCorsOrigins();
const corsOptions = {
  origin(origin, callback) {
    if (!origin || corsOrigins.includes(origin)) return callback(null, true);
    callback(new Error("Not allowed by CORS"));
  },
  credentials: true,
};

const io = new Server(server, {
  cors: {
    origin: corsOrigins,
    methods: ["GET", "POST", "PATCH", "DELETE"],
    credentials: true,
  },
});
app.set("io", io);

app.use(cors(corsOptions));
app.use(express.json({ limit: "256kb" }));

app.use("/api/auth", authRouter);
app.use("/api/execution", executionRouter);
app.use("/api/rooms", roomRouter);
app.get("/api/config", (req, res) => res.json({ iceServers: getIceServers() }));
app.get("/", (req, res) => res.json({ status: "CodeSync API running 🚀" }));

// MongoDB connect
mongoose
  .connect(process.env.MONGO_URI)
  .then(() => console.log("MongoDB Connected"))
  .catch((err) => console.log("MongoDB Error:", err));

// Socket.io
handleSocket(io);

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => console.log(`Server running on port ${PORT}`));
