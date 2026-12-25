(function () {
  const CFG = window.CIVICMIND;
  const $ = (id) => document.getElementById(id);
  let pin = null, map = null, marker = null, photoFile = null;

  const FALLBACK_CATS = [
    ["pothole", "حفرة في الطريق", "Pothole / road damage"],
    ["water", "تسريب مياه أو صرف", "Water leak / sewage"],
    ["garbage", "قمامة متراكمة", "Accumulated garbage"],
    ["lighting", "إنارة مكسورة", "Broken street light"],
    ["sidewalk", "رصيف أو بلاط تالف", "Damaged sidewalk"],
    ["tree", "شجرة أو مساحة خضراء", "Tree / green space"],
    ["traffic", "مشكلة مرورية", "Traffic / signage"],
    ["safety", "خطر على السلامة", "Public safety hazard"],
    ["other", "بلاغ آخر", "Other"]
  ];

  function fillCategories(rows) {
    const sel = $("category");
    sel.querySelectorAll("option:not([value=''])").forEach((o) => o.remove());
    rows.forEach(([slug, ar, en]) => {
      const o = document.createElement("option");
      o.value = slug;
      o.textContent = CM.lang === "ar" ? ar : en;
      o.dataset.ar = ar; o.dataset.en = en;
      sel.appendChild(o);
    });
  }

  async function loadCategories() {
    try {
      const r = await fetch(`${CFG.SUPABASE_URL}/rest/v1/categories?select=slug,name_ar,name_en&order=slug`, {
        headers: { apikey: CFG.SUPABASE_KEY }
      });
      if (!r.ok) throw new Error(r.status);
      const rows = await r.json();
      if (!Array.isArray(rows) || !rows.length) throw new Error("empty");
      fillCategories(rows.map((c) => [c.slug, c.name_ar, c.name_en]));
    } catch {
      fillCategories(FALLBACK_CATS);
    }
  }

  function initMap() {
    map = L.map("map", { scrollWheelZoom: false }).setView([CFG.CITY.lat, CFG.CITY.lng], CFG.CITY.zoom);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19, attribution: "© OpenStreetMap"
    }).addTo(map);
    map.on("click", (e) => setPin(e.latlng.lat, e.latlng.lng));
  }

  function setPin(lat, lng) {
    pin = { lat, lng };
    if (marker) marker.setLatLng([lat, lng]);
    else marker = L.marker([lat, lng]).addTo(map);
    $("coords").textContent = lat.toFixed(5) + ", " + lng.toFixed(5);
  }

  $("photoDrop").addEventListener("click", () => $("photo").click());
  $("photo").addEventListener("change", (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    photoFile = f;
    const img = $("photoPreview");
    img.src = URL.createObjectURL(f);
    img.classList.remove("hidden");
    $("photoPrompt").classList.add("hidden");
    $("photoDrop").classList.add("has");
  });

  $("geoBtn").addEventListener("click", () => {
    if (!navigator.geolocation) { CM.toast(CM.t("err_loc"), true); return; }
    const btn = $("geoBtn");
    btn.disabled = true;
    btn.textContent = CM.t("f_locating");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setPin(pos.coords.latitude, pos.coords.longitude);
        map.setView([pos.coords.latitude, pos.coords.longitude], 16);
        btn.disabled = false; btn.textContent = CM.t("f_use_loc");
      },
      () => { btn.disabled = false; btn.textContent = CM.t("f_use_loc"); CM.toast(CM.t("err_loc"), true); },
      { enableHighAccuracy: true, timeout: 12000 }
    );
  });

  function why(breakdown) {
    if (!breakdown || !breakdown.components) return "";
    const rows = Object.entries(breakdown.components).map(([k, c]) => {
      const label = { severity: CM.lang === "ar" ? "الخطورة" : "Severity",
                      frequency: CM.lang === "ar" ? "التكرار" : "Frequency",
                      affected_area: CM.lang === "ar" ? "المساحة" : "Area",
                      time: CM.lang === "ar" ? "الحداثة" : "Recency" }[k] || k;
      const pct = Math.round((c.contribution || 0) * 100);
      return `<div class="bar-row"><span>${label}</span>
        <span class="bar-track"><span class="bar-fill" style="width:${Math.min(100, pct * 3)}%"></span></span>
        <span class="mono">${c.value.toFixed(2)}</span></div>`;
    }).join("");
    return `<h3 style="margin-bottom:10px">${CM.t("res_why")}</h3>${rows}
      <div class="small muted" style="margin-top:8px">score = 0.35·severity + 0.25·frequency + 0.20·area + 0.20·recency = <b>${breakdown.score}</b></div>`;
  }

  $("reportForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const desc = $("description").value.trim();
    if (!photoFile) return CM.toast(CM.t("err_photo"), true);
    if (desc.length < 10) return CM.toast(CM.t("err_desc"), true);
    if (!pin) return CM.toast(CM.t("err_loc"), true);

    const btn = $("submitBtn");
    btn.disabled = true;
    btn.textContent = CM.t("f_submitting");
    CM.toast(CM.t("res_wait"));

    const fd = new FormData();
    fd.append("photo", photoFile);
    fd.append("description", desc);
    fd.append("category_hint", $("category").value || "");
    fd.append("lat", String(pin.lat));
    fd.append("lng", String(pin.lng));
    fd.append("address", $("address").value.trim());
    fd.append("citizen_name", $("citizen_name").value.trim());
    fd.append("citizen_phone", $("citizen_phone").value.trim());

    try {
      const res = await fetch(CFG.SUBMIT_URL, {
        method: "POST",
        headers: { apikey: CFG.SUPABASE_KEY },
        body: fd
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || data.detail || res.status);
      showResult(data);
    } catch (err) {
      CM.toast(CM.t("err_generic") + " (" + err.message + ")", true);
    } finally {
      btn.disabled = false;
      btn.textContent = CM.t("f_submit");
    }
  });

  function showResult(d) {
    $("formWrap").classList.add("hidden");
    $("resultWrap").classList.remove("hidden");
    $("rRef").textContent = d.reference;
    const band = $("rBand");
    band.textContent = CM.bandLabel(d.priority.band);
    band.className = "chip band-" + d.priority.band;
    $("rCat").textContent = CM.lang === "ar" ? d.category.ar : d.category.en;
    $("rConf").textContent = CM.t("res_conf") + ": " + Math.round(d.category.confidence * 100) + "%";
    $("rDept").textContent = d.department.ar;
    const s = d.ai.summary_ar || d.ai.summary_en || "";
    $("rSummary").textContent = s ? "🤖 " + s : "";
    $("rDup").textContent = d.duplicates.linked
      ? CM.t("res_dup_yes") + ": " + d.duplicates.of
      : "";
    $("rWhy").innerHTML = why(d.priority);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  document.addEventListener("cm:lang", () => {
    document.querySelectorAll("#category option").forEach((o) => {
      if (o.dataset.ar) o.textContent = CM.lang === "ar" ? o.dataset.ar : o.dataset.en;
    });
  });

  initMap();
  loadCategories();
})();
