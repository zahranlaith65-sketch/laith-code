/* Bridge — real-time, two-way dialect interpreter.
   Speech in -> transcribe -> translate (dialect-aware) -> show + speak aloud.
   Free public engine by default; optional Claude API key for dialect-faithful output. */

"use strict";

/* ============================ Languages & dialects ============================ */
/* rec = BCP-47 locale for speech recognition / voice matching
   mt  = code sent to the free translation engine
   rtl = right-to-left script */
const LANGS = [
  { id: "en-US", label: "English (US)",                 rec: "en-US", mt: "en-US", group: "English" },
  { id: "en-GB", label: "English (UK)",                 rec: "en-GB", mt: "en-GB", group: "English" },

  { id: "es-MX", label: "Spanish — Mexico / LatAm",     rec: "es-MX", mt: "es-MX", group: "Europe & Americas" },
  { id: "es-ES", label: "Spanish — Spain",              rec: "es-ES", mt: "es-ES", group: "Europe & Americas" },
  { id: "es-AR", label: "Spanish — Argentina",          rec: "es-AR", mt: "es-AR", group: "Europe & Americas" },
  { id: "pt-BR", label: "Portuguese — Brazil",          rec: "pt-BR", mt: "pt-BR", group: "Europe & Americas" },
  { id: "pt-PT", label: "Portuguese — Portugal",        rec: "pt-PT", mt: "pt-PT", group: "Europe & Americas" },
  { id: "fr-FR", label: "French — France",              rec: "fr-FR", mt: "fr-FR", group: "Europe & Americas" },
  { id: "fr-CA", label: "French — Canada",              rec: "fr-CA", mt: "fr-CA", group: "Europe & Americas" },
  { id: "ht",    label: "Haitian Creole",               rec: "fr-FR", mt: "ht",    group: "Europe & Americas" },
  { id: "de",    label: "German",                       rec: "de-DE", mt: "de",    group: "Europe & Americas" },
  { id: "it",    label: "Italian",                      rec: "it-IT", mt: "it",    group: "Europe & Americas" },
  { id: "el",    label: "Greek",                        rec: "el-GR", mt: "el",    group: "Europe & Americas" },
  { id: "ro",    label: "Romanian",                     rec: "ro-RO", mt: "ro",    group: "Europe & Americas" },
  { id: "pl",    label: "Polish",                       rec: "pl-PL", mt: "pl",    group: "Europe & Americas" },
  { id: "ru",    label: "Russian",                      rec: "ru-RU", mt: "ru",    group: "Europe & Americas" },
  { id: "uk",    label: "Ukrainian",                    rec: "uk-UA", mt: "uk",    group: "Europe & Americas" },
  { id: "tr",    label: "Turkish",                      rec: "tr-TR", mt: "tr",    group: "Europe & Americas" },

  { id: "ar-SA", label: "Arabic — Modern Standard / Gulf", rec: "ar-SA", mt: "ar", rtl: true, group: "Middle East & Central Asia" },
  { id: "ar-EG", label: "Arabic — Egyptian",            rec: "ar-EG", mt: "ar", rtl: true, group: "Middle East & Central Asia" },
  { id: "ar-LB", label: "Arabic — Levantine",           rec: "ar-LB", mt: "ar", rtl: true, group: "Middle East & Central Asia" },
  { id: "ar-MA", label: "Arabic — Moroccan (Darija)",   rec: "ar-MA", mt: "ar", rtl: true, group: "Middle East & Central Asia" },
  { id: "fa-IR", label: "Persian (Farsi)",              rec: "fa-IR", mt: "fa", rtl: true, group: "Middle East & Central Asia" },
  { id: "prs",   label: "Dari",                         rec: "fa-AF", mt: "fa", rtl: true, group: "Middle East & Central Asia" },
  { id: "ps",    label: "Pashto",                       rec: "ps-AF", mt: "ps", rtl: true, group: "Middle East & Central Asia" },
  { id: "ur",    label: "Urdu",                         rec: "ur-PK", mt: "ur", rtl: true, group: "Middle East & Central Asia" },
  { id: "he",    label: "Hebrew",                       rec: "he-IL", mt: "he", rtl: true, group: "Middle East & Central Asia" },

  { id: "hi",    label: "Hindi",                        rec: "hi-IN", mt: "hi", group: "South Asia" },
  { id: "bn",    label: "Bengali",                      rec: "bn-BD", mt: "bn", group: "South Asia" },
  { id: "pa",    label: "Punjabi",                      rec: "pa-IN", mt: "pa", group: "South Asia" },
  { id: "ta",    label: "Tamil",                        rec: "ta-IN", mt: "ta", group: "South Asia" },
  { id: "ne",    label: "Nepali",                       rec: "ne-NP", mt: "ne", group: "South Asia" },

  { id: "zh-CN", label: "Chinese — Mandarin (Simplified)",  rec: "zh-CN", mt: "zh-CN", group: "East & SE Asia" },
  { id: "zh-TW", label: "Chinese — Mandarin (Traditional)", rec: "zh-TW", mt: "zh-TW", group: "East & SE Asia" },
  { id: "zh-HK", label: "Chinese — Cantonese",          rec: "zh-HK", mt: "zh-TW", group: "East & SE Asia" },
  { id: "ja",    label: "Japanese",                     rec: "ja-JP", mt: "ja", group: "East & SE Asia" },
  { id: "ko",    label: "Korean",                       rec: "ko-KR", mt: "ko", group: "East & SE Asia" },
  { id: "vi",    label: "Vietnamese",                   rec: "vi-VN", mt: "vi", group: "East & SE Asia" },
  { id: "th",    label: "Thai",                         rec: "th-TH", mt: "th", group: "East & SE Asia" },
  { id: "fil",   label: "Tagalog / Filipino",           rec: "fil-PH", mt: "tl", group: "East & SE Asia" },
  { id: "id",    label: "Indonesian",                   rec: "id-ID", mt: "id", group: "East & SE Asia" },

  { id: "so",    label: "Somali",                       rec: "so-SO", mt: "so", group: "Africa" },
  { id: "sw",    label: "Swahili",                      rec: "sw-KE", mt: "sw", group: "Africa" },
  { id: "am",    label: "Amharic",                      rec: "am-ET", mt: "am", group: "Africa" },
];
const byId = Object.fromEntries(LANGS.map((l) => [l.id, l]));

const DOMAIN_HINTS = {
  general:   "an everyday conversation",
  medical:   "a medical / clinical appointment — be precise with symptoms, body parts, medications, doses, and instructions",
  legal:     "a legal or immigration interview — be precise and neutral; do not soften, add, or omit anything; keep legal terms exact",
  emergency: "an emergency / first-response situation — be fast, clear, and literal; preserve urgency, locations, and numbers",
  financial: "a banking / financial conversation — keep amounts, account terms, and figures exact",
};

/* ============================ State ============================ */
const LS = {
  get: (k, d) => { try { const v = localStorage.getItem("bridge." + k); return v === null ? d : v; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem("bridge." + k, v); } catch {} },
  del: (k) => { try { localStorage.removeItem("bridge." + k); } catch {} },
};

/* ============================ Subscription (Bridge Pro) ============================ */
/* $20/month plan. New users get a free trial; after that, a small free daily
   allowance on the free engine, and Pro unlocks unlimited use + the dialect engine.

   To take real payments, paste a Stripe Payment Link below. Configure that link
   (in the Stripe dashboard) to redirect on success to:  <your-url>/?subscribed=1
   IMPORTANT: client-side gating like this is convenient but bypassable. For real
   revenue protection, verify the subscription on a server (Stripe webhook) and
   gate the dialect engine behind your own API rather than the user's key. */
const PRICE = "$20";
const FREE_DAILY_LIMIT = 5;   // free interpretations per day once the trial ends
const TRIAL_DAYS = 7;
const CHECKOUT_URL = "";      // <-- your Stripe Payment Link, e.g. "https://buy.stripe.com/xxxx"

const ent = {
  plan: LS.get("plan", ""),                       // "pro" or ""
  trialStart: parseInt(LS.get("trialStart", "0"), 10) || 0,
  initTrial() { if (!this.trialStart) { this.trialStart = Date.now(); LS.set("trialStart", String(this.trialStart)); } },
  isPro() { return this.plan === "pro"; },
  msLeft() { return Math.max(0, this.trialStart + TRIAL_DAYS * 864e5 - Date.now()); },
  trialDaysLeft() { return Math.ceil(this.msLeft() / 864e5); },
  inTrial() { return !this.isPro() && this.msLeft() > 0; },
  hasPremium() { return this.isPro() || this.inTrial(); },   // unlimited + dialect engine
  today() { return new Date().toISOString().slice(0, 10); },
  usedToday() { try { const u = JSON.parse(LS.get("usage", "{}")); return u.date === this.today() ? (u.count || 0) : 0; } catch { return 0; } },
  freeLeft() { return Math.max(0, FREE_DAILY_LIMIT - this.usedToday()); },
  canInterpret() { return this.hasPremium() || this.freeLeft() > 0; },
  countOne() { if (this.hasPremium()) return; LS.set("usage", JSON.stringify({ date: this.today(), count: this.usedToday() + 1 })); },
  activatePro() { this.plan = "pro"; LS.set("plan", "pro"); },
};

const state = {
  listening: null,           // 'a' | 'b' | null
  apiKey: LS.get("apiKey", ""),
  autoSpeak: LS.get("autoSpeak", "1") === "1",
  rate: parseFloat(LS.get("rate", "0.95")),
  voices: [],
  records: [],               // { id, side, original, translation, from, to, conf, hasNum, ts }
  seq: 0,
};

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const hasTTS = "speechSynthesis" in window;

/* ============================ DOM ============================ */
const $ = (id) => document.getElementById(id);
const el = {
  langA: $("langA"), langB: $("langB"), domain: $("domainSelect"),
  micA: $("micA"), micB: $("micB"),
  interimA: $("interimA"), interimB: $("interimB"),
  thread: $("thread"), empty: $("emptyState"),
  enginePill: $("enginePill"), planPill: $("planPill"),
  paywallDialog: $("paywallDialog"), paywallReason: $("paywallReason"),
  subscribeBtn: $("subscribeBtn"), restoreBtn: $("restoreBtn"), closePaywall: $("closePaywallBtn"),
  proNote: $("proNote"),
  swap: $("swapBtn"), export: $("exportBtn"), clear: $("clearBtn"),
  toast: $("toast"),
  settingsDialog: $("settingsDialog"), aboutDialog: $("aboutDialog"),
  settingsBtn: $("settingsBtn"), aboutBtn: $("aboutBtn"),
  apiKeyInput: $("apiKeyInput"), saveSettings: $("saveSettingsBtn"), clearKey: $("clearKeyBtn"),
  autoSpeak: $("autoSpeak"), rate: $("rateRange"),
  closeAbout: $("closeAboutBtn"), compatNote: $("compatNote"),
  installBtn: $("installBtn"), disclaimer: $("disclaimer"),
};

/* ============================ Init ============================ */
function buildOptions(select, selectedId) {
  const groups = {};
  LANGS.forEach((l) => { (groups[l.group] ||= []).push(l); });
  select.innerHTML = "";
  Object.entries(groups).forEach(([name, items]) => {
    const og = document.createElement("optgroup");
    og.label = name;
    items.forEach((l) => {
      const o = document.createElement("option");
      o.value = l.id; o.textContent = l.label;
      if (l.id === selectedId) o.selected = true;
      og.appendChild(o);
    });
    select.appendChild(og);
  });
}

function init() {
  // Activate Pro if we returned from a successful checkout redirect.
  const qs = new URLSearchParams(location.search);
  if (qs.get("subscribed") === "1" || qs.get("checkout") === "success") {
    ent.activatePro();
    history.replaceState({}, "", location.pathname);
  }
  ent.initTrial();

  buildOptions(el.langA, LS.get("langA", "en-US"));
  buildOptions(el.langB, LS.get("langB", "es-MX"));
  el.domain.value = LS.get("domain", "general");
  el.autoSpeak.checked = state.autoSpeak;
  el.rate.value = state.rate;
  el.apiKeyInput.value = state.apiKey;

  refreshEnginePill();
  refreshPlanPill();
  if (ent.isPro()) toast("Bridge Pro active — thank you!");
  loadVoices();
  restoreThread();
  wireEvents();
  showCompatNote();

  if (!SR) {
    setMicMode(el.micA, false);
    setMicMode(el.micB, false);
  }
}

function refreshEnginePill() {
  const dialectActive = state.apiKey && ent.hasPremium();
  if (dialectActive) {
    el.enginePill.textContent = "Dialect engine";
    el.enginePill.classList.add("pro");
    el.enginePill.title = "Dialect-faithful translation via your Claude key (Bridge Pro)";
  } else {
    el.enginePill.textContent = "Free engine";
    el.enginePill.classList.remove("pro");
    el.enginePill.title = "Free public translation service. Bridge Pro unlocks the dialect engine.";
  }
}

function refreshPlanPill() {
  const p = el.planPill;
  p.classList.remove("upsell", "is-pro");
  if (ent.isPro()) {
    p.textContent = "✨ Pro";
    p.classList.add("is-pro");
    p.title = "Bridge Pro — unlimited";
  } else if (ent.inTrial()) {
    const d = ent.trialDaysLeft();
    p.textContent = `✨ Trial · ${d}d`;
    p.classList.add("is-pro");
    p.title = `Free trial — ${d} day${d === 1 ? "" : "s"} left. Tap to subscribe.`;
  } else {
    const left = ent.freeLeft();
    p.textContent = left > 0 ? `Free · ${left} left` : "Upgrade";
    p.classList.add("upsell");
    p.title = left > 0
      ? `${left} free interpretation${left === 1 ? "" : "s"} left today. Tap to go Pro.`
      : "Daily free limit reached. Tap to go Pro.";
  }
}

/* ---- paywall ---- */
function openPaywall(reasonHtml) {
  if (reasonHtml) { el.paywallReason.innerHTML = reasonHtml; el.paywallReason.hidden = false; }
  else el.paywallReason.hidden = true;
  el.subscribeBtn.textContent = `Subscribe — ${PRICE}/month`;
  el.paywallDialog.showModal();
}
function openSettings() {
  if (ent.hasPremium()) {
    el.proNote.innerHTML = ent.isPro()
      ? "✨ <strong>Bridge Pro</strong> is active — the dialect engine is unlocked."
      : `✨ <strong>Free trial</strong> — dialect engine unlocked for ${ent.trialDaysLeft()} more day(s).`;
    el.proNote.hidden = false;
  } else {
    el.proNote.innerHTML = `🔒 The dialect engine is a <a id="proNoteUpgrade">Bridge Pro</a> feature (${PRICE}/month).`;
    el.proNote.hidden = false;
    const link = el.proNote.querySelector("#proNoteUpgrade");
    if (link) link.addEventListener("click", () => { el.settingsDialog.close(); openPaywall(); });
  }
  el.settingsDialog.showModal();
}

function startCheckout() {
  if (CHECKOUT_URL) {
    // Stripe Payment Link; configure it to redirect back to ?subscribed=1 on success.
    window.open(CHECKOUT_URL, "_blank", "noopener");
    toast("Complete checkout in the new tab, then return here.");
  } else {
    // No payment link configured yet — explain how to enable real billing.
    toast("Add your Stripe Payment Link (CHECKOUT_URL in app.js) to take payments.", true);
  }
}

function setMicMode(btn, voice) {
  btn.querySelector(".mic-glyph").textContent = voice ? "🎙️" : "⌨️";
  btn.querySelector(".mic-label").textContent = voice ? "Tap & speak" : "Type & translate";
}

function showCompatNote() {
  const parts = [];
  if (!SR) parts.push("Voice input isn’t supported in this browser — you can still type each line. For speech, use Chrome or Edge.");
  else parts.push("Voice input uses your browser’s speech recognition (best in Chrome / Edge, needs internet).");
  if (!hasTTS) parts.push("This browser can’t read translations aloud.");
  el.compatNote.textContent = parts.join(" ");
}

/* ============================ Voices ============================ */
function loadVoices() {
  if (!hasTTS) return;
  state.voices = speechSynthesis.getVoices();
  if (!state.voices.length) {
    speechSynthesis.onvoiceschanged = () => { state.voices = speechSynthesis.getVoices(); };
  }
}

function pickVoice(rec) {
  const v = state.voices;
  if (!v.length) return null;
  const base = rec.split("-")[0].toLowerCase();
  return (
    v.find((x) => x.lang.toLowerCase() === rec.toLowerCase()) ||
    v.find((x) => x.lang.toLowerCase().replace("_", "-") === rec.toLowerCase()) ||
    v.find((x) => x.lang.toLowerCase().startsWith(base + "-")) ||
    v.find((x) => x.lang.toLowerCase() === base) ||
    v.find((x) => x.lang.toLowerCase().startsWith(base)) ||
    null
  );
}

function speak(text, rec, rate) {
  if (!hasTTS || !text) return;
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const voice = pickVoice(rec);
    if (voice) u.voice = voice;
    u.lang = voice ? voice.lang : rec;
    u.rate = rate || state.rate;
    speechSynthesis.speak(u);
  } catch {}
}

/* ============================ Recognition ============================ */
let recognition = null;

function startListening(side) {
  if (state.listening === side) { stopListening(); return; }
  if (state.listening) stopListening();

  const lang = side === "a" ? byId[el.langA.value] : byId[el.langB.value];

  if (!SR) {                                   // typed fallback
    const text = window.prompt(`Type what to translate (${lang.label}):`);
    if (text && text.trim()) handleUtterance(side, text.trim(), null);
    return;
  }

  recognition = new SR();
  recognition.lang = lang.rec;
  recognition.interimResults = true;
  recognition.maxAlternatives = 1;
  recognition.continuous = false;

  const interim = side === "a" ? el.interimA : el.interimB;
  interim.hidden = false;
  interim.textContent = "Listening…";
  interim.classList.toggle("rtl", !!lang.rtl);

  let finalText = "";
  let finalConf = null;

  recognition.onresult = (e) => {
    let interimText = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) { finalText += r[0].transcript; finalConf = r[0].confidence; }
      else interimText += r[0].transcript;
    }
    interim.textContent = (finalText + interimText) || "Listening…";
  };
  recognition.onerror = (e) => {
    interim.hidden = true;
    setListening(null);
    if (e.error === "not-allowed" || e.error === "service-not-allowed")
      toast("Microphone blocked — allow mic access in your browser.", true);
    else if (e.error === "no-speech")
      toast("Didn’t catch that — try again.", true);
    else if (e.error !== "aborted")
      toast("Speech error: " + e.error, true);
  };
  recognition.onend = () => {
    interim.hidden = true;
    setListening(null);
    const t = finalText.trim();
    if (t) handleUtterance(side, t, finalConf);
  };

  try {
    recognition.start();
    setListening(side);
  } catch {
    interim.hidden = true;
    toast("Couldn’t start the microphone.", true);
  }
}

function stopListening() {
  if (recognition) { try { recognition.stop(); } catch {} }
}

function setListening(side) {
  state.listening = side;
  el.micA.classList.toggle("listening", side === "a");
  el.micB.classList.toggle("listening", side === "b");
  if (side) speechSynthesis && speechSynthesis.cancel();
}

/* ============================ Translation pipeline ============================ */
async function handleUtterance(side, text, conf) {
  const from = side === "a" ? byId[el.langA.value] : byId[el.langB.value];
  const to   = side === "a" ? byId[el.langB.value] : byId[el.langA.value];

  if (from.id === to.id) { toast("Both people are set to the same language.", true); return; }

  if (!ent.canInterpret()) {
    openPaywall(`You’ve used your ${FREE_DAILY_LIMIT} free interpretations for today. Go Pro for unlimited.`);
    return;
  }

  const rec = {
    id: ++state.seq, side, original: text, translation: "",
    from: from.id, to: to.id, conf,
    hasNum: /\d/.test(text), ts: Date.now(),
  };
  state.records.push(rec);
  const node = renderBubble(rec, true);

  try {
    const translation = await translate(text, from, to, el.domain.value);
    rec.translation = translation;
    updateBubble(node, rec);
    persistThread();
    ent.countOne();
    refreshPlanPill();
    if (state.autoSpeak) speak(translation, to.rec, state.rate);
    if (!ent.hasPremium() && ent.freeLeft() <= 2)
      toast(ent.freeLeft() > 0 ? `${ent.freeLeft()} free interpretations left today` : "That was your last free one today");
  } catch (err) {
    rec.translation = "";
    rec.error = (err && err.message) || "Translation failed.";
    updateBubble(node, rec);
    toast(rec.error, true);
  }
}

async function translate(text, from, to, domain) {
  if (state.apiKey && ent.hasPremium()) return translateClaude(text, from, to, domain);
  return translateFree(text, from, to);
}

/* Free engine: MyMemory (CORS-enabled, no key). */
async function translateFree(text, from, to) {
  const email = "anon@bridge.app"; // raises the free daily limit per MyMemory docs
  const url = "https://api.mymemory.translated.net/get?q=" +
    encodeURIComponent(text) + "&langpair=" +
    encodeURIComponent(from.mt) + "|" + encodeURIComponent(to.mt) + "&de=" + email;
  const res = await fetch(url);
  if (!res.ok) throw new Error("Translation service unavailable (" + res.status + ").");
  const data = await res.json();
  const out = data && data.responseData && data.responseData.translatedText;
  if (!out) throw new Error("No translation returned.");
  if (/MYMEMORY WARNING|QUOTA/i.test(out))
    throw new Error("Free translation limit reached for today. Add a Claude key in Settings.");
  // MyMemory sometimes returns the query unchanged on failure
  return decodeEntities(out);
}

/* Dialect-aware engine: Claude (user's own key, sent directly to Anthropic). */
async function translateClaude(text, from, to, domain) {
  const sys =
    `You are a professional interpreter working in ${DOMAIN_HINTS[domain]}. ` +
    `Translate the user's message from ${from.label} into ${to.label}. ` +
    `Render it the way a native ${to.label} speaker would naturally say it, matching that dialect — ` +
    `not a stiff textbook version. Preserve meaning, tone, numbers, names, and medical/legal terms exactly. ` +
    `Do not add, omit, explain, or answer anything. Output ONLY the translation, nothing else.`;
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": state.apiKey,
      "anthropic-version": "2023-06-01",
      "anthropic-dangerous-direct-browser-access": "true",
    },
    body: JSON.stringify({
      model: "claude-haiku-4-5-20251001",
      max_tokens: 800,
      system: sys,
      messages: [{ role: "user", content: text }],
    }),
  });
  if (!res.ok) {
    let msg = "Claude API error (" + res.status + ").";
    if (res.status === 401) msg = "Claude key rejected — check it in Settings.";
    try { const e = await res.json(); if (e.error && e.error.message) msg = e.error.message; } catch {}
    throw new Error(msg);
  }
  const data = await res.json();
  const out = (data.content || []).map((c) => c.text || "").join("").trim();
  if (!out) throw new Error("Empty translation from Claude.");
  return out;
}

function decodeEntities(s) {
  const t = document.createElement("textarea");
  t.innerHTML = s;
  return t.value;
}

/* ============================ Rendering ============================ */
function renderBubble(rec, pending) {
  el.empty.hidden = true;
  const from = byId[rec.from], to = byId[rec.to];
  const node = document.createElement("div");
  node.className = "bubble from-" + rec.side + (pending ? " pending" : "");
  node.dataset.id = rec.id;

  node.innerHTML = `
    <div class="bubble-meta">
      <span class="who-dot who-${rec.side}"></span>
      <span>${escapeHtml(from.label)} → ${escapeHtml(to.label)}</span>
    </div>
    <div class="bubble-original ${from.rtl ? "rtl" : ""}">${escapeHtml(rec.original)}</div>
    <div class="bubble-translation ${to.rtl ? "rtl" : ""}"></div>
    <div class="badges"></div>
    <div class="bubble-tools"></div>`;

  const tx = node.querySelector(".bubble-translation");
  tx.innerHTML = `<span class="dot-typing"><i></i><i></i><i></i></span>`;

  el.thread.appendChild(node);
  node.scrollIntoView({ behavior: "smooth", block: "end" });
  return node;
}

function updateBubble(node, rec) {
  node.classList.remove("pending");
  const to = byId[rec.to];
  const tx = node.querySelector(".bubble-translation");
  const badges = node.querySelector(".badges");
  const tools = node.querySelector(".bubble-tools");
  badges.innerHTML = "";
  tools.innerHTML = "";

  if (rec.error) {
    tx.textContent = "⚠️ " + rec.error;
    tx.style.color = "var(--danger)";
    const retry = toolButton("↻ Retry", () => retryRecord(rec, node));
    tools.appendChild(retry);
    return;
  }

  tx.textContent = rec.translation;

  // confidence badge
  if (rec.conf != null && rec.conf > 0 && rec.conf < 0.65) {
    badges.appendChild(badge("⚠ Low confidence — confirm", "warn"));
  } else if (rec.conf != null && rec.conf >= 0.65) {
    badges.appendChild(badge("✓ Heard clearly", "ok"));
  }
  if (rec.hasNum) badges.appendChild(badge("# Has numbers — verify", "num"));

  tools.appendChild(toolButton("🔊 Replay", () => speak(rec.translation, to.rec, state.rate)));
  tools.appendChild(toolButton("🐢 Slower", () => speak(rec.translation, to.rec, 0.7)));
}

async function retryRecord(rec, node) {
  rec.error = null;
  const tx = node.querySelector(".bubble-translation");
  tx.style.color = "";
  tx.innerHTML = `<span class="dot-typing"><i></i><i></i><i></i></span>`;
  node.classList.add("pending");
  try {
    rec.translation = await translate(rec.original, byId[rec.from], byId[rec.to], el.domain.value);
    updateBubble(node, rec);
    persistThread();
    if (state.autoSpeak) speak(rec.translation, byId[rec.to].rec, state.rate);
  } catch (err) {
    rec.error = (err && err.message) || "Translation failed.";
    updateBubble(node, rec);
  }
}

function badge(text, kind) {
  const b = document.createElement("span");
  b.className = "badge badge-" + kind;
  b.textContent = text;
  return b;
}
function toolButton(text, fn) {
  const b = document.createElement("button");
  b.className = "tool-btn"; b.type = "button"; b.textContent = text;
  b.addEventListener("click", fn);
  return b;
}
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

/* ============================ Persistence ============================ */
function persistThread() {
  const slim = state.records.filter((r) => r.translation && !r.error)
    .map((r) => ({ id: r.id, side: r.side, original: r.original, translation: r.translation,
                   from: r.from, to: r.to, conf: r.conf, hasNum: r.hasNum, ts: r.ts }));
  LS.set("thread", JSON.stringify(slim.slice(-100)));
}
function restoreThread() {
  try {
    const saved = JSON.parse(LS.get("thread", "[]"));
    if (!Array.isArray(saved) || !saved.length) return;
    saved.forEach((r) => {
      if (!byId[r.from] || !byId[r.to]) return;
      state.records.push(r);
      state.seq = Math.max(state.seq, r.id || 0);
      const node = renderBubble(r, false);
      updateBubble(node, r);
    });
  } catch {}
}

/* ============================ Events ============================ */
function wireEvents() {
  el.micA.addEventListener("click", () => startListening("a"));
  el.micB.addEventListener("click", () => startListening("b"));

  el.langA.addEventListener("change", () => LS.set("langA", el.langA.value));
  el.langB.addEventListener("change", () => LS.set("langB", el.langB.value));
  el.domain.addEventListener("change", () => LS.set("domain", el.domain.value));

  el.swap.addEventListener("click", () => {
    const a = el.langA.value;
    el.langA.value = el.langB.value;
    el.langB.value = a;
    LS.set("langA", el.langA.value); LS.set("langB", el.langB.value);
    toast("Languages swapped");
  });

  el.export.addEventListener("click", exportTranscript);
  el.clear.addEventListener("click", clearThread);

  // plan / paywall
  el.planPill.addEventListener("click", () => {
    if (ent.isPro()) { toast("Bridge Pro is active 🎉"); return; }
    openPaywall(ent.inTrial()
      ? `You’re on a free trial — ${ent.trialDaysLeft()} day${ent.trialDaysLeft() === 1 ? "" : "s"} left.`
      : null);
  });
  el.subscribeBtn.addEventListener("click", startCheckout);
  el.closePaywall.addEventListener("click", () => el.paywallDialog.close());
  el.restoreBtn.addEventListener("click", () => {
    // Returning subscriber. With a real backend you'd verify here; this also
    // catches users who completed checkout in another tab.
    ent.activatePro();
    refreshPlanPill(); refreshEnginePill();
    el.paywallDialog.close();
    toast("Bridge Pro activated — thank you!");
  });

  // settings
  el.settingsBtn.addEventListener("click", openSettings);
  el.aboutBtn.addEventListener("click", () => el.aboutDialog.showModal());
  el.closeAbout.addEventListener("click", () => el.aboutDialog.close());
  el.saveSettings.addEventListener("click", () => {
    state.apiKey = el.apiKeyInput.value.trim();
    state.apiKey ? LS.set("apiKey", state.apiKey) : LS.del("apiKey");
    state.autoSpeak = el.autoSpeak.checked; LS.set("autoSpeak", state.autoSpeak ? "1" : "0");
    state.rate = parseFloat(el.rate.value); LS.set("rate", String(state.rate));
    refreshEnginePill();
    el.settingsDialog.close();
    toast("Settings saved");
    if (state.apiKey && !ent.hasPremium())
      toast("The dialect engine is part of Bridge Pro — upgrade to use your key.", true);
  });
  el.clearKey.addEventListener("click", () => {
    el.apiKeyInput.value = ""; state.apiKey = ""; LS.del("apiKey");
    refreshEnginePill(); toast("API key removed");
  });

  // close dialogs on backdrop click
  [el.settingsDialog, el.aboutDialog, el.paywallDialog].forEach((d) => {
    d.addEventListener("click", (e) => { if (e.target === d) d.close(); });
  });

  document.addEventListener("keydown", (e) => {
    if (e.code === "Space" && e.target === document.body && SR) {
      e.preventDefault(); startListening("a");
    }
  });
}

function clearThread() {
  if (!state.records.length) return;
  if (!confirm("Clear the whole conversation? This can’t be undone.")) return;
  state.records = [];
  el.thread.innerHTML = "";
  el.empty.hidden = false;
  LS.del("thread");
  toast("Conversation cleared");
}

function exportTranscript() {
  if (!state.records.length) { toast("Nothing to save yet.", true); return; }
  const lines = ["Bridge interpreter transcript", new Date().toLocaleString(),
    "Setting: " + el.domain.value, "Engine: " + (state.apiKey ? "Claude (dialect)" : "Free"), ""];
  state.records.filter((r) => r.translation).forEach((r) => {
    const from = byId[r.from].label, to = byId[r.to].label;
    lines.push(`[${new Date(r.ts).toLocaleTimeString()}] ${from}: ${r.original}`);
    lines.push(`            ${to}: ${r.translation}`);
    lines.push("");
  });
  lines.push("— Machine-assisted translation. Verify before relying on it for medical, legal, or financial decisions.");
  const blob = new Blob([lines.join("\n")], { type: "text/plain" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "bridge-transcript-" + new Date().toISOString().slice(0, 10) + ".txt";
  a.click();
  URL.revokeObjectURL(a.href);
}

/* ============================ Toast ============================ */
let toastTimer = null;
function toast(msg, isErr) {
  el.toast.textContent = msg;
  el.toast.classList.toggle("err", !!isErr);
  el.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.toast.hidden = true; }, isErr ? 4200 : 2200);
}

/* ============================ PWA ============================ */
let deferredPrompt = null;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault(); deferredPrompt = e; el.installBtn.hidden = false;
});
el.installBtn.addEventListener("click", async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  await deferredPrompt.userChoice;
  deferredPrompt = null; el.installBtn.hidden = true;
});
window.addEventListener("appinstalled", () => { el.installBtn.hidden = true; });

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  });
}

/* ============================ Go ============================ */
init();
