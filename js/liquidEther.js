// LiquidEther — WebGL2-vloeistofsimulatie als achtergrond (vanilla-JS-port van
// de React-component). Eén fullscreen canvas; luistert op window, dus de
// muis "roert" erin terwijl alle content er gewoon bovenop blijft klikbaar.
// Zonder WebGL2 of float-render-targets doet de module niets (de CSS-
// achtergrond blijft dan staan). Speelt de intro en auto-demo niet bij
// prefers-reduced-motion.
var PIXEL_BUDGET = 2.4e6;
var MAX_CELLS = 140000;
var PRESSURE_STEPS = 32;
var PALETTE_SIZE = 256;

var VERTEX = "#version 300 es\n" +
  "const vec2 corners[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));\n" +
  "out vec2 vUv;\n" +
  "void main() {\n" +
  "  vUv = corners[gl_VertexID] * 0.5 + 0.5;\n" +
  "  gl_Position = vec4(corners[gl_VertexID], 0.0, 1.0);\n" +
  "}";

var HEADER = "#version 300 es\n" +
  "precision highp float;\n" +
  "precision highp sampler2D;\n" +
  "in vec2 vUv;\n" +
  "out vec4 fragColor;\n" +
  "uniform vec2 uTexel;\n";

var SPLAT = HEADER + "\n" +
  "uniform sampler2D uVelocity;\n" +
  "uniform vec2 uSize;\n" +
  "uniform vec4 uSegment;\n" +
  "uniform vec2 uForce;\n" +
  "uniform float uRadius;\n\n" +
  "float segment(vec2 p, vec2 a, vec2 b) {\n" +
  "  vec2 ab = b - a;\n" +
  "  float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-4), 0.0, 1.0);\n" +
  "  return length(p - a - ab * t);\n" +
  "}\n\n" +
  "void main() {\n" +
  "  float d = segment(vUv * uSize, uSegment.xy, uSegment.zw) / uRadius;\n" +
  "  vec2 velocity = texture(uVelocity, vUv).xy + uForce * exp(-d * d * 6.0);\n" +
  "  fragColor = vec4(velocity, 0.0, 1.0);\n" +
  "}";

var SMOOTH = HEADER + "\n" +
  "uniform sampler2D uVelocity;\n" +
  "uniform float uAmount;\n\n" +
  "void main() {\n" +
  "  vec2 center = texture(uVelocity, vUv).xy;\n" +
  "  vec2 around =\n" +
  "    texture(uVelocity, vUv - vec2(uTexel.x, 0.0)).xy +\n" +
  "    texture(uVelocity, vUv + vec2(uTexel.x, 0.0)).xy +\n" +
  "    texture(uVelocity, vUv - vec2(0.0, uTexel.y)).xy +\n" +
  "    texture(uVelocity, vUv + vec2(0.0, uTexel.y)).xy;\n" +
  "  fragColor = vec4(mix(center, around * 0.25, uAmount), 0.0, 1.0);\n" +
  "}";

var DIVERGENCE = HEADER + "\n" +
  "uniform sampler2D uVelocity;\n" +
  "uniform float uWalls;\n\n" +
  "void main() {\n" +
  "  vec2 center = texture(uVelocity, vUv).xy;\n" +
  "  float left = texture(uVelocity, vUv - vec2(uTexel.x, 0.0)).x;\n" +
  "  float right = texture(uVelocity, vUv + vec2(uTexel.x, 0.0)).x;\n" +
  "  float down = texture(uVelocity, vUv - vec2(0.0, uTexel.y)).y;\n" +
  "  float up = texture(uVelocity, vUv + vec2(0.0, uTexel.y)).y;\n" +
  "  float edge = uWalls > 0.5 ? -1.0 : 0.0;\n" +
  "  if (vUv.x - uTexel.x < 0.0) left = edge * center.x;\n" +
  "  if (vUv.x + uTexel.x > 1.0) right = edge * center.x;\n" +
  "  if (vUv.y - uTexel.y < 0.0) down = edge * center.y;\n" +
  "  if (vUv.y + uTexel.y > 1.0) up = edge * center.y;\n" +
  "  fragColor = vec4(0.5 * (right - left + up - down), 0.0, 0.0, 1.0);\n" +
  "}";

var EDGE = "\n" +
  "uniform float uWalls;\n\n" +
  "float pressureAt(sampler2D field, vec2 uv) {\n" +
  "  vec2 inside = step(vec2(0.0), uv) * step(uv, vec2(1.0));\n" +
  "  return texture(field, uv).x * mix(inside.x * inside.y, 1.0, uWalls);\n" +
  "}\n";

var PRESSURE = HEADER + "\n" +
  "uniform sampler2D uPressure;\n" +
  "uniform sampler2D uDivergence;\n" +
  EDGE + "\n" +
  "void main() {\n" +
  "  vec2 reach = uTexel * 2.0;\n" +
  "  float sum =\n" +
  "    pressureAt(uPressure, vUv - vec2(reach.x, 0.0)) +\n" +
  "    pressureAt(uPressure, vUv + vec2(reach.x, 0.0)) +\n" +
  "    pressureAt(uPressure, vUv - vec2(0.0, reach.y)) +\n" +
  "    pressureAt(uPressure, vUv + vec2(0.0, reach.y));\n" +
  "  fragColor = vec4(sum * 0.25 - texture(uDivergence, vUv).x, 0.0, 0.0, 1.0);\n" +
  "}";

var PROJECT = HEADER + "\n" +
  "uniform sampler2D uPressure;\n" +
  "uniform sampler2D uVelocity;\n" +
  EDGE + "\n" +
  "void main() {\n" +
  "  float left = pressureAt(uPressure, vUv - vec2(uTexel.x, 0.0));\n" +
  "  float right = pressureAt(uPressure, vUv + vec2(uTexel.x, 0.0));\n" +
  "  float down = pressureAt(uPressure, vUv - vec2(0.0, uTexel.y));\n" +
  "  float up = pressureAt(uPressure, vUv + vec2(0.0, uTexel.y));\n" +
  "  vec2 velocity = texture(uVelocity, vUv).xy - 0.5 * vec2(right - left, up - down);\n" +
  "  fragColor = vec4(velocity, 0.0, 1.0);\n" +
  "}";

var ADVECT = HEADER + "\n" +
  "uniform sampler2D uVelocity;\n" +
  "uniform vec2 uStep;\n" +
  "uniform float uKeep;\n" +
  "uniform float uWalls;\n\n" +
  "vec2 at(vec2 uv) {\n" +
  "  vec2 outside = max(-uv, uv - 1.0) / uTexel;\n" +
  "  float open = clamp(1.0 - max(outside.x, outside.y) / 1.5, 0.0, 1.0);\n" +
  "  return texture(uVelocity, uv).xy * mix(open, 1.0, uWalls);\n" +
  "}\n\n" +
  "void main() {\n" +
  "  vec2 start = vUv - at(vUv) * uStep;\n" +
  "  vec2 back = start + at(start) * uStep;\n" +
  "  vec2 corrected = vUv - (back - vUv) * 0.5;\n" +
  "  vec2 origin = corrected - at(corrected) * uStep;\n" +
  "  vec2 a = at(origin + vec2(-0.5, -0.5) * uTexel);\n" +
  "  vec2 b = at(origin + vec2(0.5, -0.5) * uTexel);\n" +
  "  vec2 c = at(origin + vec2(-0.5, 0.5) * uTexel);\n" +
  "  vec2 d = at(origin + vec2(0.5, 0.5) * uTexel);\n" +
  "  vec2 velocity = clamp(at(origin), min(min(a, b), min(c, d)), max(max(a, b), max(c, d)));\n" +
  "  fragColor = vec4(velocity * uKeep, 0.0, 1.0);\n" +
  "}";

var DISPLAY = HEADER + "\n" +
  "uniform sampler2D uVelocity;\n" +
  "uniform sampler2D uPalette;\n" +
  "uniform vec2 uSimSize;\n" +
  "uniform float uSpeedScale;\n" +
  "uniform float uLight;\n" +
  "uniform vec4 uBackground;\n\n" +
  "vec2 velocityAt(vec2 uv) {\n" +
  "  vec2 st = uv * uSimSize - 0.5;\n" +
  "  vec2 i = floor(st);\n" +
  "  vec2 f = st - i;\n" +
  "  vec2 f2 = f * f;\n" +
  "  vec2 f3 = f2 * f;\n" +
  "  vec2 w0 = (-f3 + 3.0 * f2 - 3.0 * f + 1.0) / 6.0;\n" +
  "  vec2 w1 = (3.0 * f3 - 6.0 * f2 + 4.0) / 6.0;\n" +
  "  vec2 w2 = (-3.0 * f3 + 3.0 * f2 + 3.0 * f + 1.0) / 6.0;\n" +
  "  vec2 w3 = f3 / 6.0;\n" +
  "  vec2 g0 = w0 + w1;\n" +
  "  vec2 g1 = w2 + w3;\n" +
  "  vec2 h0 = (i - 0.5 + w1 / g0) / uSimSize;\n" +
  "  vec2 h1 = (i + 1.5 + w3 / g1) / uSimSize;\n" +
  "  vec2 a = texture(uVelocity, vec2(h0.x, h0.y)).xy;\n" +
  "  vec2 b = texture(uVelocity, vec2(h1.x, h0.y)).xy;\n" +
  "  vec2 c = texture(uVelocity, vec2(h0.x, h1.y)).xy;\n" +
  "  vec2 d = texture(uVelocity, vec2(h1.x, h1.y)).xy;\n" +
  "  return g0.y * (g0.x * a + g1.x * b) + g1.y * (g0.x * c + g1.x * d);\n" +
  "}\n\n" +
  "void main() {\n" +
  "  float speed = length(velocityAt(vUv)) * uSpeedScale;\n" +
  "  float level = speed < 0.75 ? speed : 0.75 + 0.25 * tanh((speed - 0.75) * 4.0);\n" +
  "  vec3 ink = texture(uPalette, vec2(level, 0.5)).rgb;\n" +
  "  float alpha = level;\n" +
  "  if (uLight > 0.5) {\n" +
  "    float hollow = smoothstep(0.7, 1.6, speed);\n" +
  "    alpha = smoothstep(0.08, 0.5, level) * mix(0.85, 0.1, hollow);\n" +
  "  } else {\n" +
  "    float hot = 1.0 - exp(-max(speed - 0.75, 0.0) * 1.2);\n" +
  "    ink = mix(ink, min(ink * 1.8 + 0.06, vec3(1.0)), hot);\n" +
  "  }\n" +
  "  vec3 color = ink * alpha + uBackground.rgb * uBackground.a * (1.0 - alpha);\n" +
  "  float coverage = alpha + uBackground.a * (1.0 - alpha);\n" +
  "  float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));\n" +
  "  color += (grain - 0.5) / 255.0 * step(0.002, coverage);\n" +
  "  fragColor = vec4(clamp(color, vec3(0.0), vec3(coverage)), coverage);\n" +
  "}";

function clamp(value, min, max) { return Math.min(max, Math.max(min, value)); }

function keepFor(persistence, dt) { return Math.pow(0.5, dt / (0.35 + persistence * persistence * 12)); }

function parseColor(value) {
  var text = String(value || "").trim();
  var hex = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(text);
  if (hex) {
    var full = hex[1].length === 3 ? hex[1].replace(/./g, function (d) { return d + d; }) : hex[1];
    return [0, 2, 4].map(function (i) { return parseInt(full.slice(i, i + 2), 16) / 255; });
  }
  var rgb = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(text);
  if (rgb) return [rgb[1], rgb[2], rgb[3]].map(function (c) { return clamp(parseFloat(c) / 255, 0, 1); });
  return null;
}

function toLinear(c) { return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }

function buildPalette(colors) {
  var stops = [];
  colors.forEach(function (color) { var p = parseColor(color); if (p) stops.push(p); });
  if (!stops.length) stops.push([1, 1, 1]);
  var values = stops.map(function (c) { return c.map(toLinear); });
  var data = new Uint8Array(PALETTE_SIZE * 4);
  for (var index = 0; index < PALETTE_SIZE; index++) {
    var t = clamp((index / (PALETTE_SIZE - 1)) * values.length - 0.5, 0, values.length - 1);
    var from = Math.min(Math.floor(t), Math.max(values.length - 2, 0));
    var to = Math.min(from + 1, values.length - 1);
    var k = t - from;
    var eased = k * k * (3 - 2 * k);
    for (var ch = 0; ch < 3; ch++) {
      var v = values[from][ch] + (values[to][ch] - values[from][ch]) * eased;
      data[index * 4 + ch] = Math.round(clamp(v, 0, 1) * 255);
    }
    data[index * 4 + 3] = 255;
  }
  return data;
}

function compile(gl, type, source) {
  var shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.error(gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function link(gl, fragmentSource) {
  var vertex = compile(gl, gl.VERTEX_SHADER, VERTEX);
  var fragment = compile(gl, gl.FRAGMENT_SHADER, fragmentSource);
  var program = vertex && fragment ? gl.createProgram() : null;
  if (!vertex || !fragment || !program) {
    if (vertex) gl.deleteShader(vertex);
    if (fragment) gl.deleteShader(fragment);
    return null;
  }
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error(gl.getProgramInfoLog(program));
    gl.deleteProgram(program);
    return null;
  }
  var uniforms = {};
  var count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
  for (var i = 0; i < count; i++) {
    var info = gl.getActiveUniform(program, i);
    if (info) uniforms[info.name] = gl.getUniformLocation(program, info.name);
  }
  return { program: program, uniforms: uniforms };
}

var DEFAULTS = {
  colors: ["#5227FF", "#FF9FFC", "#B497CF"],
  intensity: 1,
  mouseForce: 20,
  cursorSize: 100,
  persistence: 0.75,
  viscosity: 0,
  resolution: 0.5,
  bounceEdges: false,
  clickBurst: true,
  autoDemo: true,
  autoSpeed: 0.5,
  autoIntensity: 2.2,
  autoResumeDelay: 1000,
  intro: true,
  lightMode: false,
  backgroundColor: "transparent",
  maxDevicePixelRatio: 2
};

function normalize(opts) {
  var o = Object.assign({}, DEFAULTS, opts || {});
  var palette = Array.isArray(o.colors) ? o.colors : [o.colors];
  var background = o.backgroundColor === "transparent" ? null : parseColor(o.backgroundColor);
  return {
    colors: palette,
    paletteKey: palette.join(","),
    intensity: Math.max(0, o.intensity),
    force: Math.max(0, o.mouseForce),
    radius: clamp(o.cursorSize, 4, 600),
    persistence: clamp(o.persistence, 0, 1),
    viscosity: clamp(o.viscosity, 0, 1),
    resolution: clamp(o.resolution, 0.05, 1),
    walls: o.bounceEdges,
    clickBurst: o.clickBurst,
    autoDemo: o.autoDemo,
    autoSpeed: Math.max(0, o.autoSpeed),
    autoIntensity: Math.max(0, o.autoIntensity),
    autoResumeDelay: Math.max(0, o.autoResumeDelay),
    intro: o.intro,
    light: o.lightMode,
    background: background ? background.concat([1]) : [0, 0, 0, 0],
    maxRatio: clamp(o.maxDevicePixelRatio, 0.5, 3)
  };
}

// Plaatst een canvas in `container` en start de simulatie. Geeft
// { update(opts), destroy() } terug, of null als WebGL2 ontbreekt.
export function mountLiquidEther(container, opts) {
  var canvas = document.createElement("canvas");
  canvas.className = "liquid-ether__canvas";
  canvas.setAttribute("aria-hidden", "true");
  container.appendChild(canvas);

  var settings = normalize(opts);
  var wake = null;
  var stop = null;
  var destroyed = false;

  function start(generation) {
    var gl = canvas.getContext("webgl2", {
      alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false,
      powerPreference: "high-performance"
    });
    if (!gl) return null;
    if (!gl.getExtension("EXT_color_buffer_float") && !gl.getExtension("EXT_color_buffer_half_float")) return null;

    var programs = {
      splat: link(gl, SPLAT), smooth: link(gl, SMOOTH), divergence: link(gl, DIVERGENCE),
      pressure: link(gl, PRESSURE), project: link(gl, PROJECT), advect: link(gl, ADVECT), display: link(gl, DISPLAY)
    };
    if (Object.keys(programs).some(function (k) { return !programs[k]; })) return null;

    var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var vao = gl.createVertexArray();
    var size = { width: 1, height: 1 };
    var grid = { width: 0, height: 0 };
    var targets = {};
    var pointer = { x: 0, y: 0, fromX: 0, fromY: 0, dx: 0, dy: 0, inside: false, ready: false, moved: false, last: 0 };
    var auto = { phase: Math.random() * 100, x: 0, y: 0, ready: false, ramp: 0 };
    var opening = { active: settings.intro && !reduced && generation === 0, time: 0 };
    var splats = [];
    var puffs = [];
    var energy = 1;
    var lastInput = -Infinity;
    var raf = 0;
    var last = 0;
    var visible = true;
    var pageVisible = document.visibilityState !== "hidden";
    var lost = false;
    var paletteKey = "";

    var paletteTexture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, paletteTexture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    function updatePalette(s) {
      if (s.paletteKey === paletteKey) return;
      paletteKey = s.paletteKey;
      gl.bindTexture(gl.TEXTURE_2D, paletteTexture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, PALETTE_SIZE, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, buildPalette(s.colors));
    }

    function makeTarget(width, height, channels) {
      var texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, channels === 2 ? gl.RG16F : gl.R16F, width, height, 0,
        channels === 2 ? gl.RG : gl.RED, gl.HALF_FLOAT, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      var framebuffer = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      return { texture: texture, framebuffer: framebuffer };
    }

    function dropTargets() {
      Object.keys(targets).forEach(function (key) {
        gl.deleteTexture(targets[key].texture);
        gl.deleteFramebuffer(targets[key].framebuffer);
        delete targets[key];
      });
    }

    function resize() {
      var s = settings;
      var rect = container.getBoundingClientRect();
      var cssWidth = Math.max(1, rect.width);
      var cssHeight = Math.max(1, rect.height);
      var ratio = Math.min(window.devicePixelRatio || 1, s.maxRatio, Math.sqrt(PIXEL_BUDGET / (cssWidth * cssHeight)));
      var width = Math.max(1, Math.round(cssWidth * ratio));
      var height = Math.max(1, Math.round(cssHeight * ratio));
      if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
      size.width = cssWidth;
      size.height = cssHeight;
      var base = s.resolution * 0.5;
      var scale = base * Math.min(1, Math.sqrt(MAX_CELLS / (cssWidth * cssHeight * base * base)));
      var gridWidth = clamp(Math.round(cssWidth * scale), 16, 1024);
      var gridHeight = clamp(Math.round(cssHeight * scale), 16, 1024);
      if (gridWidth === grid.width && gridHeight === grid.height) return;
      dropTargets();
      grid.width = gridWidth;
      grid.height = gridHeight;
      targets.velocity = makeTarget(gridWidth, gridHeight, 2);
      targets.velocityNext = makeTarget(gridWidth, gridHeight, 2);
      targets.divergence = makeTarget(gridWidth, gridHeight, 1);
      targets.pressure = makeTarget(gridWidth, gridHeight, 1);
      targets.pressureNext = makeTarget(gridWidth, gridHeight, 1);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    function swap(a, b) { var held = targets[a]; targets[a] = targets[b]; targets[b] = held; }

    function bindTexture(unit, texture, location) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.uniform1i(location, unit);
    }

    function run(entry, output, bind) {
      gl.useProgram(entry.program);
      gl.uniform2f(entry.uniforms.uTexel, 1 / grid.width, 1 / grid.height);
      bind(entry.uniforms);
      gl.bindFramebuffer(gl.FRAMEBUFFER, output ? output.framebuffer : null);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    function simulate(s, dt) {
      gl.viewport(0, 0, grid.width, grid.height);
      var walls = s.walls ? 1 : 0;
      splats.forEach(function (splat) {
        run(programs.splat, targets.velocityNext, function (u) {
          bindTexture(0, targets.velocity.texture, u.uVelocity);
          gl.uniform2f(u.uSize, size.width, size.height);
          gl.uniform4f(u.uSegment, splat.ax, splat.ay, splat.bx, splat.by);
          gl.uniform2f(u.uForce, splat.vx, splat.vy);
          gl.uniform1f(u.uRadius, splat.radius);
        });
        swap("velocity", "velocityNext");
      });
      splats.length = 0;
      var passes = Math.ceil(s.viscosity * 4);
      for (var pass = 0; pass < passes; pass++) {
        (function (p) {
          run(programs.smooth, targets.velocityNext, function (u) {
            bindTexture(0, targets.velocity.texture, u.uVelocity);
            gl.uniform1f(u.uAmount, Math.min(1, s.viscosity * 4 - p) * 0.9);
          });
        })(pass);
        swap("velocity", "velocityNext");
      }
      run(programs.divergence, targets.divergence, function (u) {
        bindTexture(0, targets.velocity.texture, u.uVelocity);
        gl.uniform1f(u.uWalls, walls);
      });
      for (var iteration = 0; iteration < PRESSURE_STEPS; iteration++) {
        run(programs.pressure, targets.pressureNext, function (u) {
          bindTexture(0, targets.pressure.texture, u.uPressure);
          bindTexture(1, targets.divergence.texture, u.uDivergence);
          gl.uniform1f(u.uWalls, walls);
        });
        swap("pressure", "pressureNext");
      }
      run(programs.project, targets.velocityNext, function (u) {
        bindTexture(0, targets.pressure.texture, u.uPressure);
        bindTexture(1, targets.velocity.texture, u.uVelocity);
        gl.uniform1f(u.uWalls, walls);
      });
      swap("velocity", "velocityNext");
      run(programs.advect, targets.velocityNext, function (u) {
        bindTexture(0, targets.velocity.texture, u.uVelocity);
        gl.uniform2f(u.uStep, dt / size.width, dt / size.height);
        gl.uniform1f(u.uKeep, keepFor(s.persistence, dt));
        gl.uniform1f(u.uWalls, walls);
      });
      swap("velocity", "velocityNext");
    }

    function render(s) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      run(programs.display, null, function (u) {
        bindTexture(0, targets.velocity.texture, u.uVelocity);
        bindTexture(1, paletteTexture, u.uPalette);
        gl.uniform2f(u.uSimSize, grid.width, grid.height);
        gl.uniform1f(u.uSpeedScale, (1.25 * s.intensity) / (0.84 * Math.max(size.width, size.height)));
        gl.uniform1f(u.uLight, s.light ? 1 : 0);
        gl.uniform4f(u.uBackground, s.background[0], s.background[1], s.background[2], s.background[3]);
      });
    }

    function wander(t) {
      var x = 0.62 * Math.sin(t * 0.83 + 1.3) + 0.38 * Math.sin(t * 1.71 + 0.4);
      var y = 0.6 * Math.sin(t * 1.07 + 2.1) + 0.4 * Math.cos(t * 0.61 + 0.7);
      return [(0.5 + 0.41 * x) * size.width, (0.5 + 0.41 * y) * size.height];
    }

    function sweep(t) {
      var k = clamp(t / 1.4, 0, 1);
      var eased = 1 - Math.pow(1 - k, 3);
      var angle = -0.6 + eased * 3.6;
      var reach = 0.08 + 0.3 * eased;
      return [
        (0.5 + Math.cos(angle) * reach * 1.1) * size.width,
        (0.5 + Math.sin(angle) * reach * (size.width / size.height) * 0.75) * size.height
      ];
    }

    function addStroke(from, to, dt, scale, radius) {
      splats.push({
        ax: from[0], ay: from[1], bx: to[0], by: to[1],
        vx: clamp(((to[0] - from[0]) / dt) * scale, -6000, 6000),
        vy: clamp(((to[1] - from[1]) / dt) * scale, -6000, 6000),
        radius: radius
      });
    }

    function frame(now) {
      raf = 0;
      if (lost) return;
      var s = settings;
      updatePalette(s);
      var dt = clamp((now - last) / 1000 || 0, 0, 1 / 30);
      last = Math.max(last, now);
      var pace = Math.min(1, dt * 60);
      var idle = now - lastInput > s.autoResumeDelay && !pointer.inside;

      if (opening.active && dt > 0) {
        var from = sweep(opening.time);
        opening.time += dt;
        var fade = Math.sin(Math.min(1, opening.time / 1.4) * Math.PI);
        addStroke(from, sweep(opening.time), dt, 0.2 * fade, s.radius);
        energy = 1;
        if (opening.time > 1.4) opening.active = false;
      } else if (s.autoDemo && !reduced && idle && dt > 0) {
        auto.ramp = Math.min(1, auto.ramp + dt / 0.8);
        auto.phase += dt * s.autoSpeed * 1.6;
        var spot = wander(auto.phase);
        if (auto.ready) {
          var gust = 0.3 + 0.7 * Math.pow(0.5 + 0.5 * Math.sin(auto.phase * 2.6), 2);
          var scale = (s.force / 20) * 0.45 * s.autoIntensity * auto.ramp * auto.ramp * gust * pace;
          addStroke([auto.x, auto.y], spot, dt, scale, s.radius);
        }
        auto.x = spot[0];
        auto.y = spot[1];
        auto.ready = true;
        energy = 1;
      } else {
        auto.ramp = 0;
      }

      if (pointer.moved && dt > 0) {
        pointer.moved = false;
        var span = Math.max(now - pointer.last, 8) / 1000;
        addStroke([pointer.fromX, pointer.fromY], [pointer.x, pointer.y], span, (s.force / 20) * 0.15 * pace, s.radius);
        pointer.fromX = pointer.x;
        pointer.fromY = pointer.y;
        pointer.last = now;
        energy = 1;
      }

      var puff = puffs.shift();
      if (puff) splats.push(puff);

      gl.bindVertexArray(vao);
      gl.disable(gl.BLEND);
      if (dt > 0) simulate(s, dt);
      render(s);

      energy *= keepFor(s.persistence, dt);
      var busy = opening.active || (s.autoDemo && !reduced) || energy > 0.002 || puffs.length > 0 || pointer.moved;
      if (busy && visible && pageVisible) raf = requestAnimationFrame(frame);
    }

    function wakeUp() {
      if (raf || lost || !visible || !pageVisible) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
    wake = function () { resize(); render(settings); wakeUp(); };

    function locate(event) {
      var rect = container.getBoundingClientRect();
      return {
        x: event.clientX - rect.left,
        y: rect.bottom - event.clientY,
        inside: event.clientX >= rect.left && event.clientX <= rect.right && event.clientY >= rect.top && event.clientY <= rect.bottom
      };
    }

    function onPointerMove(event) {
      var spot = locate(event);
      pointer.inside = spot.inside;
      if (!spot.inside) { pointer.ready = false; return; }
      lastInput = performance.now();
      opening.active = false;
      if (!pointer.ready) {
        pointer.fromX = spot.x; pointer.fromY = spot.y; pointer.x = spot.x; pointer.y = spot.y;
        pointer.last = lastInput; pointer.ready = true;
      }
      var travelX = spot.x - pointer.x;
      var travelY = spot.y - pointer.y;
      if (Math.hypot(travelX, travelY) > 0.5) {
        pointer.dx = pointer.dx * 0.7 + travelX * 0.3;
        pointer.dy = pointer.dy * 0.7 + travelY * 0.3;
      }
      pointer.x = spot.x;
      pointer.y = spot.y;
      pointer.moved = true;
      wakeUp();
    }

    function onPointerDown(event) {
      var s = settings;
      var spot = locate(event);
      if (!spot.inside) return;
      lastInput = performance.now();
      if (!s.clickBurst || reduced) return;
      var angle = Math.hypot(pointer.dx, pointer.dy) > 1 ? Math.atan2(pointer.dy, pointer.dx) : Math.random() * Math.PI * 2;
      var dirX = Math.cos(angle);
      var dirY = Math.sin(angle);
      var reach = s.radius * 0.5;
      var push = 1400 * (s.force / 20);
      puffs.push({
        ax: spot.x - dirX * reach, ay: spot.y - dirY * reach,
        bx: spot.x + dirX * reach, by: spot.y + dirY * reach,
        vx: dirX * push, vy: dirY * push, radius: s.radius * 0.9
      });
      if (puffs.length > 4) puffs.shift();
      energy = 1;
      wakeUp();
    }

    function onLeave() { pointer.inside = false; pointer.ready = false; }
    function onPointerUp(event) { if (event.pointerType !== "mouse") onLeave(); }

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    window.addEventListener("pointerup", onPointerUp, { passive: true });
    window.addEventListener("pointercancel", onPointerUp, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);

    function onLost(event) { event.preventDefault(); lost = true; cancelAnimationFrame(raf); raf = 0; }
    function onRestored() {
      if (destroyed) return;
      if (stop) stop();
      stop = start(generation + 1);
    }
    canvas.addEventListener("webglcontextlost", onLost);
    canvas.addEventListener("webglcontextrestored", onRestored);

    var resizeObserver = new ResizeObserver(function () { resize(); render(settings); wakeUp(); });
    resizeObserver.observe(container);

    var intersection = new IntersectionObserver(function (entries) {
      visible = entries.some(function (e) { return e.isIntersecting; });
      wakeUp();
    });
    intersection.observe(container);

    function onVisibility() { pageVisible = document.visibilityState !== "hidden"; wakeUp(); }
    document.addEventListener("visibilitychange", onVisibility);

    resize();
    wakeUp();

    return function cleanup() {
      cancelAnimationFrame(raf);
      wake = null;
      resizeObserver.disconnect();
      intersection.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      document.removeEventListener("visibilitychange", onVisibility);
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      if (!gl.isContextLost()) {
        dropTargets();
        gl.deleteTexture(paletteTexture);
        gl.deleteVertexArray(vao);
        Object.keys(programs).forEach(function (k) { gl.deleteProgram(programs[k].program); });
      }
    };
  }

  stop = start(0);
  if (!stop) { canvas.remove(); return null; }

  return {
    update: function (next) { settings = normalize(Object.assign({}, opts, next)); if (wake) wake(); },
    destroy: function () { destroyed = true; if (stop) stop(); stop = null; canvas.remove(); }
  };
}
