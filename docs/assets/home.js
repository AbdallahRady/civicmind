/* Landing page: live public numbers from the report database. */
(function () {
  const $ = (id) => document.getElementById(id);
  let stats = null;

  function renderStats() {
    if (!stats) return;
    $("sTotal").textContent = CM.num(stats.total);
    $("sOpen").textContent = CM.num(stats.open);
    $("sResolved").textContent = CM.num(stats.resolved30);
    $("sAvg").textContent = stats.avg_resolve_hours == null ? "—" : CM.num(stats.avg_resolve_hours, 1);
    $("liveStamp").textContent = CM.day(stats.generated_at);
    const cats = (stats.top_categories || []).filter((c) => c.slug);
    $("topCats").innerHTML = cats.length
      ? cats.map((c) => `<span class="catrow"><span>${CM.esc(CM.catLabel(c.slug))}</span><b>${CM.num(c.n)}</b></span>`).join("")
      : `<span class="catrow"><span>—</span><b>—</b></span>`;
  }

  function renderDepts() {
    const rows = (stats && stats.departments_list) || [];
    const body = $("deptRows");
    if (!rows.length) {
      body.innerHTML = `<tr><td colspan="4" class="muted small">—</td></tr>`;
      return;
    }
    body.innerHTML = rows.map((d) => `<tr>
      <td><b>${CM.esc(CM.deptLabel(d.slug, d.name_ar, d.name_en))}</b></td>
      <td class="mono">${CM.num(d.sla_hours)} ${CM.lang === "ar" ? "ساعة" : "h"}</td>
      <td class="mono">${CM.num(d.open)}</td>
      <td class="mono">${CM.num(d.total)}</td>
    </tr>`).join("");
  }

  async function load() {
    try {
      stats = await CM.rpc("public_stats");
      renderStats();
      renderDepts();
    } catch (err) {
      $("sTotal").textContent = "—";
      $("topCats").innerHTML = `<span class="catrow"><span>—</span><b>—</b></span>`;
      $("deptRows").innerHTML = `<tr><td colspan="4" class="muted small">—</td></tr>`;
    }
  }

  document.addEventListener("cm:lang", () => { renderStats(); renderDepts(); });
  document.addEventListener("DOMContentLoaded", load);
  if (document.readyState !== "loading") load();
})();
