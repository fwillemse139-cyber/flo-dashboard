// Openings-intro: het FLO.-woordmerk bouwt zich op, de camera zoomt in op de
// "o" en vliegt er doorheen; de ring opent zich als een gat waardoor het
// dashboard verschijnt. Eén SVG-overlay: een donkere plaat met een masker
// (het gat = de binnenkant van de o), plus het woordmerk erbovenop dat met
// dezelfde transformatie meeschaalt. Speelt één keer per browsersessie, wordt
// overgeslagen bij prefers-reduced-motion en is te skippen met tik/klik/toets.
// De cover (#flo-intro in index.html) voorkomt dat het dashboard even flitst.
var NS = "http://www.w3.org/2000/svg";
var WM_W = 54, WM_H = 16;     // viewBox van het woordmerk
var O_CX = 38, O_CY = 8;      // middelpunt van de "o"
var O_INNER = 3.2;            // binnenstraal van de ring (r 5.1 - halve lijndikte 1.9)
var BUILD = 1250;             // ms: letters bouwen op
var ZOOM = 1700;              // ms: duik door de o
var FADE = 260;               // ms: overlay vervaagt

var WORDMARK =
  '<g class="brand-animate" transform="translate(27 8) skewX(-8) translate(-27 -8)" stroke="#ecfdf5" stroke-width=".7" stroke-linejoin="round" fill="#ecfdf5">' +
  '<g class="wm-l"><polygon points="1,1 4.9,1 4.9,12.8 2.9,15 1,15"/><polygon points="3,1 11.6,1 10.1,4.8 3,4.8"/><polygon points="3,7.4 9.4,7.4 8.1,10.9 3,10.9"/></g>' +
  '<g class="wm-l"><polygon points="16,1 19.9,1 19.9,15 16,15"/><polygon points="18,11.4 27.2,11.4 25.6,15 18,15"/></g>' +
  '<g class="wm-l"><circle cx="38" cy="8" r="5.1" fill="none" stroke-width="3.8"/></g>' +
  '<circle class="wm-dot" cx="50.3" cy="13.3" r="2.2" fill="#34d399" stroke="none"/>' +
  '</g>';

function ease(p) { return p < 0 ? 0 : p > 1 ? 1 : p * p * (3 - 2 * p); }

export function playIntro(appEl) {
  var cover = document.getElementById("flo-intro");
  if (!cover) return;
  var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var seen = false;
  try { seen = !!sessionStorage.getItem("flo.intro"); sessionStorage.setItem("flo.intro", "1"); } catch (e) {}
  if (reduced || seen) { cover.remove(); return; }

  var vw = window.innerWidth, vh = window.innerHeight;
  var cx = vw / 2, cy = vh / 2;
  var k = Math.min(vw * 0.62, 560) / WM_W;                 // px per woordmerk-eenheid
  var hole = Math.hypot(vw, vh) / 2 + 40;                  // zo groot moet het gat worden
  var S = hole / (O_INNER * k) * 1.1;                      // eindschaal
  var lnS = Math.log(S);

  var svg = document.createElementNS(NS, "svg");
  svg.setAttribute("width", vw); svg.setAttribute("height", vh);
  svg.setAttribute("viewBox", "0 0 " + vw + " " + vh);
  svg.style.cssText = "position:absolute;inset:0;display:block;";
  svg.innerHTML =
    '<defs><mask id="flo-intro-mask"><rect width="' + vw + '" height="' + vh + '" fill="#fff"/><circle id="fi-hole" cx="' + cx + '" cy="' + cy + '" r="0" fill="#000"/></mask>' +
    '<radialGradient id="fi-bg" cx="50%" cy="46%" r="75%"><stop offset="0" stop-color="#08201a"/><stop offset="1" stop-color="#04090a"/></radialGradient></defs>' +
    '<rect width="' + vw + '" height="' + vh + '" fill="url(#fi-bg)" mask="url(#flo-intro-mask)"/>' +
    '<g id="fi-word">' + WORDMARK + '</g>';
  cover.style.background = "none";
  var prevOverflow = document.documentElement.style.overflow;
  document.documentElement.style.overflow = "hidden";
  cover.appendChild(svg);
  var word = svg.querySelector("#fi-word"), holeEl = svg.querySelector("#fi-hole");

  var done = false, raf = 0, t0 = performance.now();
  appEl.style.transformOrigin = "50% 50%";

  function layout(s, q) {
    var m = k * s;
    // De o glijdt van zijn plek in het woordmerk naar het midden van het scherm.
    var ox = cx + (O_CX - 27) * k * s * (1 - q);
    var oy = cy + (O_CY - 8) * k * s * (1 - q);
    word.setAttribute("transform", "translate(" + (ox - O_CX * m).toFixed(2) + " " + (oy - O_CY * m).toFixed(2) + ") scale(" + m.toFixed(4) + ")");
    holeEl.setAttribute("cx", ox.toFixed(1)); holeEl.setAttribute("cy", oy.toFixed(1));
    holeEl.setAttribute("r", (O_INNER * m).toFixed(1));
  }

  function finish() {
    if (done) return;
    done = true;
    cancelAnimationFrame(raf);
    document.documentElement.style.overflow = prevOverflow;
    appEl.style.transform = ""; appEl.style.opacity = ""; appEl.style.transformOrigin = "";
    cover.style.transition = "opacity " + FADE + "ms ease";
    cover.style.opacity = "0";
    setTimeout(function () { cover.remove(); }, FADE + 40);
    window.removeEventListener("keydown", finish);
  }
  cover.addEventListener("pointerdown", finish);
  window.addEventListener("keydown", finish);

  function frame(now) {
    if (done) return;
    var t = now - t0;
    if (t < BUILD) {
      layout(1 + 0.05 * (t / BUILD), 0);
      appEl.style.transform = "scale(1.12)";
    } else {
      var p = Math.min((t - BUILD) / ZOOM, 1);
      var s = 1.05 * Math.exp(Math.log(S / 1.05) * Math.pow(p, 1.35));
      var q = ease(p / 0.8);
      layout(s, q);
      // dashboard komt naar je toe terwijl het gat opent
      appEl.style.transform = "scale(" + (1.12 - 0.12 * ease(p)).toFixed(4) + ")";
      word.style.opacity = String(1 - ease((p - 0.82) / 0.18));
      if (p >= 1) { finish(); return; }
    }
    raf = requestAnimationFrame(frame);
  }
  layout(1, 0);
  appEl.style.transform = "scale(1.12)";
  raf = requestAnimationFrame(function (now) { t0 = now; frame(now); });
}
