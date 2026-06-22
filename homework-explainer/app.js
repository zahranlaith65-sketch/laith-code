/* ============================================================
   Homework Helper — photograph a question, get a parent-friendly
   explanation. The AI (SmolVLM) runs ENTIRELY on the device via
   a Web Worker (transformers.js + WebGPU). No server, no API key.
   ============================================================ */

const GRADE_STORAGE = "homeworkhelper.grade";

const GRADES = [
  { id: "k",    label: "Kindergarten", prompt: "Kindergarten (around age 5)" },
  { id: "1-2",  label: "Grades 1–2",   prompt: "Grades 1–2 (around ages 6–7)" },
  { id: "3-5",  label: "Grades 3–5",   prompt: "Grades 3–5 (around ages 8–10)" },
  { id: "6-8",  label: "Grades 6–8",   prompt: "Grades 6–8 (around ages 11–13)" },
  { id: "9-12", label: "Grades 9–12",  prompt: "Grades 9–12 (high school)" },
];

// ---- State ---------------------------------------------------
const state = { imageUrl: null, gradeId: "3-5", busy: false, full: "" };
let worker = null;
const progressFiles = {}; // file -> { loaded, total }

// ---- Helpers -------------------------------------------------
const $ = (sel) => document.querySelector(sel);
const hasWebGPU = () => "gpu" in navigator;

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

// Downscale + re-encode to JPEG: smaller, faster, and a normalized format.
function shrinkImage(dataUrl) {
  const img = new Image();
  img.onload = () => {
    let { width, height } = img;
    const scale = Math.min(1, 1024 / Math.max(width, height)); // small model — modest size is plenty
    width = Math.round(width * scale);
    height = Math.round(height * scale);

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    state.imageUrl = canvas.toDataURL("image/jpeg", 0.9);
    showPreview(state.imageUrl);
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
  state.imageUrl = null;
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

function setProgress(pct, label) {
  $("#progressWrap").hidden = false;
  $("#progressText").hidden = false;
  $("#progressBar").style.width = Math.max(2, Math.min(100, pct)) + "%";
  $("#progressText").textContent = label;
}

function hideProgress() {
  $("#progressWrap").hidden = true;
  $("#progressText").hidden = true;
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

// ---- The on-device run --------------------------------------
function getWorker() {
  if (worker) return worker;
  worker = new Worker("vlm-worker.js", { type: "module" });
  worker.addEventListener("message", onWorkerMessage);
  worker.addEventListener("error", (e) => {
    onWorkerMessage({ data: { type: "error", message: e.message || "The on-device AI failed to start." } });
  });
  return worker;
}

function onWorkerMessage(e) {
  const msg = e.data;
  switch (msg.type) {
    case "downloading":
      $("#loadingText").textContent = "Setting up the AI on your device (one-time download)…";
      $("#modelStatus").textContent = "Model status: downloading…";
      break;

    case "progress": {
      progressFiles[msg.file] = { loaded: msg.loaded || 0, total: msg.total || 0 };
      let loaded = 0, total = 0;
      for (const f of Object.values(progressFiles)) { loaded += f.loaded; total += f.total; }
      const pct = total ? (loaded / total) * 100 : 0;
      const mb = (n) => (n / 1024 / 1024).toFixed(0);
      setProgress(pct, total ? `Downloading model: ${pct.toFixed(0)}%  (${mb(loaded)} / ${mb(total)} MB)` : "Downloading model…");
      break;
    }

    case "generating":
      hideProgress();
      $("#loadingText").textContent = "Working it out…";
      $("#modelStatus").textContent = "Model status: loaded ✓";
      break;

    case "token":
      if (!$("#loading").hidden) $("#loading").hidden = true;
      state.full += msg.text;
      $("#explanation").innerHTML = renderMarkdown(state.full);
      $("#result").scrollIntoView({ behavior: "smooth", block: "nearest" });
      break;

    case "done":
      finishRun(true);
      break;

    case "error":
      finishRun(false, msg.message);
      break;
  }
}

function finishRun(ok, errMessage) {
  state.busy = false;
  $("#explainBtn").disabled = !state.imageUrl;
  $("#loading").hidden = true;
  hideProgress();

  if (!ok) {
    showError(friendlyError(errMessage));
    return;
  }
  if (!state.full.trim()) {
    showError("The AI didn't produce an answer. Try a clearer, well-lit photo of just the question.");
    return;
  }
  $("#resultActions").hidden = false;
}

function friendlyError(message = "") {
  const m = message.toLowerCase();
  if (m.includes("webgpu") || m.includes("gpu") || m.includes("adapter")) {
    return "This phone or browser can't run the on-device AI (it needs WebGPU). Try Chrome on a newer Android phone, or Safari on a recent iPhone.";
  }
  if (m.includes("out of memory") || m.includes("oom") || m.includes("allocation")) {
    return "The phone ran out of memory loading the AI. This model is heavy for some devices — close other apps and tabs and try again.";
  }
  if (m.includes("fetch") || m.includes("network") || m.includes("failed to load")) {
    return "Couldn't download the AI model. Check your internet connection for the first run (it's cached after that), then try again.";
  }
  return "The on-device AI hit a problem: " + (message || "unknown error") + ". Please try again.";
}

function explain() {
  if (state.busy) return;
  if (!state.imageUrl) return showError("Add a photo of the question first.");

  if (!hasWebGPU()) {
    showError(
      "This phone/browser can't run the on-device AI — it needs <strong>WebGPU</strong>, " +
      "which isn't available here. It works on Chrome on most newer Android phones and on Safari on recent iPhones (iOS 18+)."
    );
    $("#modelStatus").textContent = "Model status: WebGPU not supported on this device.";
    return;
  }

  state.busy = true;
  state.full = "";
  $("#explainBtn").disabled = true;
  resetResult();
  $("#result").hidden = false;
  $("#errorBox").hidden = true;
  $("#loading").hidden = false;
  hideProgress();
  $("#loadingText").textContent = "Starting the on-device AI…";
  $("#result").scrollIntoView({ behavior: "smooth", block: "start" });

  const grade = GRADES.find((g) => g.id === state.gradeId);
  const context = $("#contextInput").value.trim();
  const prompt =
    `This image shows a child's homework question (level: ${grade.prompt}). ` +
    `In simple, plain words for a parent who wants to help: ` +
    `first say what the question is asking, then explain the key idea simply, then give the answer. ` +
    (context ? `Extra note from the parent: ${context}. ` : "") +
    `Keep it short and clear.`;

  getWorker().postMessage({ type: "run", imageUrl: state.imageUrl, prompt });
}

// ---- PWA: install prompt + service worker -------------------
function setupPWA() {
  const installBtn = $("#installBtn");
  let deferredPrompt = null;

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
      alert("To install:\n\n1. Tap the Share button\n2. Choose “Add to Home Screen”\n\nThe app icon will appear on your phone.");
    }
  });

  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const installed = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
  if (isIOS && !installed) installBtn.hidden = false;

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
  }
}

// ---- Events --------------------------------------------------
function wireEvents() {
  $("#cameraBtn").addEventListener("click", () => $("#cameraInput").click());
  $("#chooseBtn").addEventListener("click", () => $("#fileInput").click());
  $("#cameraInput").addEventListener("change", (e) => handleFile(e.target.files[0]));
  $("#fileInput").addEventListener("change", (e) => handleFile(e.target.files[0]));
  $("#removeImg").addEventListener("click", clearImage);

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

  $("#gradeChips").addEventListener("click", (e) => {
    const chip = e.target.closest(".chip");
    if (!chip) return;
    state.gradeId = chip.dataset.grade;
    localStorage.setItem(GRADE_STORAGE, state.gradeId);
    $("#gradeChips").querySelectorAll(".chip").forEach((c) =>
      c.classList.toggle("selected", c.dataset.grade === state.gradeId));
  });

  $("#explainBtn").addEventListener("click", explain);

  $("#copyBtn").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(state.full || "");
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

  // About dialog
  $("#aboutBtn").addEventListener("click", () => {
    if (!hasWebGPU()) $("#modelStatus").textContent = "Model status: WebGPU not supported on this device.";
    $("#aboutDialog").showModal();
  });
  $("#closeAboutBtn").addEventListener("click", () => $("#aboutDialog").close());
}

// ---- Init ----------------------------------------------------
function init() {
  renderGrades();
  wireEvents();
  setupPWA();
  if (!hasWebGPU()) {
    $("#modelStatus").textContent = "Model status: WebGPU not supported on this device.";
  }
}

document.addEventListener("DOMContentLoaded", init);
