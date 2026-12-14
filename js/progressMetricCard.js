// ProgressMetricCard — kaart met kopgetal, trend, periode-keuze, curve/staaf-
// grafiek met hover-uitlezing en piek/laag/gem-footer. Vanilla-JS-port van de
// React-component (de bijbehorende metric-chart en metric-controls zijn hier
// zelf opnieuw gebouwd). CSS: css/metric-card.css.
//
//   var card = createMetricCard(host, { title, data:[{value,date}], unit, ... });
//   card.update({ data, ... });  card.destroy();
var NS = "http://www.w3.org/2000/svg";
var NEUTRAL_PCT = 0.5;
var ACCENTS = {
  emerald: { stroke: "#34d399", text: "#6ee7b7" },
  rose: { stroke: "#fb7185", text: "#fda4af" },
  neutral: { stroke: "#a1a1aa", text: "#d4d4d8" },
  cyan: { stroke: "#22d3ee", text: "#67e8f9" }
};
var DEFAULT_PERIODS = [
  { label: "7 dagen", points: 7 },
  { label: "30 dagen", points: 30 },
  { label: "Alles" }
];

function esc(s) {
  return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function formatCompact(n) {
  var a = Math.abs(n);
  if (a >= 1e9) return (n / 1e9).toFixed(1).replace(/\.0$/, "") + "B";
  if (a >= 1e6) return (n / 1e6).toFixed(1).replace(/\.0$/, "") + "M";
  if (a >= 1e4) return (n / 1e3).toFixed(1).replace(/\.0$/, "") + "k";
  return Math.round(n * 10) / 10 + "";
}

function windowOf(points, n) { return n && n < points.length ? points.slice(-n) : points; }

// Zacht door de punten lopende lijn (Catmull-Rom naar bezier, zonder doorschieten).
function smoothPath(pts) {
  if (pts.length < 2) return "";
  var d = "M" + pts[0][0].toFixed(1) + " " + pts[0][1].toFixed(1);
  for (var i = 0; i < pts.length - 1; i++) {
    var p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    var c1x = p1[0] + (p2[0] - p0[0]) / 6, c2x = p2[0] - (p3[0] - p1[0]) / 6;
    var lo = Math.min(p1[1], p2[1]), hi = Math.max(p1[1], p2[1]);
    var c1y = Math.max(lo, Math.min(hi, p1[1] + (p2[1] - p0[1]) / 6));
    var c2y = Math.max(lo, Math.min(hi, p2[1] - (p3[1] - p1[1]) / 6));
    d += "C" + c1x.toFixed(1) + " " + c1y.toFixed(1) + " " + c2x.toFixed(1) + " " + c2y.toFixed(1) + " " + p2[0].toFixed(1) + " " + p2[1].toFixed(1);
  }
  return d;
}

export function createMetricCard(host, userOptions) {
  var o = Object.assign({
    title: "Metric", data: [], series: null, unit: "", total: null, delta: null, deltaLabel: "vandaag",
    percent: null, trend: null, accent: null, periods: DEFAULT_PERIODS, period: null, defaultView: "curve",
    showStats: true, valueFormatter: null, dateFormatter: null, onPeriodChange: null, defaultIndex: null
  }, userOptions || {});
  var uid = "mc" + Math.random().toString(36).slice(2, 8);
  var view = o.defaultView;
  var selected = o.period || (o.periods[o.periods.length - 1] || {}).label;
  var activeIndex = null;
  var menuOpen = false;
  var offDoc = null;
  var root = document.createElement("div");
  root.className = "mc";
  host.appendChild(root);

  function base() { return o.series && o.series.length ? o.series : [{ name: o.title, data: o.data, accent: o.accent }]; }
  function option() {
    var found = o.periods.filter(function (p) { return p.label === selected; })[0];
    return found || o.periods[o.periods.length - 1];
  }

  function compute() {
    var opt = option();
    var visible = base().map(function (s) { return { name: s.name, accent: s.accent, data: windowOf(s.data, opt && opt.points) }; });
    var primary = visible[0];
    var vals = primary.data.map(function (d) { return d.value; });
    var sum = vals.reduce(function (a, b) { return a + b; }, 0);
    var first = vals[0] || 0, last = vals.length ? vals[vals.length - 1] : 0;
    var prev = vals.length > 1 ? vals[vals.length - 2] : first;
    var net = last - first;
    return {
      visible: visible, primary: primary, hasData: vals.length >= 2,
      sum: sum, net: net, pct: first ? net / Math.abs(first) * 100 : 0, step: last - prev,
      peak: vals.length ? Math.max.apply(null, vals) : 0, low: vals.length ? Math.min.apply(null, vals) : 0,
      avg: vals.length ? sum / vals.length : 0, last: last
    };
  }

  function render() {
    var c = compute();
    var fmtCompact = o.valueFormatter || formatCompact;
    var fmtFull = o.valueFormatter || function (n) { return n.toLocaleString("nl-NL") + (o.unit ? " " + o.unit : ""); };
    if (!c.hasData) {
      root.innerHTML = '<div class="mc-main"><h3 class="mc-title">' + esc(o.title) + '</h3><div class="mc-empty"><b>Nog geen data</b><span>Zodra er data is, verschijnt die hier.</span></div></div>';
      return;
    }
    var trend = o.trend || (Math.abs(c.pct) < NEUTRAL_PCT ? "flat" : c.net >= 0 ? "up" : "down");
    var accentKey = o.accent || (trend === "up" ? "emerald" : trend === "down" ? "rose" : "neutral");
    var color = ACCENTS[accentKey] || ACCENTS.emerald;
    var arrow = trend === "flat" ? "→" : trend === "down" ? "↓" : "↑";
    var sign = function (n) { return (n >= 0 ? "+" : "−") + fmtCompact(Math.abs(n)); };
    var total = o.total != null ? o.total : fmtCompact(c.sum);
    var delta = o.delta != null ? o.delta : sign(c.step);
    var percent = o.percent != null ? o.percent : Math.abs(c.pct).toFixed(1) + "%";
    var isMulti = c.visible.length > 1;

    var html = '<div class="mc-region" style="--mc-c:' + color.stroke + '"><div class="mc-dots"></div><div class="mc-chart" data-chart></div></div>';
    html += '<div class="mc-main"><div class="mc-head"><div class="mc-head-l"><h3 class="mc-title">' + esc(o.title) + '</h3>';
    html += '<div class="mc-toggle" role="group" aria-label="Weergave"><button type="button" data-view="curve" class="' + (view === "curve" ? "on" : "") + '" aria-label="Lijn">' +
      '<svg viewBox="0 0 16 16" width="14" height="14"><path d="M1 12 C4 12 5 4 8 6 S12 11 15 3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></button>' +
      '<button type="button" data-view="bars" class="' + (view === "bars" ? "on" : "") + '" aria-label="Staven"><svg viewBox="0 0 16 16" width="14" height="14"><path d="M3 13V8M8 13V3M13 13V6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button></div></div>';
    html += '<div class="mc-head-r"><span class="mc-pct" style="color:' + color.text + '">' + arrow + ' ' + percent + '</span>';
    html += '<div class="mc-select"><button type="button" class="mc-sel-btn" data-sel aria-haspopup="listbox" aria-expanded="' + menuOpen + '" style="color:' + color.text + '">' + esc(selected) +
      '<svg viewBox="0 0 12 7" width="10" height="6"><path d="M1 1l5 5 5-5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></button>';
    html += '<div class="mc-menu' + (menuOpen ? " open" : "") + '" role="listbox">';
    o.periods.forEach(function (p) {
      html += '<button type="button" role="option" data-period="' + esc(p.label) + '" aria-selected="' + (p.label === selected) + '" class="' + (p.label === selected ? "on" : "") + '">' + esc(p.label) + '</button>';
    });
    html += '</div></div></div></div>';
    if (isMulti) {
      html += '<div class="mc-legend">' + c.visible.map(function (s, i) {
        return '<span><i style="background:' + seriesColor(s, i, color, isMulti) + '"></i>' + esc(s.name) + '</span>';
      }).join("") + '</div>';
    }
    html += '<div class="mc-total" data-total>' + esc(total) + '</div></div>';
    html += '<div class="mc-foot"><div><b style="color:' + color.text + '">' + esc(delta) + '</b> <span class="mc-mute">' + esc(o.deltaLabel) + '</span></div>';
    if (o.showStats) {
      html += '<div class="mc-stats"><span><b>' + esc(fmtCompact(c.peak)) + '</b> piek</span><i>·</i><span><b>' + esc(fmtCompact(c.low)) + '</b> laag</span><i>·</i><span><b>' + esc(fmtCompact(Math.round(c.avg))) + '</b> gem</span></div>';
    }
    html += '</div>';
    root.innerHTML = html;
    root.style.setProperty("--mc-c", color.stroke);

    root.querySelectorAll("[data-view]").forEach(function (b) {
      b.addEventListener("click", function () { view = b.getAttribute("data-view"); render(); });
    });
    var sel = root.querySelector("[data-sel]");
    sel.addEventListener("click", function (e) { e.stopPropagation(); setMenu(!menuOpen); });
    root.querySelectorAll("[data-period]").forEach(function (b) {
      b.addEventListener("click", function () {
        var label = b.getAttribute("data-period");
        selected = label;
        activeIndex = null;
        setMenu(false, true);
        var opt = option();
        if (o.onPeriodChange) o.onPeriodChange(opt);
        render();
      });
    });
    drawChart(c, color, fmtFull, fmtCompact);
  }

  function seriesColor(s, i, color, isMulti) {
    var pal = ["#34d399", "#22d3ee", "#a78bfa", "#fbbf24", "#fb7185"];
    if (s.accent && ACCENTS[s.accent]) return ACCENTS[s.accent].stroke;
    return isMulti ? pal[i % pal.length] : color.stroke;
  }

  function setMenu(open, skipRender) {
    menuOpen = open;
    if (offDoc) { offDoc(); offDoc = null; }
    var menu = root.querySelector(".mc-menu"), btn = root.querySelector("[data-sel]");
    if (menu) menu.classList.toggle("open", open);
    if (btn) btn.setAttribute("aria-expanded", String(open));
    if (open) {
      var close = function (e) { if (!root.contains(e.target) || !e.target.closest(".mc-select")) setMenu(false); };
      var esc2 = function (e) { if (e.key === "Escape") setMenu(false); };
      document.addEventListener("pointerdown", close);
      document.addEventListener("keydown", esc2);
      offDoc = function () { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", esc2); };
    }
  }

  function drawChart(c, color, fmtFull, fmtCompact) {
    var host2 = root.querySelector("[data-chart]");
    var region = root.querySelector(".mc-region");
    var w = Math.max(120, region.clientWidth || 360), h = Math.max(120, region.clientHeight || 260);
    var padT = h * 0.34, padB = 14, padX = 10;
    var isMulti = c.visible.length > 1;
    var allVals = [];
    c.visible.forEach(function (s) { s.data.forEach(function (d) { allVals.push(d.value); }); });
    var min = Math.min.apply(null, allVals), max = Math.max.apply(null, allVals);
    if (view === "bars") { min = Math.min(0, min); max = Math.max(0, max); }
    var span = max - min || 1;
    var n = c.primary.data.length;
    function x(i) { return padX + (n === 1 ? 0 : i / (n - 1)) * (w - 2 * padX); }
    function y(v) { return padT + (1 - (v - min) / span) * (h - padT - padB); }

    var svg = '<svg viewBox="0 0 ' + w + " " + h + '" width="' + w + '" height="' + h + '" aria-hidden="true"><defs>';
    c.visible.forEach(function (s, si) {
      var col = seriesColor(s, si, color, isMulti);
      svg += '<linearGradient id="' + uid + 'a' + si + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + col + '" stop-opacity=".30"/><stop offset="1" stop-color="' + col + '" stop-opacity="0"/></linearGradient>';
    });
    svg += '</defs>';
    var idx = activeIndex == null ? (o.defaultIndex != null ? Math.min(o.defaultIndex, n - 1) : n - 1) : Math.min(activeIndex, n - 1);

    if (view === "bars") {
      var bw = Math.max(3, (w - 2 * padX) / n * 0.62);
      c.primary.data.forEach(function (d, i) {
        var yy = y(d.value), y0 = y(0);
        svg += '<rect x="' + (x(i) - bw / 2).toFixed(1) + '" y="' + Math.min(yy, y0).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + Math.max(2, Math.abs(y0 - yy)).toFixed(1) +
          '" rx="' + Math.min(4, bw / 2).toFixed(1) + '" fill="' + color.stroke + '" opacity="' + (i === idx ? 1 : 0.38) + '" class="mc-bar" style="--d:' + (i * 14) + 'ms"/>';
      });
    } else {
      c.visible.forEach(function (s, si) {
        var col = seriesColor(s, si, color, isMulti);
        var pts = s.data.map(function (d, i) { return [x(i), y(d.value)]; });
        var line = smoothPath(pts);
        if (si === 0) svg += '<path d="' + line + 'L' + pts[pts.length - 1][0].toFixed(1) + ' ' + h + 'L' + pts[0][0].toFixed(1) + ' ' + h + 'Z" fill="url(#' + uid + 'a0)"/>';
        svg += '<path d="' + line + '" fill="none" stroke="' + col + '" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" class="mc-line" pathLength="1"/>';
      });
    }
    var ax = x(idx), ay = y(c.primary.data[idx].value);
    svg += '<line x1="' + ax.toFixed(1) + '" x2="' + ax.toFixed(1) + '" y1="' + (ay + 6).toFixed(1) + '" y2="' + h + '" class="mc-cross"/>';
    if (view === "curve") svg += '<circle cx="' + ax.toFixed(1) + '" cy="' + ay.toFixed(1) + '" r="4.5" fill="#06110d" stroke="' + color.stroke + '" stroke-width="2"/>';
    svg += '</svg><div class="mc-tip" style="left:' + Math.max(8, Math.min(ax - 60, w - 128)).toFixed(0) + 'px;top:' + (ay - 62 >= 70 ? ay - 62 : ay + 16).toFixed(0) + 'px"><span>' +
      esc((o.dateFormatter || function (d) { return d; })(c.primary.data[idx].date || "")) + '</span><b>' + esc(fmtFull(c.primary.data[idx].value)) + '</b></div>';
    host2.innerHTML = svg;

    function pick(e) {
      var r = host2.getBoundingClientRect();
      var px = (e.clientX - r.left) / r.width * w;
      var i = Math.round((px - padX) / (w - 2 * padX) * (n - 1));
      i = Math.max(0, Math.min(n - 1, i));
      if (i !== activeIndex) { activeIndex = i; drawChart(compute(), color, fmtFull, fmtCompact); }
    }
    host2.onpointermove = pick;
    host2.onpointerdown = pick;
  }

  render();
  var ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(function () {
    var c = compute();
    if (c.hasData && root.querySelector("[data-chart]")) {
      var color = ACCENTS[o.accent || (c.net >= 0 ? "emerald" : "rose")] || ACCENTS.emerald;
      drawChart(c, color, o.valueFormatter || function (n) { return n.toLocaleString("nl-NL") + (o.unit ? " " + o.unit : ""); }, o.valueFormatter || formatCompact);
    }
  }) : null;
  if (ro) ro.observe(root.querySelector(".mc-region") || root);

  return {
    update: function (next) { Object.assign(o, next || {}); activeIndex = null; render(); },
    destroy: function () { if (ro) ro.disconnect(); if (offDoc) offDoc(); root.remove(); }
  };
}
