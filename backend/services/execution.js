import axios from "axios";

const JUDGE0_URL = process.env.JUDGE0_URL || "https://ce.judge0.com";
const languageCache = { value: null, expiresAt: 0 };

const languageMatchers = {
  javascript: /javascript|node\.js/i,
  typescript: /typescript/i,
  python: /python \(3|python 3/i,
  cpp: /c\+\+/i,
  java: /^java /i,
  go: /^go /i,
  rust: /^rust /i,
};

function getGroqKey() {
  return process.env.GROQ_API_KEY || null;
}

function judge0Headers() {
  return process.env.JUDGE0_TOKEN
    ? { "X-Auth-Token": process.env.JUDGE0_TOKEN }
    : {};
}

async function getJudge0LanguageId(language) {
  if (!languageCache.value || languageCache.expiresAt < Date.now()) {
    const { data } = await axios.get(`${JUDGE0_URL}/languages`, {
      headers: judge0Headers(),
      timeout: 8000,
    });
    languageCache.value = data;
    languageCache.expiresAt = Date.now() + 60 * 60 * 1000;
  }

  const matcher = languageMatchers[language];
  const runtime = languageCache.value
    .filter((item) => matcher?.test(item.name))
    .sort((a, b) => b.id - a.id)[0];
  if (!runtime) throw new Error(`Judge0 does not support ${language}`);
  return runtime.id;
}

async function pollJudge0(token) {
  for (let attempt = 0; attempt < 15; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, attempt ? 500 : 250));
    const { data } = await axios.get(
      `${JUDGE0_URL}/submissions/${token}?base64_encoded=false&fields=stdout,stderr,compile_output,message,status,time,memory`,
      { headers: judge0Headers(), timeout: 8000 }
    );
    if (data.status?.id > 2) return data;
  }
  throw new Error("Execution timed out while waiting in the Judge0 queue");
}

async function executeWithJudge0({ language, code, stdin }) {
  const languageId = await getJudge0LanguageId(language);
  const { data } = await axios.post(
    `${JUDGE0_URL}/submissions?base64_encoded=false&wait=false`,
    {
      language_id: languageId,
      source_code: code,
      stdin,
      cpu_time_limit: 5,
      wall_time_limit: 10,
      memory_limit: 128000,
    },
    { headers: judge0Headers(), timeout: 10000 }
  );
  const result = await pollJudge0(data.token);

  return {
    provider: "Judge0",
    output: result.stdout || result.compile_output || result.stderr || result.message || "Program finished with no output.",
    status: result.status?.description || "Finished",
    time: result.time,
    memory: result.memory,
  };
}

async function executeWithPiston({ language, code, stdin, fileName }) {
  if (!process.env.PISTON_URL) throw new Error("Piston is not configured");
  const headers = process.env.PISTON_TOKEN
    ? { Authorization: `Bearer ${process.env.PISTON_TOKEN}` }
    : {};
  const { data } = await axios.post(
    `${process.env.PISTON_URL.replace(/\/$/, "")}/api/v2/execute`,
    {
      language: language === "cpp" ? "c++" : language,
      version: "*",
      files: [{ name: fileName, content: code }],
      stdin,
      compile_timeout: 10000,
      run_timeout: 5000,
    },
    { headers, timeout: 15000 }
  );

  return {
    provider: "Piston",
    output: data.compile?.output || data.run?.output || "Program finished with no output.",
    status: data.run?.status || data.compile?.status || "Finished",
    time: data.run?.wall_time,
    memory: data.run?.memory,
  };
}

async function groqRequest(prompt, maxTokens = 700) {
  const apiKey = getGroqKey();
  if (!apiKey) throw new Error("Groq is not configured on the server");

  const { data } = await axios.post(
    "https://api.groq.com/openai/v1/chat/completions",
    {
      model: "llama-3.3-70b-versatile",
      messages: [{ role: "user", content: prompt }],
      max_tokens: maxTokens,
      temperature: 0,
    },
    {
      headers: { Authorization: `Bearer ${apiKey}` },
      timeout: 30000,
    }
  );
  return data.choices?.[0]?.message?.content || "No response";
}

async function groqChat(messages, maxTokens = 700, temperature = 0) {
  const apiKey = getGroqKey();
  if (!apiKey) throw new Error("Groq is not configured on the server");

  const { data } = await axios.post(
    "https://api.groq.com/openai/v1/chat/completions",
    {
      model: process.env.GROQ_MODEL || "llama-3.3-70b-versatile",
      messages,
      max_tokens: maxTokens,
      temperature,
    },
    {
      headers: { Authorization: `Bearer ${apiKey}` },
      timeout: 30000,
    }
  );
  return data.choices?.[0]?.message?.content || "";
}

export async function executeCode(payload) {
  const providers = process.env.PISTON_URL
    ? [executeWithPiston, executeWithJudge0]
    : [executeWithJudge0];
  const errors = [];

  for (const provider of providers) {
    try {
      return await provider(payload);
    } catch (error) {
      errors.push(error.response?.data?.message || error.response?.data?.error || error.message);
    }
  }

  const output = await groqRequest(
    `Simulate this ${payload.language} program. Use the supplied stdin exactly. Return only stdout or a concise compiler/runtime error.\n\nstdin:\n${payload.stdin}\n\ncode:\n${payload.code}`
  );
  return {
    provider: "Groq fallback",
    output,
    status: `Real compiler unavailable: ${errors.join("; ")}`,
  };
}

export async function reviewCode({ language, code }) {
  return groqRequest(
    `Review this ${language} code. Give concise strengths, issues, suggestions, and an optimized version.\n\n${code}`,
    1000
  );
}

export async function completeCode({ language, code, cursorLine }) {
  const lines = code.split("\n");
  const end = Math.max(0, Math.min(cursorLine, lines.length));
  const start = Math.max(0, end - 60);
  const context = lines.slice(start, end).join("\n");
  return groqChat([
    {
      role: "system",
      content: `You are a ${language} code completion engine. Return only the text that should be inserted immediately at the cursor. No markdown, no explanation.`,
    },
    { role: "user", content: context },
  ], 80, 0.1);
}
