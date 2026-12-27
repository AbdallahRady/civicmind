// CivicMind AI analyst: the layer that makes the dashboard answer questions.
//
// Two actions, both for signed-in officials only:
//   briefing  -> a written city brief (or department brief) built from live aggregates
//   ask       -> a natural-language question, answered from real rows
//
// The model never writes SQL. It picks one intent from a fixed catalogue and
// parameters; ask_metric runs that intent under the caller's department scope,
// then the model writes the answer from the rows it was handed.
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

const INTENTS: Record<string, string> = {
  overview: "Totals for a window: open, resolved, critical/high open, average priority, average resolution hours, duplicate links, low-confidence classifications. params: {days}",
  by_category: "Report counts, open counts, resolved counts and average priority per category. params: {days, limit}",
  by_department: "Per department: total, open, resolved, average resolution hours, SLA hours, overdue count. params: {days}",
  hotspots: "Geographic clusters of repeat reports (same ~110 m cell, more than one report), with report count, top category and a sample address. params: {days, limit}",
  trend: "Daily report counts for a window, oldest first. params: {days}",
  sla_risk: "Open reports already past their department's SLA, most overdue first. params: {limit}",
  critical_open: "Open critical and high priority reports, highest score first. params: {limit}",
  duplicates: "Reports that other reports were linked to as duplicates, with how many were linked. params: {days, limit}",
  resolution_time: "Average and median hours to resolve, per category. params: {days}",
  search: "Reports whose description, address or reference matches a keyword. params: {q, limit}",
  recent: "The newest reports with category, department, band and status. params: {limit}",
};

const BRIEFING_PROMPT = `You are the duty analyst in the operations room of a municipal reporting platform for Minya, Egypt.
You are given live aggregate data from the city's report database as JSON.

Write the brief the shift supervisor reads at handover. Rules:
- Use ONLY numbers, categories, departments and addresses that appear in the data. Never estimate, never invent a place or a figure.
- If a section of the data is empty or zero, say so plainly instead of filling it.
- Name the one or two things that need action in the next shift, with the reference numbers that appear in the data.
- Plain, direct language a busy official would use. No slogans, no filler, no emoji, no markdown headings.
- Arabic must be natural Egyptian-flavoured Modern Standard Arabic, not a translation of English syntax.

Return ONE JSON object, nothing else:
{"ar":{"headline":"one short line, max 70 chars","summary":"3-5 sentences","actions":["action 1","action 2","action 3"]},
 "en":{"headline":"","summary":"3-5 sentences","actions":["","",""]}}`;

const ASK_PICK_PROMPT = `You route a question from a municipal official to one query over the report database.
Pick exactly one intent from the catalogue and its parameters. If the question cannot be answered by any intent, return intent "none".

Catalogue:
${Object.entries(INTENTS).map(([k, v]) => `- ${k}: ${v}`).join("\n")}

The official may write in Modern Standard Arabic, Egyptian colloquial Arabic or English. Map the meaning, not the words.
Worked examples:
- "كام بلاغ عندنا؟" / "how many reports do we have?" -> overview
- "إيه أكتر نوع مشكلة عندنا؟" / "top problem types" -> by_category
- "فين البلاغات بتتكرر؟" / "where are reports repeating?" -> hotspots
- "إيه اللي عدّى مدته؟" / "what is past its deadline?" -> sla_risk
- "إيه البلاغات الخطرة اللي لسه مفتوحة؟" / "which critical reports are open?" -> critical_open
- "إيه أحسن وأسوأ إدارة؟" / "how is each department doing?" -> by_department
- "بناخد قد إيه نحل البلاغات؟" / "how long do we take to resolve?" -> resolution_time
- "بلاغات الشهر ده يوم بيوم" / "reports per day this month" -> trend
- "فيه بلاغات مكررة؟" / "duplicates?" -> duplicates
- "بلاغات شارع طه حسين" / "reports on Taha Hussein street" -> search
- "آخر البلاغات" / "latest reports" -> recent

Choose the closest intent whenever the question is about the report data at all. Use "none" only when the question is clearly unrelated to reports (weather, sports, personal advice).

Return ONE JSON object, nothing else:
{"intent":"one of the keys or none","params":{"days":number,"limit":number,"q":"keyword or null"},"why":"one short sentence"}`;

const ASK_ANSWER_PROMPT = `You answer a municipal official's question using ONLY the query result rows you are given.
Rules:
- Every number in your answer must appear in the rows. Never estimate, never add outside knowledge, never invent references.
- If the rows are empty, say that the data holds nothing for this question and suggest the closest thing that can be asked.
- Keep it short: one or two sentences, then up to three bullet points if the rows support them.
- Arabic must read naturally, not like a translation.

Return ONE JSON object, nothing else:
{"ar":{"answer":"","points":[""]},"en":{"answer":"","points":[""]},"confidence":"high|medium|low"}`;

function extractJson(text: string): any | null {
  if (!text) return null;
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const raw = fenced ? fenced[1] : text;
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start === -1 || end <= start) return null;
  try { return JSON.parse(raw.slice(start, end + 1)); } catch { return null; }
}

async function callModel(apiKey: string, models: string[], system: string, user: string, maxTokens = 900) {
  let last: any = null;
  for (const model of models) {
    const started = Date.now();
    try {
      const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "HTTP-Referer": "https://abdallahrady.github.io/civicmind/",
          "X-Title": "CivicMind analyst",
        },
        body: JSON.stringify({
          model,
          temperature: 0.2,
          max_tokens: maxTokens,
          messages: [{ role: "system", content: system }, { role: "user", content: user }],
        }),
      });
      const text = await res.text();
      if (!res.ok) { last = { ok: false, model, status: res.status, error: text.slice(0, 240) }; continue; }
      const parsed = JSON.parse(text);
      const raw = parsed?.choices?.[0]?.message?.content ?? "";
      const content = Array.isArray(raw)
        ? raw.map((p: any) => (typeof p === "string" ? p : p?.text ?? "")).join("")
        : raw;
      const out = extractJson(String(content));
      if (!out) { last = { ok: false, model, status: 200, error: "unparseable" }; continue; }
      return { ok: true, model, data: out, latency: Date.now() - started };
    } catch (err) {
      last = { ok: false, model, status: 0, error: String((err as Error)?.message ?? err).slice(0, 200) };
    }
  }
  return last ?? { ok: false, model: models[0], status: 0, error: "no model" };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const openRouterKey = Deno.env.get("OPENROUTER_API_KEY") ?? "";
  const models = [
    Deno.env.get("TEXT_MODEL") ?? "google/gemini-3.5-flash-lite",
    "openai/gpt-5.4-nano",
    "google/gemini-2.5-flash",
  ];
  const db = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });

  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return json({ error: "auth_required" }, 401);
  const { data: userData, error: userErr } = await db.auth.getUser(token);
  if (userErr || !userData?.user) return json({ error: "auth_required" }, 401);
  const userId = userData.user.id;

  const { data: official } = await db.from("officials")
    .select("role,department_slug,full_name,email,active").eq("user_id", userId).maybeSingle();
  if (!official || official.active === false) return json({ error: "not_an_official" }, 403);

  const isAdmin = official.role === "admin";
  const scope: string | null = isAdmin ? null : official.department_slug;
  if (!isAdmin && !scope) return json({ error: "no_department_assigned" }, 403);

  const { data: dept } = scope
    ? await db.from("departments").select("slug,name_ar,name_en,sla_hours").eq("slug", scope).maybeSingle()
    : { data: null };

  const body = await req.json().catch(() => ({} as any));
  const action = String(body?.action ?? "");

  if (action === "whoami") {
    return json({
      role: official.role,
      department: dept ?? null,
      name: official.full_name || official.email || "",
      scope: scope ?? "city",
      intents: Object.keys(INTENTS),
    });
  }

  if (!openRouterKey) return json({ error: "ai_unavailable", detail: "no model key configured" }, 503);

  // ------------------------------------------------------------- briefing
  if (action === "briefing") {
    const cacheKey = scope ?? "city";
    if (!body?.refresh) {
      const { data: cached } = await db.from("ai_briefings")
        .select("created_at,body,snapshot,model,scope")
        .eq("scope", cacheKey)
        .gt("created_at", new Date(Date.now() - 30 * 60 * 1000).toISOString())
        .order("created_at", { ascending: false }).limit(1).maybeSingle();
      if (cached) return json({ cached: true, ...cached });
    }

    const params = (extra: any = {}) => ({ ...extra });
    const calls = [
      db.rpc("ask_metric", { p_intent: "overview", p_params: params({ days: 7 }), p_scope: scope }),
      db.rpc("ask_metric", { p_intent: "overview", p_params: params({ days: 30 }), p_scope: scope }),
      db.rpc("ask_metric", { p_intent: "by_department", p_params: params({ days: 30 }), p_scope: scope }),
      db.rpc("ask_metric", { p_intent: "by_category", p_params: params({ days: 30, limit: 6 }), p_scope: scope }),
      db.rpc("ask_metric", { p_intent: "sla_risk", p_params: params({ limit: 6 }), p_scope: scope }),
      db.rpc("ask_metric", { p_intent: "critical_open", p_params: params({ limit: 6 }), p_scope: scope }),
      db.rpc("ask_metric", { p_intent: "hotspots", p_params: params({ days: 30, limit: 5 }), p_scope: scope }),
      db.rpc("ask_metric", { p_intent: "trend", p_params: params({ days: 14 }), p_scope: scope }),
    ];
    const results = await Promise.all(calls);
    const snapshot: any = {};
    ["overview_7d", "overview_30d", "by_department", "by_category", "sla_risk", "critical_open", "hotspots", "trend"]
      .forEach((k, i) => { snapshot[k] = (results[i] as any)?.data ?? { error: "query_failed" }; });

    const scopeLine = isAdmin
      ? "Scope: the whole city of Minya, every department."
      : `Scope: only the ${dept?.name_en ?? scope} department (${dept?.name_ar ?? ""}). The official cannot see other departments, so do not speculate about them.`;

    const out = await callModel(
      openRouterKey, models, BRIEFING_PROMPT,
      `${scopeLine}\nToday: ${new Date().toISOString().slice(0, 10)}\n\nData:\n${JSON.stringify(snapshot)}`,
      1100,
    );
    if (!out.ok) return json({ error: "model_failed", detail: out.error, status: out.status }, 502);

    const { data: saved, error: saveErr } = await db.from("ai_briefings").insert({
      scope: cacheKey, model: out.model, latency_ms: out.latency, body: out.data, snapshot,
    }).select("created_at,body,snapshot,model,scope").single();
    if (saveErr) return json({ cached: false, body: out.data, snapshot, model: out.model, created_at: new Date().toISOString() });

    return json({ cached: false, ...saved });
  }

  // ------------------------------------------------------------------ ask
  if (action === "ask") {
    const question = String(body?.question ?? "").trim().slice(0, 400);
    if (question.length < 3) return json({ error: "question_too_short" }, 400);

    const { count } = await db.from("ai_asks")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .gt("at", new Date(Date.now() - 60 * 60 * 1000).toISOString());
    if ((count ?? 0) >= 40) return json({ error: "too_many_questions", retry_after: 3600 }, 429);

    const lang = body?.lang === "en" ? "en" : "ar";
    const scopeLine = isAdmin
      ? "Scope: whole city."
      : `Scope: ${dept?.name_en ?? scope} department only.`;

    const pick = await callModel(
      openRouterKey, models, ASK_PICK_PROMPT,
      `${scopeLine}\nQuestion (${lang}): """${question}"""`,
      300,
    );
    if (!pick.ok) return json({ error: "model_failed", detail: pick.error }, 502);

    const intent = String(pick.data?.intent ?? "none");
    if (!INTENTS[intent]) {
      await db.from("ai_asks").insert({ user_id: userId, question, intent: "none", ok: false });
      return json({
        intent: "none", question,
        reply: {
          ar: { answer: "السؤال ده مش بيتقري من بيانات البلاغات. جرّب تسأل عن نوع مشكلة، إدارة، منطقة، أو بلاغات متأخرة عن مدتها.", points: [] },
          en: { answer: "That question does not map to anything in the report data. Try asking about a category, a department, an area, or reports past their deadline.", points: [] },
        },
        intents: Object.keys(INTENTS),
      });
    }

    const p = pick.data?.params ?? {};
    const params = {
      days: Number.isFinite(Number(p.days)) ? Math.min(Math.max(Number(p.days), 1), 365) : 30,
      limit: Number.isFinite(Number(p.limit)) ? Math.min(Math.max(Number(p.limit), 1), 25) : 10,
      q: p.q ? String(p.q).slice(0, 80) : undefined,
    };

    const { data: rows, error: qErr } = await db.rpc("ask_metric", { p_intent: intent, p_params: params, p_scope: scope });
    if (qErr) return json({ error: "query_failed", detail: qErr.message }, 500);

    const answer = await callModel(
      openRouterKey, models, ASK_ANSWER_PROMPT,
      `${scopeLine}\nQuestion (${lang}): """${question}"""\n\nQuery result:\n${JSON.stringify(rows)}`,
      700,
    );

    await db.from("ai_asks").insert({ user_id: userId, question, intent, ok: !!answer.ok });

    if (!answer.ok) return json({ error: "model_failed", detail: answer.error }, 502);

    return json({
      question, intent, params, why: pick.data?.why ?? "",
      rows, reply: answer.data, model: answer.model,
      latency_ms: pick.latency + answer.latency,
      scope: scope ?? "city",
    });
  }

  return json({ error: "unknown_action", allowed: ["briefing", "ask", "whoami"] }, 400);
});
