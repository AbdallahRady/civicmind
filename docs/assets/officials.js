import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const CFG = window.CIVICMIND;
const CM = window.CM;
const sb = createClient(CFG.SUPABASE_URL, CFG.SUPABASE_KEY);
const $ = (id) => document.getElementById(id);

const BAND_COLOR = { critical: "#a8231b", high: "#b45309", medium: "#8a6a06", low: "#15803d" };
const STATUS_COLOR = { new: "#64748b", assigned: "#0f6b5c", in_progress: "#b45309", resolved: "#15803d", rejected: "#9ca3af" };
const STATUSES = ["new", "assigned", "in_progress", "resolved", "rejected"];
const OPEN = ["new", "assigned", "in_progress"];

const state = {
  rows: [], depts: {}, deptList: [], me: null, scope: "city",
  token: null, tab: "queue", map: null, markers: [], booted: false,
  current: null, events: {}
};

/* ---------------------------------------------------------------- arabic-only guard */
/* Model output and stored analysis text sometimes carry English terms ("SLA", "overdue",
   "reference"). An official reading Arabic must never meet one: translate the known terms,
   then drop any Latin word still standing, keeping report references intact. */
const AR_TERMS = [
  [/\bSLA\b/gi, "مدة الاستجابة المعتمدة"],
  [/\boverdue\b/gi, "متأخر"],
  [/\burgent(ly)?\b/gi, "عاجل"],
  [/\burgency\b/gi, "درجة الأولوية"],
  [/\bpriority\b/gi, "الأولوية"],
  [/\breference\b/gi, "المرجع"],
  [/\bdepartment\b/gi, "الإدارة"],
  [/\bstatus\b/gi, "الحالة"],
  [/\btotal\b/gi, "الإجمالي"],
  [/\bopen\b/gi, "مفتوح"],
  [/\bclosed\b/gi, "مغلق"],
  [/\breports?\b/gi, "بلاغات"],
  [/\bpotholes?\b/gi, "حفرة"],
  [/\bleaks?\b/gi, "تسريب"],
  [/\bgarbage\b/gi, "قمامة"],
  [/\bsewage\b/gi, "صرف صحي"],
  [/\bcritical\b/gi, "حرجة"],
  [/\bhigh\b/gi, "عالية"],
  [/\bmedium\b/gi, "متوسطة"],
  [/\blow\b/gi, "منخفضة"]
];
function arOnly(text) {
  let t = String(text == null ? "" : text);
  if (CM.lang !== "ar") return t;
  const refs = [];
  t = t.replace(/MIN-\d{4}-\d{5}/g, (m) => { refs.push(m); return "\u0000" + (refs.length - 1) + "\u0000"; });
  for (const pair of AR_TERMS) t = t.replace(pair[0], pair[1]);
  t = t.replace(/[A-Za-z][A-Za-z'’_-]*/g, "")
       .replace(/[ \t]{2,}/g, " ")
       .replace(/\(\s*[،.]?\s*\)/g, "")
       .replace(/\s+([،.:؛])/g, "$1")
       .replace(/^[ \-–]+/gm, "");
  t = t.replace(/\u0000(\d+)\u0000/g, (_, i) => refs[Number(i)]);
  return t;
}

/* ---------------------------------------------------------------- views */
function show(view) {
  $("loginView").classList.toggle("hidden", view !== "login");
  $("noDeptView").classList.toggle("hidden", view !== "noDept");
  $("dashView").classList.toggle("hidden", view !== "dash");
  $("logoutBtn").classList.toggle("hidden", view !== "dash");
  $("scopeChip").classList.toggle("hidden", view !== "dash");
}

/* ---------------------------------------------------------------- auth */
$("loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("loginBtn").disabled = true;
  const { error } = await sb.auth.signInWithPassword({
    email: $("email").value.trim(), password: $("password").value.trim()
  });
  $("loginBtn").disabled = false;
  if (error) CM.toast(CM.t("login_err"), true);
});

$("logoutBtn").addEventListener("click", async () => {
  await sb.auth.signOut();
  state.rows = []; state.me = null;
  show("login");
});

sb.auth.onAuthStateChange((event, session) => {
  if (event === "SIGNED_OUT") { show("login"); return; }
  // A successful sign-in must land on the dashboard without a manual reload.
  if (event === "SIGNED_IN" && session && !state.booted) boot(session);
});

async function boot(session) {
  state.token = session.access_token;
  $("who").textContent = session.user.email || "";
  $("who").classList.remove("hidden");

  const { data: me, error } = await sb.from("officials")
    .select("role,department_slug,full_name,email,active").eq("user_id", session.user.id).maybeSingle();

  if (error || !me) { show("noDept"); return; }
  state.me = me;
  if (me.role !== "admin" && !me.department_slug) { show("noDept"); return; }
  state.scope = me.role === "admin" ? "city" : me.department_slug;

  const { data: depts } = await sb.from("departments").select("slug,name_ar,name_en,sla_hours").order("sla_hours");
  state.deptList = depts || [];
  state.deptList.forEach((d) => { state.depts[d.slug] = d; });

  const chip = $("scopeChip");
  if (me.role === "admin") {
    chip.textContent = CM.t("scope_city");
  } else {
    const d = state.depts[me.department_slug];
    chip.textContent = d ? CM.deptLabel(d.slug, d.name_ar, d.name_en) : me.department_slug;
  }
  chip.className = "chip brand";

  show("dash");
  wire();
  await loadReports();
  loadBriefing(false);
}

function wire() {
  if (state.booted) return;
  state.booted = true;

  document.querySelectorAll(".tab").forEach((t) => {
    t.addEventListener("click", () => selectTab(t.dataset.tab));
  });
  $("refreshBtn").addEventListener("click", () => { loadReports(); });
  $("briefRefresh").addEventListener("click", () => loadBriefing(true));

  ["fStatus", "fCat", "fBand"].forEach((id) => $(id).addEventListener("change", renderQueue));
  $("fSearch").addEventListener("input", renderQueue);

  $("drawerClose").addEventListener("click", closeDrawer);
  $("scrim").addEventListener("click", closeDrawer);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeDrawer(); });

  // The assistant panel is optional: bind only what this page actually renders.
  const chatForm = $("chatForm");
  if (chatForm) {
    chatForm.addEventListener("submit", (e) => { e.preventDefault(); chatSend($("chatInput").value); });
    $("chatInput").addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); chatSend($("chatInput").value); }
    });
    $("chatInput").addEventListener("input", () => {
      const el = $("chatInput");
      el.style.height = "auto";
      el.style.height = Math.min(el.scrollHeight, 160) + "px";
    });
    $("chatNew").addEventListener("click", chatReset);
    $("chatBody").addEventListener("click", (e) => {
      const ref = e.target.closest("[data-ref]");
      if (ref && ref.dataset.ref) {
        const row = state.rows.find((r) => r.reference === ref.dataset.ref);
        if (row) openDrawer(row);
        return;
      }
      const q = e.target.closest("[data-q]");
      if (q && q.dataset.q) chatSend(q.dataset.q);
    });
    $("chatStarters").addEventListener("click", (e) => {
      const q = e.target.closest("[data-q]");
      if (q && q.dataset.q) chatSend(q.dataset.q);
    });
    chatInit();
  }

  document.addEventListener("cm:lang", () => {
    const chip = $("scopeChip");
    if (state.me) {
      if (state.me.role === "admin") chip.textContent = CM.t("scope_city");
      else {
        const d = state.depts[state.me.department_slug];
        chip.textContent = d ? CM.deptLabel(d.slug, d.name_ar, d.name_en) : state.me.department_slug;
      }
    }
    renderAll();
    if (state.current) openDrawer(state.current, true);
  });
}

function selectTab(tab) {
  state.tab = tab;
  document.querySelectorAll(".tab").forEach((t) => t.setAttribute("aria-selected", String(t.dataset.tab === tab)));
  ["queue", "map", "insights", "assistant"].forEach((p) => {
    $("panel-" + p).classList.toggle("hidden", p !== tab);
  });
  if (tab === "map") renderMap();
  if (tab === "insights") renderInsights();
  if (tab === "assistant") { chatRender(); chatScroll(); }
}

/* ---------------------------------------------------------------- data */
async function loadReports() {
  const { data, error } = await sb.from("reports")
    .select("id,reference,created_at,title,description,category_slug,category_confidence,department_slug,severity,affected_area_m2,lat,lng,address,photo_path,status,priority_score,priority_band,priority_breakdown,ai,duplicate_of,duplicate_score,routed_at,updated_at,resolved_at")
    .order("priority_score", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) { CM.toast(error.message, true); return; }
  state.rows = data || [];
  renderAll();
}

function slaOf(slug) {
  const d = state.depts[slug];
  return d ? Number(d.sla_hours) : 72;
}
function isOpen(r) { return OPEN.indexOf(r.status) !== -1; }
function hoursOpen(r) { return (Date.now() - new Date(r.created_at).getTime()) / 3600000; }
function isOverdue(r) { return isOpen(r) && hoursOpen(r) > slaOf(r.department_slug); }

function metrics() {
  const rows = state.rows;
  const open = rows.filter(isOpen);
  const crit = open.filter((r) => r.priority_band === "critical" || r.priority_band === "high");
  const overdue = open.filter(isOverdue);
  const resolved = rows.filter((r) => r.status === "resolved");
  const avg = rows.length ? rows.reduce((a, r) => a + Number(r.priority_score || 0), 0) / rows.length : 0;
  const lowConf = rows.filter((r) => r.category_confidence != null && Number(r.category_confidence) < 0.55);
  const resolvedHours = resolved.filter((r) => r.resolved_at)
    .map((r) => (new Date(r.resolved_at) - new Date(r.created_at)) / 3600000);
  const avgResolve = resolvedHours.length ? resolvedHours.reduce((a, b) => a + b, 0) / resolvedHours.length : null;
  return { total: rows.length, open, crit, overdue, resolved, avg, lowConf, avgResolve };
}

function renderAll() {
  const stamp = $("lastLoad");
  if (stamp) stamp.textContent = CM.date(new Date().toISOString());
  renderKpis();
  renderQueue();
  if (state.tab === "map") renderMap();
  if (state.tab === "insights") renderInsights();
}

function renderKpis() {
  const m = metrics();
  $("kOpen").textContent = CM.num(m.open.length);
  $("kOpenD").textContent = `${CM.num(m.total)} ${CM.t("k_total")}`;
  $("kCrit").textContent = CM.num(m.crit.length);
  $("kCritD").textContent = `${CM.t("band_critical")} / ${CM.t("band_high")}`;
  $("kOver").textContent = CM.num(m.overdue.length);
  $("kOverD").textContent = CM.t("k_overdue");
  $("kRes").textContent = CM.num(m.resolved.length);
  $("kResD").textContent = m.avgResolve == null ? "—" : `${CM.t("th_avg_hours")}: ${CM.hours(m.avgResolve)}`;
  $("kAvg").textContent = CM.num(m.avg, 2);
  $("kAvgD").textContent = `${m.lowConf.length} ${CM.t("k_ai")}`;
}

/* ---------------------------------------------------------------- queue */
function filterOptions() {
  const cats = Array.from(new Set(state.rows.map((r) => r.category_slug).filter(Boolean))).sort();
  const fs = $("fStatus"), fc = $("fCat"), fb = $("fBand");
  const keepS = fs.value, keepC = fc.value, keepB = fb.value;
  fs.innerHTML = `<option value="">${CM.t("filter_status")}</option>` +
    STATUSES.map((s) => `<option value="${s}">${CM.statusLabel(s)}</option>`).join("");
  fb.innerHTML = `<option value="">${CM.t("filter_band")}</option>` +
    ["critical", "high", "medium", "low"].map((b) => `<option value="${b}">${CM.bandLabel(b)}</option>`).join("");
  fc.innerHTML = `<option value="">${CM.t("filter_cat")}</option>` +
    cats.map((c) => `<option value="${c}">${CM.catLabel(c)}</option>`).join("");
  fs.value = keepS; fc.value = keepC; fb.value = keepB;
}

function visibleRows() {
  const fs = $("fStatus").value, fc = $("fCat").value, fb = $("fBand").value;
  const q = $("fSearch").value.trim().toLowerCase();
  return state.rows.filter((r) =>
    (!fs || r.status === fs) && (!fc || r.category_slug === fc) && (!fb || r.priority_band === fb) &&
    (!q || (r.description || "").toLowerCase().includes(q) || (r.address || "").toLowerCase().includes(q) ||
      (r.reference || "").toLowerCase().includes(q)));
}

function photoUrl(path) {
  return path ? `${CFG.SUPABASE_URL}/storage/v1/object/public/report-photos/${path}` : "";
}

const CAT_GLYPH = { garbage: "●", water: "●", pothole: "●", lighting: "●", safety: "●", sidewalk: "●", traffic: "●", tree: "●", other: "●" };

function card(r) {
  const dept = state.depts[r.department_slug] || {};
  const late = isOverdue(r);
  const sla = slaOf(r.department_slug);
  const ageH = hoursOpen(r);
  const dupeRef = r.duplicate_of ? (state.rows.find((x) => x.id === r.duplicate_of) || {}).reference : null;
  const nearby = (r.priority_breakdown && r.priority_breakdown.nearby_report_count) || 0;
  const media = r.photo_path
    ? `<img src="${photoUrl(r.photo_path)}" alt="" loading="lazy">`
    : `<span class="noimg" aria-hidden="true"></span>`;
  const deptName = CM.esc(CM.deptLabel(r.department_slug, dept.name_ar, dept.name_en));
  const dupeFact = dupeRef
    ? `<span><em>${CM.t("dupe_of")}</em><b class="mono">${CM.esc(dupeRef)}</b></span>` : "";
  return `<article class="qrow edge-${r.priority_band || "low"}" data-id="${r.id}" tabindex="0">
    <div class="q-main">
      <div class="q-head">
        <span class="q-cat">${CM.esc(CM.catLabel(r.category_slug))}</span>
        <span class="q-ref">${CM.esc(r.reference)}</span>
      </div>
      <p class="q-desc">${CM.esc((r.description || "").slice(0, 190))}</p>
      <div class="q-where">${r.address ? CM.esc(r.address) : CM.t("no_address")}</div>
      <div class="q-facts">
        <span><em>${CM.t("t_prio")}</em><b class="${r.priority_band === "critical" || r.priority_band === "high" ? "crit" : ""}">${CM.bandLabel(r.priority_band)} · ${Number(r.priority_score || 0).toFixed(2)}</b></span>
        <span><em>${CM.t("t_dept")}</em><b>${deptName}</b></span>
        ${nearby > 1 ? `<span><em>${CM.t(nearby > 2 ? "nearby_many" : "nearby")}</em><b>${CM.num(nearby)}</b></span>` : ""}
        ${dupeFact}
      </div>
    </div>
    <div class="q-side">
      ${media}
      <span class="q-state status-${r.status}">${CM.statusLabel(r.status)}</span>
      ${!isOpen(r) ? "" : late ? `<span class="q-late">${CM.t("late_by")} ${CM.hours(ageH - sla)}</span>` : `<span class="q-time">${CM.hours(Math.max(0, sla - ageH))} ${CM.t("sla_left")}</span>`}
      <span class="q-time">${CM.date(r.created_at)}</span>
      <button class="btn sec sm rc-open" data-open="${r.id}" type="button">${CM.t("details")}</button>
    </div>
  </article>`;
}

function renderQueue() {
  filterOptions();
  const list = visibleRows();
  $("qCount").textContent = `${CM.num(list.length)} / ${CM.num(state.rows.length)}`;
  $("list").innerHTML = list.length
    ? `<div class="qlist">${list.map(card).join("")}</div>`
    : `<div class="qlist"><div class="empty"><div class="eic">—</div><div>${CM.t("empty")}</div></div></div>`;
}

$("list").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-open]");
  const host = btn || e.target.closest("[data-id]");
  if (!host) return;
  const id = btn ? btn.dataset.open : host.dataset.id;
  const r = state.rows.find((x) => x.id === id);
  if (r) openDrawer(r);
});
$("list").addEventListener("keydown", (e) => {
  if (e.key !== "Enter") return;
  const card = e.target.closest("[data-id]");
  if (card) { const r = state.rows.find((x) => x.id === card.dataset.id); if (r) openDrawer(r); }
});

/* ---------------------------------------------------------------- drawer */
/* Arabic counts need the right plural form; "3 بلاغ" and "3 يوم" read as machine output. */
function arPlural(n, forms) {
  const x = Math.abs(Number(n) || 0);
  if (x === 1) return forms.one;
  if (x === 2) return forms.two;
  if (x >= 3 && x <= 10) return forms.few;
  return forms.many;
}
function openFor(hours) {
  if (hours == null || isNaN(Number(hours))) return "—";
  const h = Number(hours);
  if (CM.lang !== "ar") return CM.hours(h);
  if (h < 1) return "أقل من ساعة";
  if (h < 24) {
    const n = Math.round(h);
    return `${n} ${arPlural(n, { one: "ساعة", two: "ساعتين", few: "ساعات", many: "ساعة" })}`;
  }
  const d = Math.round(h / 24);
  return `${d} ${arPlural(d, { one: "يوم", two: "يومين", few: "أيام", many: "يوم" })}`;
}

function breakdownHtml(b, r) {
  const names = { severity: ["الخطورة", "Severity"], frequency: ["التكرار", "Frequency"],
                  affected_area: ["المساحة", "Area"], time: ["الحداثة", "Recency"] };
  const i = CM.lang === "ar" ? 0 : 1;
  const ar = CM.lang === "ar";
  const sev = r && r.severity != null ? Number(r.severity) : null;
  const nearby = (b && b.nearby_report_count) || 0;
  const area = r && r.affected_area_m2 != null ? Math.round(Number(r.affected_area_m2)) : null;
  // The stored reasons are English strings written at submit time. Read them in English,
  // and in Arabic rebuild the same facts from the numbers so nothing English reaches an official.
  const reasonFor = (k, c) => {
    if (!ar) return c.reason || "";
    if (k === "severity") return sev != null ? `خطورة النوع من قراءة الصورة: ${sev} من 5` : "خطورة النوع من قراءة الصورة";
    if (k === "frequency") return `${nearby} ${arPlural(nearby, { one: "بلاغ", two: "بلاغين", few: "بلاغات", many: "بلاغ" })} في نطاق 300 متر خلال 30 يوم`;
    if (k === "affected_area") return area != null ? `المساحة المقدّرة ${area} م² (الحد الأقصى 1500 م²)` : "المساحة المقدّرة من البلاغ";
    if (k === "time") return "تناقص الحداثة بعد 45 يوم";
    return "";
  };
  return Object.entries(b.components).map(([k, c]) => {
    const n = names[k] || [k, k];
    const pct = Math.round((c.contribution || 0) * 100);
    const reason = reasonFor(k, c);
    return `<div class="bar-row"><span>${n[i]}</span>
      <span class="bar-track"><span class="bar-fill" style="width:${Math.min(100, pct * 3)}%"></span></span>
      <span class="mono">${Number(c.value).toFixed(2)}</span></div>
      ${reason ? `<div class="tiny muted" style="margin:-2px 0 6px 0">${CM.esc(reason)}</div>` : ""}`;
  }).join("");
}

function engineLabel(ai) {
  const e = String((ai && ai.engine) || "");
  const ar = CM.lang === "ar";
  if (e.indexOf("vision-model") === 0) return ar ? "تحليل تلقائي للصورة" : "Automatic photo analysis";
  if (e.indexOf("rules") === 0) return ar ? "تصنيف احتياطي بالكلمات" : "Keyword fallback";
  if (e.indexOf("analysis-failed") === 0) return ar ? "تحليل لم يكتمل" : "Analysis did not finish";
  if (!e) return "—";
  // Anything else is a model identifier: name it by what it does, not by its slug.
  return ar ? "نموذج تحليل الصور" : "Photo analysis model";
}

/* Actors are stored as machine ids ("ai", "citizen", "track:1.2.3.4", the official's email).
   Show them as a person or a process, never as the raw id. */
function actorLabel(a) {
  const v = String(a || "");
  const ar = CM.lang === "ar";
  if (!v) return "—";
  if (v === "ai" || v.indexOf("ai:") === 0) return ar ? "تحليل تلقائي" : "AI analysis";
  if (v === "citizen") return ar ? "المواطن" : "Citizen";
  if (v === "official") return ar ? "المسؤول" : "Official";
  if (v.indexOf("system") === 0) return ar ? "النظام" : "System";
  if (v.indexOf("track:") === 0) return ar ? "متابعة المواطن" : "Citizen tracking";
  return v;
}

const EVENT_LABEL = {
  submitted: ["استلام البلاغ", "Report received"],
  classified: ["تصنيف تلقائي", "Auto-classified"],
  prioritised: ["حساب الأولوية", "Priority computed"],
  routed: ["توجيه للإدارة", "Routed"],
  status_changed: ["تغيير حالة", "Status changed"],
  duplicate_linked: ["ربط ببلاغ سابق", "Duplicate linked"],
  reanalysed: ["إعادة تحليل", "Re-analysis"],
  analysis_failed: ["فشل التحليل", "Analysis failed"],
  track_ok: ["متابعة برقم البلاغ", "Looked up by reference"],
  track_fail: ["محاولة متابعة برقم غير صحيح", "Failed lookup by reference"],
  track_locked: ["محاولة متابعة بدون تحقق", "Lookup blocked, verification missing"],
  reclassified: ["إعادة تصنيف", "Reclassified"]
};
const EVENT_UNKNOWN = ["تحديث على البلاغ", "Update on the report"];

async function openDrawer(r, keepScroll) {
  state.current = r;
  $("drawerTitle").textContent = r.reference;
  const ai = r.ai || {};
  const summary = CM.lang === "ar" ? (ai.summary_ar || "") : (ai.summary_en || ai.summary_ar || "");
  const rationale = CM.lang === "ar" ? (ai.rationale_ar || "") : (ai.rationale_en || ai.rationale_ar || "");
  const img = r.photo_path ? `<img src="${photoUrl(r.photo_path)}" alt="" style="width:100%;max-height:280px;object-fit:cover;border-radius:12px">` : "";
  const dept = state.depts[r.department_slug] || {};
  const i = CM.lang === "ar" ? 0 : 1;

  $("drawerBody").innerHTML = `
    ${img}
    <div class="card pad" style="margin-top:14px">
      <div class="row" style="justify-content:space-between">
        <div class="row tight">
          <span class="chip band-${r.priority_band || "low"}">${CM.bandLabel(r.priority_band)} · ${Number(r.priority_score || 0).toFixed(2)}</span>
          <span class="chip">${CM.esc(CM.catLabel(r.category_slug))}</span>
          <span class="chip status-${r.status}">${CM.statusLabel(r.status)}</span>
        </div>
        <span class="small muted">${CM.date(r.created_at)}</span>
      </div>
      <p class="small" style="margin:12px 0 8px">${CM.esc(r.description || "")}</p>
      <div class="small muted">${CM.esc(r.address || "—")} · <span class="mono">${Number(r.lat).toFixed(4)}, ${Number(r.lng).toFixed(4)}</span></div>
      <div class="small muted" style="margin-top:6px">${CM.t("res_dept")}: <b>${CM.esc(CM.deptLabel(r.department_slug, dept.name_ar, dept.name_en))}</b>
        · ${CM.t("track_eta")}: ${CM.num(slaOf(r.department_slug))} ${CM.lang === "ar" ? "ساعة" : "h"}
        · ${CM.lang === "ar" ? "مفتوح من" : "open for"} ${openFor(hoursOpen(r))}</div>
      <div class="row" style="margin-top:14px;gap:8px">
        <label class="small" style="margin:0;align-self:center" for="dStatus">${CM.t("d_status")}</label>
        <select id="dStatus" style="width:auto;padding:7px 11px">
          ${STATUSES.map((s) => `<option value="${s}" ${r.status === s ? "selected" : ""}>${CM.statusLabel(s)}</option>`).join("")}
        </select>
        <button class="btn ghost sm" id="dReanalyse" type="button">${CM.t("d_reanalyse")}</button>
      </div>
    </div>

    ${ai.engine ? `<div class="card pad" style="margin-top:14px">
      <h4>${CM.t("d_ai")}</h4>
      <div class="small muted" style="margin-bottom:8px">${CM.t("ai_engine")}: ${CM.esc(engineLabel(ai))}
        · ${CM.t("ai_conf")}: ${Math.round((ai.confidence || 0) * 100)}%
        · ${CM.lang === "ar" ? "الخطورة" : "Severity"}: ${ai.severity ?? "—"}
        </div>
      ${summary ? `<div class="note small">${CM.esc(arOnly(summary))}</div>` : ""}
      ${rationale ? `<p class="small muted" style="margin:10px 0 0">${CM.esc(arOnly(rationale))}</p>` : ""}
      ${(ai.urgency_signals || []).length ? `<div class="row tight" style="margin-top:8px">${ai.urgency_signals.map((s) => `<span class="chip">${CM.esc(s)}</span>`).join("")}</div>` : ""}
      ${ai.engine && String(ai.engine).indexOf("analysis-failed") === 0 ? `<p class="small" style="color:var(--crit)">${CM.esc(ai.error || "")}</p>` : ""}
    </div>` : ""}

    <div class="card pad" style="margin-top:14px">
      <h4>${CM.t("d_priority")}</h4>
      <div style="margin-top:10px">${breakdownHtml(r.priority_breakdown, r)}</div>
      <div class="tiny muted" style="margin-top:8px">${CM.lang === "ar" ? "الدرجة = ٠٫٣٥ × الخطورة + ٠٫٢٥ × التكرار + ٠٫٢٠ × المساحة + ٠٫٢٠ × الحداثة = " : "Score = 0.35 × severity + 0.25 × frequency + 0.20 × area + 0.20 × recency = "}<b>${r.priority_breakdown && r.priority_breakdown.score != null ? r.priority_breakdown.score : "—"}</b></div>
    </div>

    <div class="card pad" style="margin-top:14px">
      <h4>${CM.t("d_timeline")}</h4>
      <ul class="timeline" style="margin-top:12px" id="dEvents">
        <li class="muted small">${CM.t("loading")}</li>
      </ul>
    </div>`;

  $("scrim").classList.add("on");
  $("drawer").classList.add("on");
  if (!keepScroll) $("drawer").scrollTop = 0;

  $("dStatus").addEventListener("change", (e) => setStatus(r, e.target.value));
  $("dReanalyse").addEventListener("click", () => reanalyse(r, $("dReanalyse")));
  loadEvents(r);
}

function closeDrawer() {
  $("scrim").classList.remove("on");
  $("drawer").classList.remove("on");
  state.current = null;
}

async function loadEvents(r) {
  const el = $("dEvents");
  if (!el) return;
  const { data, error } = await sb.from("report_events")
    .select("at,actor,kind,detail").eq("report_id", r.id).order("at", { ascending: false }).limit(30);
  if (error || !data) { el.innerHTML = `<li class="muted small">—</li>`; return; }
  const i = CM.lang === "ar" ? 0 : 1;
  el.innerHTML = data.map((e) => {
    const lab = EVENT_LABEL[e.kind] || EVENT_UNKNOWN;
    let extra = "";
    const d = e.detail || {};
    if (e.kind === "status_changed") {
      if (d.to) extra = " → " + CM.statusLabel(d.to);
      else if (d.status) extra = " → " + CM.statusLabel(d.status);
    }
    if (e.kind === "routed") {
      const slug = d.department || d.to || d.department_slug;
      if (slug) {
        const dp = state.depts[slug] || {};
        extra = " → " + CM.esc(CM.deptLabel(slug, dp.name_ar, dp.name_en));
      }
    }
    if (e.kind === "duplicate_linked" && (d.reference || d.duplicate_reference)) {
      extra = " → " + CM.esc(d.reference || d.duplicate_reference);
    }
    return `<li><b>${CM.esc(lab[i])}${extra}</b>
      <div class="small muted">${CM.date(e.at)} · ${CM.esc(actorLabel(e.actor))}</div></li>`;
  }).join("") || `<li class="muted small">—</li>`;
}

async function setStatus(r, status) {
  const patch = { status };
  if (status === "resolved") patch.resolved_at = new Date().toISOString();
  const { error } = await sb.from("reports").update(patch).eq("id", r.id);
  if (error) { CM.toast(error.message, true); return; }
  await sb.from("report_events").insert({
    report_id: r.id, actor: (state.me && state.me.email) || "official", kind: "status_changed", detail: { status }
  });
  r.status = status;
  if (status === "resolved") r.resolved_at = patch.resolved_at;
  CM.toast(CM.t("saved"));
  renderAll();
  openDrawer(r, true);
}

async function reanalyse(r, btn) {
  btn.disabled = true;
  const original = btn.textContent;
  btn.textContent = CM.t("d_analysing");
  try {
    const res = await fetch(CFG.SUBMIT_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: CFG.SUPABASE_KEY, Authorization: "Bearer " + state.token },
      body: JSON.stringify({ action: "reanalyse", report_id: r.id })
    });
    const out = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(out.error || res.status);
    await loadReports();
    const fresh = state.rows.find((x) => x.id === r.id);
    if (fresh) openDrawer(fresh, true);
    CM.toast(CM.lang === "ar" ? "تم التحليل من جديد" : "Analysis re-run");
  } catch (err) {
    CM.toast(CM.lang === "ar" ? "إعادة التحليل ماحصلتش، جرّب تاني" : "The re-run failed, try again", true);
    btn.disabled = false;
    btn.textContent = original;
  }
}

/* ---------------------------------------------------------------- map */
function renderMap() {
  if (!state.map) {
    state.map = L.map("map", { scrollWheelZoom: true }).setView([CFG.CITY.lat, CFG.CITY.lng], CFG.CITY.zoom);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19, attribution: "© OpenStreetMap"
    }).addTo(state.map);
  }
  state.markers.forEach((m) => state.map.removeLayer(m));
  state.markers = state.rows.map((r) => {
    const c = BAND_COLOR[r.priority_band] || BAND_COLOR.low;
    const m = L.circleMarker([r.lat, r.lng], {
      radius: r.priority_band === "critical" ? 9 : 7, color: "#fff", weight: 2, fillColor: c, fillOpacity: .9
    }).addTo(state.map);
    m.bindPopup(`<b>${CM.esc(r.reference)}</b><br>${CM.esc(CM.catLabel(r.category_slug))}<br>
      ${CM.bandLabel(r.priority_band)} · ${CM.statusLabel(r.status)}<br>
      <span style="color:#666">${CM.esc((r.address || "").slice(0, 60))}</span>`);
    m.on("click", () => openDrawer(r));
    return m;
  });
  setTimeout(() => state.map.invalidateSize(), 120);
  setTimeout(() => state.map.invalidateSize(), 500);
}

/* ---------------------------------------------------------------- insights */
function renderInsights() {
  const rows = state.rows;

  const byCat = {};
  rows.forEach((r) => { const k = r.category_slug || "other"; byCat[k] = (byCat[k] || 0) + 1; });
  $("cCats").innerHTML = CM.bars(
    Object.entries(byCat).sort((a, b) => b[1] - a[1]).slice(0, 8)
      .map(([k, v]) => ({ label: CM.catLabel(k), value: v }))
  );

  const byStatus = STATUSES.map((s) => ({ key: s, label: CM.statusLabel(s), value: rows.filter((r) => r.status === s).length, color: STATUS_COLOR[s] }));
  const total = rows.length || 1;
  $("cStatus").innerHTML = CM.donut(byStatus.filter((s) => s.value));
  $("cStatusLegend").innerHTML = byStatus.map((s) =>
    `<div class="row tight small"><i style="width:9px;height:9px;border-radius:3px;background:${s.color};display:inline-block"></i>
      <span>${s.label}</span><b class="mono" style="margin-inline-start:auto">${s.value}</b>
      <span class="muted">${Math.round(s.value / total * 100)}%</span></div>`).join("");

  const days = [];
  for (let d = 13; d >= 0; d--) {
    const day = new Date(Date.now() - d * 86400000);
    const key = day.toISOString().slice(0, 10);
    days.push({ key, n: rows.filter((r) => (r.created_at || "").slice(0, 10) === key).length });
  }
  const maxDay = Math.max.apply(null, days.map((d) => d.n).concat([1]));
  $("cTrend").innerHTML = CM.sparkline(days.map((d) => d.n), 320, 56) +
    `<div class="row small muted" style="justify-content:space-between;margin-top:6px">
      <span>${CM.day(days[0].key)}</span>
      <span>${CM.lang === "ar" ? "أقصى يوم" : "peak"}: ${maxDay}</span>
      <span>${CM.day(days[days.length - 1].key)}</span></div>`;

  const resByCat = {};
  rows.filter((r) => r.resolved_at).forEach((r) => {
    const k = r.category_slug || "other";
    const h = (new Date(r.resolved_at) - new Date(r.created_at)) / 3600000;
    (resByCat[k] = resByCat[k] || []).push(h);
  });
  const resRows = Object.entries(resByCat).map(([k, arr]) => ({
    label: CM.catLabel(k), value: arr.reduce((a, b) => a + b, 0) / arr.length
  })).sort((a, b) => b.value - a.value).slice(0, 8);
  $("cResolve").innerHTML = resRows.length
    ? CM.bars(resRows, { format: (v) => CM.num(v, 1) })
    : `<div class="muted small">${CM.t("empty")}</div>`;

  const deptRows = state.deptList.map((d) => {
    const rs = rows.filter((r) => r.department_slug === d.slug);
    const open = rs.filter(isOpen);
    const over = rs.filter(isOverdue);
    const done = rs.filter((r) => r.resolved_at);
    const avgH = done.length ? done.reduce((a, r) => a + (new Date(r.resolved_at) - new Date(r.created_at)) / 3600000, 0) / done.length : null;
    return { d, total: rs.length, open: open.length, over: over.length, avgH };
  }).sort((a, b) => b.open - a.open);
  $("tDepts").innerHTML = deptRows.map((x) => `<tr>
    <td><b>${CM.esc(CM.deptLabel(x.d.slug, x.d.name_ar, x.d.name_en))}</b></td>
    <td class="mono">${CM.num(x.d.sla_hours)}${CM.lang === "ar" ? " س" : "h"}</td>
    <td class="mono">${CM.num(x.total)}</td>
    <td class="mono">${CM.num(x.open)}</td>
    <td class="mono" style="${x.over ? "color:var(--crit);font-weight:700" : ""}">${CM.num(x.over)}</td>
    <td class="mono">${x.avgH == null ? "—" : CM.num(x.avgH, 1)}</td>
  </tr>`).join("");

  const cells = {};
  rows.forEach((r) => {
    const key = `${Number(r.lat).toFixed(3)},${Number(r.lng).toFixed(3)}`;
    (cells[key] = cells[key] || []).push(r);
  });
  const hot = Object.values(cells).filter((g) => g.length > 1)
    .sort((a, b) => b.length - a.length).slice(0, 6);
  $("cHot").innerHTML = hot.length ? `<div class="stack">${hot.map((g) => {
    const r0 = g[0];
    return `<div class="row" style="justify-content:space-between;border-bottom:1px solid var(--line-2);padding-bottom:8px">
      <div><b class="mono">${g.length}×</b> ${CM.esc(CM.catLabel(r0.category_slug))}
        <div class="small muted">${CM.esc(r0.address || `${Number(r0.lat).toFixed(4)}, ${Number(r0.lng).toFixed(4)}`)}</div></div>
      <button class="btn quiet sm" type="button" data-hot="${CM.esc(Number(r0.lat).toFixed(3) + "," + Number(r0.lng).toFixed(3))}">${CM.t("details")}</button>
    </div>`;
  }).join("")}</div>` : `<div class="muted small">${CM.t("empty")}</div>`;

  document.querySelectorAll("[data-hot]").forEach((b) => {
    b.addEventListener("click", () => {
      const r = state.rows.find((x) => Number(x.lat).toFixed(3) + "," + Number(x.lng).toFixed(3) === b.dataset.hot);
      if (r) openDrawer(r);
    });
  });
}

/* ---------------------------------------------------------------- AI */
const CHAT_URL = CFG.SUPABASE_URL + "/functions/v1/civicmind-chat";

async function aiCall(payload, url) {
  const res = await fetch(url || CFG.AI_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: CFG.SUPABASE_KEY, Authorization: "Bearer " + state.token },
    body: JSON.stringify(payload)
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || ("HTTP " + res.status));
  return body;
}

async function loadBriefing(refresh) {
  const body = $("briefBody");
  body.innerHTML = `<div class="small muted">${CM.t("ai_generating")}</div>
    <div class="skeleton" style="width:95%;margin-top:10px"></div>
    <div class="skeleton" style="width:80%;margin-top:10px"></div>`;
  try {
    const out = await aiCall({ action: "briefing", refresh: !!refresh });
    renderBriefing(out);
  } catch (err) {
    // The brief is a convenience, not the page: say it plainly and keep the assistant,
    // which is a separate service and usually still works.
    const ar = CM.lang === "ar";
    body.innerHTML = `<div class="chat-fail"><p>${ar
      ? "الموجز مش متاح دلوقتي. الأرقام فوق محدّثة من سجل البلاغات، والطابور شغال عادي."
      : "The brief is unavailable right now. The numbers above come straight from the report log, and the queue is unaffected."}</p></div>`;
  }
}

function renderBriefing(out) {
  const lang = CM.lang === "ar" ? "ar" : "en";
  if (!out.body || !out.body[lang]) {
    if (!state.briefRetry) { state.briefRetry = true; loadBriefing(true); return; }
  }
  const b = (out.body && (out.body[lang] || out.body.ar)) || {};
  const snap = out.snapshot || {};
  const ov = (snap.overview_7d && snap.overview_7d.rows && snap.overview_7d.rows[0]) || {};
  const sla = (snap.sla_risk && snap.sla_risk.rows) || [];
  const crit = (snap.critical_open && snap.critical_open.rows) || [];
  const chips = [
    ov.total != null ? `${ov.total} ${CM.lang === "ar" ? "بلاغ في ٧ أيام" : "reports / 7d"}` : null,
    ov.open != null ? `${ov.open} ${CM.t("k_open")}` : null,
    ov.critical_open != null ? `${ov.critical_open} ${CM.t("band_critical")}` : null,
    state.rows.filter(isOverdue).length ? `${state.rows.filter(isOverdue).length} ${CM.t("k_overdue")}` : null,
    ov.avg_resolve_hours != null ? `${ov.avg_resolve_hours} ${CM.lang === "ar" ? "ساعة متوسط الحل" : "h avg resolve"}` : null
  ].filter(Boolean);

  $("briefStamp").textContent = (out.cached ? CM.t("ai_cached") + " · " : "") +
    (out.created_at ? CM.date(out.created_at) : "");

  $("briefBody").innerHTML = `
    <h4 dir="auto">${bidiRefs(CM.esc(arOnly(b.headline || "")))}</h4>
    <p class="small" style="margin:0" dir="auto">${bidiRefs(CM.esc(arOnly(b.summary || "")))}</p>
    ${(b.actions || []).length ? `<ul class="ai-actions">${b.actions.map((a) => `<li dir="auto">${bidiRefs(CM.esc(arOnly(a)))}</li>`).join("")}</ul>` : ""}
    ${crit.length ? `<div class="row tight" style="margin-top:10px">${crit.slice(0, 3).map((c) => `<span class="chip band-${c.band || "high"}">${CM.esc(c.reference)} · ${CM.esc(CM.catLabel(c.category))}</span>`).join("")}</div>` : ""}`;
}

/* ---------------------------------------------------------------- assistant */
const CHAT = { messages: [], lastRefs: [], busy: false, starters: [], all: [], scope: null, loaded: false };

/* keep MIN-…-… tokens intact inside Arabic sentences (no mid-token line breaks, no flipped order) */
function bidiRefs(html) {
  return String(html).replace(/(MIN-\d{4}-\d{5})/g, '<bdi class="rt">$1</bdi>');
}

function chatKey() { return "cm_chat_" + ((state.me && (state.me.email || state.me.role)) || "anon"); }
function chatLoad() {
  try { const raw = JSON.parse(localStorage.getItem(chatKey()) || "[]"); CHAT.messages = Array.isArray(raw) ? raw : []; }
  catch { CHAT.messages = []; }
}
function chatSave() {
  try { localStorage.setItem(chatKey(), JSON.stringify(CHAT.messages.slice(-24))); } catch { /* storage full or blocked */ }
}

function chatBold(t) {
  return t.replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")
    // keep Latin references left-to-right inside Arabic text so punctuation stays put
    .replace(/\bMIN-\d{4}-\d{5}\b/g, '<span dir="ltr" class="ref-inline">$&</span>');
}

// Render the model's plain text: paragraphs plus "- " bullets. Escaped first.
function chatText(text) {
  const lines = CM.esc(arOnly(text || "")).split(/\n+/);
  let out = "", inList = false;
  lines.forEach((raw) => {
    const line = raw.trim();
    const bullet = line.match(/^[-•*]\s+(.*)$/);
    if (bullet) {
      if (!inList) { out += "<ul>"; inList = true; }
      out += "<li>" + chatBold(bullet[1]) + "</li>";
    } else {
      if (inList) { out += "</ul>"; inList = false; }
      if (line) out += "<p>" + chatBold(line) + "</p>";
    }
  });
  if (inList) out += "</ul>";
  return out;
}

function chatRefHtml(r) {
  const row = state.rows.find((x) => x.reference === r.reference);
  const cat = row ? CM.catLabel(row.category_slug) : "";
  return `<button class="chat-ref" type="button" data-ref="${CM.esc(r.reference)}"${row ? "" : " disabled"}>
      <span class="cr-top"><b class="mono">${CM.esc(r.reference)}</b>${row ? `<i class="chip band-${CM.esc(row.priority_band)}">${CM.esc(CM.bandLabel(row.priority_band))}</i>` : ""}</span>
      ${cat ? `<span class="cr-cat">${CM.esc(cat)}</span>` : ""}
      ${r.note ? `<span class="cr-why">${CM.esc(r.note)}</span>` : ""}
    </button>`;
}

function chatBubble(m) {
  if (m.role === "user") {
    return `<div class="msg me"><div class="bubble" dir="auto">${chatText(m.text)}</div></div>`;
  }
  const refs = (m.refs || []).length
    ? `<div class="chat-refs"><span class="lbl">${CM.t("chat_refs")}</span><div class="ref-grid">${m.refs.map(chatRefHtml).join("")}</div></div>`
    : "";
  const follow = (m.followups || []).length
    ? `<div class="chat-follow"><span class="lbl">${CM.t("chat_follow")}</span><div class="fu-row">${m.followups
        .map((f) => `<button type="button" class="follow" data-q="${CM.esc(f)}">${CM.esc(f)}</button>`).join("")}</div></div>`
    : "";
  return `<div class="msg ai"><span class="ava" aria-hidden="true">◈</span><div class="bubble" dir="auto">${chatText(m.text)}${refs}${follow}</div></div>`;
}

function chatScroll() {
  const body = $("chatBody");
  if (body) body.scrollTop = body.scrollHeight;
}

function chatRender() {
  const body = $("chatBody");
  if (!body) return;
  if (!CHAT.messages.length) {
    body.innerHTML = `<div class="chat-welcome"><span class="ava big" aria-hidden="true">◈</span>
      <p dir="auto">${CM.esc(CM.t("chat_welcome"))}</p></div>`;
  } else {
    body.innerHTML = CHAT.messages.map(chatBubble).join("");
  }
  if (CHAT.busy) {
    body.insertAdjacentHTML("beforeend",
      `<div class="msg ai typing"><span class="ava" aria-hidden="true">◈</span><div class="bubble"><span class="dots"><i></i><i></i><i></i></span><span class="small muted">${CM.esc(CM.t("chat_thinking"))}</span></div></div>`);
  }
  if (CHAT.pending) body.insertAdjacentHTML("beforeend", chatProposalCard(CHAT.pending));
  if (CHAT.changes && CHAT.changes.length) body.insertAdjacentHTML("beforeend", chatChangeCard(CHAT.changes));
  chatScroll();
  renderStarters();
}

function statusLabel(st) {
  const map = { new: "st_new", assigned: "st_assigned", in_progress: "st_in_progress", resolved: "st_resolved", rejected: "st_rejected" };
  return CM.t(map[st] || "t_status");
}

function chatProposalCard(p) {
  const ar = CM.lang === "ar";
  const target = statusLabel(p.status);
  const rows = (p.items || []).map((it) =>
    `<li><span class="mono">${CM.esc(it.reference)}</span> · ${CM.esc(CM.catLabel(it.category))} · ${CM.esc(statusLabel(it.from))} ← <b>${CM.esc(target)}</b></li>`).join("");
  return `<div class="act-card" data-role="proposal">
    <div class="act-h">${ar ? "تغيير محتاج تأكيدك" : "Change waiting for your confirmation"}</div>
    <ul class="act-list">${rows}</ul>
    <div class="row tight">
      <button type="button" class="btn sm" data-act="apply">${ar ? "أكّد التغيير" : "Confirm change"}</button>
      <button type="button" class="btn ghost sm" data-act="cancel">${ar ? "إلغاء" : "Cancel"}</button>
    </div>
  </div>`;
}

function chatChangeCard(items) {
  const ar = CM.lang === "ar";
  const rows = items.map((it) =>
    `<li><span class="mono">${CM.esc(it.reference)}</span> · ${CM.esc(statusLabel(it.from))} ← <b>${CM.esc(statusLabel(it.to))}</b>
      <a href="#" data-act="open" data-id="${CM.esc(it.id)}">${ar ? "افتح البلاغ" : "Open report"}</a></li>`).join("");
  return `<div class="act-card done" data-role="change">
    <div class="act-h">${ar ? "تم التغيير — مسجّل باسمك في سجل البلاغ" : "Changed — recorded under your name in the report history"}</div>
    <ul class="act-list">${rows}</ul>
    <div class="row tight"><button type="button" class="btn ghost sm" data-act="undo">${ar ? "تراجع" : "Undo"}</button></div>
  </div>`;
}

function renderStarters() {
  const box = $("chatStarters");
  if (!box) return;
  const show = !CHAT.messages.length && CHAT.starters.length;
  box.classList.toggle("hidden", !show);
  if (!show) { box.innerHTML = ""; return; }
  box.innerHTML = CHAT.starters
    .map((q) => `<button type="button" class="starter" data-q="${CM.esc(q)}">${CM.esc(q)}</button>`).join("");
}

function chatPush(msg) {
  CHAT.messages.push(msg);
  if (CHAT.messages.length > 24) CHAT.messages = CHAT.messages.slice(-24);
  chatSave();
  chatRender();
}

async function chatSend(text) {
  const question = (text || "").trim();
  if (!question || CHAT.busy) return;
  CHAT.busy = true;
  $("chatInput").value = "";
  $("chatInput").style.height = "auto";
  chatPush({ role: "user", text: question });
  const history = CHAT.messages.filter((m) => m.role === "user" || (m.role === "ai" && m.text))
    .map((m) => ({ role: m.role === "ai" ? "assistant" : "user", content: m.text }));
  // acting: name the change, ask, then write
  try {
    const p = await aiCall({
      action: "propose", message: question, lang: CM.lang,
      current_report_id: state.current ? state.current.id : null
    }, CHAT_URL);
    const proposal = p && p.proposal ? p.proposal : null;
    if (proposal && proposal.ambiguous) {
      CHAT.busy = false;
      chatPush({ role: "ai", text: CM.lang === "ar" ? proposal.question_ar : proposal.question_en, refs: [], followups: [] });
      return;
    }
    if (proposal && proposal.items && proposal.items.length) {
      CHAT.busy = false;
      CHAT.pending = proposal;
      CHAT.changes = null;
      chatRender();
      return;
    }
  } catch (_) { /* proposing is best-effort; a plain answer still works */ }

  try {
    const out = await aiCall({ action: "chat", messages: history, last_refs: CHAT.lastRefs, lang: CM.lang }, CHAT_URL);
    const reply = out.reply || {};
    CHAT.lastRefs = (reply.refs || []).map((r) => r.reference);
    CHAT.busy = false;
    chatPush({ role: "ai", text: reply.text || "", refs: reply.refs || [], followups: reply.followups || [] });
  } catch (err) {
    const code = String(err.message || err);
    CHAT.busy = false;
    chatPush({ role: "ai", text: code === "too_many_questions" ? CM.t("chat_limit") : CM.t("chat_err"), refs: [], followups: [] });
  } finally {
    $("chatSend").disabled = false;
  }
}

async function chatApply() {
  const p = CHAT.pending;
  if (!p) return;
  CHAT.pending = null;
  CHAT.busy = true;
  chatRender();
  try {
    const out = await aiCall({ action: "apply", items: p.items, status: p.status, lang: CM.lang }, CHAT_URL);
    CHAT.busy = false;
    CHAT.changes = out.applied || [];
    chatRender();
    loadReports();
  } catch (err) {
    CHAT.busy = false;
    chatPush({ role: "ai", text: CM.t("chat_err"), refs: [], followups: [] });
  }
}

async function chatUndo() {
  if (!CHAT.changes || !CHAT.changes.length) return;
  const items = CHAT.changes.map((c) => ({ id: c.id, from: c.from }));
  CHAT.busy = true;
  chatRender();
  try {
    const out = await aiCall({ action: "undo", items, lang: CM.lang }, CHAT_URL);
    CHAT.busy = false;
    CHAT.changes = null;
    chatRender();
    const ar = CM.lang === "ar";
    chatPush({ role: "ai", text: ar ? "رجّعت الحالة زي ما كانت، والتغييرين مسجّلين في سجل البلاغ." : "Reverted to the previous status; both changes are in the report history.", refs: [], followups: [] });
    loadReports();
  } catch (err) {
    CHAT.busy = false;
    chatPush({ role: "ai", text: CM.t("chat_err"), refs: [], followups: [] });
  }
}

function chatLocalise() {
  const lang = CM.lang === "ar" ? "ar" : "en";
  CHAT.starters = (CHAT.all || []).map((x) => x[lang]).filter(Boolean);
  if (CHAT.scope && $("chatScope")) $("chatScope").textContent = CHAT.scope[lang] || "";
  renderStarters();
}

function chatUnavailable() {
  // A failed first call must not take the assistant away: show the real state and a retry.
  const ar = CM.lang === "ar";
  $("chatBody").innerHTML = `<div class="chat-fail">
    <p>${ar ? "تعذّر الوصول للمساعد دلوقتي — الاتصال بالخدمة ما رجعش. البلاغات شغالة عادي." : "The assistant could not be reached just now. The reports queue is unaffected."}</p>
    <button type="button" class="btn sec sm" data-act="retry">${ar ? "جرّب تاني" : "Try again"}</button>
  </div>`;
  renderStarters();
}

async function chatInit(attempt) {
  chatLoad();
  chatRender();
  if (CHAT.loaded) return;
  try {
    const out = await aiCall({ action: "starter" }, CHAT_URL);
    CHAT.loaded = true;
    CHAT.all = out.starters || [];
    CHAT.scope = { ar: out.scope_ar || "", en: out.scope_en || "" };
    chatLocalise();
    document.addEventListener("cm:lang", chatLocalise);
  } catch (err) {
    if (!attempt) { setTimeout(() => chatInit(1), 1400); return; }
    chatUnavailable();
  }
}

document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-act]");
  if (!b) return;
  const act = b.getAttribute("data-act");
  if (act === "apply") { e.preventDefault(); chatApply(); }
  else if (act === "cancel") { e.preventDefault(); CHAT.pending = null; chatRender(); }
  else if (act === "undo") { e.preventDefault(); chatUndo(); }
  else if (act === "open") { e.preventDefault(); const row = state.rows.find((x) => x.id === b.getAttribute("data-id")); if (row) openDrawer(row); }
  else if (act === "retry") { e.preventDefault(); $("chatBody").innerHTML = ""; chatInit(1); }
});

function chatReset() {
  CHAT.messages = []; CHAT.lastRefs = []; CHAT.busy = false;
  chatSave(); chatRender();
  $("chatInput").focus();
}

/* ---------------------------------------------------------------- start */
sb.auth.getSession().then(({ data }) => {
  if (data && data.session) boot(data.session);
  else show("login");
});
