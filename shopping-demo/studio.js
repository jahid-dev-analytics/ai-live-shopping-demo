const element = id => document.getElementById(id);
const status = element("status");
const start = element("start");
const stop = element("stop");
const facebook = element("facebook");
const video = element("avatar");
const input = element("question");
const log = element("log");
const queue = [];
const seen = new Set();
let session;
let avatarReady = false;
let processing = false;
let speaking = false;
let speechTimer;
let polling = false;
let pollTimer;
let watermark;

async function request(path, options) {
  const response = await fetch(path, options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Request failed.");
  return data;
}

function enqueue(question) {
  if (!question.trim()) return;
  if (queue.length >= 25) {
    status.textContent = "Question queue is full. Try again shortly.";
    return;
  }
  queue.push(question.trim());
  void drain();
}

async function drain() {
  if (processing || speaking || !queue.length) return;
  processing = true;
  const question = queue.shift();
  const row = document.createElement("article");
  const heading = document.createElement("strong");
  const answer = document.createElement("p");
  heading.textContent = question;
  answer.textContent = "Preparing answer…";
  row.append(heading, answer);
  log.append(row);
  if (log.childElementCount > 40) log.firstElementChild.remove();
  log.scrollTop = log.scrollHeight;
  try {
    const { reply } = await request("/api/reply", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question }),
    });
    answer.textContent = reply;
    element("caption").textContent = reply;
    if (avatarReady) {
      speaking = true;
      session.repeat(reply);
      speechTimer = setTimeout(() => {
        status.textContent = "No speech completion signal. Stop and restart the avatar before speaking again.";
        speaking = false;
        avatarReady = false;
        void drain();
      }, 20000);
    }
  } catch (error) {
    if (speaking) speaking = false;
    answer.textContent = error.message;
  } finally {
    processing = false;
    if (!speaking) void drain();
  }
}

function stopPolling() {
  polling = false;
  clearTimeout(pollTimer);
  facebook.textContent = "Read Facebook comments";
}

async function poll() {
  try {
    const { comments } = await request(`/api/comments?since=${watermark}`);
    if (!polling) return;
    for (const comment of [...comments].reverse()) {
      const time = Math.floor(Date.parse(comment.created_time) / 1000);
      if (!comment.id || typeof comment.message !== "string" || !Number.isFinite(time) || time < watermark || seen.has(comment.id)) continue;
      watermark = Math.max(watermark, time);
      seen.add(comment.id);
      if (seen.size > 1000) seen.delete(seen.values().next().value);
      enqueue(comment.message.slice(0, 500));
    }
    pollTimer = setTimeout(poll, 4000);
  } catch (error) {
    stopPolling();
    status.textContent = error.message;
  }
}

function resetAvatar(current) {
  if (session !== current) return;
  session = undefined;
  avatarReady = false;
  speaking = false;
  clearTimeout(speechTimer);
  video.srcObject = null;
  video.hidden = true;
  element("standby").hidden = false;
  stop.disabled = true;
  start.disabled = false;
  void drain();
}

start.addEventListener("click", async () => {
  start.disabled = true;
  status.textContent = "Starting avatar…";
  let current;
  try {
    const sdk = await import("@heygen/liveavatar-web-sdk");
    const { sessionToken } = await request("/api/avatar/session", { method: "POST" });
    current = new sdk.LiveAvatarSession(sessionToken, { voiceChat: { defaultMuted: true } });
    session = current;
    current.on(sdk.SessionEvent.SESSION_STREAM_READY, () => {
      if (session !== current) return;
      current.attach(video);
      video.hidden = false;
      element("standby").hidden = true;
      avatarReady = true;
      status.textContent = "Avatar connected. Send a question.";
    });
    current.on(sdk.AgentEventsEnum.AVATAR_SPEAK_ENDED, () => {
      if (session !== current) return;
      clearTimeout(speechTimer);
      speaking = false;
      void drain();
    });
    current.on(sdk.SessionEvent.SESSION_DISCONNECTED, () => {
      resetAvatar(current);
      status.textContent = "Avatar session ended.";
    });
    await current.start();
    if (session === current) stop.disabled = false;
  } catch (error) {
    resetAvatar(current);
    status.textContent = error.message;
    start.disabled = false;
  }
});

stop.addEventListener("click", async () => {
  stop.disabled = true;
  const current = session;
  try {
    await current?.stop();
  } catch {
    status.textContent = "The avatar could not be stopped. Try again.";
    if (session === current) stop.disabled = false;
    return;
  }
  resetAvatar(current);
});

facebook.addEventListener("click", () => {
  if (polling) return stopPolling();
  watermark = Math.floor(Date.now() / 1000);
  seen.clear();
  polling = true;
  facebook.textContent = "Stop reading comments";
  void poll();
});

element("question-form").addEventListener("submit", event => {
  event.preventDefault();
  enqueue(input.value);
  input.value = "";
});
document.querySelectorAll("[data-question]").forEach(button => {
  button.addEventListener("click", () => enqueue(button.dataset.question));
});

try {
  const config = await request("/api/config");
  element("product").textContent = config.catalog.name;
  element("mode").textContent = [
    config.useOllama ? "Qwen on Ollama" : "Local catalog replies",
    config.avatarConfigured ? (config.sandbox ? "Avatar sandbox available" : "Avatar configured") : "Avatar keys needed",
    config.facebookConfigured ? "Facebook reader available" : "Simulated comments",
  ].join(" • ");
  start.disabled = !config.avatarConfigured;
  facebook.disabled = !config.facebookConfigured;
} catch (error) {
  element("mode").textContent = error.message;
}
