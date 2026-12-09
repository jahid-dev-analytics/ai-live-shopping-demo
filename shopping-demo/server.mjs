import express from "express";
import { fileURLToPath } from "node:url";
import { catalog, replyTo } from "./replies.mjs";

const app = express();
const port = Number(process.env.PORT || 4175);
const facebookId = process.env.META_LIVE_VIDEO_ID;
const facebookToken = process.env.META_PAGE_TOKEN;
const graphVersion = process.env.META_GRAPH_VERSION || "v27.0";
const avatarKey = process.env.LIVEAVATAR_API_KEY;
const sandbox = process.env.LIVEAVATAR_SANDBOX !== "0";
const avatarId = sandbox ? "dd73ea75-1218-4ef3-92ce-606d5f7fbc0a" : process.env.LIVEAVATAR_AVATAR_ID;
const avatarConfigured = Boolean(avatarKey && avatarId);
const facebookConfigured = Boolean(facebookToken && /^\d+$/.test(facebookId ?? "") && /^v\d+\.\d+$/.test(graphVersion));
const useOllama = process.env.USE_OLLAMA === "1";
let lastSessionRequest = 0;

app.disable("x-powered-by");
app.use((req, res, next) => {
  const allowed = new Set([`127.0.0.1:${port}`, `localhost:${port}`]);
  if (!allowed.has(req.get("host")) || (req.get("origin") && req.get("origin") !== `http://${req.get("host")}`)) {
    return res.status(403).json({ error: "Open the console on localhost." });
  }
  if (req.path.startsWith("/api/")) res.set("Cache-Control", "no-store");
  next();
});
app.use(express.json({ limit: "4kb" }));

app.get("/api/config", (_req, res) => {
  res.json({ catalog, avatarConfigured, facebookConfigured, sandbox, useOllama });
});

app.post("/api/reply", async (req, res) => {
  const question = req.body?.question?.trim?.();
  if (typeof question !== "string" || !question || question.length > 500) {
    return res.status(400).json({ error: "Enter a question of 1–500 characters." });
  }
  try {
    res.json({ reply: await replyTo(question, { useOllama }) });
  } catch {
    res.status(502).json({ error: "Ollama is unavailable. Start the local model or disable USE_OLLAMA." });
  }
});

app.get("/api/comments", async (req, res) => {
  if (!facebookConfigured) return res.status(503).json({ error: "Configure the Page token and Live Video ID first." });
  const since = Number(req.query.since);
  if (!Number.isSafeInteger(since) || since < 1) return res.status(400).json({ error: "Invalid comment timestamp." });

  const url = new URL(`https://graph.facebook.com/${graphVersion}/${facebookId}/comments`);
  url.search = new URLSearchParams({ fields: "id,message,created_time", filter: "stream", order: "reverse_chronological", since, limit: "50" });
  try {
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${facebookToken}` },
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return res.status(502).json({ error: `Meta returned HTTP ${response.status}. Check the Page token, permissions and live ID.` });
    const payload = await response.json();
    res.json({ comments: Array.isArray(payload.data) ? payload.data : [] });
  } catch {
    res.status(502).json({ error: "Could not reach Meta. Check your connection." });
  }
});

app.post("/api/avatar/session", async (_req, res) => {
  if (!avatarConfigured) return res.status(503).json({ error: "Configure LiveAvatar in .env first." });
  if (Date.now() - lastSessionRequest < 3000) return res.status(429).json({ error: "Wait before opening another session." });
  lastSessionRequest = Date.now();
  try {
    const persona = { language: process.env.LIVEAVATAR_LANGUAGE || "en" };
    if (process.env.LIVEAVATAR_VOICE_ID) persona.voice_id = process.env.LIVEAVATAR_VOICE_ID;
    const response = await fetch("https://api.liveavatar.com/v1/sessions/token", {
      method: "POST",
      headers: { "X-API-KEY": avatarKey, "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "FULL", avatar_id: avatarId, avatar_persona: persona, is_sandbox: sandbox }),
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) return res.status(502).json({ error: `LiveAvatar returned HTTP ${response.status}. Check API access and avatar settings.` });
    const { data } = await response.json();
    if (!data?.session_token) return res.status(502).json({ error: "LiveAvatar did not return a session token." });
    res.json({ sessionToken: data.session_token });
  } catch {
    res.status(502).json({ error: "Could not reach LiveAvatar." });
  }
});

app.use(express.static(fileURLToPath(new URL("./dist", import.meta.url))));
app.listen(port, "127.0.0.1", () => console.log(`Studio: http://127.0.0.1:${port}`));
