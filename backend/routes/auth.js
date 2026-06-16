import express from "express";
import User from "../services/User.js";
import {
  createToken,
  hashPassword,
  requireAuth,
  verifyPassword,
} from "../utils/auth.js";
import { rateLimit } from "../utils/rateLimit.js";

const router = express.Router();
const authLimit = rateLimit({ windowMs: 15 * 60 * 1000, max: 40, keyPrefix: "auth" });

const publicUser = (user) => ({
  id: user._id.toString(),
  name: user.name,
  email: user.email,
});

router.post("/register", authLimit, async (req, res) => {
  try {
    const name = req.body.name?.trim();
    const email = req.body.email?.trim().toLowerCase();
    const password = req.body.password || "";

    if (!name || !email || password.length < 6) {
      return res.status(400).json({
        error: "Name, email, and a password of at least 6 characters are required",
      });
    }

    const existing = await User.findOne({ email });
    if (existing) return res.status(409).json({ error: "Email is already registered" });

    const { hash, salt } = hashPassword(password);
    const user = await User.create({
      name,
      email,
      passwordHash: hash,
      passwordSalt: salt,
    });

    res.status(201).json({ token: createToken(user), user: publicUser(user) });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post("/login", authLimit, async (req, res) => {
  try {
    const email = req.body.email?.trim().toLowerCase();
    const user = await User.findOne({ email });

    if (!user || !verifyPassword(req.body.password || "", user.passwordHash, user.passwordSalt)) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    res.json({ token: createToken(user), user: publicUser(user) });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get("/me", requireAuth, (req, res) => {
  res.json({ user: publicUser(req.user) });
});

export default router;
