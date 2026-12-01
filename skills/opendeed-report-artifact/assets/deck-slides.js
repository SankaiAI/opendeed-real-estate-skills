/* deck-slides.js: one renderer per slide type. Each returns the sheet body content. */
(function (OD) {
  "use strict";
  var h = OD.h;
  var S = OD.svg;

  var KIND_LABEL = {
    property_due_diligence: { en: "SINGLE-PROPERTY DUE DILIGENCE", zh: "单套房源公共记录尽调" },
    market_comparison: { en: "MULTI-AREA MARKET COMPARISON", zh: "多区域市场基本面对比" },
    comps_screen: { en: "COMPARABLE SALES SCREEN", zh: "可比成交与定价筛选" },
    custom: { en: "PUBLIC RECORD BRIEFING", zh: "公共记录研究简报" }
  };

  function topoBackdrop() {
    var paths = [
      "M-80 860 C 260 720, 520 940, 880 760 C 1220 590, 1520 780, 2000 540",
      "M-80 760 C 290 610, 540 830, 910 650 C 1260 480, 1560 660, 2000 420",
      "M-80 660 C 310 510, 560 720, 940 540 C 1300 370, 1600 550, 2000 300",
      "M-80 560 C 330 410, 580 610, 970 430 C 1340 260, 1640 440, 2000 180",
      "M-80 460 C 350 310, 600 500, 1000 320 C 1380 150, 1680 330, 2000 60"
    ];
    var svg = S("svg", { class: "cover-topo", viewBox: "0 0 1920 1080", fill: "none", "aria-hidden": "true" });
    paths.forEach(function (d) { svg.appendChild(S("path", { d: d, stroke: "currentColor", "stroke-width": "1.2" })); });
    svg.appendChild(S("line", { x1: "1180", y1: "0", x2: "1180", y2: "1080", stroke: "currentColor", "stroke-width": "0.7", "stroke-dasharray": "4 8" }));
    return svg;
  }

  function register(group, ctx) {
    var rows = (group.rows || []).map(function (r) {
      var label = h("div", { cls: "register-label" }, [r.label, r.period ? h("small", { text: r.period }) : null]);
      return h("div", { cls: "register-row" }, [label, h("div", { cls: "register-value" }, [OD.value(r.value, r.fmt, ctx)])]);
    });
    return h("div", { cls: "register-group" }, [group.heading ? h("div", { cls: "register-heading", text: group.heading }) : null].concat(rows));
  }

  function legend(items) {
    return h("div", { cls: "legend" }, items.map(function (it) {
      return h("span", {}, [h("i", { style: "background:var(" + it[1] + ")" }), it[0]]);
    }));
  }

  var R = {};

  R.cover = function (s, ctx) {
    var m = ctx.report.meta;
    var kindInfo = KIND_LABEL[m.kind] || KIND_LABEL.custom;
    var docLabel = OD.lang === "zh" ? kindInfo.zh : kindInfo.en;
    var topbar = h("div", { cls: "cover-topbar" }, [
      h("div", { cls: "cover-brand" }, [h("span", { cls: "cover-dot" }), "OPENDEED RESEARCH"]),
      h("div", { text: docLabel })
    ]);
    var left = h("div", {}, [
      m.subject_ref ? h("div", { cls: "cover-kicker", text: m.subject_ref + (m.as_of ? " · " + OD.fmtDate(m.as_of) : "") }) : null,
      h("h1", { cls: "cover-title", text: m.title }),
      m.subtitle ? h("p", { cls: "cover-sub", text: m.subtitle }) : null,
      s.summary ? h("p", { cls: "cover-summary", text: s.summary }) : null,
      s.coordinates ? h("p", { cls: "cover-coords num", text: s.coordinates }) : null
    ]);
    var dossierTitle = OD.lang === "zh" ? "核心档案 · DOSSIER" : "PARCEL DOSSIER";
    var right = s.facts ? h("aside", { cls: "cover-dossier" }, [register({ heading: dossierTitle, rows: s.facts }, ctx)]) : h("div");
    return [topoBackdrop(), topbar, h("div", { cls: "cover" }, [left, right])];
  };

  R.section = function (s, ctx) {
    var m = ctx.report.meta;
    var topbar = h("div", { cls: "cover-topbar" }, [
      h("div", { cls: "cover-brand" }, [h("span", { cls: "cover-dot" }), "OPENDEED RESEARCH"]),
      h("div", { text: m.subject_ref || m.title })
    ]);
    var body = h("div", { cls: "section-body" }, [
      s.num ? h("div", { cls: "section-num", text: s.num }) : null,
      h("h2", { cls: "section-title", text: s.title || "" }),
      s.subtitle ? h("p", { cls: "section-sub", text: s.subtitle }) : null
    ]);
    return [topoBackdrop(), topbar, body];
  };

  R.finding = function (s, ctx) {
    var items = (s.points || []).map(function (p) {
      return h("div", { cls: "ledger-item" }, [
        h("div", { cls: "ledger-value num" }, [OD.value(p.value, p.fmt, ctx)]),
        h("div", {}, [
          h("div", { cls: "ledger-label", text: p.label }),
          p.detail ? h("div", { cls: "ledger-detail", text: p.detail }) : null
        ])
      ]);
    });
    return h("div", { cls: "verdict-grid" }, [
      h("div", { cls: "verdict-left" }, [h("p", { cls: "statement", text: s.statement })]),
      items.length ? h("div", { cls: "ledger" }, items) : h("div")
    ]);
  };

  R.facts = function (s, ctx) {
    var groups = s.groups || [];
    return h("div", { cls: "columns c" + Math.min(Math.max(groups.length, 2), 3) },
      groups.map(function (g) { return register(g, ctx); }));
  };

  R.table = function (s, ctx) {
    var cols = s.columns || [], flagged = (s.rows || []).some(function (r) { return r.flag; });
    var head = cols.map(function (c) { return h("th", { cls: c.align === "right" || isNum(c.fmt) ? "r" : null, text: c.label }); });
    if (flagged) head.push(h("th", { text: s.flag_label || "Flag" }));
    var body = (s.rows || []).map(function (r) {
      var tds = cols.map(function (c) {
        return h("td", { cls: isNum(c.fmt) || c.align === "right" ? "r" : null }, [cellOrLink(r.cells[c.key], c, ctx)]);
      });
      if (flagged) tds.push(h("td", { cls: "flag-cell", text: r.flag || "" }));
      return h("tr", { cls: [r.highlight ? "hl" : "", r.flag ? "flagged" : ""].join(" ").trim() || null }, tds);
    });
    var foot = s.summary ? h("tfoot", {}, [h("tr", {}, cols.map(function (c) {
      var v = s.summary[c.key];
      return h("td", { cls: isNum(c.fmt) ? "r" : null }, [v === undefined ? "" : OD.value(v, c.fmt, ctx)]);
    }).concat(flagged ? [h("td")] : []))]) : null;
    return h("table", { cls: "tbl" + ((s.rows || []).length > 10 ? " dense" : "") },
      [h("thead", {}, [h("tr", {}, head)]), h("tbody", {}, body), foot]);
  };

  function isNum(fmt) { return fmt && fmt !== "text" && fmt !== "date"; }
  function cellOrLink(raw, col, ctx) {
    var node = OD.value(raw, col.fmt, ctx);
    var url = raw && typeof raw === "object" ? raw.url : null;
    return url ? h("a", { href: url, target: "_blank", rel: "noopener" }, [node]) : node;
  }

  R.price_position = function (s) {
    var zh = OD.lang === "zh", comma = zh ? "\uff0c" : ", ", stop = zh ? "\u3002" : ".";
    var meta = [];
    if (typeof s.sample_n === "number") {
      meta.push(s.sample_n + " " + OD.t("salesShown") +
        (typeof s.total_matching === "number" ? comma + s.total_matching + " " + OD.t("matching") : ""));
    }
    if (s.scope) meta.push(s.scope.replace(/[\u3002.]\s*$/, ""));
    var text = meta.join(zh ? "\u3002" : ". ") + (meta.length ? stop : "");
    return h("div", { cls: "chart-wrap" }, [OD.numberLine(s), text ? h("p", { cls: "sheet-note", text: text }) : null]);
  };

  R.appraisal_history = function (s) {
    return h("div", { cls: "chart-wrap" }, [
      legend([[OD.t("land"), "--ink-3"], [OD.t("impr"), "--accent"]]),
      OD.stackedBars(s.years || [])
    ]);
  };

  R.trend = function (s) {
    return h("div", { cls: "chart-wrap" }, [
      s.unit_label ? h("p", { cls: "sheet-note", text: s.unit_label }) : null,
      OD.lineChart(s)
    ]);
  };

  R.comparison = function (s, ctx) {
    var areas = s.areas || [];
    var head = [h("th", { text: s.metric_label || "" })].concat(areas.map(function (a) { return h("th", { cls: "r", text: a }); }));
    var rows = (s.metrics || []).map(function (m) {
      var vals = m.values.map(function (v) { return OD.cell(v, m.fmt).v; });
      var complete = vals.every(function (v) { return typeof v === "number"; });
      var best = m.better && complete ? (m.better === "lower" ? Math.min : Math.max).apply(null, vals) : null;
      var label = h("td", {}, [m.label, m.period ? h("div", { cls: "tb-label", text: m.period }) : null]);
      return h("tr", {}, [label].concat(m.values.map(function (v, i) {
        return h("td", { cls: "r" + (best !== null && vals[i] === best ? " better" : "") }, [OD.value(v, m.fmt, ctx)]);
      })));
    });
    return h("table", { cls: "tbl" }, [h("thead", {}, [h("tr", {}, head)]), h("tbody", {}, rows)]);
  };

  R.gaps = function (s) {
    return h("div", { cls: "gap-list" }, (s.items || []).map(function (g) {
      return h("div", { cls: "gap-item" }, [h("div", { cls: "gap-what", text: g.what }), h("div", { cls: "gap-why", text: g.why })]);
    }));
  };

  R.text = function (s) {
    var paras = h("div", {}, (s.paragraphs || []).map(function (p) { return h("p", { text: p }); }));
    return h("div", { cls: "prose" }, [paras, s.aside ? h("div", { cls: "aside", text: s.aside }) : null]);
  };

  R.sources = function (s, ctx) {
    var rep = ctx.report, m = rep.meta;
    var srcs = (rep.sources || []).map(function (src) {
      var bits = [src.publisher, src.license_status ? OD.t("license") + ": " + src.license_status : null,
        src.as_of ? OD.t("retrieved") + ": " + OD.fmtDate(src.as_of) : null].filter(Boolean);
      return h("div", { cls: "src-item" }, [h("a", { href: src.landing_url, target: "_blank", rel: "noopener" }, [h("b", { text: src.name })]),
        h("div", { cls: "meta", text: bits.join("; ") })]);
    });
    var links = (m.links || []).map(function (l) {
      return h("div", { cls: "src-item" }, [h("a", { href: l.url, target: "_blank", rel: "noopener", text: l.label })]);
    });
    var left = h("div", {}, srcs.concat(links.length ? [h("div", { cls: "register-heading", style: "margin-top:26px", text: OD.t("verify") })].concat(links) : []));
    var ids = ctx.allLineage.filter(function (v, i, a) { return a.indexOf(v) === i; });
    var right = h("div", {}, [
      h("div", { cls: "register-heading", text: OD.t("caveats") }),
      h("ul", { cls: "caveat-list" }, (m.caveats || []).map(function (c) { return h("li", { text: c }); })),
      ids.length ? h("div", { cls: "register-heading", style: "margin-top:22px", text: OD.t("lineage") }) : null,
      ids.length ? h("p", { cls: "lineage num", text: ids.join("  ") }) : null
    ]);
    return h("div", { cls: "src-grid" }, [left, right]);
  };

  OD.renderers = R;
})(window.OD = window.OD || {});
