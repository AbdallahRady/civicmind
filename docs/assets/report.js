(function () {
  const CFG = window.CIVICMIND;
  const $ = (id) => document.getElementById(id);
  let pin = null, map = null, marker = null, photoFile = null;
  const SLA = {};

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
      const rows = await CM.table("categories", "select=slug,name_ar,name_en&order=slug");
      if (!Array.isArray(rows) || !rows.length) throw new Error("empty");
      fillCategories(rows.map((c) => [c.slug, c.name_ar, c.name_en]));
    } catch {
      fillCategories(FALLBACK_CATS);
    }
  }

  async function loadDepartments() {
    try {
      const rows = await CM.table("departments", "select=slug,sla_hours,name_ar,name_en");
      rows.forEach((d) => { SLA[d.slug] = d; });
    } catch { /* the ETA line simply stays empty */ }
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

  const drop = $("photoDrop");
  const cameraInput = $("photoCamera");
  const fileInput = $("photoFiles");
  // Two doors to the same photo: the camera on a phone, the file picker anywhere.
  $("photoCameraBtn").addEventListener("click", () => cameraInput.click());
  $("photoFileBtn").addEventListener("click", () => fileInput.click());
  drop.addEventListener("click", () => fileInput.click());
  const takePhoto = (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    photoFile = f;
    const img = $("photoPreview");
    img.src = URL.createObjectURL(f);
    img.classList.remove("hidden");
    $("photoPrompt").classList.add("hidden");
    drop.classList.add("has");
    $("photoCameraBtn").querySelector("span:last-child").textContent = CM.t("f_change");
    $("photoFileBtn").querySelector("span:last-child").textContent = CM.t("f_change");
  };
  cameraInput.addEventListener("change", takePhoto);
  fileInput.addEventListener("change", takePhoto);

  $("description").addEventListener("input", (e) => {
    $("descCount").textContent = `${e.target.value.length} / 600`;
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
        <span class="mono">${Number(c.value).toFixed(2)}</span></div>`;
    }).join("");
    return `<h3 style="margin-bottom:10px">${CM.t("res_why")}</h3>${rows}
      <div class="small muted" style="margin-top:10px">score = 0.35·severity + 0.25·frequency + 0.20·area + 0.20·recency = <b>${breakdown.score}</b></div>`;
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
      if (!res.ok) { CM.toast(explain(data, res.status), true); return; }
      showResult(data);
    } catch (err) {
      const offline = err && /fetch|network|load failed/i.test(String(err.message));
      CM.toast(offline
        ? (CM.lang === "ar" ? "الشبكة قطعت قبل ما البلاغ يوصل. جرّب تاني والنت ثابت." : "The connection dropped before the report arrived. Try again on a stable network.")
        : CM.t("err_generic"), true);
    } finally {
      btn.disabled = false;
      btn.textContent = CM.t("f_submit");
    }
  });

  const MESSAGES = {
    photo_required: ["لازم صورة للمشكلة.", "A photo is required."],
    photo_too_large: ["الصورة كبيرة أوي (الحد ٨ ميجا). صوّرها تاني بجودة أقل.", "That photo is over 8 MB. Take it again at a lower quality."],
    unsupported_photo_type: ["الصيغة دي مش مدعومة. صوّر المشكلة بكاميرا الموبايل أو حوّلها JPG.", "That image format is not supported. Use a camera photo or convert it to JPG."],
    description_too_short: ["اكتب وصف أوضح (١٠ حروف على الأقل).", "Write a clearer description (10 characters minimum)."],
    location_required: ["حدّد مكان المشكلة على الخريطة الأول.", "Set the location on the map first."],
    photo_upload_failed: ["الصورة ماوصلتش للسيرفر. جرّب تاني.", "The photo did not upload. Try again."],
    insert_failed: ["البلاغ ماتسجلش. جرّب تاني بعد شوية.", "The report was not saved. Try again shortly."],
    reference_failed: ["مشكلة مؤقتة في السيرفر. جرّب تاني.", "A temporary server problem. Try again."],
    ai_update_failed: ["البلاغ اتسجل بس التحليل مكملش. هيتحلل تلقائيًا.", "The report was saved but the analysis did not finish. It will be retried."]
  };

  function explain(data, status) {
    const code = (data && data.error) || "unknown";
    if (code === "rate_limited") {
      const mins = Math.max(1, Math.round(Number((data && data.retry_after) || 3600) / 60));
      const map = {
        too_many_from_this_connection: [
          `وصلت الحد المسموح من البلاغات من نفس الاتصال. جرّب تاني بعد ${mins} دقيقة.`,
          `You have reached the limit of reports from this connection. Try again in about ${mins} minutes.`],
        too_many_from_this_number: [
          "الرقم ده بعت بلاغات كتير في آخر ٢٤ ساعة. لو محتاج تضيف تفاصيل، ابعت بلاغ واحد بالتفاصيل الكاملة.",
          "This number has sent several reports in the last 24 hours. If you need to add detail, send one report with everything."],
        intake_busy: [
          "المنصة بتستقبل بلاغات كتير دلوقتي. جرّب تاني بعد شوية.",
          "The platform is receiving a lot of reports right now. Try again in a few minutes."]
      };
      const m = map[data && data.reason] || map.intake_busy;
      return CM.lang === "ar" ? m[0] : m[1];
    }
    const m = MESSAGES[code];
    if (m) return CM.lang === "ar" ? m[0] : m[1];
    return CM.lang === "ar"
      ? "البلاغ مابعتش (" + code + "). جرّب تاني، ولو كرر قوللي."
      : "The report was not sent (" + code + "). Try again and tell me if it repeats.";
  }

  function showResult(d) {
    $("formWrap").classList.add("hidden");
    $("resultWrap").classList.remove("hidden");
    $("rRef").textContent = d.reference;
    const band = $("rBand");
    band.textContent = CM.bandLabel(d.priority.band) + " · " + Number(d.priority.score).toFixed(2);
    band.className = "chip band-" + d.priority.band;
    $("rCat").textContent = CM.lang === "ar" ? d.category.ar : d.category.en;
    $("rConf").textContent = CM.t("res_conf") + ": " + Math.round(d.category.confidence * 100) + "%";
    $("rDept").textContent = d.department.ar;
    const sla = SLA[d.department.slug];
    $("rEta").textContent = sla ? `${sla.sla_hours} ${CM.lang === "ar" ? "ساعة" : "hours"}` : "—";
    const s = d.ai.summary_ar || d.ai.summary_en || "";
    $("rSummary").innerHTML = s
      ? `<b>${CM.t("res_summary")}:</b> ` + CM.esc(CM.lang === "ar" ? (d.ai.summary_ar || s) : (d.ai.summary_en || s))
      : "";
    $("rSummary").classList.toggle("hidden", !s);
    $("rDup").textContent = d.duplicates.linked
      ? CM.t("res_dup_yes") + ": " + d.duplicates.of
      : "";
    $("rWhyCard").innerHTML = why(d.priority);
    $("rWhyCard").classList.toggle("hidden", !d.priority || !d.priority.components);
    $("trackLink").href = "./track.html?ref=" + encodeURIComponent(d.reference);
    $("copyRef").onclick = async () => {
      await CM.copy(d.reference);
      CM.toast(CM.t("copied"), false, 1800);
    };
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  document.addEventListener("cm:lang", () => {
    document.querySelectorAll("#category option").forEach((o) => {
      if (o.dataset.ar) o.textContent = CM.lang === "ar" ? o.dataset.ar : o.dataset.en;
    });
  });

  initMap();
  loadCategories();
  loadDepartments();
})();
