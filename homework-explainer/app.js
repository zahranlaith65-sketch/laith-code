/* ============================================================
   Homework Helper — photograph a question, get a parent-friendly
   explanation. Calls the Claude API directly from the browser
   with the parent's own API key (kept in localStorage).
   ============================================================ */

// ---- Config --------------------------------------------------
const API_URL = "https://api.anthropic.com/v1/messages";
const MODEL = "claude-opus-4-8";
const KEY_STORAGE = "homeworkhelper.apikey";
const GRADE_STORAGE = "homeworkhelper.grade";
const MAX_IMAGE_DIM = 2000;   // longest edge, px — keeps small text legible
const JPEG_QUALITY = 0.88;

const GRADES = [
  { id: "k",    label: "Kindergarten", prompt: "Kindergarten (around age 5)" },
  { id: "1-2",  label: "Grades 1–2",   prompt: "Grades 1–2 (around ages 6–7)" },
  { id: "3-5",  label: "Grades 3–5",   prompt: "Grades 3–5 (around ages 8–10)" },
  { id: "6-8",  label: "Grades 6–8",   prompt: "Grades 6–8 (around ages 11–13)" },
  { id: "9-12", label: "Grades 9–12",  prompt: "Grades 9–12 (high school)" },
];

const SYSTEM_PROMPT = `You are a warm, friendly homework helper for PARENTS. A parent has photographed a question from their child's homework and wants help understanding it so they can guide their child — not just hand over the answer.

Write in clear, plain language a busy parent can read in under a minute. Assume the parent may not remember this material. Avoid jargon; when a term is unavoidable, define it simply. Adjust the difficulty of your language to the child's grade level given by the parent.

Respond in Markdown using exactly these sections (keep each short):

## 📖 What it's asking
One or two sentences restating the problem in everyday language.

## 💡 The simple idea
The one key concept needed, explained simply. Use an everyday analogy if it helps.

## 👨‍👩‍👧 How to help your child
A short numbered list of steps or guiding questions the parent can use to lead the child to the answer themselves. Do NOT give the final answer in this section.

## ✅ The answer
The correct answer, with a one-line "how to check it" so the parent can confirm their child got it right. Keep it brief.

## 🌟 Tip
One quick bit of encouragement or a common mistake to watch for.

If the photo is blurry or you can't read the question, kindly say so and ask the parent to retake the photo in good light. If there are several questions in the photo, address the main one (or briefly cover each if they're short).`;

// ---- State ---------------------------------------------------
const state = { base64: null, mediaType: null, gradeId: "3-5", busy: false };

// ---- Helpers -------------------------------------------------
const $ = (sel) => document.querySelector(sel);
const getKey = () => localStorage.getItem(KEY_STORAGE) || "";

class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

// ---- API key dialog ------------------------------------------
function openKeyDialog() {
  $("#keyInput").value = getKey();
  setKeyHint("");
  $("#keyDialog").showModal();
}
function setKeyHint(msg, kind) {
  const el = $("#keyHint");
  el.hidden = !msg;
  el.textContent = msg;
  el.className = "key-hint" + (kind ? " " + kind : "");
}

// ---- Grade chips ---------------------------------------------
function renderGrades() {
  state.gradeId = localStorage.getItem(GRADE_STORAGE) || "3-5";
  $("#gradeChips").innerHTML = GRADES.map((g) =>
    `<button type="button" class="chip ${g.id === state.gradeId ? "selected" : ""}" data-grade="${g.id}">${g.label}</button>`
  ).join("");
}

// ---- Image handling ------------------------------------------
function handleFile(file) {
  if (!file || !file.type.startsWith("image/")) {
    showError("That doesn't look like an image. Please choose a photo of the homework.");
    return;
  }
  const reader = new FileReader();
  reader.onload = () => shrinkImage(reader.result);
  reader.onerror = () => showError("Couldn't read that file. Try a different photo.");
  reader.readAsDataURL(file);
}

// Draw onto a canvas to downscale and re-encode as JPEG. This shrinks huge
// phone photos (fewer tokens, faster) and normalizes the format Claude receives.
function shrinkImage(dataUrl) {
  const img = new Image();
  img.onload = () => {
    let { width, height } = img;
    const scale = Math.min(1, MAX_IMAGE_DIM / Math.max(width, height));
    width = Math.round(width * scale);
    height = Math.round(height * scale);

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const jpeg = canvas.toDataURL("image/jpeg", JPEG_QUALITY);
    state.base64 = jpeg.split(",")[1];
    state.mediaType = "image/jpeg";
    showPreview(jpeg);
  };
  img.onerror = () => showError("That image format isn't supported. Try a JPG or PNG photo.");
  img.src = dataUrl;
}

function showPreview(src) {
  $("#previewImg").src = src;
  $("#dzEmpty").hidden = true;
  $("#dzPreview").hidden = false;
  $("#explainBtn").disabled = false;
}

function clearImage() {
  state.base64 = null;
  state.mediaType = null;
  $("#previewImg").removeAttribute("src");
  $("#dzEmpty").hidden = false;
  $("#dzPreview").hidden = true;
  $("#explainBtn").disabled = true;
}

// ---- Result UI ----------------------------------------------
function showError(msg) {
  const box = $("#errorBox");
  box.innerHTML = msg;
  box.hidden = false;
  $("#result").hidden = false;
  $("#loading").hidden = true;
  $("#result").scrollIntoView({ behavior: "smooth", block: "start" });
}

function resetResult() {
  $("#errorBox").hidden = true;
  $("#explanation").innerHTML = "";
  $("#resultActions").hidden = true;
}

// ---- Markdown → HTML (small, safe subset) --------------------
function renderMarkdown(md) {
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const inline = (t) => esc(t)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*]+?)\*/g, "$1<em>$2</em>")
    .replace(/`(.+?)`/g, "<code>$1</code>");

  let html = "";
  let list = null;
  const closeList = () => { if (list) { html += `</${list}>`; list = null; } };

  for (const raw of md.split("\n")) {
    const line = raw.trimEnd();
    let m;
    if (!line.trim()) { closeList(); continue; }
    if ((m = line.match(/^#{1,6}\s+(.*)$/))) {
      closeList();
      html += `<h3>${inline(m[1])}</h3>`;
    } else if ((m = line.match(/^\s*[-*•]\s+(.*)$/))) {
      if (list !== "ul") { closeList(); list = "ul"; html += "<ul>"; }
      html += `<li>${inline(m[1])}</li>`;
    } else if ((m = line.match(/^\s*\d+[.)]\s+(.*)$/))) {
      if (list !== "ol") { closeList(); list = "ol"; html += "<ol>"; }
      html += `<li>${inline(m[1])}</li>`;
    } else {
      closeList();
      html += `<p>${inline(line)}</p>`;
    }
  }
  closeList();
  return html;
}

// ---- The Claude call (streaming) ----------------------------
async function explain() {
  if (state.busy) return;
  if (!state.base64) return showError("Add a photo of the question first.");

  if (!getKey()) {
    openKeyDialog();
    setKeyHint("Add your API key to get started — it stays in this browser.", "bad");
    return;
  }

  state.busy = true;
  $("#explainBtn").disabled = true;
  resetResult();
  $("#result").hidden = false;
  $("#errorBox").hidden = true;
  $("#loading").hidden = false;
  $("#loadingText").textContent = "Reading the question…";
  $("#result").scrollIntoView({ behavior: "smooth", block: "start" });

  const grade = GRADES.find((g) => g.id === state.gradeId);
  const context = $("#contextInput").value.trim();
  const userText =
    `The child is in ${grade.prompt}.` +
    (context ? ` Extra context from the parent: ${context}` : "") +
    `\n\nPlease look at the homework question in this photo and help me understand it so I can guide my child.`;

  const body = {
    model: MODEL,
    max_tokens: 3000,
    stream: true,
    thinking: { type: "adaptive" },
    system: SYSTEM_PROMPT,
    messages: [{
      role: "user",
      content: [
        { type: "image", source: { type: "base64", media_type: state.mediaType, data: state.base64 } },
        { type: "text", text: userText },
      ],
    }],
  };

  let full = "";
  const elExp = $("#explanation");

  try {
    await streamMessage(body, {
      onThinking: () => { $("#loadingText").textContent = "Working through it…"; },
      onText: (chunk) => {
        if (!$("#loading").hidden) $("#loading").hidden = true; // first text arrived
        full += chunk;
        elExp.innerHTML = renderMarkdown(full);
      },
    });

    if (!full.trim()) {
      showError("Hmm, I didn't get a response. Please try again.");
    } else {
      state.lastText = full;
      $("#resultActions").hidden = false;
    }
  } catch (err) {
    $("#loading").hidden = true;
    showError(friendlyError(err));
  } finally {
    state.busy = false;
    $("#explainBtn").disabled = !state.base64;
  }
}

async function streamMessage(body, { onText, onThinking }) {
  const res = await fetch(API_URL, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": getKey(),
      "anthropic-version": "2023-06-01",
      "anthropic-dangerous-direct-browser-access": "true",
    },
    body: JSON.stringify(body),
  });

  if (!res.ok || !res.body) {
    let message = `Request failed (${res.status}).`;
    try {
      const data = await res.json();
      if (data?.error?.message) message = data.error.message;
    } catch { /* keep default */ }
    throw new ApiError(res.status, message);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let nl;
    while ((nl = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, nl).trim();
      buffer = buffer.slice(nl + 1);
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (!payload) continue;

      let evt;
      try { evt = JSON.parse(payload); } catch { continue; }

      if (evt.type === "content_block_start" && evt.content_block?.type === "thinking") {
        onThinking?.();
      } else if (evt.type === "content_block_delta" && evt.delta?.type === "text_delta") {
        onText(evt.delta.text);
      } else if (evt.type === "error") {
        throw new ApiError(0, evt.error?.message || "The connection had a problem. Please try again.");
      }
    }
  }
}

function friendlyError(err) {
  const status = err instanceof ApiError ? err.status : null;
  if (status === 401) {
    return `Your API key was rejected. <a href="#" id="errKeyLink">Update it in settings</a> and try again.`;
  }
  if (status === 429) {
    return "You've hit Anthropic's rate limit. Wait a moment and try again.";
  }
  if (status === 400) {
    return `Anthropic couldn't process the request: ${err.message}`;
  }
  if (status >= 500) {
    return "Anthropic's service had a hiccup. Please try again in a minute.";
  }
  if (err instanceof TypeError) {
    return "Couldn't reach Anthropic. Check your internet connection and try again.";
  }
  return err.message || "Something went wrong. Please try again.";
}

// ---- Events --------------------------------------------------
function wireEvents() {
  // Image inputs
  $("#cameraBtn").addEventListener("click", () => $("#cameraInput").click());
  $("#chooseBtn").addEventListener("click", () => $("#fileInput").click());
  $("#cameraInput").addEventListener("change", (e) => handleFile(e.target.files[0]));
  $("#fileInput").addEventListener("change", (e) => handleFile(e.target.files[0]));
  $("#removeImg").addEventListener("click", clearImage);

  // Drag & drop
  const dz = $("#dropZone");
  ["dragenter", "dragover"].forEach((ev) =>
    dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add("dragover"); }));
  ["dragleave", "drop"].forEach((ev) =>
    dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.remove("dragover"); }));
  dz.addEventListener("drop", (e) => handleFile(e.dataTransfer.files[0]));
  dz.addEventListener("keydown", (e) => {
    if ((e.key === "Enter" || e.key === " ") && $("#dzPreview").hidden) {
      e.preventDefault();
      $("#fileInput").click();
    }
  });

  // Grade chips
  $("#gradeChips").addEventListener("click", (e) => {
    const chip = e.target.closest(".chip");
    if (!chip) return;
    state.gradeId = chip.dataset.grade;
    localStorage.setItem(GRADE_STORAGE, state.gradeId);
    $("#gradeChips").querySelectorAll(".chip").forEach((c) =>
      c.classList.toggle("selected", c.dataset.grade === state.gradeId));
  });

  // Explain
  $("#explainBtn").addEventListener("click", explain);

  // Result actions
  $("#copyBtn").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(state.lastText || "");
      const btn = $("#copyBtn");
      const old = btn.textContent;
      btn.textContent = "✓ Copied";
      setTimeout(() => (btn.textContent = old), 1500);
    } catch { /* clipboard blocked; ignore */ }
  });
  $("#newBtn").addEventListener("click", () => {
    clearImage();
    $("#contextInput").value = "";
    resetResult();
    $("#result").hidden = true;
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  // Settings dialog
  $("#settingsBtn").addEventListener("click", openKeyDialog);
  $("#saveKeyBtn").addEventListener("click", () => {
    const key = $("#keyInput").value.trim();
    if (!key) { setKeyHint("Please paste a key, or press Cancel.", "bad"); return; }
    if (!key.startsWith("sk-ant-")) { setKeyHint("That doesn't look like an Anthropic key (they start with sk-ant-).", "bad"); return; }
    localStorage.setItem(KEY_STORAGE, key);
    $("#keyDialog").close();
  });
  $("#cancelKeyBtn").addEventListener("click", () => $("#keyDialog").close());
  $("#keyInput").addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); $("#saveKeyBtn").click(); }
  });
  $("#clearKeyBtn").addEventListener("click", () => {
    localStorage.removeItem(KEY_STORAGE);
    $("#keyInput").value = "";
    setKeyHint("Saved key removed from this browser.", "ok");
  });

  // Re-open settings from an error link (delegated)
  $("#errorBox").addEventListener("click", (e) => {
    if (e.target.id === "errKeyLink") { e.preventDefault(); openKeyDialog(); }
  });
}

// ---- PWA: install prompt + service worker -------------------
function setupPWA() {
  const installBtn = $("#installBtn");
  let deferredPrompt = null;

  // Android / desktop Chrome & Edge fire this; we show our own button.
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e;
    installBtn.hidden = false;
  });
  window.addEventListener("appinstalled", () => { installBtn.hidden = true; });

  installBtn.addEventListener("click", async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      await deferredPrompt.userChoice;
      deferredPrompt = null;
      installBtn.hidden = true;
    } else {
      // iOS Safari (and others) have no install API — show the manual steps.
      alert("To install:\n\n1. Tap the Share button\n2. Choose “Add to Home Screen”\n\nThe app icon will appear on your phone.");
    }
  });

  // iOS gives no beforeinstallprompt — show the button (with manual steps) when not already installed.
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const installed = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
  if (isIOS && !installed) installBtn.hidden = false;

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
  }
}

// ---- Init ----------------------------------------------------
function init() {
  renderGrades();
  wireEvents();
  setupPWA();
  if (!getKey()) openKeyDialog(); // first-run setup
}

document.addEventListener("DOMContentLoaded", init);
