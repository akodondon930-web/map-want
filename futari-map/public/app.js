(function () {
  "use strict";

  const NAME_KEY = "futari-map:name";
  let myName = localStorage.getItem(NAME_KEY) || "";
  let pins = [];
  let markers = {};
  let currentFilter = "all";
  let pendingLatLng = null;
  let map;

  const $ = (sel) => document.querySelector(sel);

  // ---------- Name gate ----------
  function showNameGate() {
    $("#name-gate").classList.remove("hidden");
    $("#app").classList.add("hidden");
    $("#name-input").value = myName || "";
    $("#name-input").focus();
  }

  function hideNameGate() {
    $("#name-gate").classList.add("hidden");
    $("#app").classList.remove("hidden");
    $("#whoami").textContent = myName + " さん";
    if (!map) initMap();
  }

  $("#name-submit").addEventListener("click", submitName);
  $("#name-input").addEventListener("keydown", (e) => {
    if (e.key === "Enter") submitName();
  });
  function submitName() {
    const v = $("#name-input").value.trim();
    if (!v) return;
    myName = v;
    localStorage.setItem(NAME_KEY, v);
    hideNameGate();
  }

  $("#change-name").addEventListener("click", showNameGate);

  if (myName) {
    hideNameGate();
  } else {
    showNameGate();
  }

  // ---------- Map ----------
  function initMap() {
    map = L.map("map").setView([35.681236, 139.767125], 12);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: "&copy; OpenStreetMap contributors",
    }).addTo(map);

    map.on("click", (e) => {
      pendingLatLng = e.latlng;
      openAddModal();
    });

    loadPins();
  }

  // ---------- API ----------
  async function apiGet(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error("GET " + url + " failed");
    return res.json();
  }
  async function apiPost(url, body) {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error("POST " + url + " failed");
    return res.json();
  }
  async function apiPatch(url, body) {
    const res = await fetch(url, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error("PATCH " + url + " failed");
    return res.json();
  }
  async function apiDelete(url) {
    const res = await fetch(url, { method: "DELETE" });
    if (!res.ok) throw new Error("DELETE " + url + " failed");
    return res.json();
  }

  async function loadPins() {
    try {
      pins = await apiGet("/api/pins");
    } catch (e) {
      console.error(e);
      pins = [];
    }
    renderMarkers();
    renderList();
  }

  // ---------- Markers ----------
  function pinIcon(visited) {
    return L.divIcon({
      className: "",
      html: `<div style="font-size:26px; line-height:1; filter: drop-shadow(0 2px 2px rgba(0,0,0,0.35));">${visited ? "📸" : "📍"}</div>`,
      iconSize: [26, 26],
      iconAnchor: [13, 26],
    });
  }

  function renderMarkers() {
    Object.values(markers).forEach((m) => map.removeLayer(m));
    markers = {};
    pins.forEach((pin) => {
      const marker = L.marker([pin.lat, pin.lng], { icon: pinIcon(pin.visited) }).addTo(map);
      marker.bindPopup(`<strong>${escapeHtml(pin.title)}</strong>`);
      marker.on("click", () => openPinDetail(pin.id));
      markers[pin.id] = marker;
    });
  }

  // ---------- Sidebar list ----------
  document.querySelectorAll(".tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      currentFilter = btn.dataset.filter;
      renderList();
    });
  });

  function renderList() {
    const list = $("#pin-list");
    list.innerHTML = "";
    const filtered = pins.filter((p) => {
      if (currentFilter === "want") return !p.visited;
      if (currentFilter === "visited") return p.visited;
      return true;
    });
    if (filtered.length === 0) {
      const li = document.createElement("li");
      li.style.color = "#999";
      li.style.fontSize = "0.85rem";
      li.style.padding = "10px 4px";
      li.textContent = "まだ登録がありません";
      list.appendChild(li);
      return;
    }
    filtered
      .slice()
      .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""))
      .forEach((pin) => {
        const li = document.createElement("li");
        li.className = "pin-item";
        li.innerHTML = `
          <div class="pin-title">${escapeHtml(pin.title)}
            <span class="badge ${pin.visited ? "visited" : ""}">${pin.visited ? "行った" : "行きたい"}</span>
          </div>
          <div class="pin-meta">${escapeHtml(pin.addedBy || "")} が登録・写真 ${pin.photos ? pin.photos.length : 0}枚</div>
        `;
        li.addEventListener("click", () => {
          map.setView([pin.lat, pin.lng], 15);
          openPinDetail(pin.id);
        });
        list.appendChild(li);
      });
  }

  // ---------- Add pin modal ----------
  function openAddModal() {
    $("#add-title").value = "";
    $("#add-note").value = "";
    $("#add-modal").classList.remove("hidden");
    $("#add-title").focus();
  }
  function closeAddModal() {
    $("#add-modal").classList.add("hidden");
    pendingLatLng = null;
  }
  $("#add-cancel").addEventListener("click", closeAddModal);
  $("#add-submit").addEventListener("click", async () => {
    const title = $("#add-title").value.trim();
    if (!title || !pendingLatLng) return;
    const note = $("#add-note").value.trim();
    try {
      const pin = await apiPost("/api/pins", {
        lat: pendingLatLng.lat,
        lng: pendingLatLng.lng,
        title,
        note,
        addedBy: myName,
      });
      pins.push(pin);
      renderMarkers();
      renderList();
      closeAddModal();
    } catch (e) {
      alert("登録に失敗しました。もう一度お試しください。");
    }
  });

  // ---------- Pin detail modal ----------
  $("#modal-close").addEventListener("click", () => {
    $("#pin-modal").classList.add("hidden");
  });

  function openPinDetail(pinId) {
    const pin = pins.find((p) => p.id === pinId);
    if (!pin) return;
    renderPinDetail(pin);
    $("#pin-modal").classList.remove("hidden");
  }

  function renderPinDetail(pin) {
    const body = $("#modal-body");
    const photosHtml = (pin.photos || [])
      .map((ph) => `<img src="/api/photos/${ph.id}" data-photo-id="${ph.id}" alt="写真" />`)
      .join("");

    body.innerHTML = `
      <div class="pin-detail">
        <h2>${escapeHtml(pin.title)}</h2>
        <div class="meta">${escapeHtml(pin.addedBy || "")} が登録 ${pin.visitedAt ? " ・ " + formatDate(pin.visitedAt) + " に訪問" : ""}</div>
        ${pin.note ? `<div class="note">${escapeHtml(pin.note)}</div>` : ""}
        <div class="visited-toggle">
          <button id="toggle-visited">${pin.visited ? "「行きたい」に戻す" : "✅ 行った！にする"}</button>
        </div>
        <div class="photo-grid">${photosHtml}</div>
        <div class="upload-row">
          <label for="photo-input" style="width:auto;">
            <button type="button" id="photo-btn">📷 写真を追加</button>
          </label>
          <input id="photo-input" type="file" accept="image/*" multiple />
          <span id="upload-status" style="font-size:0.8rem;color:#888;"></span>
        </div>
      </div>
    `;

    $("#toggle-visited").addEventListener("click", async () => {
      const newVal = !pin.visited;
      try {
        const updated = await apiPatch(`/api/pins/${pin.id}`, { visited: newVal });
        Object.assign(pin, updated);
        renderMarkers();
        renderList();
        renderPinDetail(pin);
      } catch (e) {
        alert("更新に失敗しました");
      }
    });

    $("#photo-btn").addEventListener("click", () => $("#photo-input").click());
    $("#photo-input").addEventListener("change", async (e) => {
      const files = Array.from(e.target.files || []);
      if (files.length === 0) return;
      $("#upload-status").textContent = "アップロード中...";
      for (const file of files) {
        try {
          const dataUrl = await resizeImageToDataUrl(file, 1600, 0.8);
          const photo = await apiPost("/api/photos", { pinId: pin.id, dataUrl, addedBy: myName });
          pin.photos = pin.photos || [];
          pin.photos.push(photo);
        } catch (err) {
          console.error(err);
        }
      }
      $("#upload-status").textContent = "";
      renderList();
      renderPinDetail(pin);
    });

    body.querySelectorAll(".photo-grid img").forEach((img) => {
      img.addEventListener("click", () => window.open(img.src, "_blank"));
    });
  }

  // ---------- Helpers ----------
  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    }[c]));
  }

  function formatDate(iso) {
    try {
      const d = new Date(iso);
      return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`;
    } catch (e) {
      return "";
    }
  }

  function resizeImageToDataUrl(file, maxDim, quality) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = reject;
      reader.onload = () => {
        const img = new Image();
        img.onerror = reject;
        img.onload = () => {
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            if (width > height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL("image/jpeg", quality));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }
})();
