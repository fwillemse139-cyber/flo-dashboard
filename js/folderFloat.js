// FolderFloat — een map die bij hover/klik openklapt en zijn items als
// zwevende pillen uitwerpt (vanilla-JS-port van de React-component). Met
// physics=true gaan de pillen na het openen leven (Matter.js: botsen, driften,
// sleepbaar); matter.min.js staat lokaal in assets/vendor en wordt pas
// geladen bij de eerste keer openen. Zonder Matter of bij
// prefers-reduced-motion blijft het bij de CSS-animatie.
var PAD = 28;
var CHAR = 6.8;
var GAP = 12;
var ROW = 52;
var DRAG_MIN = 4;
var ZONE_PAD = 8;

var matterPromise = null;
function loadMatter() {
  if (window.Matter) return Promise.resolve(window.Matter);
  if (!matterPromise) {
    matterPromise = new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      s.src = "assets/vendor/matter.min.js";
      s.onload = function () { resolve(window.Matter); };
      s.onerror = function () { matterPromise = null; reject(new Error("matter.js niet geladen")); };
      document.head.appendChild(s);
    });
  }
  return matterPromise;
}

function jitter(i) {
  var x = Math.sin(i * 12.9898 + 4.1414) * 43758.5453;
  return x - Math.floor(x);
}

function layout(list, spread, lift, tilt, sizes) {
  var rows = [];
  var row = [];
  var width = 0;
  list.forEach(function (item, i) {
    var pw = (sizes[i] && sizes[i].w) || PAD + item.label.length * CHAR;
    if (row.length && width + GAP + pw > spread * 2) {
      rows.push({ items: row, width: width });
      row = [];
      width = 0;
    }
    row.push({ i: i, pw: pw });
    width += (row.length > 1 ? GAP : 0) + pw;
  });
  if (row.length) rows.push({ items: row, width: width });
  var pos = [];
  rows.forEach(function (r, ri) {
    var x = -r.width / 2;
    var shift = (ri % 2 ? 1 : -1) * Math.min(16, spread * 0.1);
    r.items.forEach(function (it) {
      var j = jitter(it.i);
      pos[it.i] = { x: x + it.pw / 2 + shift + (j - 0.5) * 6, y: -lift - ri * ROW - j * 6, r: tilt * (j * 2 - 1) };
      x += it.pw + GAP;
    });
  });
  return pos;
}

var DEFAULTS = {
  items: [],
  label: "Folder",
  sublabel: "",
  trigger: "hover",
  defaultOpen: false,
  closeOnSelect: true,
  physics: true,
  drift: 0.5,
  onSelect: null,
  onOpenChange: null,
  folderColor: "#3f3f46",
  frontColor: "#52525b",
  paperColor: "#f5f5f5",
  itemColor: "#f5f5f5",
  itemTextColor: "#18181b",
  labelColor: "#f5f5f5",
  width: 200,
  height: 148,
  radius: 14,
  spread: 180,
  lift: 26,
  tilt: 8,
  flapAngle: 34,
  restAngle: 16,
  openDuration: 520,
  stagger: 45,
  bounce: 0.3
};

export function createFolderFloat(host, userOptions) {
  var o = Object.assign({}, DEFAULTS, userOptions || {});
  var list = o.items.map(function (item) { return typeof item === "string" ? { label: item, value: item } : item; });
  var n = list.length;
  var sub = o.sublabel || (n + " " + (n === 1 ? "item" : "items"));
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  var isOpen = false;
  var sizes = [];
  var pos = [];
  var pills = [];
  var popTimer = null;
  var liveTimer = null;
  var world = { engine: null, bodies: [], sizes: [], raf: 0, last: 0, t0: 0, drag: null, zone: null, live: false, Matter: null };

  var root = document.createElement("div");
  root.className = "folder-float";
  root.setAttribute("data-trigger", o.trigger);
  if (o.physics) root.setAttribute("data-physics", "");
  var st = root.style;
  st.setProperty("--ff-w", o.width + "px");
  st.setProperty("--ff-h", o.height + "px");
  st.setProperty("--ff-r", o.radius + "px");
  st.setProperty("--ff-back", o.folderColor);
  st.setProperty("--ff-front", o.frontColor);
  st.setProperty("--ff-paper", o.paperColor);
  st.setProperty("--ff-item", o.itemColor);
  st.setProperty("--ff-item-ink", o.itemTextColor);
  st.setProperty("--ff-label", o.labelColor);
  st.setProperty("--ff-spread", o.spread + "px");
  st.setProperty("--ff-lift", o.lift + "px");
  st.setProperty("--ff-angle", o.flapAngle + "deg");
  st.setProperty("--ff-rest", o.restAngle + "deg");
  st.setProperty("--ff-open", o.openDuration + "ms");
  st.setProperty("--ff-close", Math.round(o.openDuration * 0.6) + "ms");
  st.setProperty("--ff-stagger", o.stagger + "ms");
  st.setProperty("--ff-n", n);
  st.setProperty("--ff-spring", "cubic-bezier(0.34, " + (1 + o.bounce * 1.9).toFixed(2) + ", 0.64, 1)");

  var anchor = document.createElement("div");
  anchor.className = "folder-float__items";
  root.appendChild(anchor);

  list.forEach(function (item, i) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "folder-float__item";
    b.tabIndex = -1;
    b.setAttribute("aria-hidden", "true");
    b.style.setProperty("--i", i);
    b.style.setProperty("--x", "0px");
    b.style.setProperty("--y", "0px");
    b.style.setProperty("--r", "0deg");
    var span = document.createElement("span");
    span.className = "folder-float__drift";
    span.textContent = item.label;
    b.appendChild(span);
    b.addEventListener("pointerdown", function (e) { down(e, i); });
    b.addEventListener("pointermove", function (e) { move(e, i); });
    b.addEventListener("pointerup", function (e) { up(e, i, item); });
    b.addEventListener("pointercancel", function (e) { up(e, i, item); });
    b.addEventListener("click", function (e) { if (!world.live || e.detail === 0) pick(item, i); });
    anchor.appendChild(b);
    pills.push(b);
  });

  var folder = document.createElement("div");
  folder.className = "folder-float__folder";
  folder.innerHTML =
    '<span class="folder-float__back" aria-hidden="true"></span>' +
    '<span class="folder-float__paper" aria-hidden="true"></span>' +
    '<span class="folder-float__front" aria-hidden="true"><span class="folder-float__label"></span><span class="folder-float__sub"></span></span>';
  folder.querySelector(".folder-float__label").textContent = o.label;
  folder.querySelector(".folder-float__sub").textContent = sub;
  var trigger = document.createElement("button");
  trigger.type = "button";
  trigger.className = "folder-float__trigger";
  trigger.setAttribute("aria-expanded", "false");
  trigger.setAttribute("aria-label", o.label + ", " + sub);
  trigger.addEventListener("click", function () { setOpen(!isOpen); });
  folder.appendChild(trigger);
  root.appendChild(folder);

  if (o.trigger === "hover") {
    root.addEventListener("pointerenter", function () { setOpen(true); });
    root.addEventListener("pointerleave", function () { if (!world.drag) setOpen(false); });
  }
  root.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && isOpen) { e.stopPropagation(); setOpen(false); }
  });

  host.appendChild(root);

  function applyLayout() {
    pos = layout(list, o.spread, o.lift, o.tilt, sizes);
    if (world.live) return;
    pills.forEach(function (el, i) {
      el.style.setProperty("--x", pos[i].x.toFixed(1) + "px");
      el.style.setProperty("--y", pos[i].y.toFixed(1) + "px");
      el.style.setProperty("--r", pos[i].r.toFixed(2) + "deg");
    });
  }

  function measure() {
    var next = pills.map(function (el) { return { w: el.offsetWidth, h: el.offsetHeight }; });
    if (next.some(function (s) { return !s.w; })) return;
    sizes = next;
    applyLayout();
  }
  measure();
  applyLayout();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);

  function setPhysicsLive(v) {
    world.live = v;
    if (v) root.setAttribute("data-live", ""); else root.removeAttribute("data-live");
  }

  function stopPhysics() {
    clearTimeout(liveTimer);
    cancelAnimationFrame(world.raf);
    world.raf = 0;
    if (world.engine) {
      var M = world.Matter;
      world.bodies.forEach(function (b, i) {
        var el = pills[i];
        if (!el) return;
        el.style.setProperty("--x", b.position.x.toFixed(1) + "px");
        el.style.setProperty("--y", (b.position.y - world.sizes[i].h / 2).toFixed(1) + "px");
      });
      M.Composite.clear(world.engine.world, false, true);
      M.Engine.clear(world.engine);
      world.engine = null;
    }
    world.bodies = [];
    world.drag = null;
    setPhysicsLive(false);
  }

  function startPhysics(M) {
    if (world.engine || !isOpen) return;
    world.Matter = M;
    var Bodies = M.Bodies, Body = M.Body, Composite = M.Composite, Engine = M.Engine;
    measure();
    var engine = Engine.create({ gravity: { x: 0, y: 0 } });
    engine.enableSleeping = false;
    world.engine = engine;
    world.sizes = pills.map(function (el) { return { w: el.offsetWidth, h: el.offsetHeight }; });
    var ys = pos.map(function (p) { return p.y; });
    var zone = {
      left: -o.spread - ZONE_PAD,
      right: o.spread + ZONE_PAD,
      top: Math.min.apply(null, ys) - ZONE_PAD,
      bottom: -o.lift + Math.max.apply(null, world.sizes.map(function (s) { return s.h; }))
    };
    world.zone = zone;
    world.bodies = pills.map(function (el, i) {
      var bw = world.sizes[i].w, bh = world.sizes[i].h;
      var b = Bodies.rectangle(pos[i].x, pos[i].y + bh / 2, bw, bh, {
        chamfer: { radius: Math.min(bh / 2 - 1, 16) },
        restitution: 0.55, friction: 0, frictionAir: 0.08, inertia: Infinity
      });
      b.plugin = { phase: jitter(i) * Math.PI * 2 };
      return b;
    });
    var T = 80;
    var cx = (zone.left + zone.right) / 2, cy = (zone.top + zone.bottom) / 2;
    var walls = [
      Bodies.rectangle(cx, zone.top - T / 2, zone.right - zone.left + 2 * T, T, { isStatic: true }),
      Bodies.rectangle(cx, zone.bottom + T / 2, zone.right - zone.left + 2 * T, T, { isStatic: true }),
      Bodies.rectangle(zone.left - T / 2, cy, T, zone.bottom - zone.top + 2 * T, { isStatic: true }),
      Bodies.rectangle(zone.right + T / 2, cy, T, zone.bottom - zone.top + 2 * T, { isStatic: true })
    ];
    Composite.add(engine.world, world.bodies.concat(walls));
    setPhysicsLive(true);
    world.last = 0;
    world.t0 = performance.now();
    function tick(now) {
      if (!world.engine) return;
      var dt = world.last ? Math.min(32, now - world.last) : 16;
      world.last = now;
      var t = (now - world.t0) / 1000;
      var k = o.drift * 0.00005 * Math.min(1, t / 2);
      world.bodies.forEach(function (b, i) {
        if (world.drag && world.drag.i === i) return;
        var ph = b.plugin.phase;
        Body.applyForce(b, b.position, {
          x: Math.sin(t * 0.9 + ph) * k * b.mass,
          y: Math.cos(t * 1.3 + ph * 1.7) * k * b.mass
        });
      });
      Engine.update(world.engine, dt);
      world.bodies.forEach(function (b, i) {
        var el = pills[i];
        el.style.setProperty("--x", b.position.x.toFixed(1) + "px");
        el.style.setProperty("--y", (b.position.y - world.sizes[i].h / 2).toFixed(1) + "px");
      });
      world.raf = requestAnimationFrame(tick);
    }
    world.raf = requestAnimationFrame(tick);
  }

  function setOpen(next) {
    if (next === isOpen) return;
    isOpen = next;
    if (next) root.setAttribute("data-open", ""); else root.removeAttribute("data-open");
    trigger.setAttribute("aria-expanded", String(next));
    pills.forEach(function (el) {
      el.tabIndex = next ? 0 : -1;
      el.setAttribute("aria-hidden", String(!next));
    });
    clearTimeout(liveTimer);
    if (!next) stopPhysics();
    else if (o.physics && !reduce) {
      liveTimer = setTimeout(function () {
        loadMatter().then(function (M) { startPhysics(M); }).catch(function () {});
      }, o.openDuration + (n - 1) * o.stagger + 80);
    }
    if (o.onOpenChange) o.onOpenChange(next);
  }

  function pick(item, i) {
    if (o.onSelect) o.onSelect(item.value, i);
    clearTimeout(popTimer);
    pills[i].setAttribute("data-pop", "");
    popTimer = setTimeout(function () { pills[i].removeAttribute("data-pop"); }, 320);
    if (o.closeOnSelect) setOpen(false);
  }

  function pointerAt(e) {
    var r = anchor.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  function down(e, i) {
    if (!world.live || e.button !== 0) return;
    var b = world.bodies[i];
    if (!b) return;
    var p = pointerAt(e);
    world.drag = { i: i, id: e.pointerId, dx: b.position.x - p.x, dy: b.position.y - p.y, sx: e.clientX, sy: e.clientY, moved: false };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) {}
  }

  function move(e, i) {
    var d = world.drag;
    if (!d || d.i !== i || d.id !== e.pointerId) return;
    if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) >= DRAG_MIN) {
      d.moved = true;
      e.currentTarget.setAttribute("data-drag", "");
    }
    if (!d.moved) return;
    var M = world.Matter;
    var b = world.bodies[i];
    var bw = world.sizes[i].w, bh = world.sizes[i].h;
    var z = world.zone;
    var p = pointerAt(e);
    var x = Math.min(z.right - bw / 2, Math.max(z.left + bw / 2, p.x + d.dx));
    var y = Math.min(z.bottom - bh / 2, Math.max(z.top + bh / 2, p.y + d.dy));
    M.Body.setVelocity(b, { x: (x - b.position.x) * 0.6, y: (y - b.position.y) * 0.6 });
    M.Body.setPosition(b, { x: x, y: y });
  }

  function up(e, i, item) {
    var d = world.drag;
    if (!d || d.i !== i || d.id !== e.pointerId) return;
    world.drag = null;
    e.currentTarget.removeAttribute("data-drag");
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch (err) {}
    if (!d.moved && e.type === "pointerup") pick(item, i);
  }

  if (o.defaultOpen) setOpen(true);

  return {
    el: root,
    open: function () { setOpen(true); },
    close: function () { setOpen(false); },
    toggle: function () { setOpen(!isOpen); },
    destroy: function () {
      clearTimeout(popTimer);
      stopPhysics();
      root.remove();
    }
  };
}
