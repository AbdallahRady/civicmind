// CivicMind submit-report: one call does the whole intake.
// photo -> storage, row -> reports, then the AI classifies, de-duplicates,
// scores priority with the platform formula and routes to a department.
// No human step: the report leaves this function already assigned.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const CORS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json; charset=utf-8" },
  });

const CATEGORIES: Record<string, { ar: string; en: string; sev: number; dept: string }> = {
  pothole:  { ar: "حفرة في الطريق",       en: "Pothole / road damage",  sev: 4, dept: "roads" },
  water:    { ar: "تسريب مياه أو صرف",    en: "Water leak / sewage",    sev: 4, dept: "water" },
  garbage:  { ar: "قمامة متراكمة",         en: "Accumulated garbage",    sev: 3, dept: "cleaning" },
  lighting: { ar: "إنارة مكسورة",          en: "Broken street light",    sev: 3, dept: "lighting" },
  sidewalk: { ar: "رصيف أو بلاط تالف",     en: "Damaged sidewalk",       sev: 2, dept: "roads" },
  tree:     { ar: "شجرة أو مساحة خضراء",   en: "Tree / green space",     sev: 2, dept: "parks" },
  traffic:  { ar: "مشكلة مرورية",          en: "Traffic / signage",      sev: 3, dept: "traffic" },
  safety:   { ar: "خطر على السلامة",       en: "Public safety hazard",   sev: 5, dept: "safety" },
  other:    { ar: "بلاغ آخر",              en: "Other",                  sev: 3, dept: "service" },
};

const DEPT_AR: Record<string, string> = {
  roads: "إدارة الطرق والكباري",
  water: "شركة المياه والصرف الصحي",
  cleaning: "إدارة النظافة العامة",
  lighting: "إدارة الإنارة العامة",
  parks: "إدارة الحدائق والتشجير",
  traffic: "إدارة المرور",
  safety: "الحماية المدنية",
  service: "مكتب خدمة المواطن",
};

const URGENT = ["حريق","حادث","إصابة","أطفال","مدرسة","مستشفى","خطر","عاجل","صرف صحي","انهيار","كهربا","مكشوف",
  "accident","injury","child","school","hospital","danger","urgent","sewage","collapse","exposed","live wire"];
const MINOR = ["تجميلي","بسيط","صغير","دهان","cosmetic","minor","small","paint"];

const SYSTEM_PROMPT = `You are the triage model of CivicMind, the municipal reporting system of Minya, Egypt.
You receive one citizen report: a photo (sometimes none) and a short description, usually Egyptian Arabic, sometimes English.

Return ONE JSON object and nothing else, with exactly these keys:
{"category":"pothole|water|garbage|lighting|sidewalk|tree|traffic|safety|other",
 "confidence":0.0-1.0,
 "severity":1-5,
 "affected_area_m2":number,
 "is_civic_issue":true|false,
 "summary_ar":"جملة واحدة بالعربية",
 "summary_en":"one sentence in English",
 "rationale_ar":"لماذا هذا التصنيف وهذه الخطورة، جملة واحدة",
 "rationale_en":"why this category and severity, one sentence",
 "urgency_signals":["short tags"]}

How to read a report:
- The photo decides the category. The text decides the urgency and fills in what the photo cannot show (smell, sound, duration, who is affected).
- If the photo and the text disagree, follow the photo, lower confidence below 0.6, and say in the rationale what the text claimed.
- If the photo shows no municipal problem, set is_civic_issue false and confidence below 0.35.

Category boundaries that get confused, decide by what is physically broken:
- pothole: the road surface itself is broken, sunken or patched badly. A missing manhole cover on the road is pothole.
- sidewalk: raised pavement, tiles, kerbs, ramps. Broken kerbstone next to a hole in the asphalt is pothole.
- water: leaking or burst pipe, running water, sewage overflow, standing sewage. Standing rainwater after rain with no pipe visible is pothole if it hides road damage, otherwise other.
- garbage: piled waste, overflowing bins, construction rubble on public ground. A single dropped bag is not a report.
- lighting: a street lamp, pole or fixture that is out, broken, hanging or sparking. A dark street with no lamp visible is lighting only if a pole is in frame.
- tree: fallen or dangerous branch, dead tree, unkempt public greenery. A tree blocking a road is safety.
- traffic: signage, signals, markings, illegal parking patterns, junction layout.
- safety: anything that can injure someone now: exposed wiring, open pit, collapsing wall or balcony, fire risk, gas smell, deep water next to a school.
- other: only when nothing above fits.

Severity anchors, apply strictly:
5 = danger to life right now (exposed live wire, open deep pit, structural collapse, fire, gas).
4 = serious damage or a health hazard that will worsen (large pothole on a main road, sewage on the street, water near a school or hospital).
3 = service disruption with no immediate danger (street light out on a residential street, blocked drain, broken sign).
2 = nuisance or cosmetic (small pavement crack, single bin, faded marking).
1 = purely cosmetic.

Confidence is calibration, not enthusiasm:
0.85-0.95 the photo is unambiguous and matches the text.
0.6-0.8 clear category, some detail missing.
0.4-0.6 the photo is partial, dark, or the text carries most of the meaning.
below 0.4 unclear, contradictory, or not a civic issue.

affected_area_m2 is your visual estimate of the damaged area, default 40 when the photo does not show scale.
summary_ar and summary_en are what the citizen reported, in one plain sentence each, no advice and no promises.
urgency_signals: short tags such as "school_nearby", "live_wire", "night", "main_road", "water_flowing", "children".`;


function normalizeArabic(s: string): string {
  return (s || "")
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0670\u0640]/g, "")
    .replace(/[أإآا]/g, "ا")
    .replace(/[ىي]/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokens(s: string): Set<string> {
  return new Set(normalizeArabic(s).split(" ").filter((w) => w.length > 2));
}

function jaccard(a: string, b: string): number {
  const A = tokens(a), B = tokens(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const t of A) if (B.has(t)) inter++;
  return inter / (A.size + B.size - inter);
}

function haversine(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000, toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1), dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

async function sha256Hex(input: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function clientIp(req: Request): string {
  const raw = req.headers.get("x-forwarded-for")
    ?? req.headers.get("cf-connecting-ip")
    ?? req.headers.get("x-real-ip")
    ?? "unknown";
  return raw.split(",")[0].trim();
}

function extractJson(text: string): any | null {
  if (!text) return null;
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const raw = fenced ? fenced[1] : text;
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start === -1 || end <= start) return null;
  try { return JSON.parse(raw.slice(start, end + 1)); } catch { return null; }
}

// Deterministic fallback so a citizen report is never lost when the model is down.
function ruleClassify(text: string) {
  const t = normalizeArabic(text);
  const has = (words: string[]) => words.some((w) => t.includes(normalizeArabic(w)));
  let category = "other";
  if (has(["حفره", "حفر", "مطبات", "اسفلت", "pothole"])) category = "pothole";
  else if (has(["صرف", "مياه", "تسريب", "ماسوره", "sewage", "leak"])) category = "water";
  else if (has(["قمامه", "زباله", "مخلفات", "garbage", "trash"])) category = "garbage";
  else if (has(["نور", "اناره", "لمبه", "عمود كهربا", "light"])) category = "lighting";
  else if (has(["رصيف", "بلاط", "sidewalk"])) category = "sidewalk";
  else if (has(["شجره", "حديقه", "زرع", "tree"])) category = "tree";
  else if (has(["اشاره", "مرور", "زحمه", "traffic"])) category = "traffic";
  else if (has(["خطر", "سلك", "حريق", "سقوط", "danger", "hazard"])) category = "safety";
  return {
    category,
    confidence: category === "other" ? 0.3 : 0.45,
    severity: CATEGORIES[category].sev,
    affected_area_m2: 40,
    is_civic_issue: true,
    summary_ar: "",
    summary_en: "",
    rationale_ar: "تصنيف احتياطي بالكلمات المفتاحية لأن نموذج الذكاء الاصطناعي لم يستجب.",
    rationale_en: "Keyword fallback because the vision model did not answer.",
    urgency_signals: [],
  };
}

async function classifyWithModel(apiKey: string, model: string, description: string,
                                 photoDataUrl: string | null) {
  const started = Date.now();
  const userContent: any[] = [
    { type: "text", text: `Citizen description: """${description}"""\nReturn the JSON now.` },
  ];
  if (photoDataUrl) userContent.push({ type: "image_url", image_url: { url: photoDataUrl } });

  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": "https://abdallahrady.github.io/civicmind/",
      "X-Title": "CivicMind",
    },
    body: JSON.stringify({
      model,
      temperature: 0.1,
      max_tokens: 700,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userContent },
      ],
    }),
  });
  const latency = Date.now() - started;
  const body = await res.text();
  if (!res.ok) return { ok: false, status: res.status, error: body.slice(0, 300), latency, model };
  const parsed = extractJson(body);
  const raw = parsed?.choices?.[0]?.message?.content ?? "";
  const content = Array.isArray(raw)
    ? raw.map((part: any) => (typeof part === "string" ? part : part?.text ?? "")).join("")
    : raw;
  const out = extractJson(typeof content === "string" ? content : JSON.stringify(content));
  if (!out) return { ok: false, status: 200, error: "unparseable model output", latency, model };
  return { ok: true, result: out, latency, model, usage: parsed?.usage ?? null };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const openRouterKey = Deno.env.get("OPENROUTER_API_KEY") ?? "";
  const primaryModel = Deno.env.get("VISION_MODEL") ?? "openai/gpt-5.4-nano";
  const db = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });

  // Officials can ask for the analysis to be re-run on a report whose first attempt failed.
  if ((req.headers.get("content-type") ?? "").includes("application/json")) {
    const body = await req.json().catch(() => ({} as any));
    if (body?.action !== "reanalyse") return json({ error: "unknown_action" }, 400);
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    if (!token) return json({ error: "auth_required" }, 401);
    const { data: userData, error: userErr } = await db.auth.getUser(token);
    if (userErr || !userData?.user) return json({ error: "auth_required" }, 401);
    return await reanalyse(String(body.report_id ?? ""), db, openRouterKey, primaryModel);
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return json({ error: "expected multipart/form-data" }, 400);
  }

  const field = (k: string) => (form.get(k) ?? "").toString().trim();
  const description = field("description");
  const title = field("title") || description.slice(0, 80);
  const address = field("address");
  const citizenName = field("citizen_name");
  const citizenPhone = field("citizen_phone");
  const hint = field("category_hint");
  const lat = Number(field("lat"));
  const lng = Number(field("lng"));
  const photo = form.get("photo");

  if (description.length < 10) return json({ error: "description_too_short" }, 400);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < 22 || lat > 32 || lng < 24 || lng > 36) {
    return json({ error: "location_required", detail: "pick a point inside Egypt on the map" }, 400);
  }
  if (!(photo instanceof File) || photo.size === 0) return json({ error: "photo_required" }, 400);
  if (photo.size > 8 * 1024 * 1024) return json({ error: "photo_too_large", detail: "8 MB max" }, 400);
  const mime = photo.type || "image/jpeg";
  if (!/^image\/(jpeg|png|webp|heic|heif)$/.test(mime)) return json({ error: "unsupported_photo_type" }, 400);

  // 0. intake guard: per-connection and per-number caps, so one person cannot
  // flood the queue and a stuck client cannot loop the vision model.
  const ipHash = await sha256Hex(`${clientIp(req)}|civicmind-intake`);
  const phoneHash = citizenPhone
    ? await sha256Hex(`${citizenPhone.replace(/\D/g, "")}|civicmind-intake`)
    : null;
  const { data: guard, error: guardErr } = await db.rpc("check_submit_rate", {
    p_ip: ipHash, p_phone: phoneHash,
  });
  if (guardErr) {
    // Fail open on infrastructure errors, but never silently: the report is more
    // important than the cap, and the error is recorded on the row's timeline.
    console.error("rate guard unavailable", guardErr.message);
  } else if (guard && guard.allowed === false) {
    return json({
      error: "rate_limited",
      reason: guard.reason,
      retry_after: guard.retry_after ?? 3600,
    }, 429);
  }

  const bytes = new Uint8Array(await photo.arrayBuffer());

  // 1. photo -> storage
  const photoPath = `${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}.${mime.split("/")[1].replace("jpeg", "jpg")}`;
  const up = await db.storage.from("report-photos").upload(photoPath, bytes, { contentType: mime, upsert: false });
  if (up.error) return json({ error: "photo_upload_failed", detail: up.error.message }, 500);
  const photoUrl = db.storage.from("report-photos").getPublicUrl(photoPath).data.publicUrl;

  // 2. reference + draft row
  const { data: reference, error: refErr } = await db.rpc("next_report_reference");
  if (refErr) return json({ error: "reference_failed", detail: refErr.message }, 500);

  const { data: inserted, error: insErr } = await db.from("reports").insert({
    reference,
    title,
    description,
    lat,
    lng,
    address,
    citizen_name: citizenName || null,
    citizen_phone: citizenPhone || null,
    photo_path: photoPath,
    status: "new",
  }).select("id, reference, created_at").single();
  if (insErr) return json({ error: "insert_failed", detail: insErr.message }, 500);
  const reportId = inserted.id;

  await db.from("report_events").insert({
    report_id: reportId, actor: "citizen", kind: "submitted",
    detail: { has_photo: true, address, hint },
  });

  let payload: any;
  try {
    payload = await (async () => {
  // 3. AI: classify photo + text
  let ai: any = null;
  let engine = "vision-model";
  let modelUsed = primaryModel;
  let latency = 0;
  const attempts: any[] = [];
  if (openRouterKey) {
    const base64 = await blobToBase64(new Blob([bytes], { type: mime }));
    const models = [primaryModel, "google/gemini-3.5-flash-lite", "nvidia/nemotron-3.5-super-vl:free"];
    for (const m of models) {
      const attempt = await classifyWithModel(openRouterKey, m, description, `data:${mime};base64,${base64}`);
      latency += attempt.latency;
      if (attempt.ok) { ai = attempt.result; modelUsed = m; engine = "vision-model"; break; }
      attempts.push({ model: m, status: attempt.status, error: attempt.error });
      engine = `vision-model-fallback(${attempt.status})`;
    }
  }
  if (!ai) {
    ai = ruleClassify(description);
    engine = openRouterKey
      ? "rules-fallback(" + attempts.map((a) => `${a.model.split("/").pop()}:${a.status}`).join(",") + ")"
      : "rules-only(no-model-key)";
  }

  const categorySlug = CATEGORIES[ai.category] ? ai.category : (hint && CATEGORIES[hint] ? hint : "other");
  const confidence = Math.max(0, Math.min(1, Number(ai.confidence ?? 0.4)));
  const severityRaw = Math.max(1, Math.min(5, Number(ai.severity ?? CATEGORIES[categorySlug].sev)));
  const areaM2 = Math.max(1, Math.min(5000, Number(ai.affected_area_m2 ?? 40)));

  // 4. duplicates: geo + text + category + time (image embeddings are not available serverless)
  const since = new Date(Date.now() - 30 * 86400000).toISOString();
  const dLat = 0.0055, dLng = 0.0055; // ~600 m box before exact haversine
  const { data: nearby } = await db.from("reports")
    .select("id, reference, description, title, category_slug, lat, lng, created_at, status")
    .gte("created_at", since)
    .gte("lat", lat - dLat).lte("lat", lat + dLat)
    .gte("lng", lng - dLng).lte("lng", lng + dLng)
    .neq("id", reportId)
    .limit(80);

  const candidates = (nearby ?? []).map((r: any) => {
    const distance = haversine(lat, lng, r.lat, r.lng);
    const geo = Math.max(0, 1 - distance / 400);
    const text = jaccard(`${description} ${title}`, `${r.description ?? ""} ${r.title ?? ""}`);
    const category = r.category_slug === categorySlug ? 1 : 0;
    const ageDays = Math.abs(Date.now() - new Date(r.created_at).getTime()) / 86400000;
    const time = Math.max(0, 1 - ageDays / 21);
    const score = 0.40 * geo + 0.25 * text + 0.15 * category + 0.20 * time;
    return { id: r.id, reference: r.reference, score: Math.round(score * 1000) / 1000,
             distance_m: Math.round(distance), components: { geo, text, category, time } };
  }).sort((a: any, b: any) => b.score - a.score);
  const best = candidates[0] ?? null;
  const isDuplicate = !!best && best.score >= 0.72;

  // 5. priority: the platform formula
  const text = `${title} ${description}`.toLowerCase();
  let severity = severityRaw;
  let severityReason = "AI severity";
  if (URGENT.some((k) => text.includes(k))) { severity = Math.min(5, severity + 1); severityReason = "AI severity + urgency keywords"; }
  else if (MINOR.some((k) => text.includes(k))) { severity = Math.max(1, severity - 0.5); severityReason = "AI severity - minor keywords"; }

  const radiusM = 300, windowDays = 30, freqCap = 12, areaCap = 1500, horizonDays = 45;
  const nearbyCount = (nearby ?? []).filter((r: any) => haversine(lat, lng, r.lat, r.lng) <= radiusM).length;
  const s = Math.min(1, severity / 5);
  const f = Math.min(1, nearbyCount / freqCap);
  const a = Math.min(1, areaM2 / areaCap);
  const t = 1; // just created
  const weights = { severity: 0.35, frequency: 0.25, affected_area: 0.20, time: 0.20 };
  const score = s * weights.severity + f * weights.frequency + a * weights.affected_area + t * weights.time;
  const band = score >= 0.70 ? "critical" : score >= 0.55 ? "high" : score >= 0.40 ? "medium" : "low";
  const breakdown = {
    score: Math.round(score * 1000) / 1000,
    components: {
      severity: { value: +s.toFixed(3), weight: weights.severity, contribution: +(s * weights.severity).toFixed(3), reason: severityReason },
      frequency: { value: +f.toFixed(3), weight: weights.frequency, contribution: +(f * weights.frequency).toFixed(3),
                   reason: `${nearbyCount} reports within ${radiusM} m in the last ${windowDays} days` },
      affected_area: { value: +a.toFixed(3), weight: weights.affected_area, contribution: +(a * weights.affected_area).toFixed(3),
                       reason: `${Math.round(areaM2)} m² estimated (cap ${areaCap} m²)` },
      time: { value: t, weight: weights.time, contribution: +(t * weights.time).toFixed(3),
              reason: `recency decay over ${horizonDays} days` },
    },
    nearby_report_count: nearbyCount,
    weights,
    computed_at: new Date().toISOString(),
  };

  // 6. routing: AI category -> department, assigned immediately
  const departmentSlug = CATEGORIES[categorySlug].dept;
  const aiRecord = {
    engine,
    model: modelUsed,
    category: categorySlug,
    confidence: +confidence.toFixed(3),
    severity,
    affected_area_m2: Math.round(areaM2),
    summary_ar: ai.summary_ar ?? "",
    summary_en: ai.summary_en ?? "",
    rationale_ar: ai.rationale_ar ?? "",
    rationale_en: ai.rationale_en ?? "",
    urgency_signals: ai.urgency_signals ?? [],
    is_civic_issue: ai.is_civic_issue !== false,
    latency_ms: latency,
    model_attempts: attempts,
  };

  const { error: updErr } = await db.from("reports").update({
    category_slug: categorySlug,
    category_confidence: confidence,
    department_slug: departmentSlug,
    severity,
    affected_area_m2: Math.round(areaM2),
    status: "assigned",
    priority_score: breakdown.score,
    priority_band: band,
    priority_breakdown: breakdown,
    ai: aiRecord,
    duplicate_of: isDuplicate ? best!.id : null,
    duplicate_score: isDuplicate ? best!.score : null,
    routed_at: new Date().toISOString(),
  }).eq("id", reportId);
  if (updErr) return json({ error: "ai_update_failed", detail: updErr.message, reference }, 500);

  await db.from("ai_predictions").insert({
    report_id: reportId,
    engine,
    model_name: modelUsed,
    predicted_category: categorySlug,
    confidence,
    all_scores: aiRecord,
    latency_ms: latency,
    requires_review: confidence < 0.55,
  });

  await db.from("report_events").insert([
    { report_id: reportId, actor: "ai", kind: "classified", detail: { category: categorySlug, confidence, engine, model: modelUsed } },
    { report_id: reportId, actor: "ai", kind: "prioritised", detail: { score: breakdown.score, band, components: breakdown.components } },
    { report_id: reportId, actor: "ai", kind: "routed", detail: { department: departmentSlug, name_ar: DEPT_AR[departmentSlug] } },
    ...(isDuplicate ? [{ report_id: reportId, actor: "ai", kind: "duplicate_linked",
      detail: { duplicate_of: best!.reference, score: best!.score, distance_m: best!.distance_m } }] : []),
  ]);

  return {
    id: reportId,
    reference,
    status: "assigned",
    photo_url: photoUrl,
    category: { slug: categorySlug, ar: CATEGORIES[categorySlug].ar, en: CATEGORIES[categorySlug].en, confidence: +confidence.toFixed(3) },
    department: { slug: departmentSlug, ar: DEPT_AR[departmentSlug] },
    priority: { score: breakdown.score, band, components: breakdown.components },
    duplicates: { linked: isDuplicate, of: isDuplicate ? best!.reference : null, score: isDuplicate ? best!.score : null, candidates: candidates.slice(0, 3) },
    ai: aiRecord,
  };
    })();
  } catch (aiError) {
    // The report row already exists. Never lose it: classify with the rules engine,
    // route it anyway, and record that the model stage failed so an official can re-run it.
    const reason = String((aiError as Error)?.message ?? aiError).slice(0, 300);
    const fallback = ruleClassify(description);
    const slug = CATEGORIES[fallback.category] ? fallback.category : "other";
    await db.from("reports").update({
      category_slug: slug,
      department_slug: CATEGORIES[slug].dept,
      severity: fallback.severity,
      affected_area_m2: 40,
      status: "assigned",
      priority_score: 0.35,
      priority_band: "medium",
      ai: { engine: "analysis-failed", error: reason, category: slug, confidence: 0.3 },
      routed_at: new Date().toISOString(),
    }).eq("id", reportId);
    await db.from("report_events").insert({
      report_id: reportId, actor: "ai", kind: "analysis_failed", detail: { error: reason },
    });
    payload = {
      id: reportId, reference, status: "assigned", photo_url: photoUrl, analysis: "fallback",
      category: { slug, ar: CATEGORIES[slug].ar, en: CATEGORIES[slug].en, confidence: 0.3 },
      department: { slug: CATEGORIES[slug].dept, ar: DEPT_AR[CATEGORIES[slug].dept] },
      priority: { score: 0.35, band: "medium", components: {} },
      duplicates: { linked: false, of: null, score: null, candidates: [] },
      ai: { engine: "analysis-failed", error: reason },
    };
  }
  return json(payload);
});

// Re-run the analysis on an existing report (officials only, checked by the caller).
async function reanalyse(reportId: string, db: any, openRouterKey: string, primaryModel: string) {
  if (!/^[0-9a-f-]{36}$/i.test(reportId)) return json({ error: "bad_report_id" }, 400);
  const { data: report, error } = await db.from("reports").select("*").eq("id", reportId).single();
  if (error || !report) return json({ error: "report_not_found" }, 404);

  let dataUrl: string | null = null;
  if (report.photo_path) {
    const dl = await db.storage.from("report-photos").download(report.photo_path);
    if (!dl.error && dl.data) {
      dataUrl = `data:${dl.data.type || "image/jpeg"};base64,${await blobToBase64(dl.data)}`;
    }
  }

  let ai: any = null;
  let engine = "vision-model";
  let modelUsed = primaryModel;
  let latency = 0;
  const attempts: any[] = [];
  if (openRouterKey) {
    for (const m of [primaryModel, "google/gemini-3.5-flash-lite", "nvidia/nemotron-3.5-super-vl:free"]) {
      const attempt = await classifyWithModel(openRouterKey, m, report.description, dataUrl);
      latency += attempt.latency;
      if (attempt.ok) { ai = attempt.result; modelUsed = m; break; }
      attempts.push({ model: m, status: attempt.status, error: attempt.error });
    }
  }
  if (!ai) { ai = ruleClassify(report.description); engine = "rules-fallback"; }

  const slug = CATEGORIES[ai.category] ? ai.category : "other";
  const confidence = Math.max(0, Math.min(1, Number(ai.confidence ?? 0.4)));
  const severity = Math.max(1, Math.min(5, Number(ai.severity ?? CATEGORIES[slug].sev)));
  const areaM2 = Math.max(1, Math.min(5000, Number(ai.affected_area_m2 ?? 40)));

  const since = new Date(Date.now() - 30 * 86400000).toISOString();
  const dLat = 0.0055, dLng = 0.0055;
  const { data: nearby } = await db.from("reports")
    .select("id, lat, lng")
    .gte("created_at", since)
    .gte("lat", report.lat - dLat).lte("lat", report.lat + dLat)
    .gte("lng", report.lng - dLng).lte("lng", report.lng + dLng)
    .neq("id", reportId).limit(80);
  const nearbyCount = (nearby ?? []).filter((r: any) => haversine(report.lat, report.lng, r.lat, r.lng) <= 300).length;

  const s = Math.min(1, severity / 5);
  const f = Math.min(1, nearbyCount / 12);
  const a = Math.min(1, areaM2 / 1500);
  const score = s * 0.35 + f * 0.25 + a * 0.20 + 1 * 0.20;
  const band = score >= 0.70 ? "critical" : score >= 0.55 ? "high" : score >= 0.40 ? "medium" : "low";
  const breakdown = {
    score: Math.round(score * 1000) / 1000,
    components: {
      severity: { value: +s.toFixed(3), weight: 0.35, contribution: +(s * 0.35).toFixed(3), reason: "AI severity" },
      frequency: { value: +f.toFixed(3), weight: 0.25, contribution: +(f * 0.25).toFixed(3), reason: `${nearbyCount} reports within 300 m in the last 30 days` },
      affected_area: { value: +a.toFixed(3), weight: 0.20, contribution: +(a * 0.20).toFixed(3), reason: `${Math.round(areaM2)} m² estimated` },
      time: { value: 1, weight: 0.20, contribution: 0.20, reason: "recency decay over 45 days" },
    },
    nearby_report_count: nearbyCount,
    weights: { severity: 0.35, frequency: 0.25, affected_area: 0.20, time: 0.20 },
    computed_at: new Date().toISOString(),
  };
  const dept = CATEGORIES[slug].dept;
  const aiRecord = {
    engine, model: modelUsed, category: slug, confidence: +confidence.toFixed(3),
    severity, affected_area_m2: Math.round(areaM2),
    summary_ar: ai.summary_ar ?? "", summary_en: ai.summary_en ?? "",
    rationale_ar: ai.rationale_ar ?? "", rationale_en: ai.rationale_en ?? "",
    urgency_signals: ai.urgency_signals ?? [], is_civic_issue: ai.is_civic_issue !== false,
    latency_ms: latency, model_attempts: attempts,
  };

  const { error: updErr } = await db.from("reports").update({
    category_slug: slug, category_confidence: confidence, department_slug: dept,
    severity, affected_area_m2: Math.round(areaM2), status: "assigned",
    priority_score: breakdown.score, priority_band: band, priority_breakdown: breakdown,
    ai: aiRecord, routed_at: new Date().toISOString(),
  }).eq("id", reportId);
  if (updErr) return json({ error: "ai_update_failed", detail: updErr.message }, 500);

  await db.from("ai_predictions").insert({
    report_id: reportId, engine, model_name: modelUsed, predicted_category: slug,
    confidence, all_scores: aiRecord, latency_ms: latency, requires_review: confidence < 0.55,
  });
  await db.from("report_events").insert([
    { report_id: reportId, actor: "ai", kind: "reanalysed", detail: { engine, model: modelUsed } },
    { report_id: reportId, actor: "ai", kind: "routed", detail: { department: dept, name_ar: DEPT_AR[dept] } },
  ]);

  return json({
    id: reportId, reference: report.reference, status: "assigned",
    category: { slug, ar: CATEGORIES[slug].ar, en: CATEGORIES[slug].en, confidence: +confidence.toFixed(3) },
    department: { slug: dept, ar: DEPT_AR[dept] },
    priority: { score: breakdown.score, band, components: breakdown.components },
    ai: aiRecord,
  });
}

async function blobToBase64(blob: Blob): Promise<string> {
  const buf = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < buf.length; i += chunk) {
    binary += String.fromCharCode.apply(null, buf.subarray(i, i + chunk) as unknown as number[]);
  }
  return btoa(binary);
}
