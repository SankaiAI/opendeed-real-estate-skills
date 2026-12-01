/* deck-core.js: reads embedded report JSON, builds sheets, scaling, navigation, theme switcher, reading view. */
(function (OD) {
  "use strict";
  var h = OD.h;

  var DEFAULT_THEME_BY_KIND = {
    property_due_diligence: "knight-wealth",
    market_comparison: "cbre-research",
    comps_screen: "ft-broadsheet",
    custom: "knight-wealth"
  };

  var THEME_OPTIONS = [
    ["knight-wealth", "Knight Frank"],
    ["savills-arch", "Savills Arch"],
    ["cbre-research", "CBRE Research"],
    ["ft-broadsheet", "FT Broadsheet"],
    ["obsidian-exec", "Obsidian Dark"]
  ];

  var EYEBROW = {
    finding: { en: "EXECUTIVE VERDICT", zh: "核心结论" },
    price_position: { en: "VALUATION POSITIONING", zh: "价位定位分析" },
    appraisal_history: { en: "ASSESSED VALUE HISTORY", zh: "官方评估演变" },
    table: { en: "VERIFIED LEDGER", zh: "公开记录台账" },
    facts: { en: "NEIGHBORHOOD CONTEXT", zh: "片区基本面" },
    comparison: { en: "SIDE-BY-SIDE COMPARISON", zh: "多区域横向对比" },
    trend: { en: "HISTORICAL TRAJECTORY", zh: "长期趋势追踪" },
    gaps: { en: "SCOPE & VERIFICATION GAPS", zh: "尽调边界与核查盲区" },
    text: { en: "ANALYTICAL MEMO", zh: "专题分析备忘" },
    sources: { en: "PROVENANCE & LINEAGE", zh: "数据溯源与免责说明" }
  };

  function sourceNames(report, ids) {
    var by = {};
    (report.sources || []).forEach(function (s) { by[s.id] = s.short_name || s.publisher || s.name; });
    var names = (ids || []).map(function (id) { return by[id] || id; });
    return names.filter(function (n, i) { return names.indexOf(n) === i; }).join("; ");
  }

  function titleBlock(report, slide, i, n) {
    var m = report.meta;
    function cell(label, value, cls) {
      return h("div", { cls: "tb-cell" }, [h("div", { cls: "tb-label", text: label }), h("div", { cls: "tb-value " + (cls || ""), text: value, title: value })]);
    }
    var srcIds = slide.type === "sources" || slide.type === "cover" ? (report.sources || []).map(function (s) { return s.id; }) : slide.sources;
    return h("div", { cls: "titleblock" }, [
      h("div", { cls: "tb-cell" }, [h("div", { cls: "tb-mark", text: "OpenDeed" })]),
      cell(OD.t("subject"), m.subject_ref || m.title),
      cell(OD.t("asOf"), OD.fmtDate(m.as_of), "num"),
      cell(OD.t("source"), sourceNames(report, srcIds) || "\u2014"),
      cell(OD.t("sheet"), (i + 1) + " " + OD.t("of") + " " + n, "num")
    ]);
  }

  function buildSheet(report, slide, i, n, allLineage) {
    var notes = [];
    var ctx = { report: report, lineage: [], allLineage: allLineage,
      footnote: function (reason) { var k = notes.indexOf(reason); if (k < 0) { notes.push(reason); k = notes.length - 1; } return k + 1; } };
    var render = OD.renderers[slide.type];
    var body = render ? render(slide, ctx) : h("p", { text: "Unknown slide type: " + slide.type });
    var isFullDark = slide.type === "cover" || slide.type === "section";
    var cls = "sheet" + (slide.type === "cover" ? " sheet-cover" : slide.type === "section" ? " sheet-section" : "");
    var sheet = h("section", { cls: cls, "data-slide-id": slide.id, "aria-label": slide.title || report.meta.title });
    if (report.meta.is_demo) sheet.appendChild(h("div", { cls: "demo-band", text: OD.t("demo") }));
    if (isFullDark) {
      [].concat(body).forEach(function (el) { if (el) sheet.appendChild(el); });
    } else {
      var eb = EYEBROW[slide.type];
      var ebLabel = eb ? (OD.lang === "zh" ? eb.zh : eb.en) : slide.type.toUpperCase();
      sheet.appendChild(h("div", { cls: "sheet-eyebrow" }, [
        h("span", { text: ebLabel }),
        h("span", { cls: "sec-ref", text: (report.meta.subject_ref || report.meta.title) })
      ]));
      sheet.appendChild(h("header", { cls: "sheet-head" }, [h("h2", { cls: "sheet-title", text: slide.title || OD.t("sources") })]));
      var wrap = h("div", { cls: "sheet-body" }, [].concat(body));
      notes.forEach(function (r, k) { wrap.appendChild(h("p", { cls: "sheet-note", text: (k + 1) + ". " + OD.t("na") + ": " + r })); });
      if (slide.note) wrap.appendChild(h("p", { cls: "sheet-note" + (slide.note_kind === "warning" ? " warn" : ""), text: slide.note }));
      sheet.appendChild(wrap);
    }
    sheet.appendChild(titleBlock(report, slide, i, n));
    Array.prototype.push.apply(allLineage, ctx.lineage);
    return h("div", { cls: "frame" }, [sheet]);
  }

  function init() {
    var node = document.getElementById("opendeed-report");
    var report = JSON.parse(node.textContent);
    var m = report.meta || {};
    OD.lang = m.lang === "zh" ? "zh" : "en";
    document.documentElement.lang = OD.lang === "zh" ? "zh-CN" : "en";
    var activeTheme = m.theme || DEFAULT_THEME_BY_KIND[m.kind] || "knight-wealth";
    if (activeTheme === "plat") activeTheme = "knight-wealth";
    if (activeTheme === "diazo") activeTheme = "cbre-research";
    if (activeTheme === "projector") activeTheme = "obsidian-exec";
    document.documentElement.setAttribute("data-theme", activeTheme);
    document.title = m.title + (m.subtitle ? " \u2014 " + m.subtitle : "");

    var slides = (report.slides || []).filter(function (s) { return s.type !== "sources"; });
    slides.push({ id: "sources", type: "sources", title: OD.t("sources") });
    var deck = document.getElementById("deck"), lineage = [], n = slides.length;
    var frames = slides.map(function (s, i) { return buildSheet(report, s, i, n, lineage); });
    frames.forEach(function (f) { deck.appendChild(f); });

    var cur = 0;
    function go(i) {
      cur = Math.max(0, Math.min(n - 1, i));
      frames.forEach(function (f, k) { f.classList.toggle("active", k === cur); });
      counter.textContent = (cur + 1) + " / " + n;
      if (history.replaceState) history.replaceState(null, "", "#" + (cur + 1));
    }
    function reading() { return document.body.classList.contains("mode-scroll"); }
    function fit() {
      var s = reading() ? window.innerWidth / 1920 : Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
      document.documentElement.style.setProperty("--s", s);
    }
    function setReading(on) {
      document.body.classList.toggle("mode-scroll", on);
      toggle.textContent = on ? OD.t("present") : OD.t("read");
      fit();
      if (on) frames[cur].scrollIntoView(); else go(cur);
    }

    var themeSel = h("select", { "aria-label": "Theme" }, THEME_OPTIONS.map(function (opt) {
      var o = h("option", { value: opt[0], text: opt[1] });
      if (opt[0] === activeTheme) o.selected = true;
      return o;
    }));
    themeSel.onchange = function () { document.documentElement.setAttribute("data-theme", themeSel.value); };

    var counter = h("span", { cls: "num" });
    var toggle = h("button", { type: "button" });
    var prev = h("button", { type: "button", "aria-label": OD.t("prev"), text: "\u2039" });
    var next = h("button", { type: "button", "aria-label": OD.t("next"), text: "\u203a" });
    prev.onclick = function () { go(cur - 1); };
    next.onclick = function () { go(cur + 1); };
    toggle.onclick = function () { setReading(!reading()); };
    document.body.appendChild(h("nav", { cls: "nav" }, [themeSel, toggle, prev, counter, next]));

    document.addEventListener("keydown", function (e) {
      if (reading() || e.metaKey || e.ctrlKey || e.altKey || e.target.tagName === "SELECT") return;
      var k = e.key;
      if (k === "ArrowRight" || k === "PageDown" || k === " ") { e.preventDefault(); go(cur + 1); }
      else if (k === "ArrowLeft" || k === "PageUp") { e.preventDefault(); go(cur - 1); }
      else if (k === "Home") go(0);
      else if (k === "End") go(n - 1);
    });
    var x0 = null;
    deck.addEventListener("touchstart", function (e) { x0 = e.touches[0].clientX; }, { passive: true });
    deck.addEventListener("touchend", function (e) {
      if (x0 === null || reading()) return;
      var dx = e.changedTouches[0].clientX - x0; x0 = null;
      if (Math.abs(dx) > 50) go(cur + (dx < 0 ? 1 : -1));
    });
    window.addEventListener("resize", fit);

    var start = parseInt((location.hash || "").slice(1), 10);
    go(isNaN(start) ? 0 : start - 1);
    var params = new URLSearchParams(location.search);
    setReading(params.get("view") === "read" || (params.get("view") !== "sheet" && window.innerWidth < window.innerHeight));
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})(window.OD = window.OD || {});
