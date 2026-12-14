// PeakChart — canvas-"glow card" met een lijn die zich tekent, een dot op de
// piek, hover-uitlezing, tellend kopgetal en periode-dropdown. Vanilla-JS-port
// van de React-component "Peak Chart" (Louis Studios). Het projectje heeft
// geen React/TS/Tailwind, dus dit is een imperatieve module:
//
//   var chart = createPeakChart(host, { data, labels, value, ... });
//   chart.update({ data, value, accent, ... });   // lijn morpht, getal tweent
//   chart.destroy();
//
// Zonder canvas-2D doet hij niets; bij prefers-reduced-motion staat hij meteen
// in rust (geen tekenanimatie).

/* Kaartgeometrie, in kaarteenheden (kaart is 540 breed, 696 hoog). */
const CW = 540;
const CH = 696;
const CR = 56;
const HN = CH / CW;
const RN = CR / CW;
const BX = 0.32 * CW;
const BY = 0.16 * CW;

/* Het gloed-veld: blauwe vulling, zwarte schaduwen, hazes en drie rimlichten. */
const FIELD_FILL = "#1678ff";
const FIELD_SHADES = [
  { shape: [0.4748, 0.8152, 0.7509, 0.8801, 0.7026], color: "#000000", opacity: 1.0 },
  { shape: [0.3741, 0.2723, 0.7371, 0.3009, 0.1168], color: "#020000", opacity: 1.0 },
  { shape: [0.7846, 0.0251, 0.3833, 0.1301, -0.5566], color: "#2e85ff", opacity: 0.4756 },
  { shape: [0.6206, -0.2018, 0.1282, 0.5909, 0.2754], color: "#3584ff", opacity: 0.3146 },
  { shape: [0.6, 1.2391, 0.827, 0.2111, -1.6357], color: "#000d1e", opacity: 1.0 },
  { shape: [0.0964, 0.5388, 1000.0, 0.1285, 0.5421], color: "#000005", opacity: 0.2298 }
];
const FIELD_RIMS = [
  { shape: [0.1207, -0.0365, 0.0492], color: "#2667ff", opacity: 1.0 },
  { shape: [0.0667, -0.0166, 0.0176], color: "#467dff", opacity: 1.0 },
  { shape: [0.037, -0.0134, 0.0154], color: "#c2ffff", opacity: 0.8091 }
];
const HALO = { cx: 0.4996, cy: 0.6438, sx: 0.2498, sy: 0.2433, opacity: 0.845, color: "#0e50ff" };
const BREATH_GAIN = 0.42;
const GRAIN = 1.7;

/* Plotkader en markeringen. */
const PLOT_X0 = 20.29;
const PLOT_X1 = 503.69;
const PLOT_TOP = 158.49;
const PLOT_BOTTOM = 385.28;
const LINE_W = 7.1;
const LINE_COLOR = "#6496e2";
const LINE_FALLOFF = 108;
const LINE_POWER = 1.44;
const LINE_CENTER = 12;
const DOT_R = 13;
const DOT_DX = 8;
const DOT_DY = 2.6;
const GRID_DX = 40.64;
const GRID_DY = 40.07;
const GRID_Y0 = 468.7;
const GRID_COLOR = "#5a87e1";
const GRID_ALPHA = 0.23;

/* Tijdlijn (seconden). */
const T_GRID = 0.9;
const T_DRAW0 = 0.25;
const T_DRAW = 2.1;
const T_NUM0 = 1.0;
const T_NUM = 1.7;
const T_ARROW = 2.65;
const T_REST = 3.3;
const T_BREATH = 4.6;
const T_MORPH = 0.75;

/* De kaart is in dit blauw getekend; een andere accentkleur draait de hue. */
const BASE_ACCENT = "#4f8ef7";
const DOT_TOP = "#2680ff";
const DOT_MID = "#75aafa";
const DOT_BOTTOM = "#d0e4fd";
const DOT_GLOW = "#287dff";
const PULSE_COLOR = "#78afff";

const DEFAULTS = {
  data: [60, 75, 91, 110, 120, 122, 116, 106, 96, 89, 88, 95, 112, 150, 339, 384, 400, 388, 318, 240, 182, 146, 126, 117, 115, 117, 121, 127, 134, 143],
  labels: null,
  value: 400,
  valuePrefix: "",
  valueSuffix: "%",
  decimals: 0,
  locale: "en-US",
  title: "Conversion rate",
  caption: "Increase vs last month",
  updatedText: "Data updated 2h ago",
  trend: "up",
  periods: [],
  period: "",
  onPeriodChange: null,
  accent: BASE_ACCENT,
  width: 420,
  loop: 0,
  formatValue: null,
  font: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'
};

/* ---------- rekenwerk ---------- */

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (x) => { const t = clamp01(x); return t * t * (3 - 2 * t); };
const easeInOut = (x) => { const t = clamp01(x); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
const easeOut = (x) => 1 - Math.pow(1 - clamp01(x), 3);
const backOut = (x) => { const t = clamp01(x); const c = 1.9; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };

function erf(x) {
  const s = x < 0 ? -1 : 1;
  const a = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * a);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-a * a);
  return s * y;
}
const phi = (x) => 0.5 * (1 + erf(x / Math.SQRT2));

/** Afstand tot de kaartomtrek in kaartbreedtes, negatief binnenin. */
function sdf(u, v) {
  const qx = Math.abs(u - 0.5) - (0.5 - RN);
  const qy = Math.abs(v - HN / 2) - (HN / 2 - RN);
  const ox = Math.max(qx, 0);
  const oy = Math.max(qy, 0);
  return Math.sqrt(ox * ox + oy * oy) + Math.min(Math.max(qx, qy), 0) - RN;
}
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function rgbOf(color) {
  const c = String(color).trim();
  const hex = /^#([0-9a-f]{6}|[0-9a-f]{3})(?![0-9a-f])/i.exec(c);
  if (hex) {
    const h = hex[1].length === 3 ? hex[1].split("").map((d) => d + d).join("") : hex[1];
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  const m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(c);
  return m ? [+m[1], +m[2], +m[3]] : [0, 0, 0];
}
const rgba = (color, a) => "rgba(" + rgbOf(color).join(",") + "," + a.toFixed(4) + ")";

/** Hue (graden) en HSL-verzadiging (0..1) van een hex- of rgb()-kleur. */
function hslOf(color) {
  if (!/^\s*(#|rgb)/i.test(color)) return null;
  const [r, g, b] = rgbOf(color).map((v) => v / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  const l = (mx + mn) / 2;
  const d = mx - mn;
  if (d === 0) return [0, 0];
  const sat = d / (1 - Math.abs(2 * l - 1));
  const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, sat];
}

function tintFor(accent) {
  const a = hslOf(accent), b = hslOf(BASE_ACCENT);
  if (!a || !b) return "";
  let d = a[0] - b[0];
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  const k = b[1] > 0 ? a[1] / b[1] : 1;
  if (Math.abs(d) < 0.5 && Math.abs(k - 1) < 0.02) return "";
  return "hue-rotate(" + d.toFixed(1) + "deg) saturate(" + k.toFixed(3) + ")";
}

/* ---------- statische lagen ---------- */

function makeCanvas(w, h) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

/** Schildert het kaartveld op `px` pixels per kaartbreedte: rust + een helderder exemplaar voor de ademhaling. */
function buildField(px, seed) {
  const w = Math.round(px);
  const h = Math.round(px * HN);
  const rest = makeCanvas(w, h);
  const lift = makeCanvas(w, h);
  const c1 = rest.getContext("2d");
  const c2 = lift.getContext("2d");
  const i1 = c1.createImageData(w, h);
  const i2 = c2.createImageData(w, h);
  const d1 = i1.data;
  const d2 = i2.data;
  const rand = rng(seed);
  const fill = rgbOf(FIELD_FILL);
  const shades = FIELD_SHADES.map(({ shape: [cx, cy, sx, sy, th], color, opacity }) => ({
    cx, cy, isx: 1 / Math.abs(sx), isy: 1 / Math.abs(sy), c: Math.cos(th), s: Math.sin(th), rgb: rgbOf(color), a: opacity
  }));
  const rims = FIELD_RIMS.map(({ shape: [off, sp, sg], color, opacity }) => ({ off, sp, sg, rgb: rgbOf(color), a: opacity }));
  const k2 = 1 + BREATH_GAIN;
  for (let j = 0; j < h; j++) {
    const v = (j + 0.5) / w;
    for (let i = 0; i < w; i++) {
      const u = (i + 0.5) / w;
      let r = fill[0], g = fill[1], b = fill[2];
      for (const o of shades) {
        const du = u - o.cx, dv = v - o.cy;
        const x = (o.c * du + o.s * dv) * o.isx;
        const y = (-o.s * du + o.c * dv) * o.isy;
        const m = o.a * Math.exp(-0.5 * (x * x + y * y));
        r += m * (o.rgb[0] - r); g += m * (o.rgb[1] - g); b += m * (o.rgb[2] - b);
      }
      let r2 = r, g2 = g, b2 = b;
      for (const o of rims) {
        const vs = v + o.off;
        const dx = Math.min(u, 1 - u), dy = Math.min(vs, HN - vs);
        const ratio = Math.min(1, phi((-sdf(u, vs) - o.sp) / o.sg) / Math.max(1e-9, phi((Math.min(dx, dy) - o.sp) / o.sg)));
        const k = 1 - phi((dx - o.sp) / o.sg) * phi((dy - o.sp) / o.sg) * ratio;
        const m = o.a * k;
        r += m * (o.rgb[0] - r); g += m * (o.rgb[1] - g); b += m * (o.rgb[2] - b);
        const m2 = Math.min(1, m * k2);
        r2 += m2 * (o.rgb[0] - r2); g2 += m2 * (o.rgb[1] - g2); b2 += m2 * (o.rgb[2] - b2);
      }
      const n = (rand() + rand() + rand() - 1.5) * 2 * GRAIN;
      const p = (j * w + i) * 4;
      d1[p] = r + n; d1[p + 1] = g + n; d1[p + 2] = b + n; d1[p + 3] = 255;
      d2[p] = r2 + n; d2[p + 1] = g2 + n; d2[p + 2] = b2 + n; d2[p + 3] = 255;
    }
  }
  c1.putImageData(i1, 0, 0);
  c2.putImageData(i2, 0, 0);
  return { rest, lift };
}

/** Zacht blauw licht dat achter de kaart vandaan lekt. */
function buildHalo(px) {
  const s = 0.25;
  const w = Math.max(8, Math.round((CW + 2 * BX) * px * s / CW));
  const h = Math.max(8, Math.round((CH + 2 * BY) * px * s / CW));
  const c = makeCanvas(w, h);
  const ctx = c.getContext("2d");
  const img = ctx.createImageData(w, h);
  const [hr, hg, hb] = rgbOf(HALO.color);
  for (let j = 0; j < h; j++) {
    const v = ((j + 0.5) / h * (CH + 2 * BY) - BY) / CW;
    for (let i = 0; i < w; i++) {
      const u = ((i + 0.5) / w * (CW + 2 * BX) - BX) / CW;
      const a = (u - HALO.cx) / HALO.sx, e = (v - HALO.cy) / HALO.sy;
      const k = Math.exp(-0.5 * (a * a + e * e)) * HALO.opacity;
      const p = (j * w + i) * 4;
      img.data[p] = hr; img.data[p + 1] = hg; img.data[p + 2] = hb; img.data[p + 3] = Math.min(255, k * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/** Zwak raster dat omhoog en naar de zijkanten uitdooft. */
function buildGrid(px) {
  const w = Math.round(px);
  const h = Math.round(px * HN);
  const c = makeCanvas(w, h);
  const ctx = c.getContext("2d");
  const s = px / CW;
  ctx.scale(s, s);
  ctx.strokeStyle = GRID_COLOR;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let k = -6; k <= 6; k++) {
    const x = CW / 2 + GRID_DX * k;
    ctx.moveTo(x, 250); ctx.lineTo(x, CH);
  }
  for (let k = -6; k <= 6; k++) {
    const y = GRID_Y0 + GRID_DY * k;
    if (y < 250 || y > CH) continue;
    ctx.moveTo(0, y); ctx.lineTo(CW, y);
  }
  ctx.stroke();
  const mw = 64, mh = Math.round(64 * HN);
  const m = makeCanvas(mw, mh);
  const mc = m.getContext("2d");
  const img = mc.createImageData(mw, mh);
  for (let j = 0; j < mh; j++) {
    const y = (j + 0.5) / mh * CH;
    const my = smooth((y - 350) / 230);
    for (let i = 0; i < mw; i++) {
      const x = (i + 0.5) / mw * CW;
      const mx = Math.exp(-0.5 * Math.pow((x - CW / 2) / 92, 2));
      img.data[(j * mw + i) * 4 + 3] = Math.round(255 * GRID_ALPHA * mx * my);
    }
  }
  mc.putImageData(img, 0, 0);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = "destination-in";
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(m, 0, 0, w, h);
  return c;
}

/* ---------- curve ---------- */

/** Monotone kubische (Steffen) curve door gelijk verdeelde punten; schiet nooit door, dus het
    hoogste datapunt is de top van de lijn en de dot zit erop. */
function buildCurve(data) {
  const vals = data.length >= 2 ? data : data.length === 1 ? [data[0], data[0]] : [0, 0];
  const n = vals.length;
  let lo = Infinity, hi = -Infinity, pk = 0;
  for (let i = 0; i < n; i++) {
    if (vals[i] < lo) lo = vals[i];
    if (vals[i] > hi) { hi = vals[i]; pk = i; }
  }
  const span = hi - lo || 1;
  const yv = vals.map((v) => (hi === lo ? (PLOT_TOP + PLOT_BOTTOM) / 2 : PLOT_TOP + (1 - (v - lo) / span) * (PLOT_BOTTOM - PLOT_TOP)));
  const h = (PLOT_X1 - PLOT_X0) / (n - 1);
  const sl = [];
  for (let i = 0; i < n - 1; i++) sl.push((yv[i + 1] - yv[i]) / h);
  const m = [sl[0]];
  for (let i = 1; i < n - 1; i++) {
    const a = sl[i - 1], b = sl[i];
    m.push((Math.sign(a) + Math.sign(b)) * Math.min(Math.abs(a), Math.abs(b), 0.25 * Math.abs(a + b)));
  }
  m.push(sl[n - 2]);
  const ys = new Float32Array(CW + 1);
  for (let x = 0; x <= CW; x++) {
    let y;
    if (x <= PLOT_X0) y = yv[0] + (x - PLOT_X0) * m[0];
    else if (x >= PLOT_X1) y = yv[n - 1] + (x - PLOT_X1) * m[n - 1];
    else {
      const t = (x - PLOT_X0) / h;
      const i = Math.min(n - 2, Math.floor(t));
      const f = t - i;
      const f2 = f * f, f3 = f2 * f;
      y = (2 * f3 - 3 * f2 + 1) * yv[i] + (f3 - 2 * f2 + f) * h * m[i] + (-2 * f3 + 3 * f2) * yv[i + 1] + (f3 - f2) * h * m[i + 1];
    }
    ys[x] = y;
  }
  return { ys, peakX: PLOT_X0 + pk * h, lo, hi, n };
}
function curveY(ys, x) {
  const xc = Math.max(0, Math.min(CW, x));
  const i = Math.min(CW - 1, Math.floor(xc));
  const f = xc - i;
  return ys[i] * (1 - f) + ys[i + 1] * f;
}
const lineAlpha = (d) => Math.exp(-Math.pow(Math.abs(d) / LINE_FALLOFF, LINE_POWER));

/* ---------- tijdlijn ---------- */

function inverseEase(target) {
  let lo = 0, hi = 1;
  for (let i = 0; i < 24; i++) {
    const m = (lo + hi) / 2;
    if (easeInOut(m) < target) lo = m; else hi = m;
  }
  return (lo + hi) / 2;
}

function frameAt(t, loop) {
  const f = {
    grid: smooth(t / T_GRID),
    draw: easeInOut((t - T_DRAW0) / T_DRAW),
    erase: 0,
    dotS: backOut((t - T_DRAW0) / 0.4),
    dotA: smooth((t - T_DRAW0) / 0.2),
    num: easeOut((t - T_NUM0) / T_NUM),
    numA: smooth((t - T_NUM0) / 0.45),
    numY: 1 - easeOut((t - T_NUM0) / 0.7),
    arrow: backOut((t - T_ARROW) / 0.45),
    arrowA: smooth((t - T_ARROW) / 0.18),
    breath: 0
  };
  if (loop > 0) {
    const L = loop;
    const out = (a, d) => 1 - smooth((t - (L - a)) / d);
    f.erase = easeInOut((t - (L - 1.4)) / 1.15);
    const dk = out(1.05, 0.45);
    f.dotA *= dk;
    f.dotS *= 0.6 + 0.4 * dk;
    const nk = out(1.3, 0.55);
    f.numA *= nk;
    f.arrowA *= nk;
    f.numY -= (1 - nk) * 0.7;
    f.grid *= out(1.1, 0.85);
    const s = (((t - (L - 2.2)) % L) + L) % L;
    f.breath = s < T_BREATH ? Math.pow(Math.sin((Math.PI * s) / T_BREATH), 2) : 0;
  } else if (t > T_REST) {
    f.breath = 0.6 * Math.pow(Math.sin((Math.PI * (t - T_REST)) / 7), 2);
  }
  return f;
}

/* ---------- component ---------- */

export function createPeakChart(host, userOptions) {
  if (!document.createElement("canvas").getContext) return null;
  const p = Object.assign({}, DEFAULTS, userOptions || {});
  const reduce = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  let destroyed = false;
  let stopLoop = null;
  let outsideCleanup = null;
  let open = false;

  const L = {
    curve: buildCurve(p.data),
    from: null,
    morph: 1,
    value: p.value,
    shownValue: 0,
    valueFrom: 0,
    valueT: 1,
    hover: null,
    hoverX: 0,
    hoverMix: 0,
    kick: function () {}
  };

  let els = null;

  function px(u, n) { return (n * u).toFixed(3) + "px"; }

  function el(tag, css, text) {
    const e = document.createElement(tag);
    if (css) e.style.cssText = css;
    if (text != null) e.textContent = text;
    return e;
  }

  function build() {
    host.textContent = "";
    const width = p.width;
    const u = width / CW;
    const font = p.font;
    const textBase = "position:absolute;white-space:nowrap;font-family:" + font + ";font-stretch:110%;font-weight:300;margin:0;line-height:1;";

    const card = el("div",
      "position:relative;width:" + width + "px;height:" + (width * HN) + "px;border-radius:" + px(u, CR) + ";flex:none;font-family:" + font + ";color:#fff;user-select:none;-webkit-user-select:none;");
    card.setAttribute("data-peak-chart", "");

    const canvas = el("canvas", "position:absolute;left:0;top:0;pointer-events:none;");
    canvas.setAttribute("aria-hidden", "true");
    const tint = tintFor(p.accent);
    if (tint) canvas.style.filter = tint;
    card.appendChild(canvas);

    const surface = el("div", "position:absolute;left:0;top:" + px(u, 96) + ";width:100%;height:" + px(u, 330) + ";touch-action:pan-y;cursor:crosshair;");
    card.appendChild(surface);

    const updated = el("p", textBase + "left:" + px(u, 45.6) + ";top:" + px(u, 43.6) + ";font-size:" + px(u, 18.6) + ";font-stretch:107.7%;font-weight:200;color:#99a3b6;", p.updatedText);
    card.appendChild(updated);

    // periode-dropdown
    let pill = null, menu = null, periodLabel = null;
    if (p.periods && p.periods.length) {
      pill = el("button",
        "position:absolute;right:" + px(u, 46) + ";top:" + px(u, 35) + ";height:" + px(u, 37) + ";border-radius:" + px(u, 18.5) +
        ";border:0;padding:0 " + px(u, 19.8) + " 0 " + px(u, 19.4) + ";display:flex;align-items:flex-start;gap:" + px(u, 6.72) +
        ";background:rgba(255,255,255,0.13);cursor:pointer;color:#b9cdf2;font-family:" + font + ";outline-offset:2px;");
      pill.type = "button";
      pill.setAttribute("aria-haspopup", "listbox");
      pill.setAttribute("aria-expanded", "false");
      periodLabel = el("span", textBase + "position:relative;display:block;margin-top:" + px(u, 10.6) + ";font-size:" + px(u, 17.2) + ";font-stretch:115%;font-weight:200;color:#acc1e7;", p.period);
      pill.appendChild(periodLabel);
      const chev = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      chev.setAttribute("viewBox", "0 0 12 7");
      chev.setAttribute("aria-hidden", "true");
      chev.style.cssText = "flex:none;margin-top:" + px(u, 15.9) + ";width:" + px(u, 12) + ";height:" + px(u, 7) + ";overflow:visible;transition:transform .2s ease;";
      chev.innerHTML = '<path d="M0.8 0.8 L6 6 L11.2 0.8" fill="none" stroke="#9fb7e0" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>';
      pill.appendChild(chev);
      pill._chev = chev;
      card.appendChild(pill);

      menu = el("div",
        "position:absolute;right:" + px(u, 46) + ";top:" + px(u, 80) + ";min-width:" + px(u, 150) + ";padding:" + px(u, 6) + ";border-radius:" + px(u, 16) +
        ";z-index:3;background:rgba(20,34,64,0.55);border:1px solid rgba(255,255,255,0.12);box-shadow:0 18px 40px -12px rgba(0,0,0,0.6), inset 0 1px 0 rgba(255,255,255,0.08);" +
        "backdrop-filter:blur(18px) saturate(150%);-webkit-backdrop-filter:blur(18px) saturate(150%);transform-origin:top right;" +
        "transition:opacity .18s ease, transform .22s cubic-bezier(.2,.9,.3,1.2), visibility .22s;opacity:0;visibility:hidden;transform:translateY(" + px(u, -6) + ") scale(0.96);");
      menu.setAttribute("role", "listbox");
      menu.setAttribute("aria-label", "Period");
      p.periods.forEach(function (name) {
        const b = el("button",
          "display:flex;align-items:center;justify-content:space-between;width:100%;height:" + px(u, 36) + ";padding:0 " + px(u, 12) +
          ";border:0;border-radius:" + px(u, 10) + ";background:transparent;cursor:pointer;color:#aebcd6;font-family:" + font + ";font-stretch:116%;font-size:" + px(u, 15.5) + ";text-align:left;", name);
        b.type = "button";
        b.setAttribute("role", "option");
        b.setAttribute("data-period", name);
        b.addEventListener("click", function () { choose(name); });
        b.addEventListener("pointerenter", function () { if (name !== p.period) b.style.background = "rgba(255,255,255,0.06)"; });
        b.addEventListener("pointerleave", function () { if (name !== p.period) b.style.background = "transparent"; });
        menu.appendChild(b);
      });
      card.appendChild(menu);
      pill.addEventListener("click", function () { setOpen(!open); });
    }

    // hover-uitlezing
    const read = el("div",
      "position:absolute;left:0;top:0;opacity:0;pointer-events:none;z-index:2;display:flex;align-items:baseline;gap:" + px(u, 7) +
      ";padding:" + px(u, 7) + " " + px(u, 11) + ";border-radius:" + px(u, 11) + ";background:rgba(18,36,72,0.55);border:1px solid rgba(160,195,255,0.18);" +
      "backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);white-space:nowrap;font-family:" + font + ";font-stretch:116%;");
    read.setAttribute("aria-hidden", "true");
    const readVal = el("span", "font-size:" + px(u, 16) + ";font-weight:600;color:#fff;");
    const readLab = el("span", "font-size:" + px(u, 12.5) + ";color:#9fb0cc;");
    read.appendChild(readVal);
    read.appendChild(readLab);
    card.appendChild(read);

    const title = el("p", textBase + "left:0;right:0;text-align:center;top:" + px(u, 441.4) + ";font-size:" + px(u, 20.2) + ";font-stretch:115%;font-weight:200;color:#9298a5;", p.title);
    card.appendChild(title);

    const numEl = el("div", "position:absolute;left:0;right:0;top:" + px(u, 469) + ";display:flex;justify-content:center;opacity:0;");
    const value = el("div", "position:relative;font-family:" + font + ";font-weight:500;font-size:" + px(u, 89.2) + ";line-height:1;letter-spacing:" + px(u, -0.5) + ";white-space:nowrap;margin-left:" + px(u, -8.5) + ";");
    const digitsWrap = el("span", "position:relative;display:inline-block;font-variant-numeric:tabular-nums;font-stretch:106%;");
    const sizer = el("span", "visibility:hidden;");
    const digits = el("span", "position:absolute;right:0;top:0;");
    digitsWrap.appendChild(sizer);
    digitsWrap.appendChild(digits);
    const prefix = el("span", "display:inline-block;margin-right:" + px(u, 2) + ";font-stretch:90%;", p.valuePrefix);
    prefix.style.display = p.valuePrefix ? "inline-block" : "none";
    const suffix = el("span", "display:inline-block;font-stretch:76%;margin-left:" + px(u, 1.5) + ";margin-right:" + px(u, -4) + ";transform:scaleX(0.93);transform-origin:0 50%;", p.valueSuffix);
    value.appendChild(prefix);
    value.appendChild(digitsWrap);
    value.appendChild(suffix);
    let arrow = null;
    if (p.trend !== "none") {
      arrow = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      arrow.setAttribute("viewBox", "0 0 8 8");
      arrow.setAttribute("aria-hidden", "true");
      arrow.style.cssText = "position:absolute;left:100%;margin-left:" + px(u, 5.5) + ";top:" + px(u, 16.4) + ";width:" + px(u, 7) + ";height:" + px(u, 7) +
        ";overflow:visible;transform-origin:0% 100%;opacity:0;" + (p.trend === "down" ? "rotate:90deg;" : "");
      arrow.innerHTML = '<path d="M0.6 7.4 L7.2 0.8 M2 0.6 L7.4 0.6 L7.4 6" fill="none" stroke="' + (p.trend === "down" ? "#f08a8a" : "#93cfa2") +
        '" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>';
      value.appendChild(arrow);
    }
    numEl.appendChild(value);
    card.appendChild(numEl);

    const caption = el("p", textBase + "left:0;right:0;text-align:center;top:" + px(u, 560.9) + ";font-size:" + px(u, 11.6) + ";font-stretch:108%;font-weight:250;color:#9299a8;", p.caption);
    card.appendChild(caption);

    host.appendChild(card);

    els = { card, canvas, surface, updated, title, caption, suffix, prefix, digits, sizer, numEl, arrow, read, readVal, readLab, pill, menu, periodLabel, u };

    surface.addEventListener("pointermove", onMove);
    surface.addEventListener("pointerdown", onMove);
    surface.addEventListener("pointerleave", onLeave);
    surface.addEventListener("pointercancel", onLeave);

    refreshMenu();
    setDigitsSizer();
  }

  function digitsText(v) {
    return v.toLocaleString(p.locale, { minimumFractionDigits: p.decimals, maximumFractionDigits: p.decimals });
  }
  function setDigitsSizer() {
    if (!els) return;
    els.sizer.textContent = digitsText(p.value);
    els.digits.textContent = digitsText(p.value);
  }

  function refreshMenu() {
    if (!els || !els.menu) return;
    els.periodLabel.textContent = p.period;
    Array.prototype.forEach.call(els.menu.children, function (b) {
      const sel = b.getAttribute("data-period") === p.period;
      b.setAttribute("aria-selected", String(sel));
      b.style.background = sel ? "rgba(255,255,255,0.09)" : "transparent";
      b.style.color = sel ? "#e6eeff" : "#aebcd6";
      const old = b.querySelector("svg");
      if (old) old.remove();
      if (sel) {
        const ck = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        ck.setAttribute("viewBox", "0 0 12 9");
        ck.setAttribute("aria-hidden", "true");
        ck.style.cssText = "width:" + px(els.u, 12) + ";height:" + px(els.u, 9) + ";";
        ck.innerHTML = '<path d="M1 4.6 L4.4 8 L11 1" fill="none" stroke="#9fc0ff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>';
        b.appendChild(ck);
      }
    });
  }

  function setOpen(next) {
    open = next;
    if (!els || !els.menu) return;
    els.pill.setAttribute("aria-expanded", String(next));
    els.menu.style.opacity = next ? "1" : "0";
    els.menu.style.visibility = next ? "visible" : "hidden";
    els.menu.style.transform = next ? "none" : "translateY(" + px(els.u, -6) + ") scale(0.96)";
    els.pill._chev.style.transform = next ? "rotate(180deg)" : "none";
    if (outsideCleanup) { outsideCleanup(); outsideCleanup = null; }
    if (next) {
      const down = function (e) {
        if (els.menu.contains(e.target) || els.pill.contains(e.target)) return;
        setOpen(false);
      };
      const key = function (e) { if (e.key === "Escape") { setOpen(false); els.pill.focus(); } };
      window.addEventListener("pointerdown", down);
      window.addEventListener("keydown", key);
      outsideCleanup = function () { window.removeEventListener("pointerdown", down); window.removeEventListener("keydown", key); };
    }
  }

  function choose(name) {
    setOpen(false);
    if (name === p.period) return;
    p.period = name;
    refreshMenu();
    if (p.onPeriodChange) p.onPeriodChange(name);
  }

  function onMove(e) {
    const r = els.card.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * CW;
    const nx = Math.max(PLOT_X0, Math.min(PLOT_X1, x));
    if (L.hover === null && L.hoverMix < 0.02) L.hoverX = nx;
    L.hover = nx;
    L.kick();
  }
  function onLeave() { L.hover = null; L.kick(); }

  /* De renderlus: tekent het canvas en beweegt het getal, de pijl en de uitlezing. */
  function startLoop() {
    const { canvas, card, u } = els;
    const ctx = canvas.getContext("2d");
    if (!ctx) return function () {};
    const width = p.width;
    const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    const bxc = Math.ceil(BX * u);
    const byc = Math.ceil(BY * u);
    const bx = bxc * dpr;
    const by = byc * dpr;
    canvas.width = Math.ceil(CW * u * dpr + 2 * bx);
    canvas.height = Math.ceil(CH * u * dpr + 2 * by);
    canvas.style.left = -bxc + "px";
    canvas.style.top = -byc + "px";
    canvas.style.width = canvas.width / dpr + "px";
    canvas.style.height = canvas.height / dpr + "px";
    const fieldPx = Math.min(width * dpr, Math.max(width, 700));
    const fields = buildField(fieldPx, 11);
    const field = fields.rest, bright = fields.lift;
    const grid = buildGrid(width * dpr);
    const halo = buildHalo(width);
    const tLand = (frac) => T_DRAW0 + T_DRAW * inverseEase(frac);

    let clock = reduce ? T_REST + 0.01 : 0;
    let started = reduce;
    let visible = true;
    let raf = 0;
    let last = performance.now();

    function roundRect() {
      ctx.beginPath();
      ctx.moveTo(CR, 0);
      ctx.arcTo(CW, 0, CW, CH, CR);
      ctx.arcTo(CW, CH, 0, CH, CR);
      ctx.arcTo(0, CH, 0, 0, CR);
      ctx.arcTo(0, 0, CW, 0, CR);
      ctx.closePath();
    }

    function draw(dt) {
      const loopS = p.loop > 0 ? Math.max(6, p.loop) : 0;
      const hovering = L.hover !== null;
      if (started && !reduce) {
        const tl = loopS ? clock % loopS : clock;
        const frozen = hovering && tl >= T_REST && (!loopS || tl < loopS - 2.2);
        if (!frozen) clock += dt;
      }
      const t = loopS ? clock % loopS : clock;
      const F = started ? frameAt(t, loopS) : frameAt(0, 0);
      if (reduce) F.breath = 0;

      if (L.morph < 1) L.morph = reduce ? 1 : Math.min(1, L.morph + dt / T_MORPH);
      const mk = easeInOut(L.morph);
      const C = L.curve;
      const morphing = L.from && L.morph < 1;
      const ys = morphing ? new Float32Array(CW + 1) : C.ys;
      if (morphing) for (let x = 0; x <= CW; x++) ys[x] = L.from.ys[x] + (C.ys[x] - L.from.ys[x]) * mk;
      const peakX = morphing ? L.from.peakX + (C.peakX - L.from.peakX) * mk : C.peakX;
      const lo = morphing ? L.from.lo + (C.lo - L.from.lo) * mk : C.lo;
      const hi = morphing ? L.from.hi + (C.hi - L.from.hi) * mk : C.hi;

      const landed = t >= tLand((peakX + DOT_DX) / CW) && F.erase <= 0 && F.dotA > 0.99;
      const wantHover = hovering && (landed || reduce);
      if (L.hover !== null) L.hoverX = reduce ? L.hover : L.hoverX + (L.hover - L.hoverX) * (1 - Math.exp(-dt * 14));
      L.hoverMix = reduce ? (wantHover ? 1 : 0) : L.hoverMix + ((wantHover ? 1 : 0) - L.hoverMix) * (1 - Math.exp(-dt * 10));

      if (L.valueT < 1) L.valueT = reduce ? 1 : Math.min(1, L.valueT + dt / 0.9);
      const target = L.valueFrom + (L.value - L.valueFrom) * easeOut(L.valueT);
      const shown = target * F.num;
      L.shownValue = shown;
      const txt0 = digitsText(shown);
      if (els.digits.textContent !== txt0) els.digits.textContent = txt0;
      els.numEl.style.opacity = String(F.numA);
      els.numEl.style.transform = "translateY(" + (F.numY * 5 * u).toFixed(2) + "px)";
      const blur = Math.abs(F.numY) * 6 * u;
      els.numEl.style.filter = blur > 0.05 ? "blur(" + blur.toFixed(2) + "px)" : "";
      if (els.arrow) {
        els.arrow.style.opacity = String(F.arrowA);
        els.arrow.style.transform = "scale(" + Math.max(0, F.arrow).toFixed(3) + ")";
      }

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const s = dpr * u;
      ctx.setTransform(s, 0, 0, s, bx, by);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(halo, -BX, -BY, CW + 2 * BX, CH + 2 * BY);
      ctx.save();
      roundRect();
      ctx.clip();
      ctx.drawImage(field, 0, 0, CW, CH);
      if (F.breath > 0.001) {
        ctx.globalAlpha = F.breath;
        ctx.drawImage(bright, 0, 0, CW, CH);
      }
      if (F.grid > 0.001) {
        ctx.globalAlpha = F.grid;
        ctx.drawImage(grid, 0, 0, CW, CH);
      }
      ctx.globalAlpha = 1;

      const x0 = F.erase * CW;
      const x1 = F.draw * CW;
      if (x1 - x0 > 0.5) {
        const g = ctx.createLinearGradient(0, 0, CW, 0);
        const head = 0.95 * (1 - smooth((F.draw - 0.8) / 0.2));
        for (let i = 0; i <= 54; i++) {
          const x = (i / 54) * CW;
          let a = lineAlpha(x - peakX - LINE_CENTER);
          if (head > 0.001 && x <= x1 + 10) a = Math.max(a, head * Math.exp(-Math.max(0, x1 - x) / 70));
          if (F.erase > 0) a *= smooth((x - x0) / 60);
          g.addColorStop(i / 54, rgba(LINE_COLOR, a));
        }
        ctx.strokeStyle = g;
        ctx.lineWidth = LINE_W;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        const a0 = Math.floor(x0);
        ctx.moveTo(x0, curveY(ys, x0));
        for (let x = a0 + 1; x < x1; x++) ctx.lineTo(x, ys[x]);
        ctx.lineTo(x1, curveY(ys, x1));
        ctx.stroke();
      }

      if (F.dotA > 0.001) {
        const restX = peakX + DOT_DX;
        const baseX = Math.min(x1, restX);
        const dx = baseX + (L.hoverX - baseX) * L.hoverMix;
        const dy = curveY(ys, dx) + DOT_DY * (1 - L.hoverMix) * clamp01(baseX / restX);
        const sinceLand = t - tLand(restX / CW);
        const pulse = sinceLand > 0 && sinceLand < 1.1 && !reduce ? sinceLand / 1.1 : -1;
        ctx.globalAlpha = F.dotA;
        ctx.translate(dx, dy);
        ctx.scale(F.dotS, F.dotS);
        const boost = pulse >= 0 ? Math.sin(Math.PI * Math.min(1, pulse * 1.6)) : 0;
        const hg = ctx.createRadialGradient(0, 0, 0, 0, 0, 30);
        const ha = (a) => rgba(DOT_GLOW, Math.min(1, a * (1 + 0.9 * boost)));
        hg.addColorStop(0, ha(0.47)); hg.addColorStop(15 / 30, ha(0.47)); hg.addColorStop(17 / 30, ha(0.41));
        hg.addColorStop(19 / 30, ha(0.31)); hg.addColorStop(21 / 30, ha(0.17)); hg.addColorStop(23 / 30, ha(0.1));
        hg.addColorStop(25 / 30, ha(0.06)); hg.addColorStop(27 / 30, ha(0.03)); hg.addColorStop(1, ha(0));
        ctx.fillStyle = hg;
        ctx.beginPath(); ctx.arc(0, 0, 30, 0, Math.PI * 2); ctx.fill();
        if (pulse >= 0) {
          const r = DOT_R + 26 * easeOut(pulse);
          ctx.strokeStyle = rgba(PULSE_COLOR, 0.55 * (1 - pulse) * (1 - pulse));
          ctx.lineWidth = 2.2 * (1 - pulse) + 0.6;
          ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
        }
        const bg = ctx.createLinearGradient(0, -DOT_R, 0, DOT_R);
        bg.addColorStop(0, DOT_TOP);
        bg.addColorStop(0.45, DOT_MID);
        bg.addColorStop(1, DOT_BOTTOM);
        ctx.fillStyle = bg;
        ctx.beginPath(); ctx.arc(0, 0, DOT_R, 0, Math.PI * 2); ctx.fill();
        ctx.setTransform(s, 0, 0, s, bx, by);
        ctx.globalAlpha = 1;

        const rd = els.read;
        rd.style.opacity = L.hoverMix.toFixed(3);
        rd.style.transform = "translate(" + (dx * u).toFixed(1) + "px, " + ((dy - 26) * u).toFixed(1) + "px) translate(-50%, -100%) scale(" + (0.92 + 0.08 * L.hoverMix).toFixed(3) + ")";
        if (L.hoverMix > 0.01) {
          const v = lo + ((PLOT_BOTTOM - curveY(ys, dx)) / (PLOT_BOTTOM - PLOT_TOP)) * (hi - lo);
          const txt = p.formatValue ? p.formatValue(v) : Math.round(v).toLocaleString(p.locale) + p.valueSuffix;
          if (els.readVal.textContent !== txt) els.readVal.textContent = txt;
          const n = C.n;
          const idx = Math.round(((Math.max(PLOT_X0, Math.min(PLOT_X1, dx)) - PLOT_X0) / (PLOT_X1 - PLOT_X0)) * (n - 1));
          const lab = (p.labels && p.labels[idx]) || "";
          if (els.readLab.textContent !== lab) els.readLab.textContent = lab;
          els.readLab.style.display = lab ? "" : "none";
        }
      }
      ctx.restore();
    }

    function busy() {
      if (!started) return false;
      if (reduce) return L.morph < 1 || Math.abs(L.hoverMix - (L.hover !== null ? 1 : 0)) > 0.001;
      return true;
    }
    function tick() {
      raf = 0;
      const now = performance.now();
      const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
      last = now;
      draw(dt);
      if (visible && !document.hidden && busy()) raf = requestAnimationFrame(tick);
    }
    function kick() {
      if (!raf && visible && !document.hidden) {
        last = performance.now();
        raf = requestAnimationFrame(tick);
      }
    }
    L.kick = kick;
    draw(0);
    const io = new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting;
      if (visible) { started = true; kick(); }
      else if (raf) { cancelAnimationFrame(raf); raf = 0; }
    });
    io.observe(card);
    function onVis() { if (!document.hidden) kick(); }
    document.addEventListener("visibilitychange", onVis);
    return function () {
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      if (raf) cancelAnimationFrame(raf);
      L.kick = function () {};
    };
  }

  function mount() {
    if (stopLoop) { stopLoop(); stopLoop = null; }
    if (outsideCleanup) { outsideCleanup(); outsideCleanup = null; }
    open = false;
    build();
    stopLoop = startLoop();
  }
  mount();

  return {
    // Gewijzigde data laat de lijn morphen, een nieuwe waarde laat het getal tweenen;
    // een andere breedte bouwt de kaart opnieuw op (en speelt de intro nogmaals).
    update: function (next) {
      if (destroyed || !next) return;
      const prevWidth = p.width;
      const prevTrend = p.trend;
      const prevPeriods = (p.periods || []).join("|");
      const prevPrefix = p.valuePrefix;
      const dataChanged = next.data && next.data.join(",") !== p.data.join(",");
      Object.assign(p, next);
      if (p.width !== prevWidth || p.trend !== prevTrend || (p.periods || []).join("|") !== prevPeriods || p.valuePrefix !== prevPrefix) {
        L.curve = buildCurve(p.data);
        L.from = null;
        L.morph = 1;
        L.value = p.value;
        L.valueFrom = 0;
        L.valueT = 1;
        mount();
        return;
      }
      if (dataChanged) {
        const nextCurve = buildCurve(p.data);
        const t = easeInOut(L.morph);
        if (L.from && L.morph < 1) {
          const ys = new Float32Array(CW + 1);
          for (let x = 0; x <= CW; x++) ys[x] = L.from.ys[x] + (L.curve.ys[x] - L.from.ys[x]) * t;
          L.from = Object.assign({}, L.curve, { ys: ys, peakX: L.from.peakX + (L.curve.peakX - L.from.peakX) * t });
        } else L.from = L.curve;
        L.curve = nextCurve;
        L.morph = 0;
      }
      if (typeof next.value === "number" && L.value !== p.value) {
        L.valueFrom = L.shownValue;
        L.value = p.value;
        L.valueT = 0;
      }
      if (els) {
        if ("title" in next) els.title.textContent = p.title;
        if ("caption" in next) els.caption.textContent = p.caption;
        if ("updatedText" in next) els.updated.textContent = p.updatedText;
        if ("valueSuffix" in next) els.suffix.textContent = p.valueSuffix;
        if ("accent" in next) els.canvas.style.filter = tintFor(p.accent);
        if ("period" in next || "periods" in next) refreshMenu();
        setDigitsSizer();
      }
      L.kick();
    },
    destroy: function () {
      destroyed = true;
      if (stopLoop) stopLoop();
      if (outsideCleanup) outsideCleanup();
      host.textContent = "";
    }
  };
}
