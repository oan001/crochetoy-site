// Draws a crocheted toy from the app's own stitch list, one stitch at a time.
const VERTEX = `
attribute vec3 p;
attribute vec3 at, ax, ay, az;
attribute vec4 tint;
attribute float order;
uniform vec4 view;          // cos yaw, sin yaw, cos pitch, sin pitch
uniform vec4 fit;           // scale x, scale y, lift, eye distance
uniform float count, fresh, reach, stop;
varying vec3 n, q, base;
varying float kind, glow;
vec3 turn(vec3 v) {
  float z = v.x * view.y + v.z * view.x;
  return vec3(v.x * view.x - v.z * view.y, v.y * view.z - z * view.w, v.y * view.w + z * view.z);
}
void main() {
  float age = count - order;
  float g = clamp(age / 9.0, 0.0, 1.0) * step(order, stop - 0.5);
  g = 1.0 - pow(1.0 - g, 3.0);
  vec3 w = at + (ax * p.x + ay * p.y + az * p.z) * g + normalize(az) * (1.0 - g) * 0.7;
  vec3 v = turn(w);
  n = turn(ax * p.x / dot(ax, ax) + ay * p.y / dot(ay, ay) + az * p.z / dot(az, az));
  q = p;
  base = tint.rgb;
  kind = tint.a;
  glow = fresh * (1.0 - smoothstep(6.0, 26.0, age));
  float depth = 1.0 - v.z / fit.w;
  gl_Position = vec4(v.x * fit.x, (v.y + fit.z) * fit.y, -v.z / reach * 0.5 * depth, depth);
}`;
const FRAGMENT = `
precision mediump float;
varying vec3 n, q, base;
varying float kind, glow;
void main() {
  vec3 m = normalize(n), sun = normalize(vec3(-0.45, 0.75, 0.62));
  float lit = dot(m, sun);
  vec3 c = pow(mix(base, vec3(0.95, 0.71, 0.2), glow), vec3(2.2));
  float light = 0.24 + 0.86 * smoothstep(-0.55, 1.0, lit);
  if (kind > 1.5) {
    light *= 0.24;                                   // the gap behind a stitch
  } else if (kind > 0.5) {
    light = 0.35 + 0.6 * max(lit, 0.0);              // plastic eyes and noses
  } else {
    float strand = sin(atan(q.z, q.x) * 3.0 + q.y * 8.0);
    light *= 0.96 + 0.06 * strand;
    light *= mix(0.5, 1.0, smoothstep(-0.2, 0.75, abs(q.z)));
  }
  c *= mix(vec3(1.0, 0.9, 0.84), vec3(1.05, 1.02, 0.97), clamp(light, 0.0, 1.0)) * light;
  c += pow(1.0 - max(m.z, 0.0), 3.0) * 0.05 * (kind > 1.5 ? 0.0 : 1.0);
  if (kind > 0.9 && kind < 1.5) {
    vec3 h = normalize(sun + vec3(0.0, 0.0, 1.0));
    c += smoothstep(0.955, 0.985, dot(m, h)) * 0.85;
  }
  gl_FragColor = vec4(pow(c, vec3(0.4545)), 1.0);
}`;
const GROUND_VERTEX = `
attribute vec3 p;
uniform vec4 view, fit;
uniform vec2 ground;
varying vec2 q;
void main() {
  q = p.xy;
  vec3 v = vec3(p.x * ground.x, ground.y * view.z - p.y * ground.x * view.w, ground.y * view.w + p.y * ground.x * view.z);
  float depth = 1.0 - v.z / fit.w;
  gl_Position = vec4(v.x * fit.x, (v.y + fit.z) * fit.y, 0.98 * depth, depth);
}`;
const GROUND_FRAGMENT = `
precision mediump float;
varying vec2 q;
uniform float dark;
void main() {
  float d = 1.0 - smoothstep(0.0, 1.0, length(q));
  gl_FragColor = vec4(0.06, 0.09, 0.07, 1.0) * d * d * dark;
}`;

const still = matchMedia('(prefers-reduced-motion: reduce)');
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mix = (a, x, b, y) => [a[0] * x + b[0] * y, a[1] * x + b[1] * y, a[2] * x + b[2] * y];
const rgb = hex => [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
const loaded = {};
export const load = name => loaded[name] ??= fetch(`toys/${name}.json`).then(r => {
  if (!r.ok) throw Error(`${name}: ${r.status}`);
  return r.json();
}).catch(e => { delete loaded[name]; throw e; });

const SIZE = 17; // numbers per drawn shape

/** Turns the stitch list into plump shapes: two halves of a V and the gap behind them. */
function shapes(toy) {
  const raw = Uint8Array.from(atob(toy.stitches), c => c.charCodeAt(0));
  const data = new DataView(raw.buffer);
  const [w, h] = toy.gauge, total = raw.length / 14, out = [], slots = [];
  let wide = 0, top = 0, bottom = 0;
  const add = (at, x, y, z, color, kind, order, slot = -1) => {
    out.push(...at, ...x, ...y, ...z, ...color, kind, order);
    slots.push(slot);
  };
  const colors = toy.palette.map(rgb);
  for (let s = 0; s < total; s++) {
    const o = s * 14;
    const at = [0, 2, 4].map(k => data.getInt16(o + k, true) / 1000);
    const n = [6, 7, 8].map(k => data.getInt8(o + k) / 127), up = [9, 10, 11].map(k => data.getInt8(o + k) / 127);
    const slot = raw[o + 12], side = cross(up, n), tone = 0.95 + 0.1 * (s * 0.618034 % 1);
    const color = colors[slot].map(v => v * tone);
    wide = Math.max(wide, Math.hypot(at[0], at[2]));
    top = Math.max(top, at[1]); bottom = Math.min(bottom, at[1]);
    add(mix(at, 1, n, -w * 0.04), mix(side, w * 0.56, n, 0), mix(up, h * 0.62, n, 0), mix(n, w * 0.05, n, 0), color, 2, s, slot);
    if (raw[o + 13]) {
      add(mix(at, 1, n, w * 0.25), mix(side, w * 0.6, n, 0), mix(up, h * 0.62, n, 0), mix(n, w * 0.5, n, 0), color, 0, s, slot);
      continue;
    }
    for (const lean of [-0.42, 0.42]) {
      const c = Math.cos(lean), i = Math.sin(lean);
      add(mix(at, 1, side, w * 0.23 * Math.sign(lean)), mix(side, w * c * 0.25, up, -h * i * 0.25),
        mix(side, w * i * 0.64, up, h * c * 0.64), mix(n, w * 0.27, n, 0), color, 0, s, slot);
    }
  }
  toy.faces.forEach((f, i) => {
    const n = f.slice(3, 6), up = f.slice(6, 9);
    add(f.slice(0, 3), mix(cross(up, n), f[9], n, 0), mix(up, f[10], n, 0), mix(n, f[11], n, 0),
      rgb(f[12]), f[13], total + 8 + i / toy.faces.length * 60);
  });
  const parts = [];
  let first = 0;
  for (const p of toy.parts) {
    parts.push({ ...p, first });
    first += p.n;
  }
  return { data: new Float32Array(out), slots, many: slots.length, total, end: total + 80, wide: wide + w / 2, top: top + w / 2, bottom: bottom - w * 0.3, parts };
}

function ball() {
  const points = [], faces = [], rings = 6, sides = 9;
  for (let r = 0; r <= rings; r++) for (let s = 0; s <= sides; s++) {
    const a = r / rings * Math.PI, b = s / sides * Math.PI * 2;
    points.push(Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b));
    if (r < rings && s < sides) {
      const i = r * (sides + 1) + s, j = i + sides + 1;
      faces.push(i, i + 1, j, i + 1, j + 1, j);
    }
  }
  return [new Float32Array(points), new Uint16Array(faces)];
}

export class ToyView {
  /** [onStitch] is told which part and round is being worked. */
  constructor(canvas, { onStitch = () => {}, zoom = 1, pitch = 0.16 } = {}) {
    Object.assign(this, { canvas, onStitch, zoom, pitch, rest: pitch, yaw: 0, spin: 0, count: 0, goal: 0, from: 0, seen: false, time: 0 });
    const gl = this.gl = canvas.getContext('webgl', { antialias: true, alpha: true });
    this.many = gl?.getExtension('ANGLE_instanced_arrays');
    if (!this.many) throw Error('no 3D here');
    this.start();
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.start(); this.fill(); this.wake(); });
    new ResizeObserver(() => this.wake()).observe(canvas);
    new IntersectionObserver(([e]) => { this.seen = e.isIntersecting; this.wake(); }, { rootMargin: '80px' }).observe(canvas);
    this.listen();
  }

  start() {
    const gl = this.gl;
    const program = (v, f) => {
      const it = gl.createProgram();
      for (const [type, text] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) {
        const s = gl.createShader(type);
        gl.shaderSource(s, text); gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw Error(gl.getShaderInfoLog(s));
        gl.attachShader(it, s);
      }
      gl.bindAttribLocation(it, 0, 'p');
      gl.linkProgram(it);
      return { it, u: name => gl.getUniformLocation(it, name), a: name => gl.getAttribLocation(it, name) };
    };
    this.yarn = program(VERTEX, FRAGMENT);
    this.ground = program(GROUND_VERTEX, GROUND_FRAGMENT);
    const [points, faces] = ball();
    const buffer = (kind, data) => { const b = gl.createBuffer(); gl.bindBuffer(kind, b); gl.bufferData(kind, data, gl.STATIC_DRAW); return b; };
    this.points = buffer(gl.ARRAY_BUFFER, points);
    this.faces = buffer(gl.ELEMENT_ARRAY_BUFFER, faces);
    this.corners = buffer(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]));
    this.faceCount = faces.length;
    this.stitches = gl.createBuffer();
    gl.enable(gl.DEPTH_TEST);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  /** Puts a toy on the stand with [done] of it already crocheted (0 to 1). */
  show(toy, done = 0) {
    this.toy = shapes(toy);
    this.fill();
    this.count = this.toy.total * done;
    this.turnTo(done < 1 ? -2.4 : 0);
    this.crochetTo(1);
    this.canvas.dataset.ready = '';
  }

  fill() {
    if (!this.toy) return;
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.stitches);
    gl.bufferData(gl.ARRAY_BUFFER, this.toy.data, gl.DYNAMIC_DRAW);
  }

  turnTo(yaw) { this.yaw = yaw; this.spin = 0; this.held = 0; this.pitch = this.rest; }

  /** Works on, or unravels, until [share] of the stitches are done. */
  crochetTo(share, seconds = 7) {
    this.stop = share >= 1 ? Infinity : Math.round(this.toy.total * share);
    this.goal = Math.min(this.toy.end, this.stop + 9); // the last stitch has settled by then
    this.pace = Math.max(this.toy.end * 0.12, Math.abs(this.goal - this.count)) / seconds;
    if (still.matches) this.count = this.goal;
    this.wake();
  }

  /** Works everything of the first yarn in another one. */
  dye(hex) {
    const c = rgb(hex), { data, slots } = this.toy;
    slots.forEach((slot, i) => {
      if (slot !== 0) return;
      const tone = 0.95 + 0.1 * (data[i * SIZE + 16] * 0.618034 % 1);
      for (let k = 0; k < 3; k++) data[i * SIZE + 12 + k] = c[k] * tone;
    });
    this.fill();
    this.wake();
  }

  listen() {
    const c = this.canvas;
    let last = null, speed = 0;
    c.addEventListener('pointerdown', e => { last = [e.clientX, e.clientY, e.timeStamp]; c.setPointerCapture(e.pointerId); this.held = 1; this.spin = 0; });
    c.addEventListener('pointermove', e => {
      if (!last) return;
      const by = (last[0] - e.clientX) * 0.011;
      this.yaw += by; // the side you hold follows the finger
      speed = speed * 0.6 + by / Math.max(0.008, (e.timeStamp - last[2]) / 1000) * 0.4;
      if (e.pointerType === 'mouse') this.pitch = Math.max(-0.35, Math.min(1.1, this.pitch + (e.clientY - last[1]) * 0.007));
      last = [e.clientX, e.clientY, e.timeStamp];
      this.wake();
    });
    for (const end of ['pointerup', 'pointercancel']) c.addEventListener(end, e => {
      // Let go while moving and it glides on a little. Never while it is held.
      if (last && e.timeStamp - last[2] < 60) this.spin = Math.max(-5, Math.min(5, speed));
      last = null; speed = 0; this.wake();
    });
    c.addEventListener('keydown', e => {
      const by = { ArrowLeft: 0.25, ArrowRight: -0.25 }[e.key];
      if (!by) return;
      e.preventDefault();
      this.held = 1; this.yaw += by; this.wake();
    });
  }

  wake() {
    if (this.frame || !this.seen || this.lost || !this.toy) return;
    this.last = performance.now();
    this.frame = requestAnimationFrame(t => this.tick(t));
  }

  tick(now) {
    this.frame = 0;
    if (!this.seen || this.lost) return;
    const dt = Math.min(0.05, Math.max(0, now - this.last) / 1000);
    this.last = now;
    this.time += dt;
    const left = this.goal - this.count;
    if (left) this.count += Math.sign(left) * Math.min(Math.abs(left), this.pace * dt * (left < 0 ? 3 : 1));
    if (!this.held && !still.matches) this.yaw += (Math.sin(this.time * 0.55) * 0.5 - this.yaw) * Math.min(1, dt * 0.9);
    if (still.matches && !this.held) this.yaw = 0;
    if (this.held && this.spin) { this.yaw += this.spin * dt; this.spin *= Math.exp(-dt * 5); if (Math.abs(this.spin) < 0.01) this.spin = 0; }
    this.draw();
    const s = Math.min(this.toy.total - 1, Math.floor(this.count));
    const part = this.toy.parts.findLast(p => p.first <= s);
    let k = s - part.first, r = 0;
    while (r < part.rounds.length - 1 && k >= part.rounds[r][2]) k -= part.rounds[r++][2];
    this.onStitch({ part, round: part.rounds[r], stitch: s + 1, total: this.toy.total, done: this.count >= this.toy.end });
    if (!still.matches || this.count !== this.goal) {
      this.frame = requestAnimationFrame(t => this.tick(t));
    }
  }

  draw() {
    const { gl, canvas, toy } = this, ratio = Math.min(devicePixelRatio || 1, 2);
    const width = Math.round(canvas.clientWidth * ratio), height = Math.round(canvas.clientHeight * ratio);
    if (!width || !height) return;
    if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const yaw = Math.PI / 4 + this.yaw - 0.12, tall = (toy.top - toy.bottom) / 2;
    const reach = Math.hypot(toy.wide, tall), eye = reach * 5;
    const scale = Math.min(height / 2 / (tall * 1.2 + toy.wide * 0.12), width / 2 / (toy.wide * 1.14)) * this.zoom;
    const view = [Math.cos(yaw), Math.sin(yaw), Math.cos(this.pitch), Math.sin(this.pitch)];
    const fit = [scale * 2 / width, scale * 2 / height, -(toy.top + toy.bottom) / 2, eye];

    gl.useProgram(this.ground.it);
    gl.uniform4fv(this.ground.u('view'), view);
    gl.uniform4fv(this.ground.u('fit'), fit);
    gl.uniform2f(this.ground.u('ground'), toy.wide * 1.2, toy.bottom);
    gl.uniform1f(this.ground.u('dark'), 0.5 * Math.min(1, this.count / 120));
    gl.bindBuffer(gl.ARRAY_BUFFER, this.corners);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.enable(gl.BLEND); gl.depthMask(false);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.disable(gl.BLEND); gl.depthMask(true);

    gl.useProgram(this.yarn.it);
    gl.uniform4fv(this.yarn.u('view'), view);
    gl.uniform4fv(this.yarn.u('fit'), fit);
    gl.uniform1f(this.yarn.u('count'), this.count);
    gl.uniform1f(this.yarn.u('reach'), reach * 1.3);
    gl.uniform1f(this.yarn.u('stop'), this.count <= this.stop + 9 ? Math.min(this.stop, 1e6) : 1e6);
    gl.uniform1f(this.yarn.u('fresh'), this.count < this.goal ? 1 : 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.points);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.stitches);
    const used = [['at', 3, 0], ['ax', 3, 3], ['ay', 3, 6], ['az', 3, 9], ['tint', 4, 12], ['order', 1, 16]].map(([name, n, from]) => {
      const a = this.yarn.a(name);
      gl.enableVertexAttribArray(a);
      gl.vertexAttribPointer(a, n, gl.FLOAT, false, SIZE * 4, from * 4);
      this.many.vertexAttribDivisorANGLE(a, 1);
      return a;
    });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.faces);
    this.many.drawElementsInstancedANGLE(gl.TRIANGLES, this.faceCount, gl.UNSIGNED_SHORT, 0, toy.many);
    for (const a of used) { this.many.vertexAttribDivisorANGLE(a, 0); gl.disableVertexAttribArray(a); }
  }
}
