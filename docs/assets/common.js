/* CivicMind shared layer: bilingual dictionary, formatting, small charts, RPC. */
(function () {
  const DICT = {
    ar: {
      rep_f1: "مش محتاج تسجيل دخول", rep_f2: "دقيقة واحدة تقريبًا", rep_f3: "رقم متابعة بعد الإرسال",
      rep_old_t: "عندك بلاغ قديم؟", rep_old_d: "تابع حالته برقم المتابعة من صفحة المتابعة، من غير ما تبعته تاني.",
      tr_help_t: "مش معاك رقم المتابعة؟",
      tr_help_d: "كلّم إدارة خدمة المواطنين بالديوان العام واذكر رقم الموبايل اللي استخدمته وقت البلاغ، وهم يوصلوا للملف. المواعيد: الأحد إلى الخميس، ٩ صباحًا – ٣ عصرًا.",
      report_lead: "صورة واضحة، وعلامة على الخريطة، وسطرين وصف. البلاغ يوصل للإدارة المسؤولة عن نوع المشكلة برقم متابعة.",
      track_lead: "اكتب رقم المتابعة اللي وصلك بعد الإرسال، وهتشوف حالة البلاغ ومراحله ومدة الاستجابة المعتمدة.",
      brand: "بلاغات المنيا", city: "المنيا",
      nav_how: "كيف تعمل", nav_depts: "الإدارات", nav_faq: "أسئلة شائعة",
      hero_title: "بلّغ عن مشكلة في الشارع، وتوصل للإدارة المسؤولة برقم متابعة",
      hero_lead: "صورة من موبايلك، وعلامة على الخريطة، وسطرين وصف. البلاغ يتصنّف، وتتحسب أولويته، ويوصل للإدارة اللي مسؤولة عن نوع المشكلة، ومعاك رقم تقدر تتابع بيه.",
      fact_no_login: "مش محتاج تسجيل دخول", fact_ref: "رقم متابعة لكل بلاغ", fact_24: "استقبال على مدار الساعة",
      after_title: "بعد ما تبعت البلاغ", after_lead: "ده اللي بيحصل بالترتيب، والوقت المتوقع لكل مرحلة.",
      after_1_t: "خلال دقائق", after_1_d: "يوصلك رقم متابعة على الشاشة، والبلاغ يظهر في طابور الإدارة المسؤولة بأولويته.",
      after_2_t: "خلال مدة الاستجابة", after_2_d: "الإدارة تراجع البلاغ وتبدأ التنفيذ. لو عدّت المدة من غير حركة، البلاغ يتحسب متأخر ويظهر في متابعة الإدارة.",
      after_3_t: "بعد الحل", after_3_d: "الحالة تتغيّر لـ«تم الحل» في سجل البلاغ. لو المشكلة رجعت، قدّم بلاغ جديد بنفس المكان — النظام بيربطه بالبلاغ القديم.",
      after_note: "لو عندك اعتراض على قرار الإدارة، اكتب رقم المتابعة وابعته لإدارة خدمة المواطنين بالديوان العام، وبيتراجع في سجل البلاغ نفسه.",
      faq_title: "أسئلة شائعة",
      faq_1_q: "هل أقدر أقدّم بلاغ من غير ما أسجّل؟", faq_1_a: "أيوه. التسجيل مش مطلوب. رقم المتابعة هو اللي بيوصلك بعد الإرسال، وبتستخدمه للرجوع للبلاغ في أي وقت.",
      faq_2_q: "نسيت رقم المتابعة، أعمل إيه؟", faq_2_a: "الرقم بيظهر على شاشة التأكيد بعد الإرسال. لو قفلت الصفحة، تقدر تكتب رقم الموبايل اللي استخدمته وقت البلاغ في إدارة خدمة المواطنين ويتم الرجوع للبلاغ.",
      faq_3_q: "ليه البلاغ محتاج صورة؟", faq_3_a: "الصورة هي اللي بتحدد النوع والخطورة، وبتفرّق بين حفرة في الرصيف وتسريب مياه. الصورة الواضحة بتوصل أسرع من الوصف الطويل.",
      faq_4_q: "إيه اللي بيحدد أولوية البلاغ؟", faq_4_a: "أربعة عوامل: خطورة المشكلة، وتكرارها في نفس المكان، والمساحة المتأثرة، وقد إيه البلاغ جديد. الدرجة ظاهرة للمسؤول مع سببها، مش رقم مخفي.",
      faq_5_q: "البلاغ اتحل ومش راضي، أعمل إيه؟", faq_5_a: "قدّم بلاغ جديد في نفس المكان واكتب إن ده اعتراض على حل البلاغ السابق واذكر رقمه. البلاغ الجديد بيتربط بالقديم في السجل.",
      contact_title: "لو محتاج تكلم حد", contact_lead: "إدارة خدمة المواطنين هي الجهة اللي بتستقبل الاستفسارات والاعتراضات على البلاغات.",
      contact_where_t: "المكان", contact_where: "ديوان عام محافظة المنيا — إدارة خدمة المواطنين",
      contact_hours_t: "مواعيد العمل", contact_hours: "الأحد إلى الخميس، ٩ صباحًا – ٣ عصرًا",
      contact_how_t: "أسرع طريق", contact_how: "اكتب رقم المتابعة في أي استفسار، بيوصل للملف نفسه على طول",
      foot_links_t: "روابط", foot_info_t: "معلومات",
      tagline: "محافظة المنيا · خدمة بلاغات المدينة",
      nav_report: "بلّغ عن مشكلة", nav_officials: "دخول المسؤولين", nav_track: "متابعة بلاغ",
      hero_kicker: "منصة بلاغات مدينة المنيا",
      cta_report: "قدّم بلاغ", cta_officials: "لوحة المسؤولين", cta_track: "متابعة بلاغ",
      how_title: "إزاي البلاغ بيتحرك",
      how_lead: "أربع خطوات، كلها تلقائية بعد ما تبعت البلاغ.",
      s1_t: "تصوير ومكان", s1_d: "صورة من الموبايل وعلامة على الخريطة.",
      s2_t: "تصنيف تلقائي", s2_d: "النوع والخطورة يُحدَّدان من الصورة والوصف بدون تدخل بشري.",
      s3_t: "أولوية محسوبة", s3_d: "معادلة المنصة: الخطورة، تكرار المشكلة، المساحة المتأثرة، وحداثة البلاغ.",
      s4_t: "توجيه تلقائي", s4_d: "البلاغ يوصل للإدارة المسؤولة برقم متابعة، من غير تدخل بشري.",
      live_note: "كل بلاغ يصل للإدارة المختصة فور تقديمه، برقم متابعة يمكن الرجوع له في أي وقت.",
      live_badge: "أرقام محدّثة من سجل البلاغات",
      stats_title: "المدينة في أرقام",
      stat_total: "بلاغ مسجّل", stat_resolved: "تم حلها", stat_open: "قيد المعالجة",
      stat_avg: "متوسط زمن الحل (ساعة)", stat_depts: "إدارة مسؤولة", stat_30: "بلاغ آخر ٣٠ يوم",
      top_cats: "أكثر المشكلات تكرارًا",
      ai_title: "النظام بيشتغل في كل بلاغ",
      ai_lead: "أربع خطوات بتتنفذ على كل بلاغ، وخطوة خامسة للمسؤولين.",
      ai1_t: "قراءة الصورة", ai1_d: "النوع والخطورة بيتحددوا من الصورة نفسها، مش من الكلام بس، فالصورة الواضحة بتوصل أسرع وأدق.",
      ai2_t: "كشف التكرار", ai2_d: "كل بلاغ جديد بيتقارن بالبلاغات السابقة في نفس المنطقة: المسافة، التشابه النصي، النوع، والزمن. البلاغ المكرر بيتوصل ببلاغه الأصلي.",
      ai3_t: "أولوية قابلة للتفسير", ai3_d: "الدرجة مش رقم سري: كل بلاغ بيوري مساهمة كل عامل في الدرجة، والسبب، عشان المسؤول يقدر يراجع القرار.",
      ai4_t: "محلل بيانات", ai4_d: "لوحة المسؤولين فيها مساعد بيفهم السؤال بالعربي أو الإنجليزي ويرد من بيانات البلاغات نفسها، مع البلاغات اللي بنى عليها الرد.",
      dept_title: "الإدارات ومدد الاستجابة",
      dept_lead: "كل نوع مشكلة بيتوجّه لإدارة، وكل إدارة ليها مدة استجابة معتمدة.",
      th_dept: "الإدارة", th_sla: "مدة الاستجابة", th_open: "بلاغات مفتوحة", th_total: "إجمالي",
      report_title: "بلّغ عن مشكلة", report_lead: "املأ البيانات وبعد الإرسال هتاخد رقم متابعة.",
      step1: "المشكلة", step2: "المكان", step3: "بياناتك",
      f_photo: "صورة المشكلة", f_photo_hint: "صورة واضحة من مكان المشكلة (حد أقصى 8 ميجا).",
      f_choose: "صوّر المشكلة من مكانها", f_change: "تغيير الصورة",
      f_take_photo: "افتح الكاميرا وصوّر", f_choose_file: "اختار من الملفات",
      f_submit_hint: "دقيقة واحدة، والبلاغ يوصل للإدارة المسؤولة برقم متابعة.",
      f_cat: "نوع المشكلة (اختياري)", f_cat_auto: "سيبها للذكاء الاصطناعي",
      f_desc: "الوصف", f_desc_ph: "مثال: حفرة كبيرة في نص الشارع عند مدخل المدرسة، فيها مياه راكدة.",
      f_loc: "مكان المشكلة", f_loc_hint: "اضغط على الخريطة أو استخدم موقعك الحالي.",
      f_use_loc: "استخدم موقعي", f_locating: "بجيب موقعك...",
      f_addr: "العنوان أو علامة مميزة (اختياري)", f_addr_ph: "مثال: شارع طه حسين، أمام مسجد النور",
      f_name: "الاسم (اختياري)", f_phone: "رقم الموبايل (اختياري)",
      f_phone_hint: "آخر ٤ أرقام منه بتستخدمها لمتابعة البلاغ.",
      f_submit: "أرسل البلاغ", f_submitting: "بنجهّز بلاغك...",
      f_consent: "بإرسال البلاغ أنت موافق إن البيانات تروح للإدارة المسؤولة.",
      res_title: "تم استلام بلاغك",
      res_ref: "رقم المتابعة", res_cat: "التصنيف", res_prio: "الأولوية", res_dept: "الإدارة المسؤولة",
      res_conf: "ثقة التصنيف", res_dup: "بلاغ مشابه", res_dup_yes: "مرتبط ببلاغ سابق",
      res_again: "بلاغ تاني", res_summary: "ملخص البلاغ",
      res_why: "تفصيل حساب الأولوية", res_wait: "بنحلل الصورة والوصف...",
      next_title: "اللي جاي", next1: "البلاغ اتسجل واتوجّه للإدارة المسؤولة، ومحدش محتاج يبعته تاني.",
      next2: "الإدارة بتراجعه وتبدأ التنفيذ. تقدر تتابع الحالة برقم المتابعة.",
      next3: "لو المشكلة خطرة على السلامة، البلاغ بياخد أولوية عالية تلقائيًا.",
      eta_label: "مدة الاستجابة المعتمدة", copy_ref: "انسخ رقم المتابعة", copied: "اتنسخ",
      track_link: "متابعة البلاغ",
      err_photo: "لازم صورة للمشكلة.", err_desc: "اكتب وصف واضح (١٠ حروف على الأقل).",
      err_loc: "حدّد مكان المشكلة على الخريطة.", err_generic: "حصلت مشكلة، جرّب تاني.",
      track_title: "متابعة بلاغ", track_lead: "اكتب رقم المتابعة اللي وصلك بعد الإرسال.",
      track_ref: "رقم المتابعة", track_ref_ph: "MIN-2026-01042",
      track_verify: "آخر ٤ أرقام من رقم الموبايل", track_verify_hint: "لو كتبت رقم موبايل وقت البلاغ.",
      track_btn: "اعرض البلاغ", track_locked: "الرقم صح بس محتاج آخر ٤ أرقام من الموبايل اللي اتكتب وقت البلاغ.",
      track_notfound: "مفيش بلاغ بالرقم ده. راجع الرقم وجرب تاني.",
      track_timeline: "مراحل البلاغ", track_eta: "مدة الاستجابة المعتمدة",
      track_limited: "البلاغ اتسجل من غير رقم موبايل، فبيظهر منه الحالة والمواعيد بس. لو محتاج التفاصيل الكاملة، كلّم الإدارة برقم المتابعة.",
      login_title: "دخول المسؤولين", login_lead: "الدخول بحساب الإدارة فقط.",
      login_email: "البريد الإلكتروني", login_pass: "كلمة المرور", login_btn: "دخول",
      login_err: "البريد أو كلمة المرور غير صحيحة.", logout: "خروج",
      login_forgot: "نسيت كلمة المرور؟",
      dash_title: "لوحة المسؤولين", dash_lead: "كل البلاغات، مصنّفة ومرتبة بأولوية محسوبة.",
      k_total: "إجمالي البلاغات", k_new: "جديدة", k_assigned: "موجّهة", k_resolved: "تم حلها",
      k_avg: "متوسط الأولوية", k_open: "مفتوحة", k_critical: "حرجة/عالية مفتوحة",
      k_overdue: "متأخرة عن مدتها", k_ai: "تحليل بثقة منخفضة", k_week: "آخر ٧ أيام",
      tab_queue: "الطابور", tab_map: "الخريطة", tab_insights: "التحليلات", tab_ask: "اسأل البيانات", tab_assistant: "المساعد",
      ai_briefing: "موجز المدينة", ai_refresh: "تحديث الموجز",
      ai_generating: "بيكتب الموجز من أرقام البلاغات...", ai_actions: "المطلوب في الشيفت الجاي",
      ai_numbers: "الأرقام اللي اتبنى عليها", ai_cached: "من كاش آخر ٣٠ دقيقة",
      filter_status: "الحالة", filter_cat: "النوع", filter_band: "الأولوية", all: "الكل", refresh: "تحديث",
      search_ph: "ابحث في الوصف أو رقم البلاغ", empty: "لا توجد بلاغات مطابقة.", loading: "بيحمّل...",
      t_ref: "البلاغ", t_cat: "التصنيف", t_prio: "الأولوية", t_dept: "الإدارة", t_status: "الحالة",
      t_created: "التاريخ", t_actions: "",
      st_new: "جديد", st_assigned: "موجّه", st_in_progress: "جاري التنفيذ", st_resolved: "تم الحل", st_rejected: "مرفوض",
      band_critical: "حرجة", band_high: "عالية", band_medium: "متوسطة", band_low: "منخفضة",
      dupe_of: "مشابه لـ", view_photo: "الصورة", details: "التفاصيل", close: "إغلاق",
      no_address: "بدون عنوان مسجّل", nearby: "بلاغ قريب", nearby_many: "بلاغات قريبة", late_by: "متأخر", sla_left: "المتبقي",
      save: "حفظ", saved: "تم الحفظ", ai_engine: "طريقة التحليل", ai_conf: "درجة الثقة",
      updated: "آخر تحديث", by_ai: "تحليل تلقائي",
      scope_city: "كل الإدارات", scope_dept: "إدارة واحدة",
      no_dept_title: "الحساب ده مش مربوط بإدارة",
      no_dept_body: "الحساب مسجّل لكن مش متحدد له إدارة، فمش هتشوف بلاغات. اطلب من مدير المنصة يربط الحساب بالإدارة المختصة.",
      ins_cat: "البلاغات حسب النوع", ins_status: "توزيع الحالات", ins_trend: "البلاغات آخر ١٤ يوم",
      ins_dept: "الأداء حسب الإدارة", ins_resolve: "زمن الحل حسب النوع (ساعة)", ins_hotspots: "أماكن التكرار",
      th_overdue: "متأخرة", th_avg_hours: "متوسط الحل",
      ask_title: "اسأل بيانات المدينة", ask_lead: "سؤال بالعربي أو الإنجليزي، والرد من أرقام البلاغات نفسها.",
      ask_ph: "مثال: إيه أكتر ٣ مناطق فيها بلاغات متكررة الشهر ده؟",
      ask_btn: "اسأل", ask_thinking: "بيدور في البيانات...",
      ask_sugg1: "إيه البلاغات اللي عدّت مدة الاستجابة؟",
      ask_sugg2: "أكتر ٣ أنواع مشاكل الشهر ده",
      ask_sugg3: "أماكن تكرار البلاغات",
      ask_sugg4: "إيه البلاغات الحرجة المفتوحة؟",
      chat_title: "مساعد البلاغات", chat_live: "متصل ببيانات البلاغات", chat_new: "محادثة جديدة",
      chat_ph: "اسأل عن البلاغات أو الأولويات أو اللي يتعمل النهاردة…", chat_send: "إرسال",
      chat_note: "الردود من بيانات البلاغات المسجّلة في نطاق إدارتك فقط.",
      chat_thinking: "بيراجع البلاغات…", chat_welcome: "أهلاً. أنا مساعد البلاغات — بسأل بيانات المنصة نفسها وأقولك الأولوية وليه، والخطوة العملية اللي تنفذها.",
      chat_you: "أنت", chat_assistant: "المساعد", chat_refs: "بلاغات مرتبطة", chat_follow: "أسئلة تالية",
      chat_err: "مش قادر أوصل للبيانات دلوقتي. جرّب تاني بعد لحظة.", chat_limit: "وصلت لحد الأسئلة في الساعة. جرّب بعد شوية.",
      chat_empty_scope: "مفيش بلاغات في نطاقك دلوقتي.", chat_opening: "بيفتح البلاغ",

      ask_intent: "الاستعلام", ask_rows: "الصفوف اللي اتقرأت", ask_empty: "الاستعلام رجع بدون صفوف.",
      ask_limit: "وصلت حد الأسئلة في الساعة. جرّب بعد شوية.",
      d_ai: "قراءة البلاغ", d_priority: "تفصيل الأولوية", d_timeline: "سجل البلاغ",
      d_status: "تغيير الحالة", d_reanalyse: "أعد التحليل", d_analysing: "بيحلل...",
      d_address: "العنوان", d_coords: "الإحداثيات", d_summary: "ملخص البلاغ",
      foot_desc: "منصة بلاغات مدينة المنيا. البلاغات تُصنّف وتُرتّب بالأولوية وتُوجّه للإدارة المختصة تلقائيًا.",
      foot_privacy_t: "الخصوصية",
      foot_privacy: "بيانات البلاغ (الصورة والموقع والوصف) تُستخدم لمعالجة البلاغ وتوجيهه للإدارة المختصة فقط، ولا تُنشر علنًا. بيانات المتابعة محمية برقم البلاغ وآخر ٤ أرقام من الموبايل.",
      foot_contact_t: "تواصل", foot_contact: "لمتابعة بلاغك استخدم رقم المتابعة في صفحة متابعة البلاغ.",
      foot_rights: "© 2026 سيفيك مايند — المنيا",
      foot_built: "منصة بلاغات مدينة المنيا"
    },
    en: {
      rep_f1: "No sign-in needed", rep_f2: "About a minute", rep_f3: "A reference number after sending",
      rep_old_t: "Already reported something?", rep_old_d: "Follow it with its reference number from the tracking page - no need to send it again.",
      tr_help_t: "No reference number?",
      tr_help_d: "Call citizen services at the governorate building with the mobile number you used and they can find the file. Hours: Sunday to Thursday, 9am - 3pm.",
      report_lead: "A clear photo, a pin on the map, two lines of description. The report reaches the department responsible for that kind of problem with a reference number.",
      track_lead: "Enter the reference number you got after sending, and you will see the status, the stages, and the committed response time.",
      brand: "Minya Reports", city: "Minya",
      nav_how: "How it works", nav_depts: "Departments", nav_faq: "FAQ",
      hero_title: "Report a street problem and it reaches the responsible department with a reference number",
      hero_lead: "A photo from your phone, a pin on the map, two lines of description. The report is classified, prioritised, and routed to the department that owns that kind of problem, with a number you can follow it by.",
      fact_no_login: "No sign-in needed", fact_ref: "A reference number per report", fact_24: "Open around the clock",
      after_title: "What happens after you report", after_lead: "The order of things, and the expected time for each stage.",
      after_1_t: "Within minutes", after_1_d: "You get a reference number on screen, and the report appears in the responsible department's queue with its priority.",
      after_2_t: "Within the committed time", after_2_d: "The department reviews the report and starts work. If the window passes with no movement, the report is counted late and shows in the department's follow-up.",
      after_3_t: "After it is fixed", after_3_d: "The status changes to resolved in the report record. If the problem returns, file a new report at the same place - it is linked to the old one.",
      after_note: "If you disagree with the department's decision, send the reference number to citizen services at the governorate and it is reviewed against the same report record.",
      faq_title: "Common questions",
      faq_1_q: "Can I report without signing in?", faq_1_a: "Yes. No account is needed. The reference number you get after sending is what you use to come back to the report.",
      faq_2_q: "I lost my reference number, what now?", faq_2_a: "It is shown on the confirmation screen. If you closed the page, give the mobile number you used to citizen services and they can find the report.",
      faq_3_q: "Why does a report need a photo?", faq_3_a: "The photo is what sets the category and severity, and separates a pavement pothole from a water leak. A clear photo travels faster than a long description.",
      faq_4_q: "What decides a report's priority?", faq_4_a: "Four things: how severe the problem is, how often it repeats in the same place, how much area it affects, and how recent it is. The score is shown to the official with its reason, not hidden.",
      faq_5_q: "It was marked fixed but I disagree, what now?", faq_5_a: "File a new report at the same place, say it disputes the earlier fix, and quote that reference. The new report is linked to the old one in the record.",
      contact_title: "If you need to speak to someone", contact_lead: "Citizen services handles questions and disputes about reports.",
      contact_where_t: "Where", contact_where: "Minya Governorate building - Citizen Services",
      contact_hours_t: "Working hours", contact_hours: "Sunday to Thursday, 9am - 3pm",
      contact_how_t: "Fastest route", contact_how: "Quote the reference number in any enquiry and it goes straight to the file",
      foot_links_t: "Links", foot_info_t: "Information",
      tagline: "Minya Governorate · City reports service",
      nav_report: "Report a problem", nav_officials: "Officials sign in", nav_track: "Track a report",
      hero_kicker: "City of Minya reporting platform",
      cta_report: "Submit a report", cta_officials: "Officials dashboard", cta_track: "Track a report",
      how_title: "How a report moves",
      how_lead: "Four steps, all automatic once you send it.",
      s1_t: "Photo and place", s1_d: "A phone photo and a pin on the map.",
      s2_t: "Automatic classification", s2_d: "Category and severity are set from the photo and the text with no manual step.",
      s3_t: "Computed priority", s3_d: "The platform formula: severity, repeat frequency, affected area, recency.",
      s4_t: "Automatic routing", s4_d: "The report lands with the responsible department, with a reference number and no human step.",
      live_note: "Every report reaches the responsible department the moment it is submitted, with a reference number you can return to at any time.",
      live_badge: "Live numbers from the report log",
      stats_title: "The city in numbers",
      stat_total: "reports filed", stat_resolved: "resolved", stat_open: "in progress",
      stat_avg: "average hours to resolve", stat_depts: "responsible departments", stat_30: "reports in 30 days",
      top_cats: "Most frequent problems",
      ai_title: "What the system does on every report",
      ai_lead: "Four steps run on every report, and a fifth for officials.",
      ai1_t: "Reading the photo", ai1_d: "Category and severity are read from the picture itself, not only from the words, so a clear photo reaches the right department faster.",
      ai2_t: "Duplicate detection", ai2_d: "Every new report is compared with earlier ones nearby: distance, text similarity, category and time. A repeat is linked to the report it repeats.",
      ai3_t: "Explainable priority", ai3_d: "The score is not a black box: every report shows each factor's contribution and the reason behind it, so an official can audit the ranking.",
      ai4_t: "Data analyst", ai4_d: "The officials dashboard answers a question in Arabic or English from the report data itself, and shows the rows it answered from.",
      dept_title: "Departments and response times",
      dept_lead: "Each kind of problem routes to one department, and each department has a committed response time.",
      th_dept: "Department", th_sla: "Response time", th_open: "Open reports", th_total: "Total",
      report_title: "Report a problem", report_lead: "Fill this in and you will get a reference number.",
      step1: "The problem", step2: "The place", step3: "Your details",
      f_photo: "Photo of the problem", f_photo_hint: "A clear photo from the spot (8 MB max).",
      f_choose: "Photograph the problem on site", f_change: "Change photo",
      f_take_photo: "Open the camera", f_choose_file: "Choose a file",
      f_submit_hint: "One minute, and the report reaches the responsible department with a reference.",
      f_cat: "Category (optional)", f_cat_auto: "Let the AI decide",
      f_desc: "Description", f_desc_ph: "Example: large pothole in the middle of the street at the school entrance, with standing water.",
      f_loc: "Where is it", f_loc_hint: "Tap the map, or use your current location.",
      f_use_loc: "Use my location", f_locating: "Getting your location...",
      f_addr: "Address or landmark (optional)", f_addr_ph: "Example: Taha Hussein St, in front of Al-Nour mosque",
      f_name: "Name (optional)", f_phone: "Mobile (optional)",
      f_phone_hint: "Its last 4 digits are what you use to follow the report.",
      f_submit: "Send report", f_submitting: "Sending your report...",
      f_consent: "By sending, you agree the details go to the responsible department.",
      res_title: "Report received",
      res_ref: "Reference", res_cat: "Category", res_prio: "Priority", res_dept: "Department",
      res_conf: "Classification confidence", res_dup: "Similar report", res_dup_yes: "Linked to an earlier report",
      res_again: "Send another", res_summary: "Report summary",
      res_why: "How the priority was computed", res_wait: "The AI is reading the photo and the text...",
      next_title: "What happens next", next1: "The report is filed and routed to the responsible department. Nobody needs to send it again.",
      next2: "The department reviews it and starts work. You can follow the status with your reference.",
      next3: "If the problem endangers safety, the report is given a high priority automatically.",
      eta_label: "Committed response time", copy_ref: "Copy reference", copied: "Copied",
      track_link: "Track this report",
      err_photo: "A photo is required.", err_desc: "Write a clear description (10 characters min).",
      err_loc: "Set the location on the map.", err_generic: "Something went wrong, try again.",
      track_title: "Track a report", track_lead: "Enter the reference you received after sending.",
      track_ref: "Reference", track_ref_ph: "MIN-2026-01042",
      track_verify: "Last 4 digits of the mobile number", track_verify_hint: "If you gave one when you filed it.",
      track_btn: "Show report", track_locked: "That reference exists. Enter the last 4 digits of the number given with the report.",
      track_notfound: "No report with that reference. Check the number and try again.",
      track_timeline: "Report history", track_eta: "Committed response time",
      track_limited: "This report was filed without a phone number, so only its status and dates are shown. Contact the department with the reference for the full details.",
      login_title: "Officials sign in", login_lead: "Department accounts only.",
      login_email: "Email", login_pass: "Password", login_btn: "Sign in",
      login_err: "Wrong email or password.", logout: "Sign out",
      login_forgot: "Forgot your password?",
      dash_title: "Officials dashboard", dash_lead: "Every report, classified and ranked by computed priority.",
      k_total: "Total reports", k_new: "New", k_assigned: "Assigned", k_resolved: "Resolved",
      k_avg: "Average priority", k_open: "Open", k_critical: "Critical/high open",
      k_overdue: "Past their deadline", k_ai: "Low-confidence analysis", k_week: "Last 7 days",
      tab_queue: "Queue", tab_map: "Map", tab_insights: "Insights", tab_ask: "Ask the data", tab_assistant: "Assistant",
      ai_briefing: "City brief", ai_refresh: "Refresh the brief",
      ai_generating: "Writing the brief from the report numbers...", ai_actions: "For the next shift",
      ai_numbers: "The numbers behind it", ai_cached: "Cached from the last 30 minutes",
      filter_status: "Status", filter_cat: "Category", filter_band: "Priority", all: "All", refresh: "Refresh",
      search_ph: "Search description or reference", empty: "No matching reports.", loading: "Loading...",
      t_ref: "Report", t_cat: "Category", t_prio: "Priority", t_dept: "Department", t_status: "Status",
      t_created: "Date", t_actions: "",
      st_new: "New", st_assigned: "Assigned", st_in_progress: "In progress", st_resolved: "Resolved", st_rejected: "Rejected",
      band_critical: "Critical", band_high: "High", band_medium: "Medium", band_low: "Low",
      dupe_of: "Similar to", view_photo: "Photo", details: "Details", close: "Close",
      no_address: "No address on file", nearby: "nearby reports", nearby_many: "nearby reports", late_by: "overdue", sla_left: "left",
      save: "Save", saved: "Saved", ai_engine: "Analysis", ai_conf: "Confidence",
      updated: "Updated", by_ai: "AI",
      scope_city: "All departments", scope_dept: "Single department",
      no_dept_title: "This account is not assigned to a department",
      no_dept_body: "The account exists but has no department, so it cannot see reports. Ask the platform administrator to assign it.",
      ins_cat: "Reports by category", ins_status: "Status split", ins_trend: "Reports over the last 14 days",
      ins_dept: "Department performance", ins_resolve: "Hours to resolve by category", ins_hotspots: "Repeat locations",
      th_overdue: "Overdue", th_avg_hours: "Avg hours",
      ask_title: "Ask the city data", ask_lead: "A question in Arabic or English, answered from the report numbers.",
      ask_ph: "Example: which 3 areas have the most repeat reports this month?",
      ask_btn: "Ask", ask_thinking: "Reading the data...",
      ask_sugg1: "Which reports are past their response time?",
      ask_sugg2: "Top 3 problem types this month",
      ask_sugg3: "Where are reports repeating?",
      ask_sugg4: "Which critical reports are still open?",
      chat_title: "Report assistant", chat_live: "Connected to live reports", chat_new: "New conversation",
      chat_ph: "Ask about reports, priorities, or what to do today…", chat_send: "Send",
      chat_note: "Answers come only from the reports recorded in your department's scope.",
      chat_thinking: "Reading the reports…", chat_welcome: "Hello. I am the report assistant - I read the platform's own data and tell you what matters first, why, and the practical next step.",
      chat_you: "You", chat_assistant: "Assistant", chat_refs: "Related reports", chat_follow: "Follow-ups",
      chat_err: "I cannot reach the data right now. Try again in a moment.", chat_limit: "Hourly question limit reached. Try again shortly.",
      chat_empty_scope: "No reports in your scope right now.", chat_opening: "Open report",

      ask_intent: "Query", ask_rows: "Rows read", ask_empty: "The query returned no rows.",
      ask_limit: "You have hit the hourly question limit. Try again shortly.",
      d_ai: "What the AI read", d_priority: "Priority breakdown", d_timeline: "Report history",
      d_status: "Change status", d_reanalyse: "Re-analyse", d_analysing: "Analysing...",
      d_address: "Address", d_coords: "Coordinates", d_summary: "Report summary",
      foot_desc: "The city of Minya reporting platform. Reports are classified, ranked by priority and routed to the responsible department automatically.",
      foot_privacy_t: "Privacy",
      foot_privacy: "Report data (photo, location, description) is used only to process the report and route it to the responsible department. It is never published. Tracking is protected by the reference plus the last 4 digits of the mobile number.",
      foot_contact_t: "Contact", foot_contact: "Follow up through the officials dashboard",
      foot_rights: "© 2026 CivicMind — Minya",
      foot_built: "Minya city reporting platform"
    }
  };

  let lang = localStorage.getItem("cm_lang") || "ar";
  const CFG = window.CIVICMIND || {};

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
    toast(msg, isErr, ms) {
      const el = document.createElement("div");
      el.className = "toast" + (isErr ? " err" : "");
      el.setAttribute("role", "status");
      el.textContent = msg;
      document.body.appendChild(el);
      setTimeout(() => el.remove(), ms || 4200);
    },
    esc(s) {
      return String(s == null ? "" : s).replace(/[&<>"']/g, (c) =>
        ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    },
    date(iso) {
      const d = new Date(iso);
      if (isNaN(d)) return "—";
      return d.toLocaleString(lang === "ar" ? "ar-EG" : "en-GB",
        { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
    },
    day(iso) {
      const d = new Date(iso);
      if (isNaN(d)) return "—";
      return d.toLocaleDateString(lang === "ar" ? "ar-EG" : "en-GB", { day: "2-digit", month: "short" });
    },
    num(n, digits) {
      if (n == null || isNaN(Number(n))) return "—";
      return Number(n).toLocaleString("en-US", { maximumFractionDigits: digits == null ? 0 : digits });
    },
    hours(h) {
      if (h == null || isNaN(Number(h))) return "—";
      const v = Number(h);
      if (v < 24) return api.num(v, 1) + (lang === "ar" ? " س" : "h");
      return api.num(v / 24, 1) + (lang === "ar" ? " يوم" : "d");
    },
    statusLabel(s) { return api.t("st_" + s); },
    bandLabel(b) { return api.t("band_" + (b || "low")); },
    catLabel(slug) {
      const C = {
        pothole: ["حفرة في الطريق", "Pothole"], water: ["تسريب مياه أو صرف", "Water leak"],
        garbage: ["قمامة متراكمة", "Garbage"], lighting: ["إنارة مكسورة", "Street light"],
        sidewalk: ["رصيف تالف", "Sidewalk"], tree: ["شجرة / مساحة خضراء", "Tree"],
        traffic: ["مشكلة مرورية", "Traffic"], safety: ["خطر على السلامة", "Safety hazard"],
        other: ["بلاغ آخر", "Other"]
      };
      const c = C[slug] || [slug || "—", slug || "—"];
      return lang === "ar" ? c[0] : c[1];
    },
    deptLabel(slug, ar, en) {
      if (ar || en) return lang === "ar" ? (ar || en) : (en || ar);
      return slug || "—";
    },
    /* ---- data ---- */
    async rpc(name, args, token) {
      const headers = { "Content-Type": "application/json", apikey: CFG.SUPABASE_KEY };
      if (token) headers.Authorization = "Bearer " + token;
      const res = await fetch(`${CFG.SUPABASE_URL}/rest/v1/rpc/${name}`, {
        method: "POST", headers, body: JSON.stringify(args || {})
      });
      const text = await res.text();
      let body = null;
      try { body = text ? JSON.parse(text) : null; } catch { body = text; }
      if (!res.ok) throw new Error((body && body.message) || ("HTTP " + res.status));
      return body;
    },
    async table(name, query, token) {
      const headers = { apikey: CFG.SUPABASE_KEY };
      if (token) headers.Authorization = "Bearer " + token;
      const res = await fetch(`${CFG.SUPABASE_URL}/rest/v1/${name}${query ? "?" + query : ""}`, { headers });
      if (!res.ok) throw new Error("HTTP " + res.status);
      return res.json();
    },
    /* ---- tiny charts ---- */
    sparkline(values, w, h) {
      const v = (values || []).map(Number);
      if (!v.length) return "";
      const max = Math.max.apply(null, v), min = Math.min.apply(null, v);
      const span = Math.max(1, max - min);
      const step = v.length > 1 ? w / (v.length - 1) : w;
      const pts = v.map((n, i) => `${(i * step).toFixed(1)},${(h - 4 - ((n - min) / span) * (h - 8)).toFixed(1)}`);
      return `<svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">
        <polyline fill="none" stroke="#0f6b5c" stroke-width="2" stroke-linecap="round" points="${pts.join(" ")}"/>
        <polyline fill="rgba(15,107,92,.10)" stroke="none" points="0,${h} ${pts.join(" ")} ${w},${h}"/>
      </svg>`;
    },
    bars(rows, opts) {
      const o = opts || {};
      const max = Math.max.apply(null, rows.map((r) => Number(r.value) || 0).concat([1]));
      return `<div class="chart">${rows.map((r) => `
        <div class="chart-row"><span class="lab" title="${api.esc(r.label)}">${api.esc(r.label)}</span>
        <span class="bar-track"><span class="bar-fill" style="width:${Math.round((Number(r.value) || 0) / max * 100)}%;background:${r.color || "#0f6b5c"}"></span></span>
        <span class="mono">${o.format ? o.format(r.value) : api.num(r.value)}</span></div>`).join("")}</div>`;
    },
    donut(parts, size) {
      const s = size || 108, total = parts.reduce((a, p) => a + (Number(p.value) || 0), 0) || 1;
      let acc = 0;
      const rings = parts.map((p) => {
        const frac = (Number(p.value) || 0) / total;
        const dash = `${(frac * 2 * Math.PI * (s / 2 - 10)).toFixed(2)} ${(2 * Math.PI * (s / 2 - 10)).toFixed(2)}`;
        const off = (-acc * 2 * Math.PI * (s / 2 - 10)).toFixed(2);
        acc += frac;
        return `<circle r="${s / 2 - 10}" cx="${s / 2}" cy="${s / 2}" fill="none" stroke="${p.color}" stroke-width="14"
          stroke-dasharray="${dash}" stroke-dashoffset="${off}" transform="rotate(-90 ${s / 2} ${s / 2})"></circle>`;
      }).join("");
      return `<svg width="${s}" height="${s}" viewBox="0 0 ${s} ${s}" aria-hidden="true">${rings}</svg>`;
    },
    async copy(text) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        const t = document.createElement("textarea");
        t.value = text; document.body.appendChild(t); t.select();
        try { document.execCommand("copy"); } catch { /* ignore */ }
        t.remove();
        return true;
      }
    }
  };

  window.CM = api;
  document.addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll(".lang-toggle button").forEach((b) => {
      b.addEventListener("click", () => api.setLang(b.dataset.lang));
    });
    api.apply();
  });
})();
