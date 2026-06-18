/* ============================================================
   Fade & Co. — barbershop booking app
   Pure vanilla JS. Bookings persist in localStorage.
   ============================================================ */

// ---- Data ----------------------------------------------------
const SERVICES = [
  { id: "fade",    emoji: "💈", name: "Signature Fade",  desc: "Skin, low, mid, or high fade tailored to you.", price: 35, dur: 45 },
  { id: "cut",     emoji: "✂️", name: "Classic Cut",     desc: "Scissor cut, wash, and style.",                price: 28, dur: 40 },
  { id: "beard",   emoji: "🧔", name: "Beard Trim",      desc: "Shape-up, line work, and hot-towel finish.",   price: 18, dur: 25 },
  { id: "shave",   emoji: "🪒", name: "Hot Towel Shave", desc: "Straight-razor shave, the classic way.",       price: 30, dur: 40 },
  { id: "combo",   emoji: "⭐", name: "Cut + Beard",     desc: "The full reset — haircut and beard combo.",    price: 48, dur: 60 },
  { id: "kids",    emoji: "🧒", name: "Kids Cut",        desc: "Patient cuts for ages 10 and under.",          price: 20, dur: 30 },
];

const BARBERS = [
  { id: "any",   name: "Next available", role: "Any chair",      bio: "We'll match you with the first open barber." },
  { id: "marco", name: "Marco",          role: "Master Barber",  bio: "15 years. Fades and classic scissor work." },
  { id: "sami",  name: "Sami",           role: "Senior Barber",  bio: "Beard sculpting and straight-razor shaves." },
  { id: "deon",  name: "Deon",           role: "Barber",         bio: "Modern styles, textured crops, and tapers." },
];

const OPEN_HOUR = 9;   // 9am
const CLOSE_HOUR = 19; // 7pm (last slot starts before close)
const SLOT_MINUTES = 30;
const STORAGE_KEY = "fadeco.bookings.v1";

// ---- State ---------------------------------------------------
const state = { serviceId: null, barberId: "any", date: null, time: null };

// ---- Storage -------------------------------------------------
function loadBookings() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || []; }
  catch { return []; }
}
function saveBookings(list) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
}

// ---- Helpers -------------------------------------------------
const $ = (sel, root = document) => root.querySelector(sel);
const money = (n) => "$" + n;
const serviceById = (id) => SERVICES.find((s) => s.id === id);
const barberById = (id) => BARBERS.find((b) => b.id === id);

function todayISO() {
  const d = new Date();
  return d.toISOString().slice(0, 10);
}
function fmtTime(hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  const period = h >= 12 ? "PM" : "AM";
  const h12 = ((h + 11) % 12) + 1;
  return `${h12}:${String(m).padStart(2, "0")} ${period}`;
}
function fmtDateParts(iso) {
  const d = new Date(iso + "T00:00:00");
  return {
    day: d.getDate(),
    month: d.toLocaleString(undefined, { month: "short" }),
    full: d.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" }),
  };
}

// ---- Render: services menu ----------------------------------
function renderServices() {
  $("#serviceGrid").innerHTML = SERVICES.map((s) => `
    <article class="service-card">
      <div class="emoji">${s.emoji}</div>
      <h3>${s.name}</h3>
      <p class="desc">${s.desc}</p>
      <div class="meta">
        <span class="price">${money(s.price)}</span>
        <span class="dur">${s.dur} min</span>
      </div>
    </article>`).join("");
}

// ---- Render: team -------------------------------------------
function renderTeam() {
  $("#teamGrid").innerHTML = BARBERS.filter((b) => b.id !== "any").map((b) => `
    <article class="barber-card">
      <div class="barber-avatar">${b.name[0]}</div>
      <h3>${b.name}</h3>
      <div class="role">${b.role}</div>
      <p class="bio">${b.bio}</p>
    </article>`).join("");
}

// ---- Render: booking choices --------------------------------
function renderBookChoices() {
  $("#bookServices").innerHTML = SERVICES.map((s) => `
    <label class="choice" data-service="${s.id}">
      <input type="radio" name="service" value="${s.id}" />
      <div class="c-title">${s.emoji} ${s.name}</div>
      <div class="c-sub">${money(s.price)} · ${s.dur} min</div>
    </label>`).join("");

  $("#bookBarbers").innerHTML = BARBERS.map((b) => `
    <label class="choice ${b.id === "any" ? "selected" : ""}" data-barber="${b.id}">
      <input type="radio" name="barber" value="${b.id}" ${b.id === "any" ? "checked" : ""} />
      <div class="c-title">${b.name}</div>
      <div class="c-sub">${b.role}</div>
    </label>`).join("");
}

// ---- Time slots ---------------------------------------------
function allSlots() {
  const slots = [];
  for (let h = OPEN_HOUR; h < CLOSE_HOUR; h++) {
    for (let m = 0; m < 60; m += SLOT_MINUTES) {
      slots.push(`${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`);
    }
  }
  return slots;
}

// Slots already booked for the chosen barber on the chosen date.
// "any" collides only with other "any" bookings — real barbers have their own column.
function takenSlots(dateISO, barberId) {
  return loadBookings()
    .filter((b) => b.date === dateISO && b.barberId === barberId)
    .map((b) => b.time);
}

function renderSlots() {
  const wrap = $("#timeSlots");
  if (!state.date) {
    wrap.innerHTML = `<p class="muted">Select a date to see open slots.</p>`;
    return;
  }
  const taken = takenSlots(state.date, state.barberId);
  const now = new Date();
  const isToday = state.date === todayISO();

  wrap.innerHTML = allSlots().map((slot) => {
    const [h, m] = slot.split(":").map(Number);
    const past = isToday && (h < now.getHours() || (h === now.getHours() && m <= now.getMinutes()));
    const isTaken = taken.includes(slot) || past;
    const sel = state.time === slot ? "selected" : "";
    return `<div class="slot ${isTaken ? "taken" : ""} ${sel}" data-slot="${slot}" ${isTaken ? "" : `role="button" tabindex="0"`}>${fmtTime(slot)}</div>`;
  }).join("");
}

// ---- Summary -------------------------------------------------
function renderSummary() {
  const el = $("#bookSummary");
  const svc = serviceById(state.serviceId);
  if (!svc || !state.date || !state.time) { el.hidden = true; return; }
  const barber = barberById(state.barberId);
  const { full } = fmtDateParts(state.date);
  el.hidden = false;
  el.innerHTML = `You're booking <strong>${svc.name}</strong> (${money(svc.price)}) with <strong>${barber.name}</strong> on <strong>${full}</strong> at <strong>${fmtTime(state.time)}</strong>.`;
}

// ---- My bookings list ---------------------------------------
function renderBookingList() {
  const list = loadBookings().sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const wrap = $("#bookingList");
  const countBadge = $("#navBookingCount");

  const upcoming = list.filter((b) => new Date(b.date + "T" + b.time) >= new Date());
  countBadge.hidden = upcoming.length === 0;
  countBadge.textContent = upcoming.length;

  if (list.length === 0) {
    wrap.innerHTML = `<div class="empty">No bookings yet. Scroll up to book your first appointment. ✂️</div>`;
    return;
  }

  wrap.innerHTML = list.map((b) => {
    const svc = serviceById(b.serviceId);
    const barber = barberById(b.barberId);
    const { day, month } = fmtDateParts(b.date);
    const isPast = new Date(b.date + "T" + b.time) < new Date();
    return `
      <div class="booking-row ${isPast ? "past" : ""}">
        <div class="br-date"><div class="d">${day}</div><div class="m">${month}</div></div>
        <div class="br-main">
          <h4>${svc ? svc.name : "Service"} · <span class="br-time">${fmtTime(b.time)}</span></h4>
          <div class="sub">${barber ? barber.name : ""} · ${b.name}${b.notes ? " · " + b.notes : ""}</div>
        </div>
        ${isPast ? "" : `<button class="btn-cancel" data-cancel="${b.id}">Cancel</button>`}
      </div>`;
  }).join("");
}

// ---- Toast ---------------------------------------------------
let toastTimer;
function toast(title, msg) {
  const t = $("#toast");
  t.innerHTML = `<div class="t-title">${title}</div><div>${msg}</div>`;
  t.hidden = false;
  requestAnimationFrame(() => t.classList.add("show"));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    t.classList.remove("show");
    setTimeout(() => (t.hidden = true), 300);
  }, 3800);
}

// ---- Events --------------------------------------------------
function wireEvents() {
  // Service / barber choice (event delegation)
  $("#bookServices").addEventListener("change", (e) => {
    if (e.target.name !== "service") return;
    state.serviceId = e.target.value;
    $("#bookServices").querySelectorAll(".choice").forEach((c) =>
      c.classList.toggle("selected", c.dataset.service === state.serviceId));
    renderSummary();
  });

  $("#bookBarbers").addEventListener("change", (e) => {
    if (e.target.name !== "barber") return;
    state.barberId = e.target.value;
    $("#bookBarbers").querySelectorAll(".choice").forEach((c) =>
      c.classList.toggle("selected", c.dataset.barber === state.barberId));
    state.time = null; // availability differs per barber
    renderSlots();
    renderSummary();
  });

  // Date
  const dateInput = $("#bookDate");
  dateInput.min = todayISO();
  dateInput.addEventListener("change", () => {
    state.date = dateInput.value || null;
    state.time = null;
    renderSlots();
    renderSummary();
  });

  // Slot pick (delegation + keyboard)
  $("#timeSlots").addEventListener("click", (e) => {
    const slot = e.target.closest(".slot");
    if (!slot || slot.classList.contains("taken")) return;
    state.time = slot.dataset.slot;
    renderSlots();
    renderSummary();
  });
  $("#timeSlots").addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const slot = e.target.closest(".slot");
    if (!slot || slot.classList.contains("taken")) return;
    e.preventDefault();
    state.time = slot.dataset.slot;
    renderSlots();
    renderSummary();
  });

  // Submit
  $("#bookingForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const name = $("#custName").value.trim();
    const phone = $("#custPhone").value.trim();
    const notes = $("#custNotes").value.trim();

    if (!state.serviceId) return toast("Almost there", "Pick a service first.");
    if (!state.date || !state.time) return toast("Almost there", "Choose a date and time.");
    if (!name || !phone) return toast("Almost there", "Add your name and phone number.");

    // Guard against a slot taken since the page rendered.
    if (takenSlots(state.date, state.barberId).includes(state.time)) {
      renderSlots();
      return toast("Just taken", "That slot was booked. Please pick another time.");
    }

    const booking = {
      id: "b" + Date.now().toString(36),
      serviceId: state.serviceId,
      barberId: state.barberId,
      date: state.date,
      time: state.time,
      name, phone, notes,
      createdAt: new Date().toISOString(),
    };
    const list = loadBookings();
    list.push(booking);
    saveBookings(list);

    const svc = serviceById(state.serviceId);
    const { full } = fmtDateParts(state.date);
    toast("Booked! ✂️", `${svc.name} on ${full} at ${fmtTime(state.time)}.`);

    // Reset slot/time, keep service & barber for convenience
    state.time = null;
    $("#custNotes").value = "";
    renderSlots();
    renderSummary();
    renderBookingList();
    document.getElementById("bookings").scrollIntoView({ behavior: "smooth" });
  });

  // Cancel (delegation)
  $("#bookingList").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-cancel]");
    if (!btn) return;
    const id = btn.dataset.cancel;
    saveBookings(loadBookings().filter((b) => b.id !== id));
    renderBookingList();
    renderSlots();
    toast("Cancelled", "Your appointment was removed.");
  });
}

// ---- Init ----------------------------------------------------
function init() {
  renderServices();
  renderTeam();
  renderBookChoices();
  renderSlots();
  renderBookingList();
  wireEvents();
}

document.addEventListener("DOMContentLoaded", init);
