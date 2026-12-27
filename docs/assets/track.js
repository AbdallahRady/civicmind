/* Citizen tracking: reference + last 4 digits of the mobile given at intake. */
(function () {
  const CFG = window.CIVICMIND;
  const $ = (id) => document.getElementById(id);

  const EVENT_LABEL = {
    submitted: ["تم استلام البلاغ", "Report received"],
    classified: ["اتصنّف تلقائيًا", "Classified automatically"],
    prioritised: ["اتحسبت أولويته", "Priority computed"],
    routed: ["اتوجّه للإدارة المسؤولة", "Routed to the responsible department"],
    status_changed: ["تحديث الحالة", "Status updated"],
    duplicate_linked: ["اتربط ببلاغ سابق", "Linked to an earlier report"],
    reanalysed: ["اتحلل تاني", "Analysis re-run"]
  };

  let last = null;
  const DEPTS = {};

  // The department list is fixed in the database schema; keeping it here means the
  // card never waits on a second request.
  const DEPT_NAMES = {
    roads: ["إدارة الطرق والكباري", "Roads and Bridges"],
    water: ["شركة المياه والصرف الصحي", "Water and Sanitation"],
    cleaning: ["إدارة النظافة العامة", "Public Cleaning"],
    lighting: ["إدارة الإنارة العامة", "Street Lighting"],
    parks: ["إدارة الحدائق والتشجير", "Parks and Greenery"],
    traffic: ["إدارة المرور", "Traffic"],
    safety: ["الحماية المدنية", "Civil Protection"],
    service: ["مكتب خدمة المواطن", "Citizen Service Office"]
  };

  function deptName(slug) {
    const d = DEPT_NAMES[slug];
    if (!d) return slug || "—";
    return CM.lang === "ar" ? d[0] : d[1];
  }

  function card(d) {
    const photo = d.photo_path
      ? `${CFG.SUPABASE_URL}/storage/v1/object/public/report-photos/${d.photo_path}` : "";
    const events = (d.events || []).slice().reverse();
    const lang = CM.lang === "ar" ? 0 : 1;
    return `
    <div class="card" style="margin-bottom:16px">
      <div class="pad" style="border-bottom:1px solid var(--line)">
        <div class="row" style="justify-content:space-between">
          <div>
            <div class="mono muted small">${CM.esc(d.reference)}</div>
            <h2 style="margin:4px 0 0">${CM.esc(CM.catLabel(d.category))}</h2>
          </div>
          <span class="chip status-${d.status}">${CM.statusLabel(d.status)}</span>
        </div>
        <div class="row" style="margin-top:12px">
          <span class="chip band-${d.band || "low"}">${CM.bandLabel(d.band)}</span>
          <span class="chip">${CM.esc(deptName(d.department))}</span>
          <span class="chip">${CM.date(d.created_at)}</span>
          ${d.sla_hours ? `<span class="chip">${CM.t("track_eta")}: ${d.sla_hours} ${CM.lang === "ar" ? "ساعة" : "h"}</span>` : ""}
        </div>
      </div>
      <div class="pad">
        ${photo ? `<img src="${photo}" alt="" style="width:100%;max-height:260px;object-fit:cover;border-radius:12px;margin-bottom:14px">` : ""}
        ${(d.summary_ar || d.summary_en) ? `<div class="note"><b class="small">${CM.t("res_summary")}:</b>
          <div class="small">${CM.esc(CM.lang === "ar" ? (d.summary_ar || d.summary_en) : (d.summary_en || d.summary_ar))}</div></div>` : ""}
        ${d.address ? `<p class="small muted" style="margin:12px 0 0">${CM.esc(d.address)}</p>` : ""}
        ${d.limited ? `<div class="note small" style="margin-top:12px">${CM.t("track_limited")}</div>` : ""}
      </div>
    </div>
    <div class="card pad">
      <h3>${CM.t("track_timeline")}</h3>
      <ul class="timeline" style="margin-top:14px">
        ${events.map((e) => `<li><b>${CM.esc((EVENT_LABEL[e.kind] || [e.kind, e.kind])[lang])}</b>
          <div class="small muted">${CM.date(e.at)}</div></li>`).join("") || `<li class="muted small">—</li>`}
      </ul>
    </div>`;
  }

  async function lookup(e) {
    if (e) e.preventDefault();
    const ref = $("ref").value.trim();
    const verify = $("verify").value.trim();
    if (!ref) return;
    const out = $("trackOut");
    out.innerHTML = `<div class="card pad"><div class="skeleton" style="width:40%"></div>
      <div class="skeleton" style="width:80%;margin-top:10px"></div></div>`;
    try {
      last = await CM.rpc("track_report", { p_ref: ref, p_verify: verify || null });
    } catch (err) {
      out.innerHTML = `<div class="card pad muted small">${CM.t("err_generic")}</div>`;
      return;
    }
    if (!last || last.found === false) {
      out.innerHTML = `<div class="card pad"><div class="empty"><div class="eic">?</div>
        <div>${CM.t("track_notfound")}</div></div></div>`;
      return;
    }
    if (last.locked) {
      out.innerHTML = `<div class="card pad"><div class="note small">${CM.t("track_locked")}</div></div>`;
      return;
    }
    out.innerHTML = card(last);
  }

  $("trackForm").addEventListener("submit", lookup);
  document.addEventListener("cm:lang", () => { if (last && !last.locked) $("trackOut").innerHTML = card(last); });

  const ref = new URLSearchParams(location.search).get("ref");
  if (ref) {
    $("ref").value = ref;
    document.addEventListener("DOMContentLoaded", () => lookup());
    if (document.readyState !== "loading") lookup();
  }
})();
