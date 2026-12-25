(function () {
  const DICT = {
    ar: {
      brand: "سيفيك مايند", city: "المنيا",
      nav_report: "بلّغ عن مشكلة", nav_officials: "دخول المسؤولين",
      hero_kicker: "منصة بلاغات مدينة المنيا",
      hero_title: "بلّغ عن مشكلة في مدينتك، وتوصل للإدارة المختصة في دقائق",
      hero_lead: "صوّر المشكلة، حدّد مكانها على الخريطة، واكتب سطرين. البلاغ يتصنّف تلقائيًا، وتُحسب أولويته، ويُوجّه للإدارة المسؤولة برقم متابعة.",
      cta_report: "قدّم بلاغ", cta_officials: "لوحة المسؤولين",
      how_title: "إزاي البلاغ بيتحرك",
      s1_t: "تصوير ومكان", s1_d: "صورة من الموبايل وعلامة على الخريطة.",
      s2_t: "تصنيف تلقائي", s2_d: "النوع والخطورة يُحدَّدان من الصورة والوصف بدون تدخل بشري.",
      s3_t: "أولوية محسوبة", s3_d: "معادلة المنصة: الخطورة، تكرار المشكلة، المساحة المتأثرة، وحداثة البلاغ.",
      s4_t: "توجيه تلقائي", s4_d: "البلاغ يوصل للإدارة المسؤولة برقم متابعة، من غير تدخل بشري.",
      live_note: "كل بلاغ يصل للإدارة المختصة فور تقديمه، برقم متابعة يمكن الرجوع له في أي وقت.",
      report_title: "بلّغ عن مشكلة", report_lead: "املأ البيانات وبعد الإرسال هتاخد رقم متابعة.",
      f_photo: "صورة المشكلة", f_photo_hint: "صورة واضحة من مكان المشكلة (حد أقصى 8 ميجا).",
      f_choose: "اختار صورة أو صوّر", f_change: "تغيير الصورة",
      f_cat: "نوع المشكلة (اختياري)", f_cat_auto: "سيبها للذكاء الاصطناعي",
      f_desc: "الوصف", f_desc_ph: "مثال: حفرة كبيرة في نص الشارع عند مدخل المدرسة، فيها مياه راكدة.",
      f_loc: "مكان المشكلة", f_loc_hint: "اضغط على الخريطة أو استخدم موقعك الحالي.",
      f_use_loc: "استخدم موقعي", f_locating: "بجيب موقعك...",
      f_addr: "العنوان أو علامة مميزة (اختياري)", f_addr_ph: "مثال: شارع طه حسين، أمام مسجد النور",
      f_name: "الاسم (اختياري)", f_phone: "رقم الموبايل (اختياري)",
      f_submit: "أرسل البلاغ", f_submitting: "بنجهّز بلاغك...",
      f_consent: "بإرسال البلاغ أنت موافق إن البيانات تروح للإدارة المسؤولة.",
      res_title: "تم استلام بلاغك",
      res_ref: "رقم المتابعة", res_cat: "التصنيف", res_prio: "الأولوية", res_dept: "الإدارة المسؤولة",
      res_conf: "ثقة التصنيف", res_dup: "بلاغ مشابه", res_dup_yes: "مرتبط ببلاغ سابق",
      res_again: "بلاغ تاني", res_summary: "قراءة الذكاء الاصطناعي",
      res_why: "تفصيل حساب الأولوية", res_wait: "الذكاء الاصطناعي بيحلل الصورة والوصف...",
      err_photo: "لازم صورة للمشكلة.", err_desc: "اكتب وصف واضح (١٠ حروف على الأقل).",
      err_loc: "حدّد مكان المشكلة على الخريطة.", err_generic: "حصلت مشكلة، جرّب تاني.",
      login_title: "دخول المسؤولين", login_lead: "الدخول بحساب الإدارة فقط.",
      login_email: "البريد الإلكتروني", login_pass: "كلمة المرور", login_btn: "دخول",
      login_err: "البريد أو كلمة المرور غير صحيحة.", logout: "خروج",
      dash_title: "لوحة المسؤولين", dash_lead: "كل البلاغات، مصنّفة ومرتبة بأولوية محسوبة.",
      k_total: "إجمالي البلاغات", k_new: "جديدة", k_assigned: "موجّهة", k_resolved: "تم حلها",
      k_avg: "متوسط الأولوية",
      filter_status: "الحالة", filter_cat: "النوع", filter_band: "الأولوية", all: "الكل",
      empty: "لا توجد بلاغات مطابقة.", loading: "بيحمّل...",
      t_ref: "البلاغ", t_cat: "التصنيف", t_prio: "الأولوية", t_dept: "الإدارة", t_status: "الحالة",
      st_new: "جديد", st_assigned: "موجّه", st_in_progress: "جاري التنفيذ", st_resolved: "تم الحل", st_rejected: "مرفوض",
      band_critical: "حرجة", band_high: "عالية", band_medium: "متوسطة", band_low: "منخفضة",
      dupe_of: "مشابه لـ", view_photo: "الصورة", details: "التفاصيل", close: "إغلاق",
      save: "حفظ", saved: "تم الحفظ", ai_engine: "المحرّك", ai_conf: "الثقة",
      updated: "آخر تحديث", by_ai: "الذكاء الاصطناعي",
      tagline: "منصة بلاغات المدينة",
      foot_desc: "منصة بلاغات مدينة المنيا. البلاغات تُصنّف وتُرتّب بالأولوية وتُوجّه للإدارة المختصة تلقائيًا.",
      foot_privacy_t: "الخصوصية",
      foot_privacy: "بيانات البلاغ (الصورة والموقع والوصف) تُستخدم لمعالجة البلاغ وتوجيهه للإدارة المختصة فقط، ولا تُنشر علنًا.",
      foot_contact_t: "تواصل",
      foot_contact: "متابعة البلاغ عبر لوحة المسؤولين",
      foot_rights: "© 2026 سيفيك مايند — المنيا",
    },
    en: {
      brand: "CivicMind", city: "Minya",
      nav_report: "Report a problem", nav_officials: "Officials sign in",
      hero_kicker: "City of Minya reporting platform",
      hero_title: "Report a problem in your city and it reaches the right department in minutes",
      hero_lead: "Photograph the problem, drop a pin, add two lines. The report is classified automatically, prioritised, and routed to the responsible department with a reference number.",
      cta_report: "Submit a report", cta_officials: "Officials dashboard",
      how_title: "How a report moves",
      s1_t: "Photo and place", s1_d: "A phone photo and a pin on the map.",
      s2_t: "Automatic classification", s2_d: "Category and severity are set from the photo and the text with no manual step.",
      s3_t: "Computed priority", s3_d: "The platform formula: severity, repeat frequency, affected area, recency.",
      s4_t: "Automatic routing", s4_d: "The report lands with the responsible department, with a reference number and no human step.",
      live_note: "Every report reaches the responsible department the moment it is submitted, with a reference number you can return to at any time.",
      report_title: "Report a problem", report_lead: "Fill this in and you will get a reference number.",
      f_photo: "Photo of the problem", f_photo_hint: "A clear photo from the spot (8 MB max).",
      f_choose: "Choose or take a photo", f_change: "Change photo",
      f_cat: "Category (optional)", f_cat_auto: "Let the AI decide",
      f_desc: "Description", f_desc_ph: "Example: large pothole in the middle of the street at the school entrance, with standing water.",
      f_loc: "Where is it", f_loc_hint: "Tap the map, or use your current location.",
      f_use_loc: "Use my location", f_locating: "Getting your location...",
      f_addr: "Address or landmark (optional)", f_addr_ph: "Example: Taha Hussein St, in front of Al-Nour mosque",
      f_name: "Name (optional)", f_phone: "Mobile (optional)",
      f_submit: "Send report", f_submitting: "Sending your report...",
      f_consent: "By sending, you agree the details go to the responsible department.",
      res_title: "Report received",
      res_ref: "Reference", res_cat: "Category", res_prio: "Priority", res_dept: "Department",
      res_conf: "Classification confidence", res_dup: "Similar report", res_dup_yes: "Linked to an earlier report",
      res_again: "Send another", res_summary: "What the AI read",
      res_why: "How the priority was computed", res_wait: "The AI is reading the photo and the text...",
      err_photo: "A photo is required.", err_desc: "Write a clear description (10 characters min).",
      err_loc: "Set the location on the map.", err_generic: "Something went wrong, try again.",
      login_title: "Officials sign in", login_lead: "Department accounts only.",
      login_email: "Email", login_pass: "Password", login_btn: "Sign in",
      login_err: "Wrong email or password.", logout: "Sign out",
      dash_title: "Officials dashboard", dash_lead: "Every report, classified and ranked by computed priority.",
      k_total: "Total reports", k_new: "New", k_assigned: "Assigned", k_resolved: "Resolved",
      k_avg: "Average priority",
      filter_status: "Status", filter_cat: "Category", filter_band: "Priority", all: "All",
      empty: "No matching reports.", loading: "Loading...",
      t_ref: "Report", t_cat: "Category", t_prio: "Priority", t_dept: "Department", t_status: "Status",
      st_new: "New", st_assigned: "Assigned", st_in_progress: "In progress", st_resolved: "Resolved", st_rejected: "Rejected",
      band_critical: "Critical", band_high: "High", band_medium: "Medium", band_low: "Low",
      dupe_of: "Similar to", view_photo: "Photo", details: "Details", close: "Close",
      save: "Save", saved: "Saved", ai_engine: "Engine", ai_conf: "Confidence",
      updated: "Updated", by_ai: "AI",
      tagline: "City reports platform",
      foot_desc: "The city of Minya reporting platform. Reports are classified, ranked by priority and routed to the responsible department automatically.",
      foot_privacy_t: "Privacy",
      foot_privacy: "Report data (photo, location, description) is used only to process the report and route it to the responsible department. It is never published.",
      foot_contact_t: "Contact",
      foot_contact: "Follow up through the officials dashboard",
      foot_rights: "© 2026 CivicMind — Minya",
    }
  };

  let lang = localStorage.getItem("cm_lang") || "ar";
  const api = {
    get lang() { return lang; },
    t(key) { return (DICT[lang] && DICT[lang][key]) || (DICT.ar[key] || key); },
    setLang(next) {
      lang = next;
      localStorage.setItem("cm_lang", next);
      api.apply();
    },
    apply() {
      document.documentElement.lang = lang;
      document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
      document.querySelectorAll("[data-i18n]").forEach((el) => {
        const k = el.getAttribute("data-i18n");
        el.textContent = api.t(k);
      });
      document.querySelectorAll("[data-i18n-ph]").forEach((el) => {
        el.setAttribute("placeholder", api.t(el.getAttribute("data-i18n-ph")));
      });
      document.querySelectorAll(".lang-toggle button").forEach((b) => {
        b.setAttribute("aria-pressed", String(b.dataset.lang === lang));
      });
      document.dispatchEvent(new CustomEvent("cm:lang", { detail: lang }));
    },
    toast(msg, isErr) {
      const el = document.createElement("div");
      el.className = "toast" + (isErr ? " err" : "");
      el.textContent = msg;
      document.body.appendChild(el);
      setTimeout(() => el.remove(), 4200);
    },
    esc(s) {
      return String(s == null ? "" : s).replace(/[&<>"']/g, (c) =>
        ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    },
    date(iso) {
      const d = new Date(iso);
      return d.toLocaleString(lang === "ar" ? "ar-EG" : "en-GB",
        { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
    },
    statusLabel(s) { return api.t("st_" + s); },
    bandLabel(b) { return api.t("band_" + (b || "low")); }
  };
  window.CM = api;
  document.addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll(".lang-toggle button").forEach((b) => {
      b.addEventListener("click", () => api.setLang(b.dataset.lang));
    });
    api.apply();
  });
})();
