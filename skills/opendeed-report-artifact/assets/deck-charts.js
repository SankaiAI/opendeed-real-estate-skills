/* deck-charts.js: pure SVG chart builders. Charts only plot values given in the report;
   they never interpolate, smooth, or compute statistics beyond visual quartile banding. */
(function (OD) {
  "use strict";
  var S = OD.svg;
  var W = 1640;

  function niceTicks(lo, hi, count) {
    var span = hi - lo || Math.abs(hi) || 1;
    var raw = span / count, mag = Math.pow(10, Math.floor(Math.log10(raw)));
    var step = [1, 2, 2.5, 5, 10].map(function (m) { return m * mag; })
      .find(function (s) { return span / s <= count; }) || 10 * mag;
    var start = Math.floor(lo / step) * step, end = Math.ceil(hi / step) * step;
    var out = [];
    for (var t = start; t <= end + step * 1e-9; t += step) out.push(+t.toFixed(10));
    return out;
  }
  function scale(d0, d1, r0, r1) {
    return function (v) { return d1 === d0 ? (r0 + r1) / 2 : r0 + (v - d0) / (d1 - d0) * (r1 - r0); };
  }
  function root(h) { return S("svg", { viewBox: "0 0 " + W + " " + h, class: "chart", preserveAspectRatio: "xMidYMid meet", role: "img" }); }
  function text(x, y, str, attrs) {
    var a = Object.assign({ x: x, y: y, "font-size": 17 }, attrs || {});
    return S("text", a, str);
  }

  /** Dot strip of comparable sales with Q1-Q3 band & labelled reference markers. */
  OD.numberLine = function (spec) {
    var H = 520, axisY = 390, left = 48, right = W - 48, fmt = spec.axis_fmt || "usd";
    var comps = (spec.comps || []).filter(function (c) { return typeof c.v === "number"; });
    var marks = (spec.markers || []).filter(function (m) { return typeof m.v === "number"; });
    var all = comps.map(function (c) { return c.v; }).concat(marks.map(function (m) { return m.v; }));
    if (spec.median && typeof spec.median.v === "number") all.push(spec.median.v);
    var lo = Math.min.apply(null, all), hi = Math.max.apply(null, all), pad = (hi - lo) * 0.06 || hi * 0.05;
    var ticks = niceTicks(lo - pad, hi + pad, 6), x = scale(ticks[0], ticks[ticks.length - 1], left, right);
    var svg = root(H);

    // Vertical gridlines
    ticks.forEach(function (t) {
      svg.appendChild(S("line", { x1: x(t), x2: x(t), y1: 110, y2: axisY, class: "grid" }));
      svg.appendChild(text(x(t), axisY + 34, OD.fmt(t, fmt === "usd" ? "usd_compact" : fmt), { "text-anchor": "middle" }));
    });

    // Subtle Q1-Q3 band when enough comps exist
    var sortedVals = comps.map(function (c) { return c.v; }).sort(function (a, b) { return a - b; });
    if (sortedVals.length >= 4) {
      var q1 = sortedVals[Math.floor(sortedVals.length * 0.25)];
      var q3 = sortedVals[Math.floor(sortedVals.length * 0.75)];
      svg.appendChild(S("rect", { x: x(q1), y: 170, width: Math.max(4, x(q3) - x(q1)), height: axisY - 170, class: "iqr-band", rx: 3 }));
    }

    svg.appendChild(S("line", { x1: left, x2: right, y1: axisY, y2: axisY, class: "axis" }));

    var rows = [];
    comps.slice().sort(function (a, b) { return a.v - b.v; }).forEach(function (c) {
      var cx = x(c.v), r = 0;
      while (rows[r] !== undefined && cx - rows[r] < 28) r++;
      rows[r] = cx;
      var dot = S("circle", { cx: cx, cy: axisY - 26 - r * 28, r: 10.5, class: "dot" });
      dot.appendChild(S("title", {}, (c.label ? c.label + ": " : "") + OD.fmt(c.v, fmt)));
      svg.appendChild(dot);
    });

    if (spec.median && typeof spec.median.v === "number") {
      var mx = x(spec.median.v);
      var mAnchor = mx > W * 0.78 ? "end" : mx < W * 0.22 ? "start" : "middle";
      svg.appendChild(S("line", { x1: mx, x2: mx, y1: 170, y2: axisY + 54, class: "m-reference" }));
      svg.appendChild(text(mx, axisY + 84, (spec.median.label || OD.t("median")) + "  " + OD.fmt(spec.median.v, fmt),
        { "text-anchor": mAnchor, class: "lbl-strong", "font-size": 19 }));
    }

    marks.sort(function (a, b) { return a.v - b.v; }).forEach(function (m, i) {
      var mx = x(m.v), ly = 44 + (i % 3) * 54, kind = m.kind || "reference";
      var anchor = mx > W * 0.8 ? "end" : mx < W * 0.2 ? "start" : "middle";
      svg.appendChild(S("line", { x1: mx, x2: mx, y1: ly + 18, y2: axisY, class: "m-" + kind }));
      if (kind === "subject" || kind === "asking") {
        var labelStr = m.label + "  " + OD.fmt(m.v, fmt);
        var bw = Math.max(180, labelStr.length * 11.5 + 32);
        var bx = anchor === "end" ? mx - bw : anchor === "start" ? mx : mx - bw / 2;
        svg.appendChild(S("rect", { x: bx, y: ly - 22, width: bw, height: 36, rx: 4, class: "badge-" + kind }));
        svg.appendChild(text(bx + bw / 2, ly + 2, labelStr, { "text-anchor": "middle", class: "badge-text", "font-size": 17 }));
      } else {
        svg.appendChild(text(mx, ly, m.label + "  " + OD.fmt(m.v, fmt), { "text-anchor": anchor, class: "lbl-strong", "font-size": 19 }));
      }
    });
    return svg;
  };

  /** Stacked land + improvement bars per tax year. Missing years leave an empty slot. */
  OD.stackedBars = function (years) {
    var H = 560, top = 46, base = 492, left = 104, right = W - 18;
    var totals = years.map(function (y) { return (y.land || 0) + (y.improvement || 0); });
    var ticks = niceTicks(0, Math.max.apply(null, totals.concat([1])), 5);
    var yS = scale(0, ticks[ticks.length - 1], base, top);
    var slot = (right - left) / years.length, bw = Math.max(6, slot * 0.62);
    var svg = root(H), every = Math.ceil(years.length / 14);
    ticks.forEach(function (t) {
      svg.appendChild(S("line", { x1: left, x2: right, y1: yS(t), y2: yS(t), class: t === 0 ? "axis" : "grid" }));
      svg.appendChild(text(left - 14, yS(t) + 5, OD.fmt(t, "usd_compact"), { "text-anchor": "end" }));
    });
    years.forEach(function (y, i) {
      var cx = left + slot * i + slot / 2;
      var isLast = i === years.length - 1;
      if ((i % every === 0 && i <= years.length - 1 - every) || isLast) {
        svg.appendChild(text(cx, base + 34, String(y.year), { "text-anchor": "middle", class: isLast ? "lbl-strong" : null }));
      }
      if (typeof y.land !== "number" && typeof y.improvement !== "number") return;
      var land = y.land || 0, impr = y.improvement || 0;
      svg.appendChild(S("rect", { x: cx - bw / 2, y: yS(land), width: bw, height: base - yS(land), class: "bar-land" + (isLast ? " bar-latest" : "") }));
      if (impr > 0) {
        svg.appendChild(S("rect", { x: cx - bw / 2, y: yS(land + impr), width: bw, height: yS(land) - yS(land + impr), class: "bar-impr" + (isLast ? " bar-latest" : "") }));
      }
      var tip = S("title", {}, y.year + ": " + OD.fmt(land + impr, "usd"));
      svg.lastChild.appendChild(tip);
      if (isLast && land + impr > 0) {
        svg.appendChild(text(cx, yS(land + impr) - 12, OD.fmt(land + impr, "usd_compact"), { "text-anchor": "middle", class: "lbl-accent", "font-size": 18 }));
      }
    });
    return svg;
  };

  function toTime(iso) { var p = String(iso).split("-"); return Date.UTC(+p[0], (+p[1] || 1) - 1, +p[2] || 1); }
  var DASH = ["", "10 7", "3 6", "16 6 3 6", "2 4"];

  /** Multi-series line chart. Nulls break the line; no interpolation across gaps. */
  OD.lineChart = function (spec) {
    var H = 560, top = 34, base = 492, left = 104, right = W - 290, fmt = spec.value_fmt || "dec1";
    var pts = [];
    spec.series.forEach(function (s) { s.points.forEach(function (p) { if (typeof p[1] === "number") pts.push(p); }); });
    var xs = pts.map(function (p) { return toTime(p[0]); }), ys = pts.map(function (p) { return p[1]; });
    var yt = niceTicks(Math.min.apply(null, ys), Math.max.apply(null, ys), 5);
    var x = scale(Math.min.apply(null, xs), Math.max.apply(null, xs), left, right);
    var y = scale(yt[0], yt[yt.length - 1], base, top), svg = root(H);
    yt.forEach(function (t) {
      svg.appendChild(S("line", { x1: left, x2: right, y1: y(t), y2: y(t), class: "grid" }));
      svg.appendChild(text(left - 14, y(t) + 5, OD.fmt(t, fmt), { "text-anchor": "end" }));
    });
    svg.appendChild(S("line", { x1: left, x2: right, y1: base, y2: base, class: "axis" }));
    var y0 = new Date(Math.min.apply(null, xs)).getUTCFullYear(), y1 = new Date(Math.max.apply(null, xs)).getUTCFullYear();
    niceTicks(y0, y1, 8).forEach(function (yr) {
      if (yr < y0 || yr > y1 || yr % 1) return;
      svg.appendChild(text(x(Date.UTC(yr, 0, 1)), base + 34, String(yr), { "text-anchor": "middle" }));
    });
    spec.series.forEach(function (s, i) {
      var d = "", pen = false, last = null, segs = [], curSeg = [];
      s.points.forEach(function (p) {
        if (typeof p[1] !== "number") {
          pen = false;
          if (curSeg.length > 1) segs.push(curSeg);
          curSeg = [];
          return;
        }
        var px = x(toTime(p[0])), py = y(p[1]);
        d += (pen ? "L" : "M") + px.toFixed(1) + " " + py.toFixed(1);
        curSeg.push([px, py]);
        pen = true; last = p;
      });
      if (curSeg.length > 1) segs.push(curSeg);
      var hl = s.name === spec.highlight;
      if (hl) {
        segs.forEach(function (seg) {
          var ad = "M" + seg[0][0].toFixed(1) + " " + base.toFixed(1) +
            seg.map(function (pt) { return "L" + pt[0].toFixed(1) + " " + pt[1].toFixed(1); }).join("") +
            "L" + seg[seg.length - 1][0].toFixed(1) + " " + base.toFixed(1) + "Z";
          svg.appendChild(S("path", { d: ad, class: "series-area" }));
        });
      }
      svg.appendChild(S("path", { d: d, class: "series" + (hl ? " hl" : ""), "stroke-dasharray": hl ? "" : DASH[i % DASH.length] }));
      if (last) {
        svg.appendChild(text(x(toTime(last[0])) + 16, y(last[1]) + 6, s.name + "  " + OD.fmt(last[1], fmt),
          { class: hl ? "lbl-accent" : "lbl-strong", "font-size": 18 }));
      }
    });
    return svg;
  };
})(window.OD = window.OD || {});
