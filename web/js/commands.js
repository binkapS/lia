"use strict";

/* ------------------------------------------------------------------ */
/* Commands, both typed and chosen from the palette                    */
/* ------------------------------------------------------------------ */


function paletteOpen() {
  return !el.palette.hidden;
}

function openPalette(kind, title, hint, items) {
  state.palette = { kind: kind, title: title, hint: hint, items: items, index: 0 };
  el.paletteTitle.textContent = title;
  el.paletteHint.textContent = hint;
  el.palette.hidden = false;
  renderPalette();
}

function renderPalette() {
  el.paletteList.innerHTML = "";
  const items = state.palette.items || [];
  if (!items.length) {
    const empty = document.createElement("div");
    empty.className = "palette-empty";
    empty.textContent = "no matches";
    el.paletteList.appendChild(empty);
    return;
  }
  items.forEach((item, index) => {
    const row = document.createElement("button");
    row.type = "button";
    row.className = "palette-item" + (index === state.palette.index ? " active" : "");
    row.setAttribute("role", "option");
    row.setAttribute("aria-selected", index === state.palette.index ? "true" : "false");
    const name = document.createElement("span");
    name.className = "palette-name";
    name.textContent = item.label;
    const desc = document.createElement("span");
    desc.className = "palette-desc";
    desc.textContent = item.desc || "";
    row.appendChild(name);
    row.appendChild(desc);
    row.addEventListener("click", () => choosePalette(index));
    el.paletteList.appendChild(row);
  });
}

function closePalette() {
  state.palette = { items: [], index: 0, kind: null };
  el.palette.hidden = true;
  el.paletteList.innerHTML = "";
}

function movePalette(delta) {
  const count = state.palette.items.length;
  if (!count) return;
  state.palette.index = (state.palette.index + delta + count) % count;
  renderPalette();
  const active = el.paletteList.querySelector(".palette-item.active");
  if (active) {
    active.scrollIntoView({ block: "nearest" });
  }
}

function choosePalette(index) {
  const item = state.palette.items[index];
  if (!item) return;
  closePalette();
  if (typeof item.action === "function") {
    item.action();
  }
}

function completePalette() {
  const item = state.palette.items[state.palette.index];
  if (!item) return;
  el.input.value = item.complete || item.label;
  growInput();
  closePalette();
  state.suppressPreview = true;
  el.input.focus();
}

function commandPreviewItems(text) {
  const query = text.toLowerCase();
  return COMMANDS.filter((command) => command.name.startsWith(query)).map((command) => ({
    label: command.name,
    desc: command.description + (command.args ? "  " + command.args : ""),
    complete: command.name + " ",
    action: () => executeCommand(command.name),
  }));
}

function updateCommandPreview() {
  if (state.palette.kind && state.palette.kind !== "preview") {
    closePalette();
  }
  if (state.suppressPreview) {
    if (state.palette.kind === "preview") closePalette();
    return;
  }
  const text = el.input.value;
  if (!text.startsWith("/") || /\s/.test(text)) {
    if (state.palette.kind === "preview") closePalette();
    return;
  }
  const items = commandPreviewItems(text);
  if (!items.length) {
    if (state.palette.kind === "preview") closePalette();
    return;
  }
  if (state.palette.kind === "preview") {
    state.palette.items = items;
    state.palette.index = Math.min(state.palette.index, items.length - 1);
    renderPalette();
  } else {
    openPalette(
      "preview",
      "Commands",
      "↑↓ select · tab complete · enter run · esc close",
      items
    );
  }
}

