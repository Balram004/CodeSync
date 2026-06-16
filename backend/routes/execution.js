import express from "express";
import { completeCode, executeCode, reviewCode } from "../services/execution.js";
import { requireAuth } from "../utils/auth.js";
import { rateLimit } from "../utils/rateLimit.js";

const router = express.Router();
const supportedLanguages = new Set([
  "javascript",
  "python",
  "cpp",
  "java",
  "typescript",
  "go",
  "rust",
]);

router.use(requireAuth);
router.use(rateLimit({ windowMs: 60 * 1000, max: 30, keyPrefix: "execution" }));

router.post("/run", async (req, res) => {
  try {
    const language = req.body.language;
    const code = req.body.code || "";
    const stdin = req.body.stdin || "";
    if (!supportedLanguages.has(language)) {
      return res.status(400).json({ error: "Unsupported language" });
    }
    if (!code.trim() || code.length > 100000 || stdin.length > 20000) {
      return res.status(400).json({ error: "Code is empty or exceeds execution limits" });
    }

    res.json(await executeCode({
      language,
      code,
      stdin,
      fileName: req.body.fileName || "main.txt",
    }));
  } catch (error) {
    res.status(502).json({ error: error.message });
  }
});

router.post("/review", async (req, res) => {
  try {
    const { language, code } = req.body;
    if (!supportedLanguages.has(language) || !code?.trim()) {
      return res.status(400).json({ error: "Valid language and code are required" });
    }
    res.json({ review: await reviewCode({ language, code }) });
  } catch (error) {
    res.status(502).json({ error: error.message });
  }
});

router.post("/complete", async (req, res) => {
  try {
    const { language, code = "", cursorLine = 0 } = req.body;
    if (!supportedLanguages.has(language) || code.length > 100000) {
      return res.status(400).json({ error: "Valid language and code are required" });
    }
    res.json({ completion: await completeCode({ language, code, cursorLine }) });
  } catch (error) {
    res.status(502).json({ error: error.message });
  }
});

export default router;
