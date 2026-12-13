"use strict";

function openDrawer(drawer) {
  closeDrawers();
  nx.drawerScrim.hidden = false;
  drawer.hidden = false;
}

function closeDrawers() {
  nx.sessionDrawer.hidden = true;
  nx.latticeDrawer.hidden = true;
  nx.drawerScrim.hidden = true;
  document.body.classList.remove("system-drawer-open");
}

function fillLatticeList(list, entries, formatter) {
  list.innerHTML = "";
  if (!entries.length) {
    const item = document.createElement("li");
    item.textContent = "nothing found";
    list.appendChild(item);
    return;
  }
  for (const entry of entries) {
    const item = document.createElement("li");
    formatter(item, entry);
    list.appendChild(item);
  }
}

function renderChecks() {
  const status = SYSTEM.latest;
  const checks = status && status.system && status.system.health
    ? status.system.health.checks || []
    : [];
  nx.checkList.innerHTML = "";
  if (!checks.length) {
    const item = document.createElement("li");
    item.textContent = status ? "no checks reported" : "awaiting telemetry";
    nx.checkList.appendChild(item);
    return;
  }
  for (const check of checks) {
    const item = document.createElement("li");
    item.className = healthKey(check.status === "warn" ? "degraded" : check.status);
    const name = document.createElement("b");
    name.textContent = check.name || "check";
    const detail = document.createElement("small");
    detail.textContent = (check.status || "") + " — " + (check.detail || "");
    item.appendChild(name);
    item.appendChild(detail);
    nx.checkList.appendChild(item);
  }
}

async function loadLattice() {
  nx.latticeStatus.textContent = "scanning";
  nx.toolList.innerHTML = "";
  nx.skillList.innerHTML = "";
  const [tools, skills] = await Promise.allSettled([
    api("/v1/tools"),
    api("/v1/skills"),
  ]);

  let toolCount = 0;
  let skillCount = 0;

  if (tools.status === "fulfilled") {
    const names = tools.value.tools || [];
    toolCount = names.length;
    fillLatticeList(nx.toolList, names, (item, name) => {
      const label = document.createElement("b");
      label.textContent = name;
      item.appendChild(label);
    });
  } else {
    fillLatticeList(nx.toolList, ["tools unavailable"], (item, text) => {
      item.textContent = text;
    });
  }

  if (skills.status === "fulfilled") {
    const list = skills.value.skills || [];
    skillCount = list.length;
    fillLatticeList(nx.skillList, list, (item, skill) => {
      const label = document.createElement("b");
      label.textContent = skill.name;
      const note = document.createElement("small");
      note.textContent = (skill.description || "no description") + " · " + (skill.source || "unknown");
      item.appendChild(label);
      item.appendChild(note);
    });
  } else {
    fillLatticeList(nx.skillList, ["skills unavailable"], (item, text) => {
      item.textContent = text;
    });
  }

  nx.latticeStatus.textContent = toolCount + " tools · " + skillCount + " skills";
  renderChecks();
}

/* Configuration ---------------------------------------------------- */

function setConfigValue(node, value) {
  if (!node) return;
  if (node.type === "checkbox") {
    node.checked = String(value).toLowerCase() === "on";
  } else if (node.type === "number" && (value === "default" || value === "" || value == null)) {
    node.value = "";
  } else {
    node.value = value === undefined || value === null ? "" : String(value);
  }
}

function applyConfig(data) {
  const settings = data.config || {};
  nx.configPath.textContent = data.path || "configuration file";
  setConfigValue(nx.cfgProvider, settings.provider);
  setConfigValue(nx.cfgModel, settings.model);
  setConfigValue(nx.cfgTemperature, settings.temperature);
  setConfigValue(nx.cfgMaxOutput, settings.max_output_tokens);
  setConfigValue(nx.cfgMaxIterations, settings.max_iterations);
  setConfigValue(nx.cfgApproval, settings.approval);
  setConfigValue(nx.cfgTheme, settings.theme);
  setConfigValue(nx.cfgWakeWord, settings.wake_word);
  setConfigValue(nx.cfgLanguage, settings.language);
  setConfigValue(nx.cfgTools, settings.tools);
  setConfigValue(nx.cfgSkills, settings.skills);
  setConfigValue(nx.cfgVoice, settings.voice);
}

async function loadConfig() {
  nx.configStatus.textContent = "reading configuration…";
  try {
    const data = await api("/v1/config");
    applyConfig(data);
    nx.configStatus.textContent =
      "loaded · saved changes take effect after the gateway restarts";
  } catch (e) {
    nx.configStatus.textContent = "the configuration could not be read: " + e.message;
  }
}

function collectConfig() {
  return {
    provider: nx.cfgProvider.value,
    model: nx.cfgModel.value.trim(),
    temperature: nx.cfgTemperature.value.trim() || "default",
    max_output_tokens: nx.cfgMaxOutput.value.trim(),
    max_iterations: nx.cfgMaxIterations.value.trim(),
    approval: nx.cfgApproval.value,
    theme: nx.cfgTheme.value,
    wake_word: nx.cfgWakeWord.value.trim(),
    language: nx.cfgLanguage.value.trim(),
    tools: nx.cfgTools.checked ? "on" : "off",
    skills: nx.cfgSkills.checked ? "on" : "off",
    voice: nx.cfgVoice.checked ? "on" : "off",
  };
}

async function saveConfig(event) {
  event.preventDefault();
  nx.configStatus.textContent = "saving configuration…";
  try {
    const response = await fetch("/v1/config", {
      method: "PATCH",
      headers: Object.assign({ "content-type": "application/json" }, apiHeaders()),
      body: JSON.stringify(collectConfig()),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.error || "the gateway answered " + response.status);
    }
    applyConfig(data);
    nx.configStatus.textContent =
      "saved · restart the gateway to apply provider, model, tool, skill and voice changes";
  } catch (e) {
    nx.configStatus.textContent = "the configuration was not saved: " + e.message;
  }
}

function openConfig() {
  nx.configPanel.hidden = false;
  loadConfig();
  window.setTimeout(() => nx.cfgProvider.focus(), 30);
}

/* Voice ------------------------------------------------------------ */

function syncVoiceState() {
  if (!nx.voiceState) return;
  const label = state.voice.listening
    ? "listening"
    : state.voice.speaking
      ? "speaking"
      : state.voice.handsfree
        ? "handsfree"
        : state.voice.live
          ? "live"
          : state.voice.speakReplies
            ? "voice ready"
            : "voice idle";
  nx.voiceState.textContent = label;
  nx.voiceOrb.classList.toggle("listening", !!state.voice.listening);
  nx.voiceOrb.classList.toggle("speaking", !!state.voice.speaking && !state.voice.listening);
  document.body.classList.toggle("listening", !!state.voice.listening);
  document.body.classList.toggle("speaking", !!state.voice.speaking);
  syncCoreState();
}

function syncCoreState() {
  const orb = document.getElementById("orbWrap");
  const status = document.getElementById("orbState");
  const sub = document.getElementById("orbSub");
  const mode = (el.activity && el.activity.dataset.mode) || "idle";
  if (orb) {
    orb.classList.toggle("is-speaking", !!state.voice.speaking);
    orb.classList.toggle("is-listening", !!state.voice.listening);
    orb.classList.toggle("is-error", mode === "error");
  }
  if (status) {
    if (state.voice.listening) {
      status.dataset.base = status.dataset.base || status.textContent;
      status.textContent = "LISTENING";
    } else if (state.voice.speaking) {
      status.dataset.base = status.dataset.base || status.textContent;
      status.textContent = "SPEAKING";
    } else if (status.dataset.base) {
      status.textContent = status.dataset.base;
      delete status.dataset.base;
    }
  }
  if (sub) {
    if (state.voice.listening) {
      sub.dataset.base = sub.dataset.base || sub.textContent;
      sub.textContent = "voice channel open";
    } else if (state.voice.speaking) {
      sub.dataset.base = sub.dataset.base || sub.textContent;
      sub.textContent = "voice channel active";
    } else if (sub.dataset.base) {
      sub.textContent = sub.dataset.base;
      delete sub.dataset.base;
    }
  }
}

/* Wiring ----------------------------------------------------------- */

function startNexus() {
  nx.sessionButton.addEventListener("click", () => {
    if (nx.sessionDrawer.hidden) {
      openDrawer(nx.sessionDrawer);
    } else {
      closeDrawers();
    }
  });
  nx.latticeButton.addEventListener("click", () => {
    if (nx.latticeDrawer.hidden) {
      openDrawer(nx.latticeDrawer);
      loadLattice();
    } else {
      closeDrawers();
    }
  });
  nx.systemDock.addEventListener("click", () => {
    if (window.matchMedia("(max-width: 880px)").matches) {
      const open = !document.body.classList.contains("system-drawer-open");
      closeDrawers();
      if (open) {
        document.body.classList.add("system-drawer-open");
        nx.drawerScrim.hidden = false;
      }
    } else {
      const panel = document.querySelector(".system-panel");
      if (panel) panel.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  });
  nx.commandDock.addEventListener("click", () => {
    el.input.focus();
    commandHelp();
  });
  nx.configDock.addEventListener("click", openConfig);
  nx.configButton.addEventListener("click", openConfig);
  nx.drawerClose.addEventListener("click", closeDrawers);
  nx.latticeClose.addEventListener("click", closeDrawers);
  nx.drawerScrim.addEventListener("click", closeDrawers);

  nx.configForm.addEventListener("submit", saveConfig);
  nx.configClose.addEventListener("click", () => {
    nx.configPanel.hidden = true;
  });
  nx.configCancel.addEventListener("click", () => {
    nx.configPanel.hidden = true;
  });

  function setConsoleModal(open) {
    const consoleEl = document.querySelector(".console");
    document.body.classList.toggle("console-modal-open", !!open);
    if (el.consoleModalScrim) {
      el.consoleModalScrim.hidden = !open;
    }
    if (consoleEl) {
      if (open) {
        if (!consoleEl._modalRestore) {
          consoleEl._modalRestore = {
            parent: consoleEl.parentNode,
            next: consoleEl.nextSibling,
          };
        }
        document.body.appendChild(consoleEl);
      } else if (consoleEl._modalRestore) {
        const restore = consoleEl._modalRestore;
        if (restore.parent) {
          restore.parent.insertBefore(consoleEl, restore.next);
        }
        consoleEl._modalRestore = null;
      }
    }
    if (el.consoleExpand) {
      el.consoleExpand.setAttribute("aria-expanded", String(!!open));
      el.consoleExpand.classList.toggle("is-open", !!open);
      const label = el.consoleExpand.querySelector(".console-expand-label");
      if (label) {
        label.textContent = open ? "minimize console" : "expand console";
      }
    }
    /* Keep the newest entries in view when the console opens or returns. */
    window.requestAnimationFrame(() => {
      try {
        state.follow = true;
        if (el.transcript) {
          el.transcript.scrollTop = el.transcript.scrollHeight;
        }
        if (typeof follow === "function") follow();
      } catch (e) {
        /* The transcript may not be mounted yet; ignore. */
      }
    });
  }

  if (el.consoleExpand) {
    el.consoleExpand.addEventListener("click", () => {
      setConsoleModal(!document.body.classList.contains("console-modal-open"));
    });
  }
  if (el.consoleModalScrim) {
    el.consoleModalScrim.addEventListener("click", () => setConsoleModal(false));
  }
  window.setConsoleModal = setConsoleModal;

  nx.orbWrap.addEventListener("click", () => {
    SYSTEM.orbMode = (SYSTEM.orbMode + 1) % ORB_MODES.length;
    renderOrb();
  });
  nx.orbWrap.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      SYSTEM.orbMode = (SYSTEM.orbMode + 1) % ORB_MODES.length;
      renderOrb();
    }
  });
  nx.orbTabs.querySelectorAll("span").forEach((tab, index) => {
    tab.addEventListener("click", () => {
      SYSTEM.orbMode = index;
      renderOrb();
    });
  });

  document.querySelectorAll(".quick-command").forEach((button) => {
    button.addEventListener("click", () => {
      const prompt = button.dataset.prompt || "";
      if (!prompt) return;
      el.input.value = prompt;
      growInput();
      send();
    });
  });

  if (el.liveToggle) {
    el.liveToggle.addEventListener("click", () => {
      if (state.voice.live) {
        commandLive("off");
      } else {
        const share = el.liveShare ? el.liveShare.value : "none";
        commandLive(share === "none" ? "on" : share);
      }
    });
  }
  if (el.liveShare) {
    el.liveShare.addEventListener("change", () => {
      state.voice.liveShare = el.liveShare.value;
      if (state.voice.live) {
        const share = state.voice.liveShare;
        commandLive(share === "none" ? "on" : share);
      } else {
        updateLiveControls();
      }
    });
  }

  if (typeof updateLiveControls === "function") updateLiveControls();

  nx.voiceOrb.addEventListener("click", () => {
    if (state.voice.listening) {
      stopListening();
      return;
    }
    startListening("send");
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (document.body.classList.contains("console-modal-open")) {
      if (typeof setConsoleModal === "function") setConsoleModal(false);
      return;
    }
    if (!nx.configPanel.hidden) {
      nx.configPanel.hidden = true;
      return;
    }
    if (!nx.sessionDrawer.hidden || !nx.latticeDrawer.hidden || document.body.classList.contains("system-drawer-open")) {
      closeDrawers();
    }
  });

  syncVoiceState();
  startSystem();
}



