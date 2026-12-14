// Dropdowns: vervangt elke <select> door een glazen keuzelijst met vinkje,
// gekleurde stipjes, groepskoppen, zoekveld bij lange lijsten, toetsenbord-
// bediening (pijlen, Home/End, Enter, Esc, typeahead) en op mobiel een
// bottom-sheet. De originele <select> blijft in de DOM (verborgen) en krijgt
// bij elke keuze gewoon 'input'/'change'-events, dus bestaande code blijft
// werken. Een MutationObserver pakt ook selects die later worden gerenderd.
// Stijl: css/dropdown.css. Structuur naar voorbeeld van 21st.dev's selects.
var DOTS = {
  high: "#fb7185", medium: "#fbbf24", low: "#22d3ee",
  todo: "#94a3b8", in_progress: "#22d3ee", review: "#a78bfa", done: "#34d399",
  top: "#34d399", goed: "#86efac", "oké": "#fbbf24", matig: "#fb923c", slecht: "#fb7185"
};
var SEARCH_FROM = 8;     // zoekveld vanaf zoveel opties
var SVG_CHEV = '<svg class="dd-chev" viewBox="0 0 12 12" width="11" height="11" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
var SVG_CHECK = '<svg class="dd-check" viewBox="0 0 12 12" width="13" height="13" aria-hidden="true"><path d="M2.2 6.4 4.8 9 9.8 3.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
var uid = 0;
var openState = null;   // { close } van de huidige geopende dropdown

function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
function dotFor(opt) { return opt.getAttribute("data-dot") || DOTS[String(opt.value).toLowerCase()] || ""; }
function isSheet() { return window.matchMedia && window.matchMedia("(max-width: 720px)").matches; }

function enhance(select) {
  if (select.dataset.dd || select.multiple || select.size > 1) return;
  select.dataset.dd = "1";
  var id = "dd" + (++uid);
  var compact = select.classList.contains("status-select");

  var trigger = document.createElement("button");
  trigger.type = "button";
  trigger.className = "dd-trigger " + (compact ? "dd-compact" : "dd-field");
  trigger.setAttribute("aria-haspopup", "listbox");
  trigger.setAttribute("aria-expanded", "false");
  trigger.innerHTML = '<i class="dd-dot"></i><span class="dd-label"></span>' + SVG_CHEV;
  select.parentNode.insertBefore(trigger, select);
  select.style.display = "none";
  select.setAttribute("tabindex", "-1");
  select.setAttribute("aria-hidden", "true");

  var labelEl = trigger.querySelector(".dd-label"), dotEl = trigger.querySelector(".dd-dot");

  function sync() {
    var opt = select.options[select.selectedIndex];
    var ph = !opt || opt.value === "";
    labelEl.textContent = opt ? opt.textContent : "";
    labelEl.classList.toggle("ph", ph);
    var c = opt ? dotFor(opt) : "";
    dotEl.style.setProperty("--c", c || "transparent");
    dotEl.style.display = c ? "" : "none";
    trigger.disabled = select.disabled;
  }
  sync();
  select.addEventListener("change", sync);

  trigger.addEventListener("click", function () { if (openState && openState.owner === trigger) openState.close(); else open(); });
  trigger.addEventListener("keydown", function (e) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Enter" || e.key === " ") { e.preventDefault(); if (!openState || openState.owner !== trigger) open(); }
  });

  function open() {
    if (select.disabled) return;
    if (openState) openState.close();
    var sheet = isSheet();
    var pop = document.createElement("div");
    pop.className = "dd-pop" + (sheet ? " sheet" : "");
    pop.setAttribute("role", "listbox");
    pop.id = id + "-pop";

    var items = [];   // { el, opt, text, disabled }
    var body = '';
    var n = select.options.length;
    if (n >= SEARCH_FROM) body += '<div class="dd-search"><input type="text" placeholder="Zoeken…" aria-label="Zoeken" autocomplete="off" spellcheck="false"></div>';
    body += '<div class="dd-list">';
    var index = 0;
    function itemHtml(opt) {
      var c = dotFor(opt);
      var html = '<div class="dd-item" role="option" id="' + id + "-o" + index + '" data-i="' + index + '" aria-selected="' + opt.selected + '"' + (opt.disabled ? ' aria-disabled="true"' : "") + ' style="--i:' + Math.min(index, 8) + '">' +
        (c ? '<i class="dd-dot" style="--c:' + c + '"></i>' : "") + '<span class="dd-text">' + esc(opt.textContent) + '</span>' + SVG_CHECK + '</div>';
      items.push({ opt: opt, text: opt.textContent.toLowerCase(), disabled: opt.disabled });
      index++;
      return html;
    }
    Array.prototype.forEach.call(select.children, function (ch) {
      if (ch.tagName === "OPTGROUP") {
        body += '<div class="dd-group">' + esc(ch.label) + '</div>';
        Array.prototype.forEach.call(ch.children, function (o) { body += itemHtml(o); });
      } else if (ch.tagName === "OPTION") body += itemHtml(ch);
    });
    body += '<div class="dd-empty" hidden>Geen resultaten</div></div>';
    pop.innerHTML = body;

    var backdrop = null;
    if (sheet) { backdrop = document.createElement("div"); backdrop.className = "dd-backdrop"; document.body.appendChild(backdrop); }
    document.body.appendChild(pop);
    var els = pop.querySelectorAll(".dd-item");
    items.forEach(function (it, i) { it.el = els[i]; });
    var search = pop.querySelector(".dd-search input"), list = pop.querySelector(".dd-list"), empty = pop.querySelector(".dd-empty");
    var active = Math.max(0, select.selectedIndex);
    var buffer = "", bufferTimer = 0;

    function visible(i) { return !items[i].el.hidden && !items[i].disabled; }
    function setActive(i, scroll) {
      if (i < 0 || i >= items.length) return;
      active = i;
      items.forEach(function (it, k) { it.el.classList.toggle("active", k === i); });
      trigger.setAttribute("aria-activedescendant", items[i].el.id);
      if (scroll !== false) items[i].el.scrollIntoView({ block: "nearest" });
    }
    function move(dir) {
      var i = active;
      for (var guard = 0; guard < items.length; guard++) {
        i += dir;
        if (i < 0 || i >= items.length) return;
        if (visible(i)) { setActive(i); return; }
      }
    }
    function choose(i) {
      var it = items[i];
      if (!it || it.disabled) return;
      var changed = select.selectedIndex !== i;
      select.selectedIndex = i;
      close();
      sync();
      if (changed) {
        select.dispatchEvent(new Event("input", { bubbles: true }));
        select.dispatchEvent(new Event("change", { bubbles: true }));
      }
      trigger.focus();
    }

    function position() {
      if (sheet) return;
      var r = trigger.getBoundingClientRect();
      var below = window.innerHeight - r.bottom - 12, above = r.top - 12;
      var up = list.scrollHeight + (search ? 52 : 0) + 14 > below && above > below;
      var space = up ? above : below;
      pop.style.maxHeight = Math.max(140, Math.min(340, space)) + "px";
      pop.style.minWidth = Math.max(r.width, compact ? 150 : 0) + "px";
      var w = pop.offsetWidth, h = pop.offsetHeight;
      var left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8));
      pop.style.left = left + "px";
      pop.style.top = (up ? r.top - h - 6 : r.bottom + 6) + "px";
      pop.style.setProperty("--origin", up ? "bottom" : "top");
    }

    function filter(q) {
      q = q.trim().toLowerCase();
      var any = false;
      items.forEach(function (it) { var show = !q || it.text.indexOf(q) !== -1; it.el.hidden = !show; if (show) any = true; });
      pop.querySelectorAll(".dd-group").forEach(function (g) {
        var next = g.nextElementSibling, shown = false;
        while (next && next.classList.contains("dd-item")) { if (!next.hidden) shown = true; next = next.nextElementSibling; }
        g.hidden = !shown;
      });
      empty.hidden = any;
      for (var i = 0; i < items.length; i++) if (visible(i)) { setActive(i, false); break; }
      position();
    }

    function onKey(e) {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); trigger.focus(); return; }
      if (e.key === "Tab") { close(); return; }
      if (e.key === "ArrowDown") { e.preventDefault(); move(1); return; }
      if (e.key === "ArrowUp") { e.preventDefault(); move(-1); return; }
      if (e.key === "Home") { e.preventDefault(); for (var a = 0; a < items.length; a++) if (visible(a)) { setActive(a); break; } return; }
      if (e.key === "End") { e.preventDefault(); for (var b = items.length - 1; b >= 0; b--) if (visible(b)) { setActive(b); break; } return; }
      if (e.key === "Enter" || (e.key === " " && !search)) { e.preventDefault(); choose(active); return; }
      // typeahead (alleen zonder zoekveld)
      if (!search && e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
        buffer += e.key.toLowerCase();
        clearTimeout(bufferTimer);
        bufferTimer = setTimeout(function () { buffer = ""; }, 650);
        for (var k = 0; k < items.length; k++) {
          var j = (active + 1 + k) % items.length;
          if (visible(j) && items[j].text.indexOf(buffer) === 0) { setActive(j); break; }
        }
      }
    }
    function onOutside(e) { if (!pop.contains(e.target) && !trigger.contains(e.target)) close(); }
    function onScroll(e) { if (!pop.contains(e.target)) close(); }
    function onResize() { close(); }

    var closed = false;
    function close() {
      if (closed) return;
      closed = true;
      openState = null;
      clearTimeout(bufferTimer);
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("pointerdown", onOutside, true);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onResize);
      trigger.setAttribute("aria-expanded", "false");
      trigger.removeAttribute("aria-activedescendant");
      trigger.removeAttribute("aria-controls");
      pop.classList.remove("open");
      if (backdrop) backdrop.classList.remove("open");
      setTimeout(function () { pop.remove(); if (backdrop) backdrop.remove(); }, 160);
    }

    list.addEventListener("pointermove", function (e) {
      var el = e.target.closest(".dd-item"); if (!el || el.getAttribute("aria-disabled")) return;
      var i = +el.getAttribute("data-i"); if (i !== active) setActive(i, false);
    });
    list.addEventListener("click", function (e) { var el = e.target.closest(".dd-item"); if (el) choose(+el.getAttribute("data-i")); });
    if (search) search.addEventListener("input", function () { filter(search.value); });
    if (backdrop) backdrop.addEventListener("pointerdown", close);

    trigger.setAttribute("aria-expanded", "true");
    trigger.setAttribute("aria-controls", pop.id);
    openState = { owner: trigger, close: close };
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("pointerdown", onOutside, true);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize);
    position();
    setActive(active);
    requestAnimationFrame(function () { pop.classList.add("open"); if (backdrop) backdrop.classList.add("open"); if (search && !sheet) search.focus({ preventScroll: true }); });
  }
}

function scan(root) {
  if (root.nodeType !== 1 && root.nodeType !== 9) return;
  if (root.tagName === "SELECT") enhance(root);
  if (root.querySelectorAll) root.querySelectorAll("select").forEach(enhance);
}

export function initDropdowns() {
  scan(document);
  new MutationObserver(function (muts) {
    muts.forEach(function (m) { m.addedNodes.forEach(scan); });
  }).observe(document.body, { childList: true, subtree: true });
}
