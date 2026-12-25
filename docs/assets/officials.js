import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const CFG = window.CIVICMIND;
const CM = window.CM;
const sb = createClient(CFG.SUPABASE_URL, CFG.SUPABASE_KEY);
const $ = (id) => document.getElementById(id);

let rows = [];
let cats = [];

const CAT_LABELS = {
  pothole: ["حفرة في الطريق", "Pothole"], water: ["تسريب مياه أو صرف", "Water leak"],
  garbage: ["قمامة متراكمة", "Garbage"], lighting: ["إنارة مكسورة", "Street light"],
  sidewalk: ["رصيف تالف", "Sidewalk"], tree: ["شجرة / مساحة خضراء", "Tree"],
  traffic: ["مشكلة مرورية", "Traffic"], safety: ["خطر على السلامة", "Safety hazard"],
  other: ["بلاغ آخر", "Other"]
};

function show(view) {
  $("loginView").classList.toggle("hidden", view !== "login");
  $("dashView").classList.toggle("hidden", view !== "dash");
  const lo = $("logoutBtn");
  if (lo) lo.classList.toggle("hidden", view !== "dash");
  const nav = document.querySelector('header.site a[href="./officials.html"]');
  if (nav) nav.classList.toggle("hidden", view === "dash");
}

async function signIn(email, password) {
  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (error) { CM.toast(CM.t("login_err"), true); return false; }
  return true;
}

$("loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("loginBtn").disabled = true;
  await signIn($("email").value.trim(), $("password").value.trim());
  $("loginBtn").disabled = false;
});

$("logoutBtn").addEventListener("click", async () => { await sb.auth.signOut(); show("login"); });

async function loadCats() {
  const { data } = await sb.from("categories").select("slug,name_ar,name_en").order("slug");
  cats = data || [];
  const sel = $("fCat");
  cats.forEach((c) => {
    const o = document.createElement("option");
    o.value = c.slug;
    o.dataset.ar = c.name_ar; o.dataset.en = c.name_en;
    o.textContent = CM.lang === "ar" ? c.name_ar : c.name_en;
    sel.appendChild(o);
  });
}

async function loadReports() {
  const { data, error } = await sb.from("reports")
    .select("id,reference,created_at,title,description,category_slug,category_confidence,department_slug,severity,affected_area_m2,lat,lng,address,photo_path,status,priority_score,priority_band,priority_breakdown,ai,duplicate_of,duplicate_score,routed_at,updated_at")
    .order("priority_score", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) { CM.toast(error.message, true); return; }
  rows = data || [];
  render();
}

function photoUrl(path) {
  if (!path) return "";
  return `${CFG.SUPABASE_URL}/storage/v1/object/public/report-photos/${path}`;
}

function stats() {
  const total = rows.length;
  const assigned = rows.filter((r) => r.status === "assigned" || r.status === "in_progress").length;
  const resolved = rows.filter((r) => r.status === "resolved").length;
  const avg = total ? rows.reduce((a, r) => a + Number(r.priority_score || 0), 0) / total : 0;
  $("sTotal").textContent = total;
  $("sAssigned").textContent = assigned;
  $("sResolved").textContent = resolved;
  $("sAvg").textContent = avg.toFixed(2);
}

function breakdownHtml(b) {
  if (!b || !b.components) return "";
  const names = { severity: ["الخطورة", "Severity"], frequency: ["التكرار", "Frequency"],
                  affected_area: ["المساحة", "Area"], time: ["الحداثة", "Recency"] };
  return Object.entries(b.components).map(([k, c]) => {
    const n = names[k] || [k, k];
    const pct = Math.round((c.contribution || 0) * 100);
    return `<div class="bar-row"><span>${CM.lang === "ar" ? n[0] : n[1]}</span>
      <span class="bar-track"><span class="bar-fill" style="width:${Math.min(100, pct * 3)}%"></span></span>
      <span class="mono">${Number(c.value).toFixed(2)}</span></div>`;
  }).join("");
}

function engineLabel(ai) {
  const e = String((ai && ai.engine) || "");
  if (e.indexOf("vision-model") === 0) return CM.lang === "ar" ? "نموذج الرؤية" : "Vision model";
  if (e.indexOf("rules") === 0) return CM.lang === "ar" ? "تصنيف احتياطي بالكلمات (الموديل غير متاح)" : "Keyword fallback (model unavailable)";
  return e || "—";
}

function card(r) {
  const cat = CAT_LABELS[r.category_slug] || [r.category_slug || "—", r.category_slug || "—"];
  const catLabel = CM.lang === "ar" ? cat[0] : cat[1];
  const img = r.photo_path
    ? `<a href="${photoUrl(r.photo_path)}" target="_blank" rel="noopener"><img src="${photoUrl(r.photo_path)}" alt=""></a>`
    : `<div style="width:132px;height:104px;border-radius:10px;background:#eceae4"></div>`;
  const ai = r.ai || null;
  if (ai && String(ai.engine || "").indexOf("analysis-failed") === 0) {
    ai.engine = "rules-after-error";
  }
  if (!ai) {
    return `<article class="card report-card" data-id="${r.id}">
      ${img}
      <div>
        <div class="row" style="justify-content:space-between;gap:8px">
          <div class="row" style="gap:8px"><b class="mono">${CM.esc(r.reference)}</b>
            <span class="chip">${CM.esc(catLabel)}</span></div>
          <span class="small muted">${CM.date(r.created_at)}</span>
        </div>
        <p class="small" style="margin:8px 0 6px">${CM.esc(r.description).slice(0, 220)}</p>
        <p class="small" style="color:var(--crit)">${CM.lang === "ar" ? "التحليل الآلي لم يكتمل على البلاغ ده. البلاغ محفوظ ومحتاج إعادة تحليل." : "The automated analysis did not finish on this report. It is saved and needs a re-run."}</p>
        <div class="row" style="justify-content:space-between;align-items:center">
          <div class="small muted">${CM.esc(r.address || "")}</div>
          <button class="btn sm" data-reanalyse="${r.id}">${CM.lang === "ar" ? "أعد التحليل" : "Re-analyse"}</button>
        </div>
      </div>
    </article>`;
  }
  const summary = CM.lang === "ar" ? (ai.summary_ar || "") : (ai.summary_en || "");
  const dupeRef = r.duplicate_of ? (rows.find((x) => x.id === r.duplicate_of) || {}).reference : null;
  const dupe = r.duplicate_of
    ? `<span class="chip">${CM.t("dupe_of")} ${CM.esc(dupeRef || r.duplicate_of.slice(0, 8))}${r.duplicate_score ? " · " + Number(r.duplicate_score).toFixed(2) : ""}</span>`
    : "";
  return `<article class="card report-card" data-id="${r.id}">
    ${img}
    <div>
      <div class="row" style="justify-content:space-between;gap:8px">
        <div class="row" style="gap:8px">
          <b class="mono">${CM.esc(r.reference)}</b>
          <span class="chip band-${r.priority_band || "low"}">${CM.bandLabel(r.priority_band)} · ${Number(r.priority_score || 0).toFixed(2)}</span>
          <span class="chip">${CM.esc(catLabel)}${r.category_confidence != null ? " · " + Math.round(r.category_confidence * 100) + "%" : ""}</span>
          ${dupe}
        </div>
        <span class="small muted">${CM.date(r.created_at)}</span>
      </div>
      <p class="small" style="margin:8px 0 6px">${CM.esc(r.description).slice(0, 220)}</p>
      ${summary ? `<p class="small muted" style="margin:0 0 6px"><b>${CM.t("res_summary")}:</b> ${CM.esc(summary)}</p>` : ""}
      <div class="small muted">${CM.esc(r.address || "")} · ${Number(r.lat).toFixed(4)}, ${Number(r.lng).toFixed(4)}</div>
      <div class="row" style="margin-top:10px;justify-content:space-between">
        <div class="row" style="gap:8px">
          <span class="chip status-${r.status}">${CM.statusLabel(r.status)}</span>
          <select data-status="${r.id}" style="width:auto;padding:5px 9px;font-size:.85rem">
            ${["assigned","in_progress","resolved","rejected"].map((s) =>
              `<option value="${s}" ${r.status === s ? "selected" : ""}>${CM.statusLabel(s)}</option>`).join("")}
          </select>
        </div>
        <button class="btn ghost sm" data-toggle="${r.id}">${CM.t("details")}</button>
      </div>
      <div class="hidden" data-detail="${r.id}" style="margin-top:12px;border-top:1px solid var(--line);padding-top:12px">
        <div class="small muted" style="margin-bottom:8px">${CM.t("ai_engine")}: ${engineLabel(ai)}${ai.model ? " · " + CM.esc(ai.model) : ""} · ${CM.t("ai_conf")}: ${Math.round((ai.confidence || 0) * 100)}% · ${CM.lang === "ar" ? "الخطورة" : "Severity"}: ${ai.severity ?? "—"}</div>
        ${breakdownHtml(r.priority_breakdown)}
        ${ai.rationale_ar ? `<p class="small muted" style="margin-top:8px">${CM.esc(CM.lang === "ar" ? ai.rationale_ar : (ai.rationale_en || ai.rationale_ar))}</p>` : ""}
        ${r.duplicate_score ? `<p class="small muted">${CM.t("dupe_of")}: ${Number(r.duplicate_score).toFixed(2)}</p>` : ""}
      </div>
    </div>
  </article>`;
}

function render() {
  stats();
  const fs = $("fStatus").value, fc = $("fCat").value, fb = $("fBand").value;
  const list = rows.filter((r) =>
    (!fs || r.status === fs) && (!fc || r.category_slug === fc) && (!fb || r.priority_band === fb));
  $("list").innerHTML = list.length ? list.map(card).join("") : `<div class="muted">${CM.t("empty")}</div>`;
}

$("list").addEventListener("click", async (e) => {
  const t = e.target;
  const id = t.dataset.reanalyse;
  if (id) {
    t.disabled = true;
    t.textContent = CM.lang === "ar" ? "بيحلل..." : "Analysing...";
    try {
      const { data: sess } = await sb.auth.getSession();
      const token = sess?.session?.access_token;
      if (!token) throw new Error("no session");
      const res = await fetch(CFG.SUBMIT_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: CFG.SUPABASE_KEY, Authorization: "Bearer " + token },
        body: JSON.stringify({ action: "reanalyse", report_id: id }),
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(out.error || res.status);
      CM.toast(CM.lang === "ar" ? "تم التحليل من جديد" : "Analysis re-run");
      await loadReports();
      return;
    } catch (err) {
      CM.toast(CM.lang === "ar" ? "إعادة التحليل ماحصلتش، جرّب تاني" : "The re-run failed, try again", true);
      t.disabled = false;
      t.textContent = CM.lang === "ar" ? "أعد التحليل" : "Re-analyse";
      return;
    }
  }
  if (t.dataset.toggle) {
    const d = document.querySelector(`[data-detail="${t.dataset.toggle}"]`);
    if (d) d.classList.toggle("hidden");
  }
});

$("list").addEventListener("change", async (e) => {
  const id = e.target.dataset.status;
  if (!id) return;
  const status = e.target.value;
  const patch = { status };
  if (status === "resolved") patch.resolved_at = new Date().toISOString();
  const { error } = await sb.from("reports").update(patch).eq("id", id);
  if (error) { CM.toast(error.message, true); return; }
  const { data: u } = await sb.auth.getUser();
  await sb.from("report_events").insert({
    report_id: id, actor: u?.user?.email || "official", kind: "status_changed", detail: { status }
  });
  CM.toast(CM.t("saved"));
  loadReports();
});

["fStatus", "fCat", "fBand"].forEach((id) => $(id).addEventListener("change", render));
$("refreshBtn").addEventListener("click", loadReports);

document.addEventListener("cm:lang", () => {
  document.querySelectorAll("#fCat option").forEach((o) => {
    if (o.dataset.ar) o.textContent = CM.lang === "ar" ? o.dataset.ar : o.dataset.en;
  });
  render();
});

sb.auth.onAuthStateChange((_event, session) => {
  if (session) {
    if ($("who")) $("who").textContent = session.user.email || "";
    show("dash");
    loadCats().then(loadReports);
  } else {
    if ($("who")) $("who").textContent = "";
    show("login");
  }
});

sb.auth.getSession().then(({ data }) => {
  if (!data.session) show("login");
});
