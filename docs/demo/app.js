/* CivicMind static demo - core: data, i18n, helpers, shell, router */
(function () {
  'use strict';
  var PAYLOAD = window.__CIVICMIND__;
  var D = PAYLOAD.data;
  var I18N = PAYLOAD.i18n;
  var IMG = PAYLOAD.images;

  var views = {};
  var initialLang = 'ar';
  try {
    var params = new URLSearchParams(location.search);
    if (params.get('lang') === 'en') initialLang = 'en';
    else if (params.get('lang') === 'ar') initialLang = 'ar';
    else if (localStorage.getItem('civicmind_demo_lang')) initialLang = localStorage.getItem('civicmind_demo_lang');
  } catch (e) {}
  var S = {
    lang: initialLang,
    route: 'overview',
    reportId: null,
    queueTab: 'submitted',
    queueOnlyAi: false,
    reportsPage: 1,
    reportsFilter: { search: '', category: '', status: '', sort: 'recent' },
    mapFilter: { category: '', status: '', days: 120, heat: false, clusters: true },
    mapSelected: null,
    analyticsDays: 210,
    analystAnswer: null,
    menuOpen: false
  };

  /* ---------------- i18n ---------------- */
  function t(key) {
    var entry = I18N[key];
    if (!entry) return key;
    return S.lang === 'ar' ? entry[0] : entry[1];
  }
  function isAr() { return S.lang === 'ar'; }
  function locale() { return isAr() ? 'ar-EG' : 'en-GB'; }

  var CATS = D.categories;
  var CAT = {};
  CATS.forEach(function (c) { CAT[c.slug] = c; });

  function catName(slug) {
    var c = CAT[slug];
    if (!c) return slug;
    return isAr() ? c.name_ar : c.name_en;
  }
  function districtName(name) {
    if (!name) return '—';
    var found = D.districts.filter(function (d) { return d.name_en === name; })[0];
    if (!found) return name;
    return isAr() ? found.name_ar : found.name_en;
  }
  function statusLabel(status) {
    var key = 'status_' + status;
    var value = t(key);
    return value === key ? status : value;
  }
  function statusClass(status) {
    return {
      submitted: 'b-slate', under_review: 'b-amber', verified: 'b-emerald', in_progress: 'b-sky',
      resolved: 'b-primary', rejected: 'b-red', duplicate: 'b-violet'
    }[status] || 'b-slate';
  }
  function statusBadge(status) {
    return '<span class="badge ' + statusClass(status) + '">' + esc(statusLabel(status)) + '</span>';
  }
  function priorityBadge(score) {
    var pct = Math.round((score || 0) * 100);
    var tone = pct >= 65 ? 'pri-hi' : pct >= 45 ? 'pri-mid' : 'pri-low';
    return '<span class="badge ' + tone + '">' + pct + '</span>';
  }

  /* ---------------- format ---------------- */
  function fmtDate(iso) {
    if (!iso) return '—';
    try {
      return new Date(iso).toLocaleDateString(locale(), { year: 'numeric', month: 'short', day: 'numeric' });
    } catch (e) { return iso.slice(0, 10); }
  }
  function fmtDateTime(iso) {
    if (!iso) return '—';
    try {
      return new Date(iso).toLocaleString(locale(), {
        year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
      });
    } catch (e) { return iso; }
  }
  function timeAgo(iso) {
    if (!iso) return '—';
    var diff = (Date.now() - new Date(iso).getTime()) / 1000;
    if (diff < 0) diff = 0;
    if (diff < 60) return isAr() ? 'الآن' : 'just now';
    var units = [
      [3600, 60, 'minute', 'دقيقة'], [86400, 3600, 'hour', 'ساعة'],
      [2592000, 86400, 'day', 'يوم'], [31536000, 2592000, 'month', 'شهر'],
      [Infinity, 31536000, 'year', 'سنة']
    ];
    for (var i = 0; i < units.length; i++) {
      var limit = units[i][0], divisor = units[i][1];
      if (diff < limit || i === units.length - 1) {
        var value = Math.floor(diff / divisor);
        if (isAr()) return value + ' ' + units[i][3];
        return value + ' ' + units[i][2] + (value > 1 ? 's' : '') + ' ago';
      }
    }
    return '';
  }
  function num(value) {
    if (value === null || value === undefined) return '—';
    return Number(value).toLocaleString('en-US');
  }
  function esc(text) {
    return String(text === null || text === undefined ? '' : text)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  /* ---------------- aggregates over the baked dataset ---------------- */
  var REPORTS = D.reports.slice();
  var CLUSTERS = D.clusters;
  var REPORT_BY_ID = {};
  REPORTS.forEach(function (r) { REPORT_BY_ID[r.id] = r; });

  var AGG = (function () {
    var statuses = {}, byCategory = {}, byDistrict = {}, trends = {}, predByCategory = {};
    var resolved = 0, prioritySum = 0, resolutionDays = [], flagged = 0, confident = 0, agree = 0;
    var week = 0, prevWeek = 0;
    var now = new Date(D.generated_at).getTime();
    REPORTS.forEach(function (r) {
      statuses[r.status] = (statuses[r.status] || 0) + 1;
      byCategory[r.category] = (byCategory[r.category] || 0) + 1;
      byDistrict[r.district] = (byDistrict[r.district] || 0) + 1;
      var created = new Date(r.created_at).getTime();
      var ageDays = (now - created) / 86400000;
      if (ageDays <= 7) week++;
      else if (ageDays <= 14) prevWeek++;
      var month = r.created_at.slice(0, 7);
      trends[month] = (trends[month] || 0) + 1;
      prioritySum += r.priority.score;
      if (r.status === 'resolved') {
        resolved++;
        if (r.resolved_at) resolutionDays.push((new Date(r.resolved_at) - new Date(r.created_at)) / 86400000);
      }
      if (r.prediction.requires_review) flagged++;
      confident += r.prediction.confidence;
      if (r.prediction.correct) agree++;
      predByCategory[r.prediction.predicted] = (predByCategory[r.prediction.predicted] || 0) + 1;
    });
    var pending = (statuses.submitted || 0) + (statuses.under_review || 0);
    var categories = CATS.map(function (c) {
      var items = REPORTS.filter(function (r) { return r.category === c.slug; });
      var done = items.filter(function (r) { return r.status === 'resolved'; }).length;
      return {
        slug: c.slug, count: items.length, color: c.color,
        resolution_rate: items.length ? Math.round(done / items.length * 100) : 0
      };
    }).sort(function (a, b) { return b.count - a.count; });
    var districts = Object.keys(byDistrict).map(function (name) {
      var items = REPORTS.filter(function (r) { return r.district === name; });
      var done = items.filter(function (r) { return r.status === 'resolved'; }).length;
      return {
        name: name, count: byDistrict[name],
        resolution_rate: items.length ? Math.round(done / items.length * 100) : 0
      };
    }).sort(function (a, b) { return b.count - a.count; });
    var trend = Object.keys(trends).sort().map(function (month) {
      return { month: month, count: trends[month] };
    });
    return {
      total: REPORTS.length,
      statuses: statuses,
      resolved: resolved,
      resolution_rate: Math.round(resolved / REPORTS.length * 1000) / 10,
      avg_priority: prioritySum / REPORTS.length,
      avg_resolution_days: resolutionDays.length
        ? Math.round(resolutionDays.reduce(function (a, b) { return a + b; }, 0) / resolutionDays.length * 10) / 10
        : null,
      pending_review: pending,
      ai_flagged: flagged,
      last_7_days: week,
      week_change: prevWeek ? Math.round((week - prevWeek) / prevWeek * 100) : null,
      categories: categories,
      districts: districts,
      trend: trend,
      clusters: CLUSTERS,
      clustered_reports: CLUSTERS.reduce(function (a, c) { return a + c.count; }, 0),
      predictions_total: REPORTS.length,
      avg_confidence: confident / REPORTS.length,
      agreement_rate: Math.round(agree / REPORTS.length * 1000) / 10,
      pred_by_category: predByCategory,
      duplicates_pending: REPORTS.reduce(function (acc, r) {
        return acc + r.duplicates.filter(function (d) { return d.review_status === 'pending'; }).length;
      }, 0) / 2,
      duplicates_confirmed: REPORTS.reduce(function (acc, r) {
        return acc + r.duplicates.filter(function (d) { return d.review_status === 'confirmed'; }).length;
      }, 0) / 2
    };
  })();

  /* ---------------- small render helpers ---------------- */
  function statCard(label, value, hint, tone) {
    return '<div class="card stat">' +
      '<p class="stat-label">' + esc(label) + '</p>' +
      '<p class="stat-value' + (tone ? ' ' + tone : '') + '">' + value + '</p>' +
      (hint ? '<p class="stat-hint">' + hint + '</p>' : '') +
      '</div>';
  }
  function barRow(name, value, max, color) {
    var width = max > 0 ? Math.max(2, Math.round(value / max * 100)) : 0;
    return '<div class="bar-row" style="margin-bottom:6px">' +
      '<span class="bar-name truncate" title="' + esc(name) + '">' + esc(name) + '</span>' +
      '<span style="flex:1;display:block"><span class="bar-track" style="display:block"><span class="bar-fill" style="width:' + width + '%;background:' + (color || 'var(--primary)') + '"></span></span></span>' +
      '<span class="bar-val tnum">' + num(value) + '</span></div>';
  }
  function trendChart(series, height) {
    var h = height || 220, w = 720, padL = 34, padR = 26, padT = 12, padB = 26;
    var max = Math.max.apply(null, series.map(function (s) { return s.count; }).concat([1]));
    var step = series.length > 1 ? (w - padL - padR) / (series.length - 1) : 0;
    var points = series.map(function (s, i) {
      var x = padL + i * step;
      var y = padT + (h - padT - padB) * (1 - s.count / max);
      return [x, y];
    });
    var line = points.map(function (p, i) { return (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join(' ');
    var area = line + ' L' + (padL + (series.length - 1) * step).toFixed(1) + ' ' + (h - padB) + ' L' + padL + ' ' + (h - padB) + ' Z';
    var grid = '', ticks = 4, i;
    for (i = 0; i <= ticks; i++) {
      var gy = padT + (h - padT - padB) * i / ticks;
      var gv = Math.round(max * (1 - i / ticks));
      grid += '<line x1="' + padL + '" y1="' + gy + '" x2="' + (w - padR) + '" y2="' + gy + '" stroke="#E6EDEA" stroke-width="1"/>' +
        '<text x="' + (padL - 8) + '" y="' + (gy + 4) + '" text-anchor="end" font-size="10" fill="#5B6B66">' + gv + '</text>';
    }
    var labels = series.map(function (s, idx) {
      if (series.length > 8 && idx % 2 !== 0) return '';
      var x = padL + idx * step;
      return '<text x="' + x + '" y="' + (h - 8) + '" text-anchor="middle" font-size="10" fill="#5B6B66">' + esc(s.month.slice(2)) + '</text>';
    }).join('');
    var dots = points.map(function (p, idx) {
      return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="3" fill="#087F5B"><title>' + esc(series[idx].month) + ': ' + series[idx].count + '</title></circle>';
    }).join('');
    return '<svg viewBox="0 0 ' + w + ' ' + h + '" width="100%" height="' + h + '" role="img" aria-label="' + esc(t('trend')) + '" style="direction:ltr">' +
      grid +
      '<path d="' + area + '" fill="rgba(8,127,91,.10)"/>' +
      '<path d="' + line + '" fill="none" stroke="#087F5B" stroke-width="2" stroke-linejoin="round"/>' +
      dots + labels + '</svg>';
  }
  function donut(data, size) {
    var s = size || 190, r = 62, cx = s / 2, cy = s / 2, stroke = 22;
    var total = data.reduce(function (a, d) { return a + d.value; }, 0) || 1;
    var circumference = 2 * Math.PI * r, offset = 0;
    var arcs = data.map(function (d) {
      var length = d.value / total * circumference;
      var el = '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="' + d.color + '" stroke-width="' + stroke +
        '" stroke-dasharray="' + length.toFixed(2) + ' ' + (circumference - length).toFixed(2) +
        '" stroke-dashoffset="' + (-offset).toFixed(2) + '" transform="rotate(-90 ' + cx + ' ' + cy + ')"><title>' + esc(d.name) + ': ' + d.value + '</title></circle>';
      offset += length;
      return el;
    }).join('');
    return '<div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap">' +
      '<svg width="' + s + '" height="' + s + '" viewBox="0 0 ' + s + ' ' + s + '">' + arcs +
      '<text x="' + cx + '" y="' + (cy - 2) + '" text-anchor="middle" font-size="22" font-weight="700" fill="#202B27">' + total + '</text>' +
      '<text x="' + cx + '" y="' + (cy + 16) + '" text-anchor="middle" font-size="10" fill="#5B6B66">' + esc(t('reports')) + '</text></svg>' +
      '<div style="display:flex;flex-direction:column;gap:5px;font-size:12px;color:var(--muted)">' +
      data.map(function (d) {
        return '<span class="legend-item"><span class="dot" style="background:' + d.color + '"></span>' + esc(d.name) + ' <b style="color:var(--ink)">' + d.value + '</b></span>';
      }).join('') + '</div></div>';
  }

  /* ---------------- navigation ---------------- */
  var NAV = [
    { title: 'section_reviewer', items: [
      { route: 'queue', label: 'nav_queue', icon: '☑' },
      { route: 'history', label: 'nav_history', icon: '↺' }
    ] },
    { title: 'section_admin', items: [
      { route: 'overview', label: 'nav_overview', icon: '▦' },
      { route: 'map', label: 'nav_city_map', icon: '◉' },
      { route: 'reports', label: 'nav_reports', icon: '▤' },
      { route: 'ai', label: 'nav_ai', icon: '✧' },
      { route: 'patterns', label: 'nav_patterns', icon: '◈' },
      { route: 'analytics', label: 'nav_analytics', icon: '◫' },
      { route: 'users', label: 'nav_users', icon: '☰' },
      { route: 'settings', label: 'nav_settings', icon: '⚙' }
    ] }
  ];

  function renderSidebar() {
    var sections = NAV.map(function (section) {
      var items = section.items.map(function (item) {
        var badge = item.route === 'queue' ? AGG.pending_review : 0;
        return '<a class="nav-item' + (S.route === item.route || (S.route === 'report' && item.route === 'queue') ? ' active' : '') +
          '" href="#/' + item.route + '">' +
          '<span class="nav-icon">' + item.icon + '</span><span class="flex1">' + esc(t(item.label)) + '</span>' +
          (badge ? '<span class="nav-badge">' + badge + '</span>' : '') + '</a>';
      }).join('');
      return '<div><p class="nav-title">' + esc(t(section.title)) + '</p>' + items + '</div>';
    }).join('');
    return '<div class="brand">' +
      '<span class="brand-mark">C</span>' +
      '<span><span class="brand-name">' + esc(t('app_name')) + '</span>' +
      '<span class="brand-tag">' + esc(t('tagline')) + '</span></span></div>' +
      '<nav class="nav">' + sections + '</nav>' +
      '<div class="sidebar-foot"><a class="nav-item" href="#/credits"><span class="nav-icon">◍</span>' + esc(t('photo')) + ' · ' + (isAr() ? 'المصادر' : 'credits') + '</a></div>';
  }

  function renderHeader() {
    return '<div class="topbar-left">' +
      '<button class="menu-btn" data-action="toggle-menu" aria-label="menu">☰</button>' +
      '<span class="pilot">' + esc(t('pilot_city')) + ': <strong>' + esc(isAr() ? D.city.name_ar : D.city.name_en) + '</strong></span>' +
      '<span class="badge badge-line">Demo</span>' +
      '</div>' +
      '<div class="topbar-right">' +
      '<div class="lang-switch">' +
      '<button data-action="lang" data-lang="en" class="' + (!isAr() ? 'on' : '') + '">EN</button>' +
      '<button data-action="lang" data-lang="ar" class="' + (isAr() ? 'on' : '') + '">العربية</button>' +
      '</div>' +
      '<div class="user"><div class="user-meta"><div class="user-name">' + (isAr() ? 'نور عبد الرحمن' : 'Nour Abdelrahman') + '</div>' +
      '<div class="user-role">' + esc(t('role_admin')) + '</div></div>' +
      '<div class="avatar">N</div></div></div>';
  }

  function toast(message) {
    var el = document.getElementById('toast');
    el.textContent = message;
    el.classList.add('on');
    clearTimeout(toast._timer);
    toast._timer = setTimeout(function () { el.classList.remove('on'); }, 2200);
  }

  function parseRoute() {
    var hash = (location.hash || '#/overview').replace(/^#\/?/, '');
    var parts = hash.split('/').filter(Boolean);
    if (parts[0] === 'report' && parts[1]) {
      S.route = 'report';
      S.reportId = parts[1];
      return;
    }
    var known = ['overview', 'map', 'reports', 'queue', 'history', 'ai', 'patterns', 'analytics', 'users', 'settings', 'credits'];
    S.route = known.indexOf(parts[0]) >= 0 ? parts[0] : 'overview';
    S.reportId = null;
  }

  var activeMap = null;
  function destroyMap() {
    if (activeMap) { try { activeMap.remove(); } catch (e) {} activeMap = null; }
  }

  function render() {
    parseRoute();
    destroyMap();
    document.documentElement.lang = isAr() ? 'ar' : 'en';
    document.documentElement.dir = isAr() ? 'rtl' : 'ltr';
    var sidebar = document.getElementById('sidebar');
    sidebar.className = 'sidebar' + (S.menuOpen ? ' open' : '');
    sidebar.innerHTML = renderSidebar();
    document.getElementById('topbar').innerHTML = renderHeader();
    var view = document.getElementById('view');
    var fn = views[S.route] || views.overview;
    var html = fn ? fn(S.reportId) : '';
    view.innerHTML = html;
    S.menuOpen = false;
    if (views.initCityMap) views.initCityMap();
    if (views.initPatternsMap) views.initPatternsMap();
    if (views.initReportMap) views.initReportMap();
  }

  /* ---------------- leaflet helpers ---------------- */
  function makeMap(el, options) {
    var map = L.map(el, { zoomControl: true, scrollWheelZoom: true, attributionControl: true })
      .setView([D.city.center_lat, D.city.center_lon], options && options.zoom ? options.zoom : D.city.zoom);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors', maxZoom: 19
    }).addTo(map);
    setTimeout(function () { map.invalidateSize(); }, 120);
    activeMap = map;
    return map;
  }
  function pinIcon(color) {
    return L.divIcon({
      className: '', html: '<div class="marker-pin" style="background:' + color + '"></div>',
      iconSize: [16, 16], iconAnchor: [8, 8]
    });
  }
  function reportPopup(report) {
    return '<div style="min-width:190px;max-width:230px">' +
      '<b>' + esc(report.reference) + '</b>' +
      '<div style="margin:2px 0 4px;color:#202B27">' + esc(report.title) + '</div>' +
      '<div style="font-size:11px;color:#5B6B66">' + esc(catName(report.category)) + ' · ' + esc(districtName(report.district)) + '</div>' +
      '<div style="font-size:11px;color:#5B6B66">' + esc(t('priority')) + ' ' + Math.round(report.priority.score * 100) + '</div>' +
      '</div>';
  }

  /* ---------------- delegated events ---------------- */
  document.addEventListener('click', function (event) {
    var target = event.target.closest('[data-action]');
    if (!target) return;
    var action = target.getAttribute('data-action');
    if (action === 'lang') {
      S.lang = target.getAttribute('data-lang');
      try { localStorage.setItem('civicmind_demo_lang', S.lang); } catch (e) {}
      render();
    } else if (action === 'toggle-menu') {
      S.menuOpen = !S.menuOpen;
      document.getElementById('sidebar').classList.toggle('open', S.menuOpen);
    } else if (action === 'open-report') {
      location.hash = '#/report/' + target.getAttribute('data-id');
    } else if (action === 'back') {
      history.length > 1 ? history.back() : (location.hash = '#/queue');
    } else if (action === 'queue-tab') {
      S.queueTab = target.getAttribute('data-tab');
      S.reportsPage = 1;
      render();
    } else if (action === 'queue-ai') {
      S.queueOnlyAi = !S.queueOnlyAi;
      render();
    } else if (action === 'reports-page') {
      S.reportsPage = parseInt(target.getAttribute('data-page'), 10);
      render();
    } else if (action === 'decide') {
      var report = REPORT_BY_ID[target.getAttribute('data-id')];
      var decision = target.getAttribute('data-decision');
      if (report && decision) {
        report.status = decision;
        if (decision === 'resolved') report.resolved_at = new Date().toISOString();
        toast(t('decision_done'));
        render();
      }
    } else if (action === 'select-map-report') {
      S.mapSelected = target.getAttribute('data-id');
      if (views.selectMapReport) views.selectMapReport(S.mapSelected); else render();
    } else if (action === 'ask-example') {
      var input = document.getElementById('analyst-q');
      input.value = target.getAttribute('data-q');
      views.runAnalyst(input.value);
    } else if (action === 'ask') {
      views.runAnalyst(document.getElementById('analyst-q').value);
    } else if (action === 'save-settings') {
      toast(t('saved'));
    }
  });

  document.addEventListener('change', function (event) {
    var el = event.target;
    var field = el.getAttribute('data-filter');
    if (!field) return;
    if (field.indexOf('map-') === 0) {
      var key = field.slice(4);
      S.mapFilter[key] = el.type === 'checkbox' ? el.checked : el.value;
      if (key === 'days') S.mapFilter.days = parseInt(el.value, 10);
      render();
    } else if (field.indexOf('reports-') === 0) {
      S.reportsFilter[field.slice(8)] = el.value;
      S.reportsPage = 1;
      render();
    } else if (field === 'analytics-days') {
      S.analyticsDays = parseInt(el.value, 10);
      render();
    } else if (field === 'row-status') {
      var report = REPORT_BY_ID[el.getAttribute('data-id')];
      if (report && el.value) {
        report.status = el.value;
        toast(t('decision_done'));
        render();
      }
    }
  });

  document.addEventListener('keydown', function (event) {
    if (event.key === 'Enter' && event.target && event.target.id === 'analyst-q') views.runAnalyst(event.target.value);
  });

  var searchTimer = null;
  document.addEventListener('input', function (event) {
    var el = event.target;
    if (!el || el.getAttribute('data-filter') !== 'reports-search') return;
    var value = el.value;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(function () {
      S.reportsFilter.search = value;
      S.reportsPage = 1;
      render();
      var input = document.getElementById('reports-search');
      if (input) {
        input.focus();
        try { input.setSelectionRange(input.value.length, input.value.length); } catch (e) {}
      }
    }, 320);
  });

  window.addEventListener('hashchange', render);

  window.CM = {
    views: views, S: S, t: t, esc: esc, num: num, catName: catName, districtName: districtName, statusBadge: statusBadge,
    priorityBadge: priorityBadge, fmtDate: fmtDate, fmtDateTime: fmtDateTime, timeAgo: timeAgo,
    statCard: statCard, barRow: barRow, trendChart: trendChart, donut: donut, AGG: AGG, REPORTS: REPORTS,
    CLUSTERS: CLUSTERS, REPORT_BY_ID: REPORT_BY_ID, CATS: CATS, CAT: CAT, D: D, IMG: IMG, render: render,
    makeMap: makeMap, setActiveMap: function (map) { activeMap = map; }, pinIcon: pinIcon, reportPopup: reportPopup, toast: toast, isAr: isAr,
    get activeMap() { return activeMap; }
  };
})();

/* CivicMind static demo - views part 1: overview, city map, reports, queue, history */
(function () {
  'use strict';
  var CM = window.CM, views = CM.views;
  var t = CM.t, esc = CM.esc, num = CM.num, catName = CM.catName, districtName = CM.districtName;
  var statusBadge = CM.statusBadge, priorityBadge = CM.priorityBadge, fmtDate = CM.fmtDate;
  var fmtDateTime = CM.fmtDateTime, timeAgo = CM.timeAgo, statCard = CM.statCard, barRow = CM.barRow;
  var AGG = CM.AGG, REPORTS = CM.REPORTS, CLUSTERS = CM.CLUSTERS, IMG = CM.IMG, D = CM.D;
  var S = CM.S;

  var STATUS_COLORS = {
    submitted: '#94A3B8', under_review: '#B7791F', verified: '#20A779', in_progress: '#1D6FB8',
    resolved: '#087F5B', rejected: '#B91C1C', duplicate: '#7C5CBF'
  };

  function statusPieData() {
    return Object.keys(AGG.statuses).sort(function (a, b) { return AGG.statuses[b] - AGG.statuses[a]; })
      .map(function (key) {
        return { name: CM.t('status_' + key), value: AGG.statuses[key], color: STATUS_COLORS[key] };
      });
  }

  function trendSeries(days) {
    var now = new Date(D.generated_at).getTime();
    return AGG.trend.filter(function (point) {
      var end = new Date(point.month + '-28T00:00:00Z').getTime();
      return (now - end) / 86400000 <= days + 31;
    });
  }

  /* ---------------- overview ---------------- */
  views.overview = function () {
    var recent = REPORTS.slice().sort(function (a, b) { return new Date(b.created_at) - new Date(a.created_at); }).slice(0, 6);
    var clusters = CLUSTERS.slice(0, 5).map(function (cluster) {
      return '<div class="row" style="justify-content:space-between;border:1px solid var(--line);border-radius:10px;padding:8px 12px">' +
        '<div><p style="font-size:13px;font-weight:500">' + esc(t('hotspot')) + ' #' + cluster.cluster_id + ' · ' + esc(districtName(cluster.district)) + '</p>' +
        '<p class="xs muted">' + cluster.count + ' ' + esc(t('reports')) + ' · ' + esc(catName(cluster.dominant_category)) + ' · ' + Math.round(cluster.radius_m) + ' m</p></div>' +
        '<a class="link xs" href="#/map">' + esc(t('view')) + '</a></div>';
    }).join('');

    return '<div class="stack">' +
      '<div class="page-head"><div><h1>' + esc(t('admin_overview')) + '</h1>' +
      '<p class="page-sub">' + esc(t('admin_overview_sub')) + '</p></div>' +
      '<a class="btn btn-ghost btn-sm" href="#/analytics">' + esc(t('nav_analytics')) + '</a></div>' +

      '<div class="grid g4">' +
      statCard(t('total_reports'), num(AGG.total)) +
      statCard(t('resolution_rate'), AGG.resolution_rate + '%', AGG.resolved + ' ' + esc(t('status_resolved')), 't-primary') +
      statCard(t('avg_priority'), Math.round(AGG.avg_priority * 100)) +
      statCard(t('active_clusters'), AGG.clusters.length, AGG.clustered_reports + ' ' + esc(t('reports'))) +
      statCard(t('last_7_days'), num(AGG.last_7_days), AGG.week_change === null ? '' : (AGG.week_change > 0 ? '+' : '') + AGG.week_change + '%') +
      statCard(t('pending_review'), num(AGG.pending_review), '', 't-warn') +
      statCard(t('ai_flagged'), num(AGG.ai_flagged), '', 't-warn') +
      statCard(t('avg_resolution'), AGG.avg_resolution_days === null ? '—' : AGG.avg_resolution_days) +
      '</div>' +

      '<div class="grid g-2-1">' +
      '<div class="card card-pad"><h2>' + esc(t('trend')) + '</h2>' +
      '<p class="xs muted" style="margin-bottom:8px">' + esc(t('trend_sub')) + '</p>' +
      CM.trendChart(trendSeries(210), 240) + '</div>' +
      '<div class="card card-pad"><h2 style="margin-bottom:8px">' + esc(t('by_status')) + '</h2>' +
      CM.donut(statusPieData(), 180) + '</div>' +
      '</div>' +

      '<div class="grid g2">' +
      '<div class="card card-pad"><h2 style="margin-bottom:10px">' + esc(t('by_category')) + '</h2>' +
      AGG.categories.map(function (c) {
        return barRow(catName(c.slug), c.count, AGG.categories[0].count, c.color);
      }).join('') + '</div>' +
      '<div class="card card-pad"><h2 style="margin-bottom:10px">' + esc(t('active_clusters')) + '</h2>' +
      '<div class="stack" style="gap:8px">' + clusters + '</div></div>' +
      '</div>' +

      '<div class="card"><div class="row" style="justify-content:space-between;padding:16px 16px 0">' +
      '<h2>' + esc(t('reports')) + '</h2><a class="link xs" href="#/reports">' + esc(t('all')) + '</a></div>' +
      '<div style="overflow-x:auto"><table class="table"><thead><tr>' +
      '<th>' + esc(t('report')) + '</th><th>' + esc(t('category')) + '</th><th>' + esc(t('district')) + '</th>' +
      '<th>' + esc(t('status')) + '</th><th>' + esc(t('priority')) + '</th><th>' + esc(t('date')) + '</th>' +
      '</tr></thead><tbody>' +
      recent.map(function (r) {
        return '<tr><td><a class="link td-ref" href="#/report/' + r.id + '">' + esc(r.reference) + '</a>' +
          '<span class="td-sub">' + esc(r.title) + '</span></td>' +
          '<td>' + esc(catName(r.category)) + '</td><td>' + esc(districtName(r.district)) + '</td>' +
          '<td>' + statusBadge(r.status) + '</td><td>' + priorityBadge(r.priority.score) + '</td>' +
          '<td class="muted xs nowrap">' + esc(fmtDate(r.created_at)) + '</td></tr>';
      }).join('') + '</tbody></table></div></div>' +
      '</div>';
  };

  /* ---------------- city map ---------------- */
  function mapReports() {
    var filter = S.mapFilter;
    var now = new Date(D.generated_at).getTime();
    return REPORTS.filter(function (r) {
      if (filter.category && r.category !== filter.category) return false;
      if (filter.status && r.status !== filter.status) return false;
      if (filter.days && (now - new Date(r.created_at)) / 86400000 > filter.days) return false;
      return true;
    });
  }

  function selectedPanel(report) {
    if (!report) {
      return '<p class="xs muted">' + esc(t('select_report')) + '</p>';
    }
    return '<div class="stack" style="gap:6px">' +
      '<a class="link" href="#/report/' + report.id + '">' + esc(report.reference) + '</a>' +
      '<p style="font-weight:500" dir="auto">' + esc(report.title) + '</p>' +
      '<p class="xs muted">' + esc(catName(report.category)) + ' · ' + esc(districtName(report.district)) + '</p>' +
      '<div class="row" style="gap:6px">' + statusBadge(report.status) + priorityBadge(report.priority.score) + '</div>' +
      '<img class="thumb-lg" alt="" src="' + IMG[report.image] + '">' +
      '<p class="xxs muted">' + esc(timeAgo(report.created_at)) + '</p></div>';
  }

  views.map = function () {
    var reports = mapReports();
    var byDistrict = {};
    reports.forEach(function (r) { byDistrict[r.district] = (byDistrict[r.district] || 0) + 1; });
    var districts = Object.keys(byDistrict).map(function (name) { return { name: name, count: byDistrict[name] }; })
      .sort(function (a, b) { return b.count - a.count; });
    var maxDistrict = districts.length ? districts[0].count : 1;
    var clusterList = CLUSTERS.slice(0, 8).map(function (cluster) {
      return '<div class="row" style="justify-content:space-between;font-size:12px">' +
        '<span>#' + cluster.cluster_id + ' ' + esc(districtName(cluster.district)) + '</span>' +
        '<span class="badge b-primary">' + cluster.count + '</span></div>';
    }).join('');

    return '<div class="stack">' +
      '<div class="page-head"><div><h1>' + esc(t('city_map_title')) + '</h1>' +
      '<p class="page-sub">' + esc(t('city_map_sub')) + '</p></div>' +
      '<div class="row">' +
      '<select class="input" data-filter="map-category"><option value="">' + esc(t('all_categories')) + '</option>' +
      CM.CATS.map(function (c) {
        return '<option value="' + c.slug + '"' + (S.mapFilter.category === c.slug ? ' selected' : '') + '>' + esc(catName(c.slug)) + '</option>';
      }).join('') + '</select>' +
      '<select class="input" data-filter="map-status"><option value="">' + esc(t('all_statuses')) + '</option>' +
      ['submitted', 'under_review', 'verified', 'in_progress', 'resolved', 'rejected'].map(function (status) {
        return '<option value="' + status + '"' + (S.mapFilter.status === status ? ' selected' : '') + '>' + esc(t('status_' + status)) + '</option>';
      }).join('') + '</select>' +
      '<select class="input" data-filter="map-days">' +
      [30, 90, 120, 240, 365].map(function (days) {
        return '<option value="' + days + '"' + (S.mapFilter.days === days ? ' selected' : '') + '>' + days + ' ' + esc(t('days')) + '</option>';
      }).join('') + '</select>' +
      '<label class="legend-item"><input type="checkbox" data-filter="map-heat"' + (S.mapFilter.heat ? ' checked' : '') + '>' + esc(t('heatmap')) + '</label>' +
      '<label class="legend-item"><input type="checkbox" data-filter="map-clusters"' + (S.mapFilter.clusters ? ' checked' : '') + '>' + esc(t('clustering')) + '</label>' +
      '</div></div>' +

      '<div class="grid g-3-1">' +
      '<div class="card" style="padding:8px">' +
      '<div class="map-wrap" dir="ltr"><div id="city-map" class="map"></div></div>' +
      '<div class="legend"><span class="xxs muted" style="font-weight:600;text-transform:uppercase;letter-spacing:.05em">' + esc(t('map_legend')) + '</span>' +
      CM.CATS.map(function (c) {
        return '<span class="legend-item"><span class="dot" style="background:' + c.color + '"></span>' + esc(catName(c.slug)) + '</span>';
      }).join('') +
      '<span class="xxs muted">· ' + reports.length + ' ' + esc(t('reports')) + ' · ' + CLUSTERS.length + ' ' + esc(t('active_clusters')) + '</span>' +
      '</div></div>' +

      '<div class="stack" style="gap:12px">' +
      '<div class="card card-pad"><h3 style="margin-bottom:10px">' + esc(t('area_stats')) + '</h3>' +
      '<div style="max-height:250px;overflow:auto">' +
      districts.map(function (d) { return barRow(districtName(d.name), d.count, maxDistrict); }).join('') +
      '</div></div>' +
      '<div class="card card-pad"><h3 style="margin-bottom:8px">' + esc(t('details')) + '</h3>' +
      '<div id="map-selected">' + selectedPanel(S.mapSelected ? CM.REPORT_BY_ID[S.mapSelected] : null) + '</div></div>' +
      '<div class="card card-pad"><h3 style="margin-bottom:8px">' + esc(t('active_clusters')) + '</h3>' +
      '<div class="stack" style="gap:6px">' + clusterList + '</div></div>' +
      '</div></div></div>';
  };

  views.initCityMap = function () {
    var el = document.getElementById('city-map');
    if (!el || !window.L) return;
    var map = CM.makeMap(el, { zoom: 12 });
    var filter = S.mapFilter;
    var reports = mapReports();

    if (filter.heat) {
      reports.forEach(function (report) {
        L.circle([report.lat, report.lon], {
          radius: 220, stroke: false, fillColor: report.priority.score > 0.6 ? '#B91C1C' : report.priority.score > 0.45 ? '#B7791F' : '#20A779',
          fillOpacity: 0.28
        }).addTo(map);
      });
    }

    if (filter.clusters) {
      CLUSTERS.forEach(function (cluster) {
        L.circle([cluster.lat, cluster.lon], {
          radius: Math.max(80, cluster.radius_m), color: '#087F5B', weight: 1.5, fillColor: '#20A779', fillOpacity: 0.16
        }).addTo(map).bindTooltip(cluster.count + ' ' + t('reports') + ' · ' + catName(cluster.dominant_category), { direction: 'top' });
        L.marker([cluster.lat, cluster.lon], {
          icon: L.divIcon({
            className: '', html: '<div class="cluster-bubble" style="width:34px;height:34px">' + cluster.count + '</div>',
            iconSize: [34, 34], iconAnchor: [17, 17]
          })
        }).addTo(map).on('click', function () { views.selectMapReport(cluster.references[0]); });
      });
    }

    reports.forEach(function (report) {
      var color = (CM.CAT[report.category] || {}).color || '#087F5B';
      L.marker([report.lat, report.lon], { icon: CM.pinIcon(color) })
        .addTo(map)
        .bindPopup(CM.reportPopup(report))
        .on('click', function () { views.selectMapReport(report.id); });
    });
  };

  views.selectMapReport = function (id) {
    var report = CM.REPORT_BY_ID[id];
    if (!report) return;
    S.mapSelected = id;
    var panel = document.getElementById('map-selected');
    if (panel) panel.innerHTML = selectedPanel(report);
  };

  /* ---------------- reports management ---------------- */
  function filteredReports() {
    var filter = S.reportsFilter;
    var items = REPORTS.filter(function (r) {
      if (filter.category && r.category !== filter.category) return false;
      if (filter.status && r.status !== filter.status) return false;
      if (filter.search) {
        var haystack = (r.reference + ' ' + r.title + ' ' + r.description + ' ' + r.district + ' ' + r.reporter).toLowerCase();
        if (haystack.indexOf(filter.search.toLowerCase()) < 0) return false;
      }
      return true;
    });
    if (filter.sort === 'priority') items.sort(function (a, b) { return b.priority.score - a.priority.score; });
    else if (filter.sort === 'oldest') items.sort(function (a, b) { return new Date(a.created_at) - new Date(b.created_at); });
    else items.sort(function (a, b) { return new Date(b.created_at) - new Date(a.created_at); });
    return items;
  }

  views.reports = function () {
    var items = filteredReports();
    var pageSize = 15;
    var pages = Math.max(1, Math.ceil(items.length / pageSize));
    if (S.reportsPage > pages) S.reportsPage = pages;
    var page = S.reportsPage;
    var slice = items.slice((page - 1) * pageSize, page * pageSize);
    var filter = S.reportsFilter;

    var rows = slice.map(function (r) {
      return '<tr><td><a class="link td-ref" href="#/report/' + r.id + '">' + esc(r.reference) + '</a>' +
        '<span class="td-sub">' + esc(r.title) + '</span></td>' +
        '<td>' + esc(catName(r.category)) + '</td>' +
        '<td>' + esc(districtName(r.district)) + '</td>' +
        '<td>' + statusBadge(r.status) + '</td>' +
        '<td>' + priorityBadge(r.priority.score) + '</td>' +
        '<td class="xs">' + esc(r.reporter) + '</td>' +
        '<td class="muted xs nowrap">' + esc(fmtDate(r.created_at)) + '</td>' +
        '<td><select class="input input-sm" data-filter="row-status" data-id="' + r.id + '">' +
        '<option value="">' + esc(t('set_status')) + '</option>' +
        ['under_review', 'verified', 'in_progress', 'resolved', 'rejected'].map(function (status) {
          return '<option value="' + status + '">' + esc(t('status_' + status)) + '</option>';
        }).join('') + '</select></td></tr>';
    }).join('');

    return '<div class="stack">' +
      '<div class="page-head"><h1>' + esc(t('reports_management')) + '</h1>' +
      '<div class="row">' +
      '<input class="input input-sm" style="width:190px" id="reports-search" placeholder="' + esc(t('search')) + '" data-filter="reports-search" value="' + esc(filter.search) + '">' +
      '<select class="input" data-filter="reports-category"><option value="">' + esc(t('all_categories')) + '</option>' +
      CM.CATS.map(function (c) {
        return '<option value="' + c.slug + '"' + (filter.category === c.slug ? ' selected' : '') + '>' + esc(catName(c.slug)) + '</option>';
      }).join('') + '</select>' +
      '<select class="input" data-filter="reports-status"><option value="">' + esc(t('all_statuses')) + '</option>' +
      ['submitted', 'under_review', 'verified', 'in_progress', 'resolved', 'rejected', 'duplicate'].map(function (status) {
        return '<option value="' + status + '"' + (filter.status === status ? ' selected' : '') + '>' + esc(t('status_' + status)) + '</option>';
      }).join('') + '</select>' +
      '<select class="input" data-filter="reports-sort">' +
      '<option value="recent"' + (filter.sort === 'recent' ? ' selected' : '') + '>' + esc(t('newest')) + '</option>' +
      '<option value="priority"' + (filter.sort === 'priority' ? ' selected' : '') + '>' + esc(t('highest_priority')) + '</option>' +
      '<option value="oldest"' + (filter.sort === 'oldest' ? ' selected' : '') + '>' + esc(t('oldest')) + '</option>' +
      '</select></div></div>' +

      '<div class="card" style="overflow:hidden">' +
      (slice.length ? '<div style="overflow-x:auto"><table class="table"><thead><tr>' +
        '<th>' + esc(t('report')) + '</th><th>' + esc(t('category')) + '</th><th>' + esc(t('district')) + '</th>' +
        '<th>' + esc(t('status')) + '</th><th>' + esc(t('priority')) + '</th><th>' + esc(t('reporter')) + '</th>' +
        '<th>' + esc(t('date')) + '</th><th>' + esc(t('actions')) + '</th></tr></thead><tbody>' + rows + '</tbody></table></div>'
        : '<div class="empty">' + esc(t('no_results')) + '</div>') +
      '<div class="row" style="justify-content:space-between;padding:10px 14px;border-top:1px solid var(--line)">' +
      '<span class="xs muted">' + esc(t('total')) + ': ' + items.length + '</span>' +
      '<div class="row" style="gap:8px">' +
      '<button class="btn btn-ghost btn-sm" data-action="reports-page" data-page="' + (page - 1) + '"' + (page <= 1 ? ' disabled' : '') + '>' + esc(t('previous')) + '</button>' +
      '<span class="xs muted">' + esc(t('page')) + ' ' + page + ' ' + esc(t('of')) + ' ' + pages + '</span>' +
      '<button class="btn btn-ghost btn-sm" data-action="reports-page" data-page="' + (page + 1) + '"' + (page >= pages ? ' disabled' : '') + '>' + esc(t('next')) + '</button>' +
      '</div></div></div></div>';
  };

  /* ---------------- review queue ---------------- */
  function queueItems() {
    var tab = S.queueTab;
    return REPORTS.filter(function (r) {
      if (S.queueOnlyAi && !r.prediction.requires_review) return false;
      if (tab === 'all') return r.status === 'submitted' || r.status === 'under_review';
      return r.status === tab;
    }).sort(function (a, b) { return b.priority.score - a.priority.score; });
  }

  views.queue = function () {
    var items = queueItems();
    var submitted = AGG.statuses.submitted || 0;
    var underReview = AGG.statuses.under_review || 0;
    var aiFlagged = REPORTS.filter(function (r) {
      return r.prediction.requires_review && (r.status === 'submitted' || r.status === 'under_review');
    }).length;

    var rows = items.map(function (r) {
      var prediction = r.prediction;
      return '<div class="list-row" data-action="open-report" data-id="' + r.id + '">' +
        '<div style="flex:0 0 44px">' + priorityBadge(r.priority.score) + '</div>' +
        '<div style="flex:1;min-width:0">' +
        '<div class="row" style="gap:8px"><span class="xxs muted">' + esc(r.reference) + '</span>' + statusBadge(r.status) + '</div>' +
        '<p style="font-weight:500;margin-top:2px" class="truncate" dir="auto">' + esc(r.title) + '</p>' +
        '<p class="xxs muted" style="margin-top:2px">' + esc(catName(r.category)) + ' · ' + esc(districtName(r.district)) + ' · ' + esc(timeAgo(r.created_at)) +
        ' · AI ' + esc(prediction.predicted) + ' ' + Math.round(prediction.confidence * 100) + '%' +
        (prediction.requires_review ? ' <span class="badge b-amber">' + esc(t('requires_review')) + '</span>' : '') + '</p>' +
        '</div>' +
        '<img class="thumb" alt="" src="' + IMG[r.image] + '">' +
        '</div>';
    }).join('');

    return '<div class="stack">' +
      '<div class="page-head"><div><h1>' + esc(t('review_queue')) + '</h1>' +
      '<p class="page-sub">' + esc(t('review_queue_sub')) + '</p></div></div>' +
      '<div class="grid g4">' +
      statCard(t('status_submitted'), num(submitted)) +
      statCard(t('status_under_review'), num(underReview)) +
      statCard(t('ai_flagged'), num(aiFlagged), '', 't-warn') +
      statCard(t('total'), num(submitted + underReview)) +
      '</div>' +
      '<div class="card">' +
      '<div class="row" style="justify-content:space-between;padding:0 12px;gap:8px">' +
      '<div class="tabs">' +
      '<button class="tab' + (S.queueTab === 'submitted' ? ' on' : '') + '" data-action="queue-tab" data-tab="submitted">' + esc(t('status_submitted')) + '<span class="count">(' + submitted + ')</span></button>' +
      '<button class="tab' + (S.queueTab === 'under_review' ? ' on' : '') + '" data-action="queue-tab" data-tab="under_review">' + esc(t('status_under_review')) + '<span class="count">(' + underReview + ')</span></button>' +
      '<button class="tab' + (S.queueTab === 'all' ? ' on' : '') + '" data-action="queue-tab" data-tab="all">' + esc(t('all')) + '<span class="count">(' + (submitted + underReview) + ')</span></button>' +
      '</div>' +
      '<label class="legend-item"><input type="checkbox" data-action="queue-ai"' + (S.queueOnlyAi ? ' checked' : '') + '>' + esc(t('requires_review')) + '</label>' +
      '</div>' +
      (rows || '<div class="empty">' + esc(t('no_results')) + '</div>') +
      '</div></div>';
  };

  /* ---------------- review history ---------------- */
  views.history = function () {
    var reviewers = ['Hazem El-Sayed', 'Mariam Fouad'];
    var actions = { verified: 'verify', rejected: 'reject', in_progress: 'verify', resolved: 'verify', duplicate: 'confirm_duplicate' };
    var items = REPORTS.filter(function (r) { return actions[r.status]; })
      .sort(function (a, b) { return new Date(b.created_at) - new Date(a.created_at); })
      .slice(0, 40);
    var rows = items.map(function (r, index) {
      return '<tr><td class="xs muted nowrap">' + esc(fmtDateTime(r.created_at)) + '</td>' +
        '<td class="xs">' + esc(reviewers[index % 2]) + '</td>' +
        '<td><a class="link td-ref" href="#/report/' + r.id + '">' + esc(r.reference) + '</a><span class="td-sub">' + esc(r.title) + '</span></td>' +
        '<td>' + esc(t(actions[r.status])) + '</td>' +
        '<td>' + statusBadge(r.status) + '</td></tr>';
    }).join('');
    return '<div class="stack">' +
      '<div class="page-head"><div><h1>' + esc(t('review_history_title')) + '</h1>' +
      '<p class="page-sub">' + esc(t('review_queue_sub')) + '</p></div></div>' +
      '<div class="card" style="overflow:hidden"><div style="overflow-x:auto"><table class="table"><thead><tr>' +
      '<th>' + esc(t('date')) + '</th><th>' + esc(t('actor')) + '</th><th>' + esc(t('report')) + '</th>' +
      '<th>' + esc(t('action')) + '</th><th>' + esc(t('status')) + '</th></tr></thead><tbody>' + rows + '</tbody></table></div></div>' +
      '</div>';
  };
})();

/* CivicMind static demo - views part 2: report detail, analytics, AI, patterns, users, settings, boot */
(function () {
  'use strict';
  var CM = window.CM, views = CM.views;
  var t = CM.t, esc = CM.esc, num = CM.num, catName = CM.catName, districtName = CM.districtName;
  var statusBadge = CM.statusBadge, priorityBadge = CM.priorityBadge, fmtDate = CM.fmtDate;
  var fmtDateTime = CM.fmtDateTime, timeAgo = CM.timeAgo, statCard = CM.statCard, barRow = CM.barRow;
  var isAr = CM.isAr;
  var AGG = CM.AGG, REPORTS = CM.REPORTS, CLUSTERS = CM.CLUSTERS, IMG = CM.IMG, D = CM.D, S = CM.S;

  /* ---------------- report detail ---------------- */
  function scoreRows(report) {
    var prediction = report.prediction;
    var entries = Object.keys(prediction.scores).map(function (slug) { return [slug, prediction.scores[slug]]; })
      .sort(function (a, b) { return b[1] - a[1]; });
    var max = Math.max.apply(null, entries.map(function (e) { return e[1]; }).concat([0.0001]));
    return entries.map(function (entry) {
      var isPredicted = entry[0] === prediction.predicted;
      return '<div class="score-row">' +
        '<span class="score-name" title="' + esc(entry[0]) + '">' + esc(catName(entry[0])) + '</span>' +
        '<span style="flex:1;display:block"><span class="bar-track" style="display:block"><span class="bar-fill" style="width:' + Math.max(2, Math.round(entry[1] / max * 100)) +
        '%;background:' + (isPredicted ? '#087F5B' : '#9DB4AC') + '"></span></span></span>' +
        '<span class="score-val tnum" dir="ltr">' + (entry[1] * 100).toFixed(1) + '%</span></div>';
    }).join('');
  }

  function priorityRows(report) {
    var components = report.priority.components;
    return ['severity', 'frequency', 'affected_area', 'time'].map(function (key) {
      var component = components[key];
      return '<div style="margin-bottom:10px">' +
        '<div class="row" style="justify-content:space-between;font-size:12px">' +
        '<span style="font-weight:500">' + esc(t(key === 'affected_area' ? 'affected_area' : key)) + '</span>' +
        '<span class="muted tnum" dir="ltr">' + component.value.toFixed(2) + ' × ' + component.weight.toFixed(2) + ' = ' + component.contribution.toFixed(3) + '</span></div>' +
        '<div class="bar-track" style="margin-top:4px"><div class="bar-fill" style="width:' + Math.round(component.value * 100) + '%"></div></div>' +
        '<p class="xxs muted" style="margin-top:3px">' + esc(component.reason) + '</p></div>';
    }).join('');
  }

  function duplicateCards(report) {
    if (!report.duplicates.length) return '<p class="xs muted">' + esc(t('no_duplicates')) + '</p>';
    return report.duplicates.map(function (candidate) {
      var chips = Object.keys(candidate.components).map(function (key) {
        return '<span class="chip">' + key + ' ' + Math.round(candidate.components[key] * 100) + '</span>';
      }).join('');
      return '<div class="dupe" style="margin-bottom:10px">' +
        '<div class="row" style="justify-content:space-between;align-items:flex-start;gap:10px">' +
        '<div style="min-width:0"><a class="link" href="#/report/' + candidate.report_id + '">' + esc(candidate.reference) + ' — ' + esc(candidate.title) + '</a>' +
        '<p class="xs muted" style="margin-top:2px">' + esc(districtName(candidate.district)) + ' · ' + Math.round(candidate.distance_m) + ' m · ' +
        candidate.time_gap_days.toFixed(1) + ' ' + esc(t('days')) + ' · ' + esc(candidate.status) + '</p></div>' +
        '<div style="text-align:end"><p style="font-size:18px;font-weight:700;color:var(--primary)">' + Math.round(candidate.similarity_score * 100) + '%</p>' +
        '<p class="xxs muted">' + esc(t('similarity')) + '</p></div></div>' +
        '<div class="row" style="gap:6px;margin-top:8px">' + chips +
        '<span class="badge ' + (candidate.review_status === 'pending' ? 'b-amber' : candidate.review_status === 'confirmed' ? 'b-violet' : 'b-slate') + '">' +
        esc(candidate.review_status) + '</span></div></div>';
    }).join('');
  }

  function timelineItems(report) {
    var items = [{ at: report.created_at, label: t('status_submitted'), tone: 'primary' }];
    items.push({ at: report.prediction.created_at, label: t('ai_prediction') + ' — ' + catName(report.prediction.predicted) + ' ' + (report.prediction.confidence * 100).toFixed(1) + '%' });
    if (report.status !== 'submitted') items.push({ at: report.prediction.created_at, label: t('status_' + report.status) });
    if (report.resolved_at) items.push({ at: report.resolved_at, label: t('status_resolved') });
    return items.sort(function (a, b) { return new Date(a.at) - new Date(b.at); }).map(function (item) {
      return '<li><span style="font-weight:500">' + esc(item.label) + '</span>' +
        '<span class="xxs muted" style="display:block">' + esc(fmtDateTime(item.at)) + '</span></li>';
    }).join('');
  }

  views.report = function (id) {
    var report = CM.REPORT_BY_ID[id];
    if (!report) {
      return '<div class="card card-pad"><p>' + esc(t('not_found')) + '</p><p style="margin-top:8px"><a class="link" href="#/queue">' + esc(t('review_queue')) + '</a></p></div>';
    }
    var prediction = report.prediction;
    return '<div class="stack">' +
      '<div class="detail-head"><div>' +
      '<div class="crumb"><button data-action="back">← ' + esc(t('back')) + '</button><span>·</span><span>' + esc(report.reference) + '</span></div>' +
      '<h1 style="margin-top:6px" dir="auto">' + esc(report.title) + '</h1>' +
      '<p class="page-sub">' + esc(catName(report.category)) + ' · ' + esc(districtName(report.district)) + ' · ' + esc(fmtDateTime(report.created_at)) + '</p>' +
      '</div><div class="row" style="gap:8px">' + statusBadge(report.status) + priorityBadge(report.priority.score) + '</div></div>' +

      '<div class="grid g-2-1">' +
      '<div class="stack">' +
      '<div class="card" style="overflow:hidden">' +
      '<img class="photo" alt="' + esc(report.title) + '" src="' + IMG[report.image] + '">' +
      '<div class="card-pad" style="border-top:1px solid var(--line)">' +
      '<p style="line-height:1.7;white-space:pre-line" dir="auto">' + esc(report.description) + '</p>' +
      '<div class="meta-row">' +
      '<span>' + esc(t('severity')) + ': <strong dir="ltr">' + report.severity + '/5</strong></span>' +
      '<span>' + esc(t('affected_area')) + ': <strong dir="ltr">' + Math.round(report.area) + ' m²</strong></span>' +
      '<span>' + esc(t('reporter')) + ': <strong>' + esc(report.reporter) + '</strong></span>' +
      '<span>' + esc(report.location_fuzzed ? t('location_hidden') : t('exact_location')) + '</span>' +
      '</div></div></div>' +

      '<div class="card card-pad">' +
      '<div class="row" style="justify-content:space-between;margin-bottom:12px"><h2>' + esc(t('ai_prediction')) + '</h2>' +
      '<span class="badge ' + (prediction.requires_review ? 'b-amber' : 'b-primary') + '">' +
      (prediction.requires_review ? esc(t('requires_review')) : esc(t('confidence')) + ' <span dir="ltr">' + (prediction.confidence * 100).toFixed(1) + '%</span>') + '</span></div>' +
      '<div class="grid g3" style="margin-bottom:14px">' +
      '<div><p class="stat-label">' + esc(t('category')) + '</p><p style="font-weight:600;margin-top:2px">' + esc(catName(prediction.predicted)) + '</p></div>' +
      '<div><p class="stat-label">' + esc(t('confidence')) + '</p><p style="font-weight:600;margin-top:2px">' + (prediction.confidence * 100).toFixed(1) + '%</p></div>' +
      '<div><p class="stat-label">' + esc(t('threshold')) + '</p><p style="font-weight:600;margin-top:2px">' + Math.round(prediction.threshold * 100) + '%</p></div>' +
      '</div>' +
      '<div class="scores">' + scoreRows(report) + '</div>' +
      '<p class="xxs muted" style="margin-top:12px">' + esc(t('model')) + ': ' + esc(prediction.model) + ' · ' + esc(prediction.version) + ' · ' + prediction.latency_ms + ' ms · completed</p>' +
      '</div>' +

      '<div class="card card-pad"><h2 style="margin-bottom:10px">' + esc(t('duplicate_candidates')) + '</h2>' +
      duplicateCards(report) + '</div>' +
      '</div>' +

      '<div class="stack">' +
      '<div class="card card-pad"><h3 style="margin-bottom:8px">' + esc(t('report_location_label')) + '</h3>' +
      '<div class="map-wrap" dir="ltr"><div id="report-map" class="map-sm"></div></div>' +
      '<p class="xxs muted mono" style="margin-top:6px">' + report.lat.toFixed(5) + ', ' + report.lon.toFixed(5) + '</p></div>' +

      '<div class="card card-pad"><div class="row" style="justify-content:space-between;margin-bottom:10px">' +
      '<h3>' + esc(t('priority_breakdown')) + '</h3><span class="badge b-primary">' + Math.round(report.priority.score * 100) + '</span></div>' +
      priorityRows(report) + '</div>' +

      '<div class="card card-pad"><h3 style="margin-bottom:10px">' + esc(t('timeline')) + '</h3>' +
      '<ul class="timeline">' + timelineItems(report) + '</ul></div>' +

      '<div class="card card-pad"><h3 style="margin-bottom:8px">' + esc(t('reviewer_note')) + '</h3>' +
      '<textarea class="input" rows="3" placeholder="' + esc(t('reviewer_note')) + '"></textarea>' +
      '<div class="row" style="gap:6px;margin-top:10px">' +
      '<button class="btn btn-primary btn-sm" data-action="decide" data-id="' + report.id + '" data-decision="verified">' + esc(t('verify')) + '</button>' +
      '<button class="btn btn-ghost btn-sm" data-action="decide" data-id="' + report.id + '" data-decision="in_progress">' + esc(t('status_in_progress')) + '</button>' +
      '<button class="btn btn-ghost btn-sm" data-action="decide" data-id="' + report.id + '" data-decision="rejected">' + esc(t('reject')) + '</button>' +
      '</div></div>' +
      '</div></div></div>';
  };

  views.initReportMap = function () {
    var el = document.getElementById('report-map');
    var report = S.reportId ? CM.REPORT_BY_ID[S.reportId] : null;
    if (!el || !report || !window.L) return;
    var map = L.map(el, { zoomControl: true, scrollWheelZoom: false, attributionControl: true }).setView([report.lat, report.lon], 15);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors', maxZoom: 19
    }).addTo(map);
    L.marker([report.lat, report.lon], { icon: CM.pinIcon((CM.CAT[report.category] || {}).color || '#087F5B') }).addTo(map);
    setTimeout(function () { map.invalidateSize(); }, 120);
    CM.setActiveMap(map);
  };

  /* ---------------- analytics ---------------- */
  function analystAnswer(question) {
    var text = (question || '').toLowerCase();
    var matched = null;
    CM.CATS.forEach(function (category) {
      if (text.indexOf(category.slug) >= 0 || text.indexOf(category.name_en.toLowerCase()) >= 0 ||
        text.indexOf(category.name_ar) >= 0 || (category.slug === 'road_damage' && text.indexOf('road') >= 0) ||
        (category.slug === 'waste_accumulation' && (text.indexOf('waste') >= 0 || text.indexOf('قمامة') >= 0)) ||
        (category.slug === 'water_leakage' && (text.indexOf('water') >= 0 || text.indexOf('مياه') >= 0))) {
        matched = category;
      }
    });
    var now = new Date(D.generated_at).getTime();
    var monthReports = REPORTS.filter(function (r) { return (now - new Date(r.created_at)) / 86400000 <= 30; });

    if (text.indexOf('hotspot') >= 0 || text.indexOf('بؤر') >= 0 || text.indexOf('بؤرة') >= 0) {
      var top = CLUSTERS.slice(0, 3);
      return {
        intent: 'hotspots',
        answer: isAr()
          ? 'أكبر ثلاث بؤر: ' + top.map(function (c) {
            return districtName(c.district) + ' (' + c.count + ' بلاغ، ' + catName(c.dominant_category) + ')';
          }).join('، ') + '.'
          : 'The three largest hotspots: ' + top.map(function (c) {
            return districtName(c.district) + ' (' + c.count + ' reports, ' + catName(c.dominant_category) + ')';
          }).join(', ') + '.',
        sql: "SELECT cluster_id, district, count(*), mode() WITHIN GROUP (ORDER BY category) AS dominant\n" +
          "FROM clusters GROUP BY 1, 2 ORDER BY count(*) DESC LIMIT 3;",
        facts: { clusters: top.map(function (c) { return { id: c.cluster_id, district: c.district, count: c.count }; }) }
      };
    }
    if (text.indexOf('district') >= 0 || text.indexOf('حي') >= 0 || text.indexOf('أحياء') >= 0) {
      var topDistrict = AGG.districts[0];
      return {
        intent: 'district_ranking',
        answer: isAr()
          ? 'أكثر الأحياء تسجيلاً للبلاغات: ' + districtName(topDistrict.name) + ' بـ' + topDistrict.count + ' بلاغ، ثم ' +
            districtName(AGG.districts[1].name) + ' بـ' + AGG.districts[1].count + ' بلاغ.'
          : 'Districts with the most reports: ' + districtName(topDistrict.name) + ' with ' + topDistrict.count +
            ' reports, then ' + districtName(AGG.districts[1].name) + ' with ' + AGG.districts[1].count + '.',
        sql: "SELECT district, count(*) AS reports FROM reports\n" +
          "WHERE deleted_at IS NULL GROUP BY district ORDER BY reports DESC;",
        facts: { districts: AGG.districts.slice(0, 5) }
      };
    }
    if (matched) {
      var count = monthReports.filter(function (r) { return r.category === matched.slug; }).length;
      var total = REPORTS.filter(function (r) { return r.category === matched.slug; }).length;
      return {
        intent: 'category_count',
        answer: isAr()
          ? 'بلاغات ' + catName(matched.slug) + ' خلال آخر 30 يوماً: ' + count + ' بلاغ من إجمالي ' + total + ' بلاغاً مسجلاً.'
          : catName(matched.slug) + ' reports in the last 30 days: ' + count + ', out of ' + total + ' recorded in total.',
        sql: "SELECT count(*) FROM reports\n" +
          "WHERE category_id = (SELECT id FROM issue_categories WHERE slug = '" + matched.slug + "')\n" +
          "  AND created_at >= now() - interval '30 days' AND deleted_at IS NULL;",
        facts: { category: matched.slug, last_30_days: count, total: total }
      };
    }
    return {
      intent: 'summary',
      answer: isAr()
        ? 'إجمالي البلاغات ' + AGG.total + '، منها ' + AGG.pending_review + ' بانتظار المراجعة و' + AGG.resolved +
          ' تم حلها (نسبة حل ' + AGG.resolution_rate + '%). متوسط الأولوية ' + Math.round(AGG.avg_priority * 100) + ' من 100.'
        : 'There are ' + AGG.total + ' reports in total: ' + AGG.pending_review + ' awaiting review and ' + AGG.resolved +
          ' resolved (' + AGG.resolution_rate + '% resolution rate). Average priority is ' + Math.round(AGG.avg_priority * 100) + ' out of 100.',
      sql: "SELECT count(*) AS total,\n" +
        "       count(*) FILTER (WHERE status = 'resolved') AS resolved,\n" +
        "       avg(priority_score) AS avg_priority\n" +
        "FROM reports WHERE deleted_at IS NULL;",
      facts: { total: AGG.total, resolved: AGG.resolved, pending: AGG.pending_review }
    };
  }

  views.runAnalyst = function (question) {
    if (!question || !question.trim()) return;
    S.analystAnswer = { question: question, result: analystAnswer(question) };
    var panel = document.getElementById('analyst-result');
    if (!panel) { CM.render(); return; }
    panel.innerHTML = analystPanel();
  };

  function analystPanel() {
    if (!S.analystAnswer) return '';
    var result = S.analystAnswer.result;
    return '<div style="margin-top:14px;border:1px solid var(--line);border-radius:10px;padding:14px;background:rgba(245,248,246,.6)">' +
      '<div class="row" style="justify-content:space-between">' +
      '<span class="stat-label">' + esc(t('answer')) + ' · intent: ' + esc(result.intent) + '</span>' +
      '<span class="badge badge-line">' + esc(t('no_llm')) + '</span></div>' +
      '<p style="margin-top:8px;line-height:1.7">' + esc(result.answer) + '</p>' +
      '<details style="margin-top:10px"><summary>' + esc(t('grounded_in')) + ' — ' + esc(t('sql_queries')) + ' (1)</summary>' +
      '<pre class="sql">' + esc(result.sql) + '</pre></details>' +
      '<details style="margin-top:6px"><summary>' + esc(t('facts')) + '</summary>' +
      '<pre class="sql" style="background:#fff;color:var(--ink);border:1px solid var(--line)">' + esc(JSON.stringify(result.facts, null, 2)) + '</pre></details>' +
      '<p class="xxs muted" style="margin-top:8px">' + esc(isAr()
        ? 'نسخة العرض الثابتة: الأرقام محسوبة من نفس بيانات المنيا المدمجة في الصفحة.'
        : 'Static demo: the numbers are computed from the same baked Minya dataset in this page.') + '</p>' +
      '</div>';
  }

  views.analytics = function () {
    var days = S.analyticsDays;
    var now = new Date(D.generated_at).getTime();
    var scoped = REPORTS.filter(function (r) { return (now - new Date(r.created_at)) / 86400000 <= days; });
    var statuses = {};
    scoped.forEach(function (r) { statuses[r.status] = (statuses[r.status] || 0) + 1; });
    var colors = {
      submitted: '#94A3B8', under_review: '#B7791F', verified: '#20A779', in_progress: '#1D6FB8',
      resolved: '#087F5B', rejected: '#B91C1C', duplicate: '#7C5CBF'
    };
    var pie = Object.keys(statuses).sort(function (a, b) { return statuses[b] - statuses[a]; }).map(function (key) {
      return { name: t('status_' + key), value: statuses[key], color: colors[key] };
    });
    var resolved = statuses.resolved || 0;
    var categoryRows = AGG.categories.map(function (c) {
      return barRow(catName(c.slug), c.count, AGG.categories[0].count, c.color);
    }).join('');
    var categoryLegend = '<p class="xxs muted" style="margin-top:10px">' + esc(t('resolution_rate')) + ': ' +
      AGG.categories.map(function (c) { return catName(c.slug) + ' ' + c.resolution_rate + '%'; }).join(' · ') + '</p>';
    var districtRows = AGG.districts.slice(0, 8).map(function (d) {
      return barRow(districtName(d.name), d.count, AGG.districts[0].count);
    }).join('');

    return '<div class="stack">' +
      '<div class="page-head"><div><h1>' + esc(t('analytics_title')) + '</h1>' +
      '<p class="page-sub">' + esc(t('analytics_sub')) + '</p></div>' +
      '<select class="input" data-filter="analytics-days">' +
      [30, 90, 210, 365].map(function (value) {
        return '<option value="' + value + '"' + (days === value ? ' selected' : '') + '>' + value + ' ' + esc(t('days')) + '</option>';
      }).join('') + '</select></div>' +

      '<div class="grid g4">' +
      statCard(t('total_reports'), num(scoped.length)) +
      statCard(t('resolution_rate'), Math.round(resolved / scoped.length * 100) + '%', '', 't-primary') +
      statCard(t('avg_priority'), Math.round(AGG.avg_priority * 100)) +
      statCard(t('avg_resolution'), AGG.avg_resolution_days === null ? '—' : AGG.avg_resolution_days) +
      '</div>' +

      '<div class="grid g-2-1">' +
      '<div class="card card-pad"><h2>' + esc(t('trend')) + '</h2>' +
      '<p class="xs muted" style="margin-bottom:8px">' + esc(t('trend_sub')) + '</p>' +
      CM.trendChart(AGG.trend, 260) + '</div>' +
      '<div class="card card-pad"><h2 style="margin-bottom:8px">' + esc(t('by_status')) + '</h2>' + CM.donut(pie, 180) + '</div>' +
      '</div>' +

      '<div class="grid g2">' +
      '<div class="card card-pad"><h2 style="margin-bottom:10px">' + esc(t('by_category')) + '</h2>' + categoryRows +
      categoryLegend + '</div>' +
      '<div class="card card-pad"><h2 style="margin-bottom:10px">' + esc(t('by_region')) + '</h2>' + districtRows + '</div>' +
      '</div>' +

      '<div class="card card-pad"><h2>' + esc(t('ask_analyst')) + '</h2>' +
      '<p class="xs muted" style="margin-top:2px">' + esc(isAr()
        ? 'كل رقم في الإجابة محسوب من بيانات العرض، ويظهر الاستعلام المكافئ أدناه.'
        : 'Every number in the answer is computed from the demo dataset, and the equivalent query is shown below.') + '</p>' +
      '<div class="row" style="margin-top:12px;gap:8px">' +
      '<input class="input" id="analyst-q" style="flex:1;min-width:240px" placeholder="' + esc(t('ask_placeholder')) + '">' +
      '<button class="btn btn-primary" data-action="ask">' + esc(t('ask')) + '</button></div>' +
      '<div class="row" style="gap:6px;margin-top:8px"><span class="xxs muted">' + esc(t('ask_examples')) + ':</span>' +
      ['ex1', 'ex2', 'ex3', 'ex4'].map(function (key) {
        return '<button class="badge badge-line" data-action="ask-example" data-q="' + esc(t(key)) + '">' + esc(t(key)) + '</button>';
      }).join('') + '</div>' +
      '<div id="analyst-result">' + analystPanel() + '</div></div>' +
      '</div>';
  };

  /* ---------------- AI intelligence ---------------- */
  views.ai = function () {
    var predicted = {};
    REPORTS.forEach(function (r) {
      predicted[r.prediction.predicted] = (predicted[r.prediction.predicted] || 0) + 1;
    });
    var maxPredicted = Math.max.apply(null, Object.keys(predicted).map(function (k) { return predicted[k]; }));
    var jobs = REPORTS.slice()
      .sort(function (a, b) { return new Date(b.prediction.created_at) - new Date(a.prediction.created_at); })
      .slice(0, 8)
      .map(function (r) {
        return '<tr><td class="mono xs">' + esc(r.id.slice(0, 8)) + '</td><td class="xs">classify_report</td>' +
          '<td><span class="badge b-primary">succeeded</span></td><td class="xs">1</td>' +
          '<td class="xs">' + (r.prediction.latency_ms + 120) + ' ms</td>' +
          '<td class="xs muted nowrap">' + esc(fmtDateTime(r.prediction.created_at)) + '</td></tr>';
      }).join('');

    return '<div class="stack">' +
      '<div class="page-head"><div><h1>' + esc(t('ai_intelligence')) + '</h1>' +
      '<p class="page-sub">' + esc(t('ai_intelligence_sub')) + '</p></div></div>' +
      '<div class="grid g4">' +
      statCard(t('predictions'), num(AGG.predictions_total), AGG.predictions_total + ' ' + esc(t('jobs'))) +
      statCard(t('avg_confidence'), (AGG.avg_confidence * 100).toFixed(1) + '%', '', 't-primary') +
      statCard(t('agreement'), AGG.agreement_rate + '%') +
      statCard(t('requires_review'), num(AGG.ai_flagged), '', 't-warn') +
      '</div>' +
      '<div class="grid g-1-2">' +
      '<div class="card card-pad"><h3 style="margin-bottom:10px">' + esc(t('model_runtime')) + '</h3>' +
      '<dl class="stack" style="gap:8px">' +
      '<div class="kv"><dt>' + esc(t('model')) + '</dt><dd>open_clip:MobileCLIP2-S0</dd></div>' +
      '<div class="kv"><dt>pretrained</dt><dd>MobileCLIP2-S0/dfndr2b</dd></div>' +
      '<div class="kv"><dt>text</dt><dd>paraphrase-multilingual-MiniLM-L12-v2</dd></div>' +
      '<div class="kv"><dt>device</dt><dd>cpu</dd></div>' +
      '<div class="kv"><dt>clip loaded</dt><dd style="color:var(--primary)">true</dd></div>' +
      '<div class="kv"><dt>' + esc(t('classification_threshold')) + '</dt><dd>0.45</dd></div>' +
      '</dl></div>' +
      '<div class="card card-pad"><h3 style="margin-bottom:10px">' + esc(t('by_category')) + ' — ' + esc(t('predictions')) + '</h3>' +
      Object.keys(predicted).sort(function (a, b) { return predicted[b] - predicted[a]; }).map(function (slug) {
        return barRow(catName(slug), predicted[slug], maxPredicted, (CM.CAT[slug] || {}).color);
      }).join('') +
      '<div class="grid g2" style="margin-top:14px">' +
      '<div style="border:1px solid var(--line);border-radius:10px;padding:12px"><p class="xxs muted">' + esc(t('duplicate_suggestions')) + '</p>' +
      '<p style="font-size:20px;font-weight:700">' + AGG.duplicates_pending + '</p></div>' +
      '<div style="border:1px solid var(--line);border-radius:10px;padding:12px"><p class="xxs muted">' + esc(t('confirmed_duplicates')) + '</p>' +
      '<p style="font-size:20px;font-weight:700;color:var(--primary)">' + AGG.duplicates_confirmed + '</p></div>' +
      '</div></div></div>' +
      '<div class="card" style="overflow:hidden"><div style="padding:16px 16px 0"><h3>' + esc(t('jobs')) + '</h3></div>' +
      '<div style="overflow-x:auto"><table class="table"><thead><tr><th>ID</th><th>type</th><th>' + esc(t('job_status')) + '</th>' +
      '<th>' + esc(t('attempts')) + '</th><th>' + esc(t('duration')) + '</th><th>' + esc(t('date')) + '</th></tr></thead>' +
      '<tbody>' + jobs + '</tbody></table></div></div>' +
      '</div>';
  };

  /* ---------------- patterns ---------------- */
  views.patterns = function () {
    var rows = CLUSTERS.map(function (cluster) {
      return '<tr><td class="td-ref">#' + cluster.cluster_id + '</td>' +
        '<td>' + esc(districtName(cluster.district)) + '</td>' +
        '<td>' + cluster.count + '</td>' +
        '<td>' + esc(catName(cluster.dominant_category)) + '</td>' +
        '<td>' + Math.round(cluster.radius_m) + ' m</td>' +
        '<td>' + Math.round(cluster.avg_priority * 100) + '</td>' +
        '<td class="xs muted nowrap">' + esc(fmtDate(cluster.last_report_at)) + '</td></tr>';
    }).join('');
    return '<div class="stack">' +
      '<div class="page-head"><div><h1>' + esc(t('pattern_analysis')) + '</h1>' +
      '<p class="page-sub">' + esc(t('patterns_sub')) + '</p></div></div>' +
      '<div class="grid g4">' +
      statCard(t('active_clusters'), num(CLUSTERS.length)) +
      statCard(t('clusters_count'), num(AGG.clustered_reports)) +
      statCard(t('hotspot'), num(CLUSTERS.length ? CLUSTERS[0].count : 0), CLUSTERS.length ? esc(districtName(CLUSTERS[0].district)) : '') +
      statCard(t('radius'), '180', 'm · ' + esc(t('clustering'))) +
      '</div>' +
      '<div class="card" style="padding:8px"><div class="map-wrap" dir="ltr"><div id="patterns-map" class="map" style="height:400px"></div></div></div>' +
      '<div class="card" style="overflow:hidden"><div style="overflow-x:auto"><table class="table"><thead><tr>' +
      '<th>#</th><th>' + esc(t('district')) + '</th><th>' + esc(t('clusters_count')) + '</th>' +
      '<th>' + esc(t('dominant_category')) + '</th><th>' + esc(t('radius')) + '</th>' +
      '<th>' + esc(t('avg_priority')) + '</th><th>' + esc(t('date')) + '</th></tr></thead><tbody>' + rows + '</tbody></table></div></div>' +
      '</div>';
  };

  views.initPatternsMap = function () {
    var el = document.getElementById('patterns-map');
    if (!el || !window.L) return;
    var map = CM.makeMap(el, { zoom: 12 });
    CLUSTERS.forEach(function (cluster) {
      L.circle([cluster.lat, cluster.lon], {
        radius: Math.max(80, cluster.radius_m), color: '#087F5B', weight: 1.5, fillColor: '#20A779', fillOpacity: 0.18
      }).addTo(map);
      L.marker([cluster.lat, cluster.lon], {
        icon: L.divIcon({
          className: '', html: '<div class="cluster-bubble" style="width:34px;height:34px">' + cluster.count + '</div>',
          iconSize: [34, 34], iconAnchor: [17, 17]
        })
      }).addTo(map).bindPopup('<b>#' + cluster.cluster_id + ' · ' + esc(districtName(cluster.district)) + '</b>' +
        cluster.count + ' ' + esc(t('reports')) + '<br>' + esc(catName(cluster.dominant_category)) +
        '<br>' + esc(t('avg_priority')) + ' ' + Math.round(cluster.avg_priority * 100));
    });
  };

  /* ---------------- users ---------------- */
  views.users = function () {
    var rows = D.users.map(function (user) {
      return '<tr><td><span style="font-weight:500">' + esc(user.name) + '</span><span class="td-sub">' + esc(user.email) + '</span></td>' +
        '<td><span class="badge ' + (user.role === 'admin' ? 'b-violet' : user.role === 'reviewer' ? 'b-sky' : 'b-slate') + '">' +
        esc(t('role_' + user.role)) + '</span></td>' +
        '<td>' + esc(districtName(user.district)) + '</td>' +
        '<td class="tnum">' + user.reports + '</td>' +
        '<td class="xs muted nowrap">' + esc(user.joined) + '</td>' +
        '<td><span class="badge ' + (user.active ? 'b-emerald' : 'b-red') + '">' + esc(user.active ? t('active') : t('inactive')) + '</span></td></tr>';
    }).join('');
    return '<div class="stack">' +
      '<div class="page-head"><div><h1>' + esc(t('user_management')) + '</h1>' +
      '<p class="page-sub">' + esc(t('pilot_city')) + ' · ' + D.users.length + ' ' + esc(t('nav_users')) + '</p></div></div>' +
      '<div class="card" style="overflow:hidden"><div style="overflow-x:auto"><table class="table"><thead><tr>' +
      '<th>' + esc(t('full_name')) + '</th><th>' + esc(t('role')) + '</th><th>' + esc(t('district')) + '</th>' +
      '<th>' + esc(t('report_count')) + '</th><th>' + esc(t('joined')) + '</th><th>' + esc(t('status')) + '</th>' +
      '</tr></thead><tbody>' + rows + '</tbody></table></div></div></div>';
  };

  /* ---------------- settings ---------------- */
  views.settings = function () {
    var priority = D.config.priority;
    var duplicates = D.config.duplicate_weights;
    function weightRow(key, value) {
      return '<div class="row" style="justify-content:space-between;margin-bottom:8px">' +
        '<span class="xs">' + esc(key) + '</span>' +
        '<input class="input input-sm" style="width:90px" type="number" step="0.05" min="0" max="1" value="' + value + '"></div>';
    }
    return '<div class="stack">' +
      '<div class="page-head"><div><h1>' + esc(t('admin_settings')) + '</h1>' +
      '<p class="page-sub">' + esc(t('admin_settings_sub')) + '</p></div>' +
      '<button class="btn btn-primary btn-sm" data-action="save-settings">' + esc(t('save')) + '</button></div>' +
      '<div class="grid g2">' +
      '<div class="card card-pad"><h3 style="margin-bottom:12px">' + esc(t('priority_breakdown')) + ' — ' + esc(t('weights')) + '</h3>' +
      Object.keys(priority).map(function (key) { return weightRow(key, priority[key]); }).join('') +
      '<div class="row" style="justify-content:space-between;margin-top:10px"><span class="xs">' + esc(t('radius_m')) + '</span>' +
      '<input class="input input-sm" style="width:90px" type="number" value="300"></div></div>' +
      '<div class="card card-pad"><h3 style="margin-bottom:12px">' + esc(t('duplicate_suggestions')) + ' — ' + esc(t('weights')) + '</h3>' +
      Object.keys(duplicates).map(function (key) { return weightRow(key, duplicates[key]); }).join('') +
      '<div class="row" style="justify-content:space-between;margin-top:10px"><span class="xs">' + esc(t('threshold')) + '</span>' +
      '<input class="input input-sm" style="width:90px" type="number" step="0.05" value="0.60"></div></div>' +
      '<div class="card card-pad"><h3 style="margin-bottom:12px">' + esc(t('classification_threshold')) + '</h3>' +
      '<div class="row" style="justify-content:space-between"><span class="xs">' + esc(t('classification_threshold')) + '</span>' +
      '<input class="input input-sm" style="width:90px" type="number" step="0.05" value="' + D.config.classification_threshold + '"></div>' +
      '<div class="row" style="justify-content:space-between;margin-top:10px"><span class="xs">' + esc(t('time_window')) + '</span>' +
      '<input class="input input-sm" style="width:90px" type="number" value="21"></div></div>' +
      '<div class="card card-pad"><h3 style="margin-bottom:12px">' + esc(t('clustering')) + '</h3>' +
      '<div class="row" style="justify-content:space-between"><span class="xs">' + esc(t('radius_m')) + '</span>' +
      '<input class="input input-sm" style="width:90px" type="number" value="' + D.config.clustering.eps_m + '"></div>' +
      '<div class="row" style="justify-content:space-between;margin-top:10px"><span class="xs">min samples</span>' +
      '<input class="input input-sm" style="width:90px" type="number" value="' + D.config.clustering.min_samples + '"></div></div>' +
      '</div></div>';
  };

  /* ---------------- photo credits ---------------- */
  views.credits = function () {
    var rows = (window.__CIVICMIND__.credits || []).map(function (row) {
      return '<div class="row" style="gap:12px;border-top:1px solid var(--line);padding:12px 0">' +
        '<img class="thumb" alt="" src="' + (IMG[row.key] || '') + '">' +
        '<div style="flex:1;min-width:0"><p class="xs" style="font-weight:500" dir="auto">' + esc(row.title) + '</p>' +
        '<p class="xxs muted">' + esc(row.artist) + ' · ' + esc(row.license) + '</p></div>' +
        '<a class="link xxs" href="' + esc(row.page) + '" target="_blank" rel="noopener">Wikimedia Commons</a></div>';
    }).join('');
    return '<div class="stack">' +
      '<div class="page-head"><div><h1>' + (isAr() ? 'مصادر الصور' : 'Photo credits') + '</h1>' +
      '<p class="page-sub">' + (isAr()
        ? 'صور البلاغات من ويكيميديا كومنز، بترخيص حر، وتستخدم هنا في نسخة عرض ثابتة من منصة سِڤيك مند.'
        : 'Report photos come from Wikimedia Commons under free licences and are used here in a static demo of the CivicMind platform.') + '</p></div></div>' +
      '<div class="card card-pad">' + rows + '</div>' +
      '<p class="xxs muted">' + (isAr()
        ? 'الخريطة: © مساهمو OpenStreetMap · مكتبة Leaflet (رخصة MIT).'
        : 'Map: © OpenStreetMap contributors · Leaflet (MIT licence).') + '</p>' +
      '</div>';
  };

  /* ---------------- boot ---------------- */
  CM.render();
})();
