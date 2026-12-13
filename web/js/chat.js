"use strict";

/* ------------------------------------------------------------------ */
/* The activity rail                                                   */
/* ------------------------------------------------------------------ */

const ACTION = {
  idle: ["system idle", "awaiting directive"],
  uplink: ["uplink", "opening a channel"],
  thinking: ["cognition", "reasoning"],
  writing: ["synthesis", "transmitting a response"],
  speaking: ["voice channel", "speaking the response"],
  listening: ["voice channel", "listening for input"],
  tool: ["action", "executing a tool"],
  action: ["action", "executing a tool"],
  auth: ["authorisation", "permission requested"],
  error: ["fault", "signal interrupted"],
};

function setActivity(mode, text, tool) {
  const pair = ACTION[mode] || ACTION.thinking;
  el.activity.dataset.mode = mode;
  el.actionLabel.textContent = pair[0];
  el.actionText.textContent = text || pair[1];
  el.actionTool.textContent = tool ? "// " + String(tool).toUpperCase() : "// no active process";
  if (typeof syncCoreState === "function") syncCoreState();
}

function runningTool() {
  for (const tool of state.tools.values()) {
    if (tool.running) {
      return tool.name;
    }
  }
  return "";
}

function toolTag(name) {
  const n = String(name || "").toLowerCase();
  if (n.includes("shell") || n.includes("bash") || n.includes("command")) return "shell";
  if (n.includes("read") || n.includes("write") || n.includes("edit") || n.includes("filesystem")) return "files";
  if (n.includes("search")) return "search";
  if (n.includes("fetch") || n.includes("http")) return "network";
  if (n.includes("task") || n.includes("agent")) return "dispatch";
  if (n.includes("memory")) return "memory";
  if (n.includes("schedule") || n.includes("cron")) return "schedule";
  if (n.includes("todo") || n.includes("plan")) return "plan";
  if (n.includes("voice") || n.includes("speak") || n.includes("listen")) return "voice";
  return "tool";
}

function toolVerb(name) {
  const tag = toolTag(name);
  const verbs = {
    shell: "executing a shell sequence",
    files: "accessing local files",
    search: "querying the knowledge grid",
    network: "retrieving a remote signal",
    dispatch: "dispatching a sub-agent",
    memory: "reading long-term memory",
    schedule: "synchronising the schedule",
    plan: "updating the mission plan",
    voice: "opening the voice channel",
    tool: "running " + (name || "a tool"),
  };
  return verbs[tag] || verbs.tool;
}

function formatElapsed(seconds) {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  return String(minutes).padStart(2, "0") + ":" + rest.toFixed(1).padStart(4, "0");
}

function updateTimer() {
  if (!state.busy) {
    return;
  }
  el.actionTimer.textContent = formatElapsed((performance.now() - state.turnStart) / 1000);
}

function startTimer() {
  window.clearInterval(state.timer);
  state.turnStart = performance.now();
  el.actionTimer.textContent = "00:00.0";
  state.timer = window.setInterval(updateTimer, 100);
}

function stopTimer() {
  window.clearInterval(state.timer);
  state.timer = null;
}

function beginTurn() {
  state.busy = true;
  state.follow = true;
  document.body.classList.add("busy");
  el.activity.classList.add("busy");
  el.send.disabled = true;
  el.send.classList.add("busy");
  el.input.setAttribute("aria-busy", "true");
  el.mode.textContent = "ACTIVE";
  state.streaming = null;
  state.thinking = null;
  startTimer();
  hideWelcome();
  beginSpeechStream();
}

function endTurn() {
  state.busy = false;
  document.body.classList.remove("busy");
  el.activity.classList.remove("busy");
  el.send.disabled = false;
  el.send.classList.remove("busy");
  el.input.removeAttribute("aria-busy");
  el.mode.textContent = "STANDBY";
  stopTimer();

  for (const which of [state.streaming, state.thinking]) {
    if (!which) continue;
    /* Painting the final queued render before stripping the caret means
       the last tokens of a long thinking trace are never lost. */
    flushStreamRender(which);
    which.classList.remove("streaming");
    which.querySelectorAll(".caret").forEach((caret) => caret.remove());
    if (!which.dataset.raw) {
      which.remove();
    }
  }
  state.streaming = null;
  state.thinking = null;
  state.tools.clear();
  setActivity("idle", "awaiting directive");

  /* The answer was spoken as it arrived. When the queue drains, the
     microphone opens again if hands-free is still on. */
  finishSpeechStream(state.connected && (state.voice.handsfree || state.voice.live));
}

/* ------------------------------------------------------------------ */
/* The conversation                                                    */
/* ------------------------------------------------------------------ */

