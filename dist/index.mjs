// scripts/index.ts
import { readFileSync, writeFileSync } from "node:fs";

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
    const first = this.ids[0], id = this.ids.pop(), key = this.keys.pop();
    const n = this.ids.length;
    if (!n) return first;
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
  constructor(x, y, ids) {
    this.x = x;
    this.y = y;
    this.left = new Int32Array(x.length);
    this.right = new Int32Array(x.length);
    const build2 = (a, d) => {
      if (!a.length) return -1;
      const c = d % 2 ? y : x;
      a.sort((i, j) => c[i] - c[j] || i - j);
      const mid = a.length >> 1, u = a[mid];
      this.left[u] = build2(a.slice(0, mid), d + 1);
      this.right[u] = build2(a.slice(mid + 1), d + 1);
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
    function col(type, length2) {
      const a = buffer ? new type(buffer, p, length2) : new type(length2);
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
function build(points2, arcs2, info = {}) {
  const n = points2.length, m = arcs2.length;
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
    bends: arcs2.reduce((s, e) => s + (e.geometry?.length ?? 0), 0)
  });
  points2.forEach(([x, y], u) => {
    g2.x[u] = x;
    g2.y[u] = y;
  });
  for (const { u, v, base } of arcs2) {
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
  for (const a of arcs2) ordered[next[a.u]++] = a;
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
function check(g2, u) {
  if (!Number.isInteger(u) || u < 0 || u >= g2.n) throw RangeError("\u9876\u70B9\u8D8A\u754C");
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
  const table2 = new Uint32Array(g2.n * 2 * g2.meta.landmarks.length);
  let p = 0;
  for (const l of g2.meta.landmarks)
    for (const rev of [false, true]) {
      const { d } = flood(g2, g2.base, [l], Infinity, rev);
      for (const x of d) {
        if (x >= 4294967295) throw Error("ALT requires a connected graph and uint32 distances");
        table2[p++] = x;
      }
    }
  return table2;
}

// scripts/index.ts
var {
  nodes,
  edges,
  lines,
  raw,
  timestamp,
  bbox,
  sha256
} = JSON.parse(readFileSync("raw/roads.json", "utf8"));
var adj = nodes.map(() => []);
for (const [u, v] of edges) adj[u].push(v);
var parts = tarjan(adj);
var main = parts.reduce((a, b) => a.length > b.length ? a : b).sort((a, b) => a - b);
var remap = new Int32Array(nodes.length).fill(-1);
main.forEach((id, i) => remap[id] = i);
var points = main.map((i) => nodes[i]);
var roads = points.length;
var arcs = [];
var accessible = /* @__PURE__ */ new Set();
for (const [a, b, kind, metres, speed, signals, lanes, layer, name, geometry, flags] of edges) {
  const u = remap[a], v = remap[b];
  if (u < 0 || v < 0) continue;
  const base = 3600 * metres / speed + signals * 15e3;
  arcs.push({ u, v, kind, metres, base, name, geometry, lanes, layer, signals, speed, flags });
  if (kind >= 2 && kind < 6 && layer === 0 && !(flags & 7)) {
    accessible.add(u);
    accessible.add(v);
  }
}
var removedEdges = edges.length - arcs.length;
var kd = new KDTree(
  points.map((p) => p[0]),
  points.map((p) => p[1]),
  [...accessible]
);
var services = [];
var stops = [];
var byName = /* @__PURE__ */ new Map();
var length = (a, b) => distance(...points[a], ...points[b]);
var wait = (line) => line.includes("\u673A\u573A") ? 240 : 90;
var major = /* @__PURE__ */ new Set(["\u897F\u76F4\u95E8", "\u56FD\u8D38", "\u4E1C\u76F4\u95E8", "\u671B\u4EAC\u897F", "\u6728\u6A28\u5730"]);
for (const { name: line, relation, color, stops: seq, shapes } of lines) {
  const ids = seq.map(([name, x, y]) => {
    const group = byName.get(name) ?? [];
    const same = group.find((s) => s.line === line);
    if (same) return same.id;
    const id = points.length;
    points.push([x, y]);
    const stop = { name, line, id, color };
    stops.push(stop);
    for (const other of group) {
      const metres2 = length(id, other.id);
      if (metres2 > 1e3) throw Error("\u540C\u540D\u5F02\u7AD9 " + name);
      const time = Math.max(metres2 / 1.25, major.has(name) ? 330 : 175);
      for (const [a, b] of [
        [stop, other],
        [other, stop]
      ])
        arcs.push({ u: a.id, v: b.id, kind: CHANGE, name, metres: metres2, base: 1e3 * (time + wait(b.line)) });
    }
    group.push(stop);
    byName.set(name, group);
    const near = kd.nearest(x, y), metres = length(near, id);
    if (x >= bbox[0] && x <= bbox[2] && y >= bbox[1] && y <= bbox[3] && metres <= 1300) {
      const walk = metres / 1.32;
      arcs.push({ u: near, v: id, kind: WALK, name, metres, base: 1e3 * (walk + 160 + wait(line)) });
      arcs.push({ u: id, v: near, kind: WALK, name, metres, base: 1e3 * (walk + 140) });
    }
    return id;
  });
  services.push({ name: line, relation, color, ids });
  const speed = line === "\u5927\u5174\u673A\u573A\u7EBF" ? 88 : line === "22\u53F7\u7EBF" ? 65 : line === "\u9996\u90FD\u673A\u573A\u7EBF" ? 61 : ["\u4EA6\u5E84T1\u7EBF", "\u897F\u90CA\u7EBF"].includes(line) ? 26 : ["17\u53F7\u7EBF", "18\u53F7\u7EBF", "19\u53F7\u7EBF"].includes(line) ? 58 : 43;
  for (let i = 1; i < ids.length; i++) {
    const u = ids[i - 1], v = ids[i];
    const [metres, geometry] = shapes[i - 1] ?? [length(u, v) * 1.065, []];
    const base = metres * 3600 / speed + 28500;
    arcs.push({ u, v, kind: TRAIN, name: line, metres, base, speed, geometry });
    if (line !== "\u9996\u90FD\u673A\u573A\u7EBF")
      arcs.push({
        u: v,
        v: u,
        kind: TRAIN,
        name: line,
        metres,
        base,
        speed,
        geometry: geometry.slice().reverse()
      });
  }
}
var ring = [
  [116.22, 40.01],
  [116.4, 40.02],
  [116.53, 40],
  [116.54, 39.9],
  [116.52, 39.77],
  [116.39, 39.76],
  [116.23, 39.77],
  [116.21, 39.91]
];
var landmarks = [
  ...ring.map((p) => kd.nearest(...p)),
  ...["\u897F\u76F4\u95E8", "\u56FD\u8D38", "\u671B\u4EAC", "\u5317\u4EAC\u5357\u7AD9", "\u5317\u4EAC\u5927\u5B66\u4E1C\u95E8", "\u5317\u4EAC\u897F\u7AD9", "\u4E1C\u76F4\u95E8", "\u897F\u5355"].map(
    (n) => byName.get(n)[0].id
  )
];
var g = build(points, arcs, {
  roads,
  lines: services,
  stops,
  raw,
  timestamp,
  sha256,
  bbox,
  landmarks,
  components: parts.length,
  before: nodes.length,
  removedEdges
});
var table = makeLandmarks(g);
writeFileSync("data/meta.json", JSON.stringify(g.meta));
writeFileSync("data/graph.bin", g.encode());
writeFileSync("data/alt.bin", table);
console.log({
  roads,
  components: parts.length,
  removedEdges,
  stations: byName.size,
  platforms: stops.length,
  lines: new Set(lines.map((l) => l.name)).size,
  n: g.n,
  m: g.m,
  csr: g.bytes,
  alt: table.byteLength
});
