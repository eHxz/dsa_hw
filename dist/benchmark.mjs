// core/structure.ts
var Heap = class {
  ids = [];
  keys = [];
  get length() {
    return this.ids.length;
  }
  get key() {
    return this.keys[0] ?? Infinity;
  }
  push(id, k) {
    let i2 = this.ids.length;
    while (i2 > 0) {
      const p = i2 - 1 >> 1;
      if (this.keys[p] <= k) break;
      this.ids[i2] = this.ids[p];
      this.keys[i2] = this.keys[p];
      i2 = p;
    }
    this.ids[i2] = id;
    this.keys[i2] = k;
  }
  pop() {
    const first = this.ids[0], id = this.ids.pop(), key = this.keys.pop();
    const n = this.ids.length;
    if (!n) return first;
    let i2 = 0;
    while (2 * i2 + 1 < n) {
      let j = 2 * i2 + 1;
      if (j + 1 < n && this.keys[j + 1] < this.keys[j]) j++;
      if (key <= this.keys[j]) break;
      this.ids[i2] = this.ids[j];
      this.keys[i2] = this.keys[j];
      i2 = j;
    }
    this.ids[i2] = id;
    this.keys[i2] = key;
    return first;
  }
};
function tarjan(adj2) {
  const n = adj2.length, low = new Int32Array(n), index = new Int32Array(n), active = new Uint8Array(n);
  const cursor = new Uint32Array(n), stack = [], frames = [], components = [];
  let tick = 0;
  function discover(u) {
    low[u] = index[u] = ++tick;
    active[u] = 1;
    stack.push(u);
    frames.push(u);
  }
  for (let root = 0; root < n; root++) {
    if (index[root]) continue;
    discover(root);
    while (frames.length) {
      const u = frames[frames.length - 1];
      if (cursor[u] < adj2[u].length) {
        const v = adj2[u][cursor[u]++];
        if (!index[v]) discover(v);
        else if (active[v]) low[u] = Math.min(low[u], index[v]);
        continue;
      }
      frames.pop();
      if (frames.length) {
        const p = frames[frames.length - 1];
        low[p] = Math.min(low[p], low[u]);
      }
      if (low[u] === index[u]) {
        const c = [];
        let v;
        do {
          v = stack.pop();
          active[v] = 0;
          c.push(v);
        } while (v !== u);
        components.push(c);
      }
    }
  }
  return components;
}
function distance(x, y, X, Y) {
  const r = Math.PI / 180, a = Math.sin((y - Y) * r / 2), b = Math.sin((x - X) * r / 2);
  return 12742e3 * Math.asin(Math.sqrt(Math.min(1, a * a + Math.cos(y * r) * Math.cos(Y * r) * b * b)));
}
var KDTree = class {
  constructor(x, y, ids2) {
    this.x = x;
    this.y = y;
    this.left = new Int32Array(x.length);
    this.right = new Int32Array(x.length);
    const build = (a, d) => {
      if (!a.length) return -1;
      const c = d % 2 ? y : x;
      a.sort((i2, j) => c[i2] - c[j] || i2 - j);
      const mid = a.length >> 1, u = a[mid];
      this.left[u] = build(a.slice(0, mid), d + 1);
      this.right[u] = build(a.slice(mid + 1), d + 1);
      return u;
    };
    this.root = build(ids2.slice(), 0);
  }
  x;
  y;
  left;
  right;
  root;
  nearest(x, y) {
    let best = -1, sq = Infinity;
    const visit = (u, d) => {
      if (u < 0) return;
      const dx = (this.x[u] - x) * 85200, dy = (this.y[u] - y) * 111200, q = dx * dx + dy * dy;
      if (q < sq || q === sq && u < best) {
        best = u;
        sq = q;
      }
      const delta = d % 2 ? dy : dx;
      visit(delta > 0 ? this.left[u] : this.right[u], d + 1);
      if (delta * delta <= sq) visit(delta > 0 ? this.right[u] : this.left[u], d + 1);
    };
    visit(this.root, 0);
    return best;
  }
};

// core/places.ts
var campuses = [
  ["\u5317\u4EAC\u5927\u5B66", 116.3101, 39.9903],
  ["\u6E05\u534E\u5927\u5B66", 116.3218, 40.0003],
  ["\u4E2D\u56FD\u4EBA\u6C11\u5927\u5B66", 116.3132, 39.969],
  ["\u5317\u4EAC\u5E08\u8303\u5927\u5B66", 116.361, 39.9608],
  ["\u5317\u4EAC\u822A\u7A7A\u822A\u5929\u5927\u5B66", 116.3483, 39.9818],
  ["\u5317\u4EAC\u7406\u5DE5\u5927\u5B66", 116.313, 39.9595],
  ["\u5317\u4EAC\u90AE\u7535\u5927\u5B66", 116.355, 39.962],
  ["\u4E2D\u592E\u8D22\u7ECF\u5927\u5B66", 116.341, 39.956],
  ["\u4E2D\u56FD\u4F20\u5A92\u5927\u5B66", 116.55, 39.91],
  ["\u5317\u4EAC\u5DE5\u4E1A\u5927\u5B66", 116.475, 39.874],
  ["\u5317\u4EAC\u4EA4\u901A\u5927\u5B66", 116.3376, 39.949],
  ["\u5BF9\u5916\u7ECF\u6D4E\u8D38\u6613\u5927\u5B66", 116.421, 39.979],
  ["\u5317\u4EAC\u79D1\u6280\u5927\u5B66", 116.352, 39.991],
  ["\u4E2D\u56FD\u519C\u4E1A\u5927\u5B66\u4E1C\u6821\u533A", 116.353, 40.001]
];
function surfaceIndex(g2) {
  const adj2 = Array.from({ length: g2.meta.roads }, () => []);
  const eligible = /* @__PURE__ */ new Set();
  for (let e = 0; e < g2.m; e++) {
    if (g2.kind[e] >= 6) continue;
    const u = g2.from[e], v = g2.to[e];
    adj2[u].push(v);
    if (g2.kind[e] >= 2 && !g2.layer[e] && !(g2.flags[e] & 7)) {
      eligible.add(u);
      eligible.add(v);
    }
  }
  const main = tarjan(adj2).reduce((a, b) => a.length > b.length ? a : b);
  return new KDTree(
    g2.x,
    g2.y,
    main.filter((i2) => eligible.has(i2))
  );
}

// tests/bench.ts
import { writeFileSync as writeFileSync2, readFileSync as readFileSync2 } from "node:fs";
import { cpus } from "node:os";

// tests/load.ts
import { readFileSync } from "node:fs";

// core/graph.ts
var TRAIN = 7;
var WALK = 8;
var CHANGE = 9;
var Graph = class {
  constructor(meta, buffer) {
    this.meta = meta;
    const { n, m } = meta;
    this.n = n;
    this.m = m;
    let p = 0;
    function col(type, length) {
      const a = buffer ? new type(buffer, p, length) : new type(length);
      p += a.byteLength;
      return a;
    }
    this.x = col(Float64Array, n);
    this.y = col(Float64Array, n);
    this.row = col(Uint32Array, n + 1);
    this.to = col(Uint32Array, m);
    this.from = col(Uint32Array, m);
    this.back = col(Uint32Array, n + 1);
    this.rev = col(Uint32Array, m);
    this.base = col(Uint32Array, m);
    this.metres = col(Float32Array, m);
    this.offset = col(Uint32Array, m + 1);
    this.bends = col(Int32Array, meta.bends * 2);
    this.label = col(Uint16Array, m);
    this.kind = col(Uint8Array, m);
    this.lanes = col(Uint8Array, m);
    this.layer = col(Int8Array, m);
    this.speed = col(Uint8Array, m);
    this.signals = col(Uint8Array, m);
    this.flags = col(Uint8Array, m);
    this.bytes = p;
    if (buffer && p !== buffer.byteLength) throw Error("\u56FE\u6587\u4EF6\u957F\u5EA6\u5F02\u5E38\uFF0C\u8BF7\u68C0\u67E5\u6570\u636E\u7248\u672C");
  }
  meta;
  n;
  m;
  x;
  y;
  row;
  to;
  from;
  back;
  rev;
  base;
  metres;
  kind;
  lanes;
  layer;
  speed;
  signals;
  flags;
  label;
  offset;
  bends;
  bytes;
  encode() {
    const out = new Uint8Array(this.bytes);
    let p = 0;
    for (const a of [
      this.x,
      this.y,
      this.row,
      this.to,
      this.from,
      this.back,
      this.rev,
      this.base,
      this.metres,
      this.offset,
      this.bends,
      this.label,
      this.kind,
      this.lanes,
      this.layer,
      this.speed,
      this.signals,
      this.flags
    ]) {
      out.set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), p);
      p += a.byteLength;
    }
    return out;
  }
  point(u) {
    return [this.x[u], this.y[u]];
  }
  metresBetween(u, v) {
    return distance(this.x[u], this.y[u], this.x[v], this.y[v]);
  }
  shape(e) {
    const p = [this.point(this.from[e])];
    for (let i2 = this.offset[e]; i2 < this.offset[e + 1]; i2++)
      p.push([this.bends[2 * i2] / 1e7, this.bends[2 * i2 + 1] / 1e7]);
    p.push(this.point(this.to[e]));
    return p;
  }
  adjacency(reverse = false) {
    const lists = Array.from({ length: this.n }, () => []);
    for (let e = 0; e < this.m; e++) lists[reverse ? this.to[e] : this.from[e]].push(e);
    return lists;
  }
};
var MAX_SPEED = 26;

// tests/load.ts
function load() {
  const bytes = (file) => Uint8Array.from(readFileSync("data/" + file + ".bin")).buffer;
  const g2 = new Graph(JSON.parse(readFileSync("data/meta.json", "utf8")), bytes("graph"));
  return { g: g2, landmarks: new Uint32Array(bytes("alt")) };
}
function random(seed) {
  return () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296;
}

// core/model.ts
var defaults = {
  minute: 480,
  alpha: 1,
  beta: 0,
  gamma: 0,
  mode: "mixed",
  closed: [],
  blocked: []
};
var DAY = 864e5;
function peaks(ms) {
  const t2 = (ms % DAY + DAY) % DAY / 6e4;
  return [Math.max(0, 1 - Math.abs(t2 - 480) / 90), Math.max(0, 1 - Math.abs(t2 - 1080) / 90)];
}
var Model = class {
  constructor(g2) {
    this.g = g2;
    this.am = new Float64Array(g2.m);
    this.pm = new Float64Array(g2.m);
    const centres = [
      [116.391, 39.907],
      [116.455, 39.909],
      [116.31, 39.98],
      [116.474, 39.996]
    ];
    for (let e = 0; e < g2.m; e++) {
      const k = g2.kind[e];
      if (k >= 6) continue;
      const u = g2.from[e], v = g2.to[e], x = g2.x[u], y = g2.y[u];
      let closest = Infinity, dir = 0;
      for (const [cx, cy] of centres) {
        const dx = (cx - x) * 0.767, dy = cy - y, d = Math.hypot(dx, dy);
        if (d < closest) {
          closest = d;
          const a = (g2.x[v] - x) * 0.767, b = g2.y[v] - y;
          dir = (dx * a + dy * b) / Math.max(1e-12, d * Math.hypot(a, b));
        }
      }
      const ring = /[二三四234]环/.test(g2.meta.names[g2.label[e]]);
      const gain = [1.02, 1.11, 1.13, 1.04, 0.84, 0.48][k] + (ring ? 0.21 : 0);
      const time = g2.base[e] - 15e3 * g2.signals[e];
      this.am[e] = Math.min(45e5, time * gain * (1 + 0.32 * dir));
      this.pm[e] = Math.min(45e5, time * gain * (1 - 0.32 * dir));
    }
  }
  g;
  am;
  pm;
  snapshot(p) {
    if (![p.minute, p.alpha, p.beta, p.gamma].every(Number.isFinite) || p.alpha <= 0 || p.beta < 0 || p.gamma < 0 || p.minute < 0 || p.minute >= 1440)
      throw RangeError("\u65F6\u95F4\u6216\u6743\u91CD\u65E0\u6548");
    const g2 = this.g, m = g2.m;
    const base = new Float64Array(m), time = new Float64Array(m), cost = new Float64Array(m), stress = new Float64Array(m);
    const [a, b] = peaks(p.minute * 6e4), blocked = new Set(p.blocked), closed = new Set(p.closed);
    const cycling = p.mode === "bike";
    for (let e = 0; e < m; e++) {
      const k = g2.kind[e];
      if (blocked.has(e) || closed.has(g2.from[e]) || closed.has(g2.to[e]) || p.mode === "road" && k >= 6 || p.mode === "rail" && k !== TRAIN && k !== CHANGE || cycling && k <= 1 || p.mode === "mixed" && k === 6) {
        base[e] = time[e] = cost[e] = Infinity;
        continue;
      }
      base[e] = cycling && k < TRAIN ? Math.max(g2.base[e], Math.ceil(g2.metres[e] * 225 + g2.signals[e] * 15e3)) : g2.base[e];
      const delay = cycling ? 0 : Math.round(this.am[e] * a + this.pm[e] * b);
      time[e] = base[e] + delay;
      stress[e] = k === TRAIN ? base[e] * (0.08 + 0.6 * (a + b)) : k === WALK || k === CHANGE ? base[e] * 0.28 : delay + (k <= 2 ? 0.22 : 0.045) * base[e];
      cost[e] = Math.ceil(p.alpha * time[e] + p.beta * stress[e] + (k === CHANGE ? p.gamma * 3e5 : 0));
    }
    function dynamic(e, elapsed) {
      if (cycling || g2.kind[e] >= 6) return base[e];
      const [am, pm] = peaks(p.minute * 6e4 + elapsed);
      return base[e] + Math.round(am * model2.am[e] + pm * model2.pm[e]);
    }
    const model2 = this;
    return { cost, time, stress, dynamic };
  }
};
function describe(g2, s2, path, td = false) {
  let ms = 0, metres = 0, changes = 0, stress = 0, rail2 = 0;
  for (const e of path) {
    ms += td ? s2.dynamic(e, ms) : s2.time[e];
    metres += g2.metres[e];
    if (g2.kind[e] === CHANGE) changes++;
    if (g2.kind[e] === TRAIN) rail2++;
    stress += s2.stress[e];
  }
  return { ms, metres, changes, stress, rail: rail2 };
}

// core/search.ts
function empty() {
  return { cost: Infinity, path: [], expanded: 0, scanned: 0, tree: [], visits: [] };
}
function check(g2, u) {
  if (!Number.isInteger(u) || u < 0 || u >= g2.n) throw RangeError("\u9876\u70B9\u8D8A\u754C");
}
function recover(g2, prev, s2, t2) {
  const path = [];
  for (let v = t2; v !== s2; ) {
    const e = prev[v];
    if (e < 0 || path.length >= g2.n) throw Error("\u8DEF\u5F84\u524D\u9A71\u94FE\u5F02\u5E38");
    path.push(e);
    v = g2.from[e];
  }
  return path.reverse();
}
function flood(g2, w, starts, limit = Infinity, reverse = false) {
  const d = new Float64Array(g2.n).fill(Infinity), q = new Heap();
  const prev = new Int32Array(g2.n).fill(-1);
  for (const u of new Set(starts)) {
    check(g2, u);
    d[u] = 0;
    q.push(u, 0);
  }
  const row = reverse ? g2.back : g2.row;
  while (q.length) {
    const k = q.key, u = q.pop();
    if (k !== d[u]) continue;
    for (let i2 = row[u]; i2 < row[u + 1]; i2++) {
      const e = reverse ? g2.rev[i2] : i2, v = reverse ? g2.from[e] : g2.to[e], nd = k + w[e];
      if (nd <= limit && nd < d[v]) {
        d[v] = nd;
        prev[v] = e;
        q.push(v, nd);
      }
    }
  }
  return { d, prev };
}
function lower(g2, u, t2, table) {
  if (!table) return g2.metresBetween(u, t2) * 1e3 / MAX_SPEED;
  let best = 0;
  for (let p = 0; p < table.length; p += 2 * g2.n) {
    best = Math.max(best, table[p + t2] - table[p + u], table[p + g2.n + u] - table[p + g2.n + t2]);
  }
  return best;
}
function search(g2, w, s2, t2, method = "dijkstra", o = {}) {
  check(g2, s2);
  check(g2, t2);
  if (o.banned?.has(s2) || o.banned?.has(t2)) return empty();
  if (method === "bi") return bidirectional(g2, w, s2, t2, o);
  if (method === "td" && !o.dynamic) throw Error("\u7F3A\u5C11\u52A8\u6001\u6743\u503C");
  if (method === "alt" && (!o.landmarks?.length || o.landmarks.length % (2 * g2.n)))
    throw Error("ALT \u7D22\u5F15\u4E0D\u5339\u914D");
  const scale = method === "dijkstra" || method === "td" ? 0 : (o.scale ?? 1) * (o.factor ?? 1);
  const table = method === "alt" ? o.landmarks : void 0;
  const q = new Heap(), d = new Float64Array(g2.n).fill(Infinity), done = new Uint8Array(g2.n);
  const prev = new Int32Array(g2.n).fill(-1), r = empty();
  q.push(s2, 0);
  d[s2] = 0;
  while (q.length) {
    const u = q.pop();
    if (done[u]) continue;
    done[u] = 1;
    r.expanded++;
    if (o.trace && u !== s2) r.tree.push(prev[u]);
    if (u === t2) {
      r.cost = d[t2];
      r.path = recover(g2, prev, s2, t2);
      break;
    }
    for (let e = g2.row[u]; e < g2.row[u + 1]; e++) {
      r.scanned++;
      if (o.trace) r.visits.push(e);
      const v = g2.to[e];
      if (done[v] || o.blocked?.has(e) || o.banned?.has(v)) continue;
      const nd = d[u] + (method === "td" ? o.dynamic(e, d[u]) : w[e]);
      if (nd < d[v]) {
        d[v] = nd;
        prev[v] = e;
        q.push(v, nd + (scale ? scale * lower(g2, v, t2, table) : 0));
      }
    }
  }
  return r;
}
function bidirectional(g2, w, s2, t2, o) {
  const r = empty();
  if (s2 === t2) {
    r.cost = 0;
    r.expanded = 1;
    return r;
  }
  function side(u, k) {
    const d = new Float64Array(g2.n).fill(Infinity), q = new Heap();
    d[u] = 0;
    q.push(u, k);
    return { d, q, done: new Uint8Array(g2.n), prev: new Int32Array(g2.n).fill(-1) };
  }
  const cache = new Float64Array(g2.n).fill(NaN);
  const potential = (u) => Number.isNaN(cache[u]) ? cache[u] = (o.scale ?? 1) * (lower(g2, u, t2) - lower(g2, s2, u)) / 2 : cache[u];
  const f = side(s2, potential(s2)), b = side(t2, -potential(t2));
  let join = -1;
  while (f.q.length && b.q.length && f.q.key + b.q.key < r.cost) {
    const rev2 = b.q.key < f.q.key, A = rev2 ? b : f, B = rev2 ? f : b, row = rev2 ? g2.back : g2.row;
    const u = A.q.pop();
    if (A.done[u]) continue;
    A.done[u] = 1;
    r.expanded++;
    if (o.trace && A.prev[u] !== -1) r.tree.push(A.prev[u]);
    for (let i2 = row[u]; i2 < row[u + 1]; i2++) {
      const e = rev2 ? g2.rev[i2] : i2, v = rev2 ? g2.from[e] : g2.to[e];
      r.scanned++;
      if (o.trace) r.visits.push(e);
      if (A.done[v] || o.blocked?.has(e) || o.banned?.has(v)) continue;
      const nd = A.d[u] + w[e];
      if (nd < A.d[v]) {
        A.d[v] = nd;
        A.prev[v] = e;
        A.q.push(v, nd + (rev2 ? -1 : 1) * potential(v));
        if (nd + B.d[v] < r.cost) {
          r.cost = nd + B.d[v];
          join = v;
        }
      }
    }
  }
  if (join >= 0) {
    r.path = recover(g2, f.prev, s2, join);
    for (let u = join; u !== t2; u = g2.to[b.prev[u]]) r.path.push(b.prev[u]);
  }
  return r;
}

// core/applications.ts
function yen(g2, w, s2, t2, k = 3, landmarks2, scale = 1) {
  const shortest = (u, blocked, banned) => search(g2, w, u, t2, landmarks2 ? "alt" : "dijkstra", { landmarks: landmarks2, scale, blocked, banned });
  const first = shortest(s2);
  if (k <= 0 || !Number.isFinite(first.cost)) return [];
  const picked = [{ cost: first.cost, path: first.path }];
  const seen = /* @__PURE__ */ new Set([first.path.join(",")]), q = new Heap(), pool = [];
  while (picked.length < k) {
    const last = picked[picked.length - 1].path, banned = /* @__PURE__ */ new Set();
    let u = s2, base = 0;
    for (let i2 = 0; i2 < last.length; i2++) {
      const root = last.slice(0, i2), blocked = /* @__PURE__ */ new Set();
      for (const r of picked)
        if (r.path.length > i2 && root.every((e, j) => e === r.path[j])) blocked.add(r.path[i2]);
      const tail = shortest(u, blocked, banned);
      if (Number.isFinite(tail.cost)) {
        const path = root.concat(tail.path), key = path.join(",");
        if (!seen.has(key)) {
          seen.add(key);
          q.push(pool.length, base + tail.cost);
          pool.push({ path, cost: base + tail.cost });
        }
      }
      banned.add(u);
      base += w[last[i2]];
      u = g2.to[last[i2]];
    }
    if (!q.length) break;
    picked.push(pool[q.pop()]);
  }
  return picked;
}
function meeting(g2, w, sources, candidates, objective) {
  const groups = sources.map((s2) => typeof s2 === "number" ? [s2] : [...new Set(s2)]);
  if (sources.length < 3 || sources.length > 5 || groups.some((s2) => !s2.length) || new Set(groups.flat()).size !== groups.flat().length)
    throw RangeError("\u8BF7\u9009\u62E9 3\u20135 \u4E2A\u4E0D\u540C\u8D77\u70B9");
  const trees = groups.map((s2) => flood(g2, w, s2));
  let best = Infinity, tie = Infinity, winner = -1;
  for (const u of candidates) {
    const times = trees.map((r) => r.d[u]), sum = times.reduce((a, b) => a + b, 0), max = Math.max(...times);
    const [p, q] = objective === "sum" ? [sum, max] : [max, sum];
    if (p < best || p === best && q < tie) {
      winner = u;
      best = p;
      tie = q;
    }
  }
  if (winner < 0) return null;
  const target = winner;
  return {
    target,
    score: best,
    routes: trees.map((r) => {
      let source = target;
      while (r.prev[source] !== -1) source = g2.from[r.prev[source]];
      return { source, cost: r.d[target], path: recover(g2, r.prev, source, target) };
    })
  };
}

// tests/scenarios.ts
function scenarios(g2, model2) {
  const kd2 = surfaceIndex(g2);
  const campus = (name) => {
    const [, x, y] = campuses.find(([n]) => n === name);
    return kd2.nearest(x, y);
  };
  const ids2 = (name) => g2.meta.stops.filter((s2) => s2.name === name).map((s2) => s2.id);
  const origin = campus("\u5317\u4EAC\u5927\u5B66"), target = kd2.nearest(...g2.point(ids2("\u56FD\u8D38")[0]));
  const options = [
    { title: "\u65E9\u9AD8\u5CF0", p: {} },
    { title: "\u5E73\u5CF0", p: { minute: 810 } },
    { title: "\u665A\u9AD8\u5CF0", p: { minute: 1080 } },
    { title: "\u9A91\u884C\u63A5\u9A73", p: { mode: "bike" } },
    { title: "\u8212\u9002\u4F18\u5148", p: { beta: 1, gamma: 0.4 } },
    { title: "\u9A7E\u8F66", p: { mode: "road" } }
  ];
  const journeys = options.map(({ title, p }) => {
    const snap3 = model2.snapshot({ ...defaults, ...p });
    const r = search(g2, snap3.cost, origin, target);
    const { ms, metres, changes } = describe(g2, snap3, r.path);
    return {
      title,
      ms,
      metres,
      changes,
      lines: [...new Set(r.path.filter((e) => g2.kind[e] === TRAIN).map((e) => g2.meta.names[g2.label[e]]))]
    };
  });
  const snap2 = model2.snapshot(defaults);
  const schools = ["\u5317\u4EAC\u5927\u5B66", "\u5317\u4EAC\u5DE5\u4E1A\u5927\u5B66", "\u5BF9\u5916\u7ECF\u6D4E\u8D38\u6613\u5927\u5B66"];
  const fair = ["sum", "max"].map((goal) => {
    const r = meeting(
      g2,
      snap2.time,
      schools.map(campus),
      g2.meta.stops.map((p) => p.id),
      goal
    );
    return { goal, station: g2.meta.stops[r.target - g2.meta.roads], ms: r.routes.map((a) => a.cost) };
  });
  const roadClasses = ["motorway", "trunk", "primary", "secondary", "tertiary", "residential"].map(
    (name, k) => {
      let t0 = 0, delay = 0, metres = 0;
      for (let e = 0; e < g2.m; e++)
        if (g2.kind[e] === k) {
          metres += g2.metres[e];
          t0 += g2.base[e];
          delay += model2.am[e];
        }
      return { name, ratio: 1 + delay / t0, kph: metres * 3600 / (t0 + delay) };
    }
  );
  const mode = model2.snapshot({ ...defaults, mode: "rail" });
  function corridor(a, b) {
    return ids2(a).flatMap((s2) => ids2(b).map((t2) => search(g2, mode.time, s2, t2))).sort((a2, b2) => a2.cost - b2.cost)[0];
  }
  const six = corridor("\u516D\u9053\u53E3", "\u4E94\u9053\u53E3");
  const transfers = six.path.filter((e) => g2.kind[e] === CHANGE).map((e) => g2.meta.names[g2.label[e]]);
  const outage = model2.snapshot({ ...defaults, mode: "rail", closed: ids2("\u897F\u571F\u57CE") });
  const detour = Math.min(
    ...ids2("\u516D\u9053\u53E3").flatMap((s2) => ids2("\u4E94\u9053\u53E3").map((t2) => search(g2, outage.time, s2, t2).cost))
  );
  return {
    origin,
    target,
    journeys,
    schools,
    fair,
    roadClasses,
    exception: { transfers, ms: six.cost, detour },
    yanjiao: corridor("\u71D5\u90CA", "\u7EA2\u5E99").cost
  };
}

// tests/chart.ts
import { writeFileSync } from "node:fs";
function chart(paths2) {
  const labels = ["Dijkstra", "A*", "\u53CC\u5411 A*", "ALT", "\u65F6\u95F4\u4F9D\u8D56"];
  const maxTime = Math.max(...paths2.map((x) => x.ms.median));
  const maxN = Math.max(...paths2.map((x) => x.expanded.mean));
  const rows = paths2.map(({ ms, expanded }, i2) => {
    const w = ms.median / maxTime * 225, h = expanded.mean / maxN * 245;
    return '<g transform="translate(0 ' + (100 + 45 * i2) + ')"><text x="28">' + labels[i2] + '</text><rect x="166" y="-14" width="' + w + '" height="17" fill="#148575" rx="4"/><text x="' + (176 + w) + '">' + ms.median.toFixed(2) + '</text><rect x="524" y="-14" width="' + h + '" height="17" fill="#4377b1" rx="4"/><text x="' + (535 + h) + '">' + Math.round(expanded.mean).toLocaleString("en-US") + "</text></g>";
  }).join("");
  writeFileSync(
    "docs/benchmark.svg",
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 875 320" font-family="Arial,Microsoft YaHei,sans-serif" font-size="17" fill="#142e43"><rect width="875" height="320" fill="#f3f7fa" rx="15"/><g font-size="19" font-weight="bold"><text x="28" y="45">\u7B97\u6CD5</text><text x="166" y="45">\u8017\u65F6\u4E2D\u4F4D\u6570 / ms</text><text x="524" y="45">\u5E73\u5747\u6269\u5C55\u8282\u70B9\u6570</text></g><path d="M28 62 H840" stroke="#cddbe6"/>' + rows + "</svg>"
  );
}

// tests/bench.ts
var { g, landmarks } = load();
var rng = random(268);
var model = new Model(g);
var snap = model.snapshot(defaults);
var ids = Array.from({ length: g.meta.roads }, (_, i2) => i2);
var tree = new KDTree(g.x, g.y, ids);
var pairs = Array.from({ length: 110 }, () => [
  ids[Math.floor(rng() * ids.length)],
  ids[Math.floor(rng() * ids.length)]
]);
function stats(values) {
  const sorted = values.slice().sort((a, b) => a - b);
  return {
    mean: +(values.reduce((s2, x) => s2 + x, 0) / values.length).toFixed(4),
    median: +sorted[Math.floor(values.length / 2)].toFixed(4),
    p95: +sorted[Math.ceil(0.95 * values.length) - 1].toFixed(4)
  };
}
var checksum = 0;
function measure(fn, n = 100) {
  const a = [];
  for (let i2 = 0; i2 < n + 10; i2++) {
    const start = performance.now();
    checksum += fn();
    if (i2 >= 10) a.push(performance.now() - start);
  }
  return stats(a);
}
var methods = ["dijkstra", "astar", "bi", "alt", "td"];
var paths = methods.map((method) => {
  const ms = [], expanded = [], scan2 = [];
  for (const [i2, [s2, t2]] of pairs.entries()) {
    const start = performance.now();
    const r = search(g, snap.time, s2, t2, method, { trace: true, landmarks, dynamic: snap.dynamic });
    const elapsed = performance.now() - start;
    if (i2 >= 10) {
      ms.push(elapsed);
      expanded.push(r.expanded);
      scan2.push(r.scanned);
    }
  }
  return { method, ms: stats(ms), expanded: stats(expanded), scanned: stats(scan2) };
});
var qs = pairs.map(([s2, t2]) => [g.x[s2], g.y[t2]]);
var i = 0;
var kd = measure(() => tree.nearest(...qs[i++]));
i = 0;
var scan = measure(() => {
  const [x, y] = qs[i++];
  let best = Infinity, id = -1;
  for (const u of ids) {
    const sq = ((g.x[u] - x) * 85200) ** 2 + ((g.y[u] - y) * 111200) ** 2;
    if (sq < best) {
      best = sq;
      id = u;
    }
  }
  return id;
});
var gc = globalThis.gc;
gc?.();
var mem = process.memoryUsage().heapUsed;
var adj = g.adjacency();
var rev = g.adjacency(true);
gc?.();
var heapDelta = gc ? process.memoryUsage().heapUsed - mem : null;
var csr = measure(() => {
  let sum = 0;
  for (let u = 0; u < g.n; u++) {
    for (let e = g.row[u]; e < g.row[u + 1]; e++) sum += g.base[e];
    for (let j = g.back[u]; j < g.back[u + 1]; j++) sum += g.base[g.rev[j]];
  }
  return sum;
});
var list = measure(() => {
  let sum = 0;
  for (let u = 0; u < g.n; u++) {
    for (const e of adj[u]) sum += g.base[e];
    for (const e of rev[u]) sum += g.base[e];
  }
  return sum;
});
var csrBytes = g.row.byteLength + g.back.byteLength + g.rev.byteLength;
var rail = model.snapshot({ ...defaults, mode: "rail" });
var refs = JSON.parse(readFileSync2("tests/routes.json", "utf8"));
var station = (name) => g.meta.stops.filter((x) => x.name === name).map((x) => x.id);
var comparisons = refs.map(([a, b, ref, url]) => {
  const { d } = flood(g, rail.time, station(a));
  const estimate = +(Math.min(...station(b).map((t2) => d[t2])) / 6e4).toFixed(2);
  if (!Number.isFinite(estimate)) throw Error(a + " \u2192 " + b);
  return { a, b, ref, estimate, error: +(estimate - ref).toFixed(2), url };
});
var mae = stats(comparisons.map((x) => Math.abs(x.error))).mean;
var mape = stats(comparisons.map((x) => Math.abs(x.error) * 100 / x.ref)).mean;
var surface = surfaceIndex(g);
var s = surface.nearest(116.31, 39.99);
var t = surface.nearest(116.46, 39.91);
var example = methods.map((method) => {
  const r = search(g, snap.time, s, t, method, { landmarks, dynamic: snap.dynamic });
  return { method, cost: r.cost, expanded: r.expanded, ...describe(g, snap, r.path, method === "td") };
});
var top3 = yen(g, snap.time, s, t, 3, landmarks).map((r) => r.cost);
chart(paths);
var report = {
  runtime: process.version,
  cpu: cpus()[0].model,
  paths,
  kd,
  scan,
  csr,
  list,
  csrBytes,
  heapDelta,
  checksum,
  comparisons,
  mae,
  mape,
  s,
  t,
  example,
  top3,
  scenarios: scenarios(g, model)
};
writeFileSync2("docs/benchmark.json", JSON.stringify(report, null, 2) + "\n");
console.table(paths.map((x) => ({ method: x.method, ...x.ms, expanded: x.expanded.mean })));
console.log({ kd, scan, csr, list, csrBytes, heapDelta, mae, mape, s, t, top3 });
console.table(example);
console.table(comparisons.map(({ url, ...rest }) => rest));
