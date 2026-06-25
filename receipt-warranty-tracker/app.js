/* Keepsake — Receipt & Warranty Tracker
   All data is stored locally in the browser (localStorage). Nothing leaves the device. */

const STORE_KEY = "keepsake.items.v1";
const EXPIRING_DAYS = 30;
const MS_PER_DAY = 86400000;

let items = load();
let editingId = null;
let pendingPhoto = null; // dataURL staged for the form

/* ---------- Persistence ---------- */
function load() {
  try {
    return JSON.parse(localStorage.getItem(STORE_KEY)) || [];
  } catch {
    return [];
  }
}
function save() {
  localStorage.setItem(STORE_KEY, JSON.stringify(items));
}

/* ---------- Date helpers ---------- */
function addDuration(dateStr, amount, unit) {
  if (!dateStr || !amount) return null;
  const d = new Date(dateStr + "T00:00:00");
  const n = Number(amount);
  if (unit === "years") d.setFullYear(d.getFullYear() + n);
  else if (unit === "months") d.setMonth(d.getMonth() + n);
  else d.setDate(d.getDate() + n);
  return d;
}
function warrantyEnd(item) {
  return addDuration(item.purchaseDate, item.warrantyAmount, item.warrantyUnit);
}
function daysUntil(date) {
  if (!date) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((date - today) / MS_PER_DAY);
}
function statusOf(item) {
  const end = warrantyEnd(item);
  if (!end) return { key: "none", label: "No warranty", days: null, end: null };
  const days = daysUntil(end);
  if (days < 0) return { key: "expired", label: "Expired", days, end };
  if (days <= EXPIRING_DAYS) return { key: "expiring", label: "Expiring soon", days, end };
  return { key: "active", label: "Active", days, end };
}
function fmtDate(d) {
  if (!d) return "—";
  return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}
function fmtMoney(v) {
  const n = Number(v);
  if (!v || isNaN(n)) return null;
  return "$" + n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/* ---------- Rendering ---------- */
const listEl = document.getElementById("list");
const emptyEl = document.getElementById("emptyState");

function currentView() {
  const q = document.getElementById("search").value.trim().toLowerCase();
  const status = document.getElementById("filterStatus").value;
  const sort = document.getElementById("sortBy").value;

  let view = items.map((it) => ({ it, st: statusOf(it) }));

  if (q) {
    view = view.filter(({ it }) =>
      [it.name, it.store, it.category, it.notes]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q)
    );
  }
  if (status !== "all") view = view.filter(({ st }) => st.key === status);

  view.sort((a, b) => {
    switch (sort) {
      case "recent":
        return (b.it.purchaseDate || "").localeCompare(a.it.purchaseDate || "");
      case "name":
        return (a.it.name || "").localeCompare(b.it.name || "");
      case "price":
        return (Number(b.it.price) || 0) - (Number(a.it.price) || 0);
      case "expiry":
      default: {
        // Soonest-ending warranties first; items without warranties go last.
        const ea = a.st.end ? a.st.end.getTime() : Infinity;
        const eb = b.st.end ? b.st.end.getTime() : Infinity;
        return ea - eb;
      }
    }
  });
  return view;
}

function render() {
  renderStats();
  const view = currentView();

  if (items.length === 0) {
    listEl.innerHTML = "";
    emptyEl.hidden = false;
    return;
  }
  emptyEl.hidden = true;

  if (view.length === 0) {
    listEl.innerHTML = `<p class="empty" style="padding:30px">No items match your filters.</p>`;
    return;
  }

  listEl.innerHTML = view.map(({ it, st }) => card(it, st)).join("");
}

function card(it, st) {
  const price = fmtMoney(it.price);
  const meta = [it.store, it.category, price].filter(Boolean)
    .map((x) => `<span>${esc(x)}</span>`).join("");

  let warrantyText = "No warranty tracked";
  if (st.end) {
    const when = fmtDate(st.end);
    if (st.days < 0) warrantyText = `Warranty ended <strong>${when}</strong> (${-st.days} days ago)`;
    else if (st.days === 0) warrantyText = `Warranty ends <strong>today</strong>`;
    else warrantyText = `Warranty ends <strong>${when}</strong> (${st.days} days left)`;
  }

  // Return-window note
  let returnNote = "";
  if (it.returnDays) {
    const rEnd = addDuration(it.purchaseDate, it.returnDays, "days");
    const rDays = daysUntil(rEnd);
    if (rDays >= 0) returnNote = `<span class="warranty-line">↩︎ Return window: <strong>${rDays} days left</strong></span>`;
  }

  const thumb = it.photo
    ? `<img class="item-thumb" src="${it.photo}" alt="Receipt for ${esc(it.name)}" data-photo="${it.id}" />`
    : `<div class="item-thumb placeholder" aria-hidden="true">🧾</div>`;

  return `
    <article class="item-card" data-id="${it.id}">
      ${thumb}
      <div class="item-main">
        <div class="item-top">
          <div>
            <h3 class="item-name">${esc(it.name)}</h3>
            <div class="item-meta">${meta || "<span>—</span>"}</div>
          </div>
          <span class="badge ${st.key}">${st.label}</span>
        </div>
        ${it.notes ? `<div class="item-notes">${esc(it.notes)}</div>` : ""}
        <div class="item-foot">
          <span class="warranty-line">${warrantyText}</span>
          ${returnNote}
          <span class="spacer"></span>
          <button class="link-btn" data-edit="${it.id}">Edit</button>
          <button class="link-btn danger" data-del="${it.id}">Delete</button>
        </div>
      </div>
    </article>`;
}

function renderStats() {
  const total = items.length;
  let active = 0, expiring = 0, spent = 0;
  for (const it of items) {
    const st = statusOf(it);
    if (st.key === "active") active++;
    if (st.key === "expiring") expiring++;
    if (it.price) spent += Number(it.price) || 0;
  }
  document.getElementById("statTotal").textContent = total;
  document.getElementById("statActive").textContent = active;
  document.getElementById("statExpiring").textContent = expiring;
  document.getElementById("statSpent").textContent =
    "$" + spent.toLocaleString(undefined, { maximumFractionDigits: 0 });
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

/* ---------- Dialog (add / edit) ---------- */
const dialog = document.getElementById("itemDialog");
const form = document.getElementById("itemForm");
const photoInput = document.getElementById("photoInput");
const photoPreview = document.getElementById("photoPreview");
const photoPreviewImg = document.getElementById("photoPreviewImg");

function openDialog(item) {
  editingId = item ? item.id : null;
  pendingPhoto = item ? item.photo || null : null;
  document.getElementById("dialogTitle").textContent = item ? "Edit item" : "Add item";
  form.reset();

  if (item) {
    form.name.value = item.name || "";
    form.store.value = item.store || "";
    form.category.value = item.category || "";
    form.purchaseDate.value = item.purchaseDate || "";
    form.price.value = item.price || "";
    form.warrantyAmount.value = item.warrantyAmount || "";
    form.warrantyUnit.value = item.warrantyUnit || "months";
    form.returnDays.value = item.returnDays || "";
    form.notes.value = item.notes || "";
  } else {
    form.purchaseDate.value = new Date().toISOString().slice(0, 10);
  }
  updatePhotoPreview();
  dialog.showModal();
}

function updatePhotoPreview() {
  if (pendingPhoto) {
    photoPreviewImg.src = pendingPhoto;
    photoPreview.hidden = false;
  } else {
    photoPreview.hidden = true;
    photoPreviewImg.removeAttribute("src");
  }
}

photoInput.addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    pendingPhoto = await compressImage(file);
    updatePhotoPreview();
  } catch {
    alert("Could not read that image.");
  }
});

document.getElementById("removePhoto").addEventListener("click", () => {
  pendingPhoto = null;
  photoInput.value = "";
  updatePhotoPreview();
});

// Downscale to keep localStorage usage reasonable.
function compressImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const max = 1000;
        let { width, height } = img;
        if (width > max || height > max) {
          const scale = max / Math.max(width, height);
          width = Math.round(width * scale);
          height = Math.round(height * scale);
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        canvas.getContext("2d").drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", 0.7));
      };
      img.onerror = reject;
      img.src = reader.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

form.addEventListener("submit", (e) => {
  e.preventDefault();
  const data = {
    name: form.name.value.trim(),
    store: form.store.value.trim(),
    category: form.category.value.trim(),
    purchaseDate: form.purchaseDate.value,
    price: form.price.value,
    warrantyAmount: form.warrantyAmount.value,
    warrantyUnit: form.warrantyUnit.value,
    returnDays: form.returnDays.value,
    notes: form.notes.value.trim(),
    photo: pendingPhoto,
  };
  if (!data.name) return;

  if (editingId) {
    const i = items.findIndex((x) => x.id === editingId);
    if (i !== -1) items[i] = { ...items[i], ...data };
  } else {
    items.push({ id: uid(), createdAt: Date.now(), ...data });
  }

  try {
    save();
  } catch (err) {
    alert("Storage is full — try removing some receipt photos.");
    return;
  }
  dialog.close();
  render();
});

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

document.getElementById("addBtn").addEventListener("click", () => openDialog(null));
document.getElementById("closeDialog").addEventListener("click", () => dialog.close());
document.getElementById("cancelBtn").addEventListener("click", () => dialog.close());

/* ---------- List interactions (event delegation) ---------- */
listEl.addEventListener("click", (e) => {
  const edit = e.target.closest("[data-edit]");
  const del = e.target.closest("[data-del]");
  const photo = e.target.closest("[data-photo]");

  if (edit) {
    const it = items.find((x) => x.id === edit.dataset.edit);
    if (it) openDialog(it);
  } else if (del) {
    const it = items.find((x) => x.id === del.dataset.del);
    if (it && confirm(`Delete "${it.name}"? This can't be undone.`)) {
      items = items.filter((x) => x.id !== it.id);
      save();
      render();
    }
  } else if (photo) {
    const it = items.find((x) => x.id === photo.dataset.photo);
    if (it && it.photo) {
      document.getElementById("fullPhoto").src = it.photo;
      document.getElementById("photoDialog").showModal();
    }
  }
});

document.getElementById("closePhoto").addEventListener("click", () =>
  document.getElementById("photoDialog").close()
);
document.getElementById("photoDialog").addEventListener("click", (e) => {
  if (e.target.id === "photoDialog") e.target.close(); // click backdrop
});

/* ---------- Filters ---------- */
["search", "filterStatus", "sortBy"].forEach((id) =>
  document.getElementById(id).addEventListener("input", render)
);

/* ---------- Backup export / import ---------- */
document.getElementById("exportBtn").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(items, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `keepsake-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
});

document.getElementById("importBtn").addEventListener("click", () =>
  document.getElementById("importFile").click()
);
document.getElementById("importFile").addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const imported = JSON.parse(reader.result);
      if (!Array.isArray(imported)) throw new Error("bad format");
      const merge = confirm(
        `Import ${imported.length} item(s)?\n\nOK = merge with current items\nCancel = replace everything`
      );
      const clean = imported.filter((x) => x && x.name).map((x) => ({ id: x.id || uid(), ...x }));
      if (merge) {
        const existing = new Set(items.map((x) => x.id));
        items = items.concat(clean.filter((x) => !existing.has(x.id)));
      } else {
        items = clean;
      }
      save();
      render();
    } catch {
      alert("That file isn't a valid Keepsake backup.");
    }
    e.target.value = "";
  };
  reader.readAsText(file);
});

/* ---------- Go ---------- */
render();
