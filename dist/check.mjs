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
    let i = this.ids.length;
    while (i > 0) {
      const p = i - 1 >> 1;
      if (this.keys[p] <= k) break;
      this.ids[i] = this.ids[p];
      this.keys[i] = this.keys[p];
      i = p;
    }
    this.ids[i] = id;
    this.keys[i] = k;
  }
  pop() {
    const first2 = this.ids[0], id = this.ids.pop(), key = this.keys.pop();
    const n = this.ids.length;
    if (!n) return first2;
    let i = 0;
    while (2 * i + 1 < n) {
      let j = 2 * i + 1;
      if (j + 1 < n && this.keys[j + 1] < this.keys[j]) j++;
      if (key <= this.keys[j]) break;
      this.ids[i] = this.ids[j];
      this.keys[i] = this.keys[j];
      i = j;
    }
    this.ids[i] = id;
    this.keys[i] = key;
    return first2;
  }
};
function tarjan(adj) {
  const n = adj.length, low = new Int32Array(n), index = new Int32Array(n), active = new Uint8Array(n);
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
      if (cursor[u] < adj[u].length) {
        const v = adj[u][cursor[u]++];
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
  constructor(x, y, ids) {
    this.x = x;
    this.y = y;
    this.left = new Int32Array(x.length);
    this.right = new Int32Array(x.length);
    const build2 = (a, d) => {
      if (!a.length) return -1;
      const c = d % 2 ? y : x;
      a.sort((i, j) => c[i] - c[j] || i - j);
      const mid2 = a.length >> 1, u = a[mid2];
      this.left[u] = build2(a.slice(0, mid2), d + 1);
      this.right[u] = build2(a.slice(mid2 + 1), d + 1);
      return u;
    };
    this.root = build2(ids.slice(), 0);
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
function surfaceIndex(g2) {
  const adj = Array.from({ length: g2.meta.roads }, () => []);
  const eligible = /* @__PURE__ */ new Set();
  for (let e = 0; e < g2.m; e++) {
    if (g2.kind[e] >= 6) continue;
    const u = g2.from[e], v = g2.to[e];
    adj[u].push(v);
    if (g2.kind[e] >= 2 && !g2.layer[e] && !(g2.flags[e] & 7)) {
      eligible.add(u);
      eligible.add(v);
    }
  }
  const main = tarjan(adj).reduce((a, b) => a.length > b.length ? a : b);
  return new KDTree(
    g2.x,
    g2.y,
    main.filter((i) => eligible.has(i))
  );
}

// tests/test.ts
import assert from "node:assert/strict";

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
    for (let i = this.offset[e]; i < this.offset[e + 1]; i++)
      p.push([this.bends[2 * i] / 1e7, this.bends[2 * i + 1] / 1e7]);
    p.push(this.point(this.to[e]));
    return p;
  }
  adjacency(reverse = false) {
    const lists = Array.from({ length: this.n }, () => []);
    for (let e = 0; e < this.m; e++) lists[reverse ? this.to[e] : this.from[e]].push(e);
    return lists;
  }
};
function build(points, arcs, info = {}) {
  const n = points.length, m = arcs.length;
  const names = [""], index = /* @__PURE__ */ new Map([["", 0]]);
  const g2 = new Graph({
    roads: n,
    stops: [],
    lines: [],
    landmarks: [],
    bbox: [],
    timestamp: "",
    sha256: "",
    raw: n,
    components: 1,
    before: n,
    removedEdges: 0,
    ...info,
    n,
    m,
    names,
    bends: arcs.reduce((s2, e) => s2 + (e.geometry?.length ?? 0), 0)
  });
  points.forEach(([x, y], u) => {
    g2.x[u] = x;
    g2.y[u] = y;
  });
  for (const { u, v, base } of arcs) {
    if (!(u >= 0 && u < n && v >= 0 && v < n && base > 0 && base < 4294967295))
      throw Error("Invalid arc");
    g2.row[u + 1]++;
    g2.back[v + 1]++;
  }
  for (let i = 1; i <= n; i++) {
    g2.row[i] += g2.row[i - 1];
    g2.back[i] += g2.back[i - 1];
  }
  const next = g2.row.slice(), prev = g2.back.slice(), ordered = [];
  for (const a of arcs) ordered[next[a.u]++] = a;
  let bend = 0;
  ordered.forEach((a, e) => {
    g2.to[e] = a.v;
    g2.from[e] = a.u;
    g2.rev[prev[a.v]++] = e;
    g2.base[e] = Math.ceil(Math.max(a.base, 1e3 * g2.metresBetween(a.u, a.v) / MAX_SPEED));
    g2.metres[e] = a.metres;
    g2.kind[e] = a.kind;
    g2.speed[e] = a.speed ?? 0;
    g2.lanes[e] = a.lanes ?? 0;
    g2.signals[e] = a.signals ?? 0;
    g2.layer[e] = a.layer ?? 0;
    g2.flags[e] = a.flags ?? 0;
    const name = a.name ?? "";
    if (!index.has(name)) {
      index.set(name, names.length);
      names.push(name);
    }
    g2.label[e] = index.get(name);
    g2.offset[e] = bend;
    for (const [x, y] of a.geometry ?? []) {
      g2.bends[bend * 2] = Math.round(x * 1e7);
      g2.bends[bend * 2 + 1] = Math.round(y * 1e7);
      bend++;
    }
  });
  g2.offset[m] = bend;
  if (names.length > 65536) throw Error("Too many labels");
  return g2;
}
var MAX_SPEED = 26;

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
    for (let i = row[u]; i < row[u + 1]; i++) {
      const e = reverse ? g2.rev[i] : i, v = reverse ? g2.from[e] : g2.to[e], nd = k + w[e];
      if (nd <= limit && nd < d[v]) {
        d[v] = nd;
        prev[v] = e;
        q.push(v, nd);
      }
    }
  }
  return { d, prev };
}
function makeLandmarks(g2) {
  const table = new Uint32Array(g2.n * 2 * g2.meta.landmarks.length);
  let p = 0;
  for (const l of g2.meta.landmarks)
    for (const rev of [false, true]) {
      const { d } = flood(g2, g2.base, [l], Infinity, rev);
      for (const x of d) {
        if (x >= 4294967295) throw Error("ALT requires a connected graph and uint32 distances");
        table[p++] = x;
      }
    }
  return table;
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
    const rev = b.q.key < f.q.key, A = rev ? b : f, B = rev ? f : b, row = rev ? g2.back : g2.row;
    const u = A.q.pop();
    if (A.done[u]) continue;
    A.done[u] = 1;
    r.expanded++;
    if (o.trace && A.prev[u] !== -1) r.tree.push(A.prev[u]);
    for (let i = row[u]; i < row[u + 1]; i++) {
      const e = rev ? g2.rev[i] : i, v = rev ? g2.from[e] : g2.to[e];
      r.scanned++;
      if (o.trace) r.visits.push(e);
      if (A.done[v] || o.blocked?.has(e) || o.banned?.has(v)) continue;
      const nd = A.d[u] + w[e];
      if (nd < A.d[v]) {
        A.d[v] = nd;
        A.prev[v] = e;
        A.q.push(v, nd + (rev ? -1 : 1) * potential(v));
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

// core/demo.ts
function counterexample(factor) {
  const g2 = build(
    [
      [0, 0],
      [1e-3, 0],
      [2e-3, 0]
    ],
    [
      { u: 0, v: 1, base: 4500, metres: 111.2, kind: 0 },
      { u: 1, v: 2, base: 4500, metres: 111.2, kind: 0 },
      { u: 0, v: 2, base: 1e4, metres: 222.4, kind: 0 }
    ]
  );
  const exact = search(g2, g2.base, 0, 2);
  const guess = search(g2, g2.base, 0, 2, "astar", { factor });
  return {
    exact: exact.cost / 1e3,
    weighted: guess.cost / 1e3,
    expanded: guess.expanded,
    lower: lower(g2, 1, 2) / 1e3,
    priority: (4500 + factor * lower(g2, 1, 2)) / 1e3
  };
}

// core/applications.ts
function yen(g2, w, s2, t2, k = 3, landmarks2, scale = 1) {
  const shortest = (u, blocked, banned) => search(g2, w, u, t2, landmarks2 ? "alt" : "dijkstra", { landmarks: landmarks2, scale, blocked, banned });
  const first2 = shortest(s2);
  if (k <= 0 || !Number.isFinite(first2.cost)) return [];
  const picked = [{ cost: first2.cost, path: first2.path }];
  const seen = /* @__PURE__ */ new Set([first2.path.join(",")]), q = new Heap(), pool = [];
  while (picked.length < k) {
    const last = picked[picked.length - 1].path, banned = /* @__PURE__ */ new Set();
    let u = s2, base = 0;
    for (let i = 0; i < last.length; i++) {
      const root = last.slice(0, i), blocked = /* @__PURE__ */ new Set();
      for (const r of picked)
        if (r.path.length > i && root.every((e, j) => e === r.path[j])) blocked.add(r.path[i]);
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
      base += w[last[i]];
      u = g2.to[last[i]];
    }
    if (!q.length) break;
    picked.push(pool[q.pop()]);
  }
  return picked;
}
function stationAlternatives(g2, w, origins, goals, k = 3, landmarks2, scale = 1) {
  if (k <= 0) return [];
  if (origins.length === 1 && goals.length === 1)
    return yen(g2, w, origins[0], goals[0], k, landmarks2, scale);
  const from = new Set(origins), to = new Set(goals);
  if (origins.some((id) => to.has(id))) return [{ path: [], cost: 0 }];
  const restricted = Float64Array.from(w);
  for (const u of from) for (let j = g2.back[u]; j < g2.back[u + 1]; j++) restricted[g2.rev[j]] = Infinity;
  for (const u of to) for (let e = g2.row[u]; e < g2.row[u + 1]; e++) restricted[e] = Infinity;
  const paths = [];
  for (const u of from) for (const v of to) paths.push(...yen(g2, restricted, u, v, k, landmarks2, scale));
  return paths.sort((a, b) => a.cost - b.cost).slice(0, k);
}
function isochrone(g2, w, sources, minutes = 60) {
  if (!sources.length || !Number.isFinite(minutes) || minutes < 0) throw RangeError("\u51FA\u53D1\u70B9\u6216\u65F6\u9650\u65E0\u6548");
  return flood(g2, w, sources, minutes * 6e4).d;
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
function describe(g2, s2, path, td2 = false) {
  let ms = 0, metres = 0, changes = 0, stress = 0, rail2 = 0;
  for (const e of path) {
    ms += td2 ? s2.dynamic(e, ms) : s2.time[e];
    metres += g2.metres[e];
    if (g2.kind[e] === CHANGE) changes++;
    if (g2.kind[e] === TRAIN) rail2++;
    stress += s2.stress[e];
  }
  return { ms, metres, changes, stress, rail: rail2 };
}

// tests/load.ts
import { readFileSync } from "node:fs";
function load() {
  const bytes = (file) => Uint8Array.from(readFileSync("data/" + file + ".bin")).buffer;
  const g2 = new Graph(JSON.parse(readFileSync("data/meta.json", "utf8")), bytes("graph"));
  return { g: g2, landmarks: new Uint32Array(bytes("alt")) };
}
function random(seed) {
  return () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296;
}

// tests/test.ts
var rng = random(20261226);
function costOf(g2, w, s2, t2, path) {
  let x = s2, cost = 0;
  const seen = /* @__PURE__ */ new Set([s2]);
  for (const e of path) {
    assert.equal(g2.from[e], x);
    x = g2.to[e];
    assert(!seen.has(x));
    seen.add(x);
    cost += w[e];
  }
  assert.equal(x, t2);
  return cost;
}
function toy(n, arcs, points) {
  return build(
    points ?? Array.from({ length: n }, () => [0, 0]),
    arcs.map(([u, v, base]) => ({ u, v, base, metres: 0, kind: 0 }))
  );
}
function enumerate(g2, s2, t2, edge = (e, _elapsed) => g2.base[e]) {
  const results = [], seen = /* @__PURE__ */ new Set();
  function go(u, d) {
    if (u === t2) {
      results.push(d);
      return;
    }
    seen.add(u);
    for (let i = g2.row[u]; i < g2.row[u + 1]; i++) if (!seen.has(g2.to[i])) go(g2.to[i], d + edge(i, d));
    seen.delete(u);
  }
  go(s2, 0);
  return results.sort((a, b) => a - b);
}
var heap = new Heap();
var keys = Array.from({ length: 1e3 }, () => Math.floor(rng() * 100));
keys.forEach((k, i) => heap.push(i, k));
for (const k of [...keys].sort((a, b) => a - b)) assert.equal(keys[heap.pop()], k);
assert.equal(heap.key, Infinity);
assert.deepEqual(
  tarjan([[1], [0, 2], [3], [2], []]).map((a) => a.sort()),
  [[2, 3], [0, 1], [4]]
);
assert.equal(tarjan(Array.from({ length: 6e4 }, (_, i) => [(i + 1) % 6e4]))[0].length, 6e4);
var first = toy(4, [
  [0, 1, 1],
  [1, 3, 99],
  [0, 2, 10],
  [2, 3, 10]
]);
assert.equal(search(first, first.base, 0, 3, "bi").cost, 20);
assert.equal(counterexample(1).weighted, 9);
assert.equal(counterexample(3).weighted, 10);
assert.throws(() => search(first, first.base, -1, 0));
assert.throws(() => search(first, first.base, 0, 4));
assert.throws(() => search(first, first.base, 0, 1, "alt"));
assert.throws(() => meeting(first, first.base, [0, 0, 1], [2], "sum"));
assert.deepEqual(yen(first, first.base, 3, 0), []);
assert.equal(search(first, first.base, 2, 2).cost, 0);
assert.equal(search(first, first.base, 0, 3, "bi", { blocked: /* @__PURE__ */ new Set([0, 1]) }).cost, Infinity);
assert.equal(meeting(first, first.base, [0, 1, 2], [0], "sum"), null);
var fair = toy(5, [
  [0, 3, 1],
  [1, 3, 1],
  [2, 3, 10],
  [0, 4, 5],
  [1, 4, 5],
  [2, 4, 5]
]);
assert.equal(meeting(fair, fair.base, [0, 1, 2], [3, 4], "sum")?.target, 3);
assert.equal(meeting(fair, fair.base, [0, 1, 2], [3, 4], "max")?.target, 4);
assert.equal(isochrone(fair, fair.base, [0, 1], 1 / 6e4)[3], 1);
assert.equal(isochrone(fair, fair.base, [0, 1], 1 / 6e4)[4], Infinity);
var interchange = toy(7, [
  [0, 3, 3],
  [0, 3, 11],
  [0, 1, 1],
  [1, 4, 4],
  [1, 3, 9],
  [3, 4, 1],
  [2, 4, 2],
  [5, 4, 2]
]);
assert.deepEqual(
  stationAlternatives(interchange, interchange.base, [0, 1], [3, 4]).map((r) => r.cost),
  [3, 4, 9]
);
assert.deepEqual(stationAlternatives(interchange, interchange.base, [0, 1], [1, 0]), [
  { cost: 0, path: [] }
]);
var group = meeting(interchange, interchange.base, [[0, 1], 2, 5], [4], "max");
assert.equal(group?.routes[0].cost, 4);
assert.deepEqual(
  group?.routes.map((r) => r.cost),
  [4, 2, 2]
);
assert.throws(() => meeting(interchange, interchange.base, [[0, 1], 1, 5], [4], "sum"));
console.log("PASS alternative ranking across platforms and multi-platform meeting");
for (let trial = 0; trial < 200; trial++) {
  const arcs = [];
  for (let u = 0; u < 7; u++)
    for (let v = 0; v < 7; v++) if (u !== v && rng() < 0.32) arcs.push([u, v, 1 + Math.floor(rng() * 9)]);
  arcs.push([0, 1, 3], [0, 1, 4]);
  const g2 = toy(7, arcs), expected = enumerate(g2, 0, 6);
  for (const method of ["dijkstra", "astar", "bi"])
    assert.equal(search(g2, g2.base, 0, 6, method).cost, expected[0] ?? Infinity);
  const actual = yen(g2, g2.base, 0, 6);
  assert.deepEqual(
    actual.map((r) => costOf(g2, g2.base, 0, 6, r.path)),
    expected.slice(0, 3)
  );
  assert.equal(new Set(actual.map((r) => r.path.join(","))).size, actual.length);
  const dynamic = (e, t2) => g2.base[e] + Math.max(0, 10 - Math.floor(t2 / 2));
  assert.equal(
    search(g2, g2.base, 0, 6, "td", { dynamic }).cost,
    enumerate(g2, 0, 6, dynamic)[0] ?? Infinity
  );
}
console.log(
  "PASS heap, iterative SCC, boundary cases, A* counterexample, 200 exhaustive multigraphs including Yen and FIFO TD"
);
var { g, landmarks } = load();
var probe = build(
  [
    [116, 40],
    [116.1, 40]
  ],
  [
    {
      u: 0,
      v: 1,
      kind: 3,
      metres: 9e3,
      base: 9e5,
      geometry: [[116.05, 40]],
      name: "\u6D4B\u8BD5",
      speed: 36,
      lanes: 4,
      layer: -1,
      signals: 2,
      flags: 2
    }
  ]
);
assert.deepEqual(new Graph(probe.meta, probe.encode().buffer), probe);
assert.equal(g.offset[g.m], g.meta.bends);
assert(g.kind.every((k) => k <= 9) && g.label.every((k) => k < g.meta.names.length));
assert(g.base.every((x, i) => x >= 15e3 * g.signals[i]));
assert.equal(g.meta.stops.length, g.n - g.meta.roads);
assert.equal(g.row[g.n], g.m);
assert.equal(g.back[g.n], g.m);
assert.equal(new Set(g.rev).size, g.m);
assert.equal(tarjan(g.adjacency().map((a) => a.map((e) => g.to[e]))).length, 1);
assert.deepEqual(makeLandmarks(g), landmarks);
var model = new Model(g);
var kd = new KDTree(g.x, g.y, Array.from(g.x.keys()));
assert.throws(() => model.snapshot({ ...defaults, beta: -1 }));
for (let i = 0; i < 100; i++) {
  const x = 116.2 + rng() * 0.35, y = 39.75 + rng() * 0.28;
  let best = Infinity, id = -1;
  for (let u = 0; u < g.n; u++) {
    const d = ((g.x[u] - x) * 85200) ** 2 + ((g.y[u] - y) * 111200) ** 2;
    if (d < best) {
      best = d;
      id = u;
    }
  }
  assert.equal(kd.nearest(x, y), id);
}
var snap = model.snapshot(defaults);
assert.equal(g.meta.lines.find((l) => l.name === "18\u53F7\u7EBF")?.ids.length, 11);
assert.equal(g.meta.lines.find((l) => l.name === "22\u53F7\u7EBF")?.ids.length, 20);
var rail = model.snapshot({ ...defaults, mode: "rail" });
var station = (name, line) => g.meta.stops.find((p) => p.line === line && p.name === name).id;
var home = station("\u5317\u4EAC\u5927\u5B66\u4E1C\u95E8", "4\u53F7\u7EBF");
var office = station("\u56FD\u8D38", "1\u53F7\u7EBF");
var commute = search(g, rail.time, home, office);
assert.equal(commute.path.filter((e) => g.kind[e] === CHANGE).length, 1);
assert(commute.path.every((e) => g.kind[e] === TRAIN || g.kind[e] === CHANGE));
for (const [name, line] of [
  ["\u7EA2\u5E99", "14\u53F7\u7EBF"],
  ["\u7BA1\u5E84", "1\u53F7\u7EBF"],
  ["\u8FD0\u6CB3\u5546\u52A1\u533A", "6\u53F7\u7EBF"],
  ["\u5317\u8FD0\u6CB3\u4E1C", "6\u53F7\u7EBF"]
]) {
  const a = station(name, line), b = station(name, "22\u53F7\u7EBF");
  assert(g.adjacency()[a].some((e) => g.to[e] === b && g.kind[e] === CHANGE));
}
var mid = commute.path[0];
var shut = model.snapshot({ ...defaults, mode: "rail", blocked: [mid] });
assert(!search(g, shut.time, home, office).path.includes(mid));
assert.equal(
  search(g, model.snapshot({ ...defaults, closed: [home] }).time, home, office).cost,
  Infinity
);
var alternate = yen(g, rail.time, home, office, 3, landmarks);
assert.equal(alternate.length, 3);
assert.equal(alternate[0].cost, commute.cost);
for (const r of alternate) assert.equal(costOf(g, rail.time, home, office, r.path), r.cost);
var multi = isochrone(g, snap.time, [home, office], 45);
var orig = flood(g, snap.time, [home]).d;
var dest = flood(g, snap.time, [office]).d;
for (let u = 0; u < g.n; u++) {
  const min = Math.min(orig[u], dest[u]);
  assert.equal(multi[u], min > 27e5 ? Infinity : min);
}
assert(g.kind.some((k, e) => k === WALK && g.to[e] === home));
console.log(
  "PASS rail coverage, interchange edges, closures, real Yen, multi-source vs two independent floods"
);
for (let u = 0; u < g.n; u++) {
  for (let j = g.back[u]; j < g.back[u + 1]; j++) assert.equal(g.to[g.rev[j]], u);
  for (let e = g.row[u]; e < g.row[u + 1]; e++) {
    assert.equal(g.from[e], u);
    assert(g.base[e] >= lower(g, u, g.to[e]));
    for (const t2 of [18, 10056, g.n - 1])
      assert(lower(g, u, t2, landmarks) <= g.base[e] + lower(g, g.to[e], t2, landmarks));
    for (const time of [-1, 0, 1, 36e5, 5399999, 36e6])
      assert(snap.dynamic(e, time) <= 1 + snap.dynamic(e, time + 1));
  }
}
console.log(
  "PASS reverse CSR, strong connectivity, ALT rebuild and consistency, all-edge FIFO samples, KD vs scan"
);
var count = 0;
var noPath = 0;
for (let i = 0; i < 20; i++) {
  const p = {
    ...defaults,
    alpha: [0.5, 1, 1.5][i % 3],
    beta: i % 4 / 4,
    gamma: i % 3,
    minute: 360 + Math.floor(rng() * 840),
    mode: ["mixed", "road", "bike", "mixed"][i % 4],
    blocked: [Math.floor(rng() * g.m)],
    closed: [Math.floor(rng() * g.n)]
  };
  const { cost } = model.snapshot(p);
  for (let j = 0; j < 50; j++) {
    const s2 = Math.floor(rng() * g.n), t2 = Math.floor(rng() * g.n);
    const oracle = search(g, cost, s2, t2);
    if (!isFinite(oracle.cost)) noPath++;
    for (const method of ["astar", "bi", "alt"]) {
      const r = search(g, cost, s2, t2, method, { scale: p.alpha, landmarks });
      assert.equal(r.cost, oracle.cost, JSON.stringify({ s: s2, t: t2, method, p }));
      if (isFinite(r.cost)) assert.equal(costOf(g, cost, s2, t2, r.path), r.cost);
    }
    count++;
  }
}
console.log("PASS seeded pairs", count, "including unreachable", noPath);
var surface = surfaceIndex(g);
var s = surface.nearest(116.31, 39.99);
var t = surface.nearest(116.46, 39.91);
var td = search(g, snap.time, s, t, "td", { dynamic: snap.dynamic });
assert.equal(td.cost, describe(g, snap, td.path, true).ms);
assert(isFinite(td.cost));
console.log("PASS TD reconstructed arrival", td.cost);
