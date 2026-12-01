/* deck-format.js: DOM builder, number/date formatting, i18n. Pure helpers, no data access. */
(function (OD) {
  "use strict";

  /** Create an element. Text is always set via textContent (never innerHTML). */
  OD.h = function h(tag, attrs, children) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (attrs[k] === null || attrs[k] === undefined || attrs[k] === false) return;
      if (k === "text") el.textContent = attrs[k];
      else if (k === "cls") el.className = attrs[k];
      else el.setAttribute(k, attrs[k]);
    });
    [].concat(children || []).forEach(function (c) {
      if (c === null || c === undefined || c === false) return;
      el.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    });
    return el;
  };

  OD.svg = function svg(tag, attrs, text) {
    var el = document.createElementNS("http://www.w3.org/2000/svg", tag);
    Object.keys(attrs || {}).forEach(function (k) { el.setAttribute(k, attrs[k]); });
    if (text !== undefined) el.textContent = text;
    return el;
  };

  var STR = {
    en: { sheet: "Sheet", of: "of", subject: "Subject", asOf: "Data as of", source: "Source",
      na: "N/A", median: "Median", sources: "Sources and verification", caveats: "Caveats",
      lineage: "Lineage IDs", verify: "Verify directly", land: "Land", impr: "Improvements",
      prev: "Previous", next: "Next", read: "Reading view", present: "Sheet view",
      license: "License", retrieved: "Retrieved", demo: "Demo data, not for decisions",
      salesShown: "sales shown", matching: "matching", none: "None reported" },
    zh: { sheet: "图纸", of: "/", subject: "研究对象", asOf: "数据截至", source: "来源",
      na: "N/A", median: "中位数", sources: "数据来源与核验", caveats: "统计说明",
      lineage: "数据血缘 ID", verify: "直接核验", land: "土地", impr: "建筑",
      prev: "上一页", next: "下一页", read: "阅读视图", present: "翻页视图",
      license: "许可", retrieved: "获取时间", demo: "演示数据，不可用于决策",
      salesShown: "笔成交", matching: "笔符合条件", none: "无" }
  };
  OD.lang = "en";
  OD.t = function (key) { return (STR[OD.lang] || STR.en)[key] || STR.en[key] || key; };

  function locale() { return OD.lang === "zh" ? "zh-CN" : "en-US"; }
  function fixed(n, d) {
    return n.toLocaleString(locale(), { minimumFractionDigits: d, maximumFractionDigits: d });
  }
  function signed(n, d, suffix) { return (n > 0 ? "+" : n < 0 ? "\u2212" : "") + fixed(Math.abs(n), d) + suffix; }
  function compactUsd(n) {
    var a = Math.abs(n);
    if (a >= 1e9) return "$" + fixed(n / 1e9, 2) + "B";
    if (a >= 1e6) return "$" + fixed(n / 1e6, 2) + "M";
    if (a >= 1e3) return "$" + fixed(n / 1e3, 0) + "K";
    return "$" + fixed(n, 0);
  }
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function date(iso) {
    var p = String(iso).slice(0, 10).split("-");
    if (p.length < 3) return String(iso);
    if (OD.lang === "zh") return p[0] + "年" + Number(p[1]) + "月" + Number(p[2]) + "日";
    return MONTHS[Number(p[1]) - 1] + " " + Number(p[2]) + ", " + p[0];
  }

  var FMT = {
    usd: function (n) { return "$" + fixed(n, 0); },
    usd_compact: compactUsd,
    usd_sqft: function (n) { return "$" + fixed(n, 0); },
    pct: function (n) { return fixed(n, 1) + "%"; },
    pct_change: function (n) { return signed(n, 1, "%"); },
    pp: function (n) { return signed(n, 1, " pp"); },
    int: function (n) { return fixed(n, 0); },
    dec1: function (n) { return fixed(n, 1); },
    ratio: function (n) { return fixed(n, 2) + "\u00d7"; },
    index: function (n) { return fixed(n, 1); },
    year: function (n) { return String(n); },
    date: date,
    text: function (s) { return String(s); }
  };
  OD.formats = Object.keys(FMT);
  OD.fmtDate = date;

  /** Normalise a cell into {v, fmt, na, lineage}. */
  OD.cell = function (raw, fmt) {
    if (raw !== null && typeof raw === "object" && !Array.isArray(raw)) {
      return { v: raw.v, fmt: raw.fmt || fmt || "text", na: raw.na, lineage: raw.lineage_id };
    }
    return { v: raw, fmt: fmt || (typeof raw === "number" ? "int" : "text"), na: null, lineage: null };
  };

  /** Format a value; null renders as N/A with a footnote collected on ctx. */
  OD.value = function (raw, fmt, ctx) {
    var c = OD.cell(raw, fmt);
    if (c.lineage && ctx) ctx.lineage.push(c.lineage);
    if (c.v === null || c.v === undefined || c.v === "") {
      var span = OD.h("span", { cls: "na", text: OD.t("na") });
      if (c.na && ctx) {
        var n = ctx.footnote(c.na);
        span.appendChild(OD.h("span", { cls: "fn", text: String(n) }));
      }
      return span;
    }
    var f = FMT[c.fmt] || FMT.text;
    return OD.h("span", { cls: c.fmt === "text" ? null : "num", text: f(c.v) });
  };

  OD.fmt = function (v, fmt) { return (FMT[fmt] || FMT.text)(v); };
})(window.OD = window.OD || {});
