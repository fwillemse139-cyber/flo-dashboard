// Stepper: vervangt de standaard spin-pijltjes van <input type="number"> door
// twee glazen knoppen (omhoog/omlaag) met inhouden-om-te-herhalen. Respecteert
// min/max/step, stuurt gewone 'input'/'change'-events en laat de bestaande
// pijltjestoetsen van het veld intact. Pakt ook later gerenderde velden
// (MutationObserver), net als js/dropdown.js. Stijl: css/theme.css (.num-*).
var CHEV_UP = '<svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true"><path d="M2.5 7.5 6 4l3.5 3.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
var CHEV_DOWN = '<svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';

function decimals(n) { var s = String(n); var i = s.indexOf("."); return i === -1 ? 0 : s.length - i - 1; }

function enhance(input) {
  if (input.dataset.num) return;
  input.dataset.num = "1";
  var wrap = document.createElement("span");
  wrap.className = "num-wrap";
  input.parentNode.insertBefore(wrap, input);
  wrap.appendChild(input);

  var step = parseFloat(input.step) || 1;
  var prec = Math.max(decimals(step), decimals(input.min || 0));

  function bump(dir) {
    var min = input.min !== "" ? parseFloat(input.min) : -Infinity;
    var max = input.max !== "" ? parseFloat(input.max) : Infinity;
    var cur = parseFloat(input.value);
    var next;
    if (isNaN(cur)) next = dir > 0 ? (isFinite(min) ? min : step) : (isFinite(max) ? max : 0);
    else next = cur + dir * step;
    next = Math.min(max, Math.max(min, next));
    input.value = next.toFixed(prec);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function makeBtn(dir, html, label) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "num-btn " + (dir > 0 ? "up" : "down");
    b.tabIndex = -1;
    b.setAttribute("aria-label", label);
    b.innerHTML = html;
    var timer = 0, repeat = 0;
    function stop() { clearTimeout(timer); clearInterval(repeat); }
    b.addEventListener("pointerdown", function (e) {
      if (input.disabled) return;
      e.preventDefault();               // houd de focus in het veld
      input.focus({ preventScroll: true });
      bump(dir);
      timer = setTimeout(function () { repeat = setInterval(function () { bump(dir); }, 70); }, 380);
    });
    ["pointerup", "pointerleave", "pointercancel"].forEach(function (ev) { b.addEventListener(ev, stop); });
    return b;
  }
  var col = document.createElement("span");
  col.className = "num-col";
  col.appendChild(makeBtn(1, CHEV_UP, "Omhoog"));
  col.appendChild(makeBtn(-1, CHEV_DOWN, "Omlaag"));
  wrap.appendChild(col);
}

function scan(root) {
  if (root.nodeType !== 1 && root.nodeType !== 9) return;
  if (root.tagName === "INPUT" && root.type === "number") enhance(root);
  if (root.querySelectorAll) root.querySelectorAll('input[type="number"]').forEach(enhance);
}

export function initSteppers() {
  scan(document);
  new MutationObserver(function (muts) {
    muts.forEach(function (m) { m.addedNodes.forEach(scan); });
  }).observe(document.body, { childList: true, subtree: true });
}
