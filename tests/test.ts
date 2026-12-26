import { surfaceIndex } from '../core/places'
import assert from 'node:assert/strict'
import { Graph, build, TRAIN, CHANGE, WALK } from '../core/graph'
import { counterexample } from '../core/demo'
import { Heap, KDTree, tarjan, type XY } from '../core/structure'
import { search, flood, makeLandmarks, lower, type Weights } from '../core/search'
import { meeting, isochrone, yen, stationAlternatives } from '../core/applications'
import { Model, defaults, describe } from '../core/model'
import { load, random } from './load'

const rng = random(20261226)
function costOf(g: Graph, w: Weights, s: number, t: number, path: number[]) {
  let x = s,
    cost = 0
  const seen = new Set([s])
  for (const e of path) {
    assert.equal(g.from[e], x)
    x = g.to[e]
    assert(!seen.has(x))
    seen.add(x)
    cost += w[e]
  }
  assert.equal(x, t)
  return cost
}

function toy(n: number, arcs: number[][], points?: XY[]) {
  return build(
    points ?? Array.from({ length: n }, () => [0, 0]),
    arcs.map(([u, v, base]) => ({ u, v, base, metres: 0, kind: 0 }))
  )
}
// Independent exponential DFS. Also supports a time-dependent oracle.
function enumerate(g: Graph, s: number, t: number, edge = (e: number, _elapsed: number) => g.base[e]) {
  const results: number[] = [],
    seen = new Set<number>()
  function go(u: number, d: number) {
    if (u === t) {
      results.push(d)
      return
    }
    seen.add(u)
    for (let i = g.row[u]; i < g.row[u + 1]; i++) if (!seen.has(g.to[i])) go(g.to[i], d + edge(i, d))
    seen.delete(u)
  }
  go(s, 0)
  return results.sort((a, b) => a - b)
}

const heap = new Heap(),
  keys = Array.from({ length: 1000 }, () => Math.floor(rng() * 100))
keys.forEach((k, i) => heap.push(i, k))
for (const k of [...keys].sort((a, b) => a - b)) assert.equal(keys[heap.pop()], k)
assert.equal(heap.key, Infinity)
assert.deepEqual(
  tarjan([[1], [0, 2], [3], [2], []]).map((a) => a.sort()),
  [[2, 3], [0, 1], [4]]
)
assert.equal(tarjan(Array.from({ length: 60000 }, (_, i) => [(i + 1) % 60000]))[0].length, 60000)
const first = toy(4, [
  [0, 1, 1],
  [1, 3, 99],
  [0, 2, 10],
  [2, 3, 10]
])
assert.equal(search(first, first.base, 0, 3, 'bi').cost, 20)
assert.equal(counterexample(1).weighted, 9)
assert.equal(counterexample(3).weighted, 10)
assert.throws(() => search(first, first.base, -1, 0))
assert.throws(() => search(first, first.base, 0, 4))
assert.throws(() => search(first, first.base, 0, 1, 'alt'))
assert.throws(() => meeting(first, first.base, [0, 0, 1], [2], 'sum'))
assert.deepEqual(yen(first, first.base, 3, 0), [])
assert.equal(search(first, first.base, 2, 2).cost, 0)
assert.equal(search(first, first.base, 0, 3, 'bi', { blocked: new Set([0, 1]) }).cost, Infinity)
assert.equal(meeting(first, first.base, [0, 1, 2], [0], 'sum'), null)
const fair = toy(5, [
  [0, 3, 1],
  [1, 3, 1],
  [2, 3, 10],
  [0, 4, 5],
  [1, 4, 5],
  [2, 4, 5]
])
assert.equal(meeting(fair, fair.base, [0, 1, 2], [3, 4], 'sum')?.target, 3)
assert.equal(meeting(fair, fair.base, [0, 1, 2], [3, 4], 'max')?.target, 4)
assert.equal(isochrone(fair, fair.base, [0, 1], 1 / 60000)[3], 1)
assert.equal(isochrone(fair, fair.base, [0, 1], 1 / 60000)[4], Infinity)
const interchange = toy(7, [
  [0, 3, 3],
  [0, 3, 11],
  [0, 1, 1],
  [1, 4, 4],
  [1, 3, 9],
  [3, 4, 1],
  [2, 4, 2],
  [5, 4, 2]
])
assert.deepEqual(
  stationAlternatives(interchange, interchange.base, [0, 1], [3, 4]).map((r) => r.cost),
  [3, 4, 9]
)
assert.deepEqual(stationAlternatives(interchange, interchange.base, [0, 1], [1, 0]), [
  { cost: 0, path: [] }
])
const group = meeting(interchange, interchange.base, [[0, 1], 2, 5], [4], 'max')
assert.equal(group?.routes[0].cost, 4)
assert.deepEqual(
  group?.routes.map((r) => r.cost),
  [4, 2, 2]
)
assert.throws(() => meeting(interchange, interchange.base, [[0, 1], 1, 5], [4], 'sum'))
console.log('PASS alternative ranking across platforms and multi-platform meeting')

for (let trial = 0; trial < 200; trial++) {
  const arcs: number[][] = []
  for (let u = 0; u < 7; u++)
    for (let v = 0; v < 7; v++) if (u !== v && rng() < 0.32) arcs.push([u, v, 1 + Math.floor(rng() * 9)])
  arcs.push([0, 1, 3], [0, 1, 4])
  const g = toy(7, arcs),
    expected = enumerate(g, 0, 6)
  for (const method of ['dijkstra', 'astar', 'bi'] as const)
    assert.equal(search(g, g.base, 0, 6, method).cost, expected[0] ?? Infinity)
  const actual = yen(g, g.base, 0, 6)
  assert.deepEqual(
    actual.map((r) => costOf(g, g.base, 0, 6, r.path)),
    expected.slice(0, 3)
  )
  assert.equal(new Set(actual.map((r) => r.path.join(','))).size, actual.length)
  const dynamic = (e: number, t: number) => g.base[e] + Math.max(0, 10 - Math.floor(t / 2))
  assert.equal(
    search(g, g.base, 0, 6, 'td', { dynamic }).cost,
    enumerate(g, 0, 6, dynamic)[0] ?? Infinity
  )
}
console.log(
  'PASS heap, iterative SCC, boundary cases, A* counterexample, 200 exhaustive multigraphs including Yen and FIFO TD'
)
const { g, landmarks } = load()
const probe = build(
  [
    [116, 40],
    [116.1, 40]
  ],
  [
    {
      u: 0,
      v: 1,
      kind: 3,
      metres: 9000,
      base: 900000,
      geometry: [[116.05, 40]],
      name: '测试',
      speed: 36,
      lanes: 4,
      layer: -1,
      signals: 2,
      flags: 2
    }
  ]
)
assert.deepEqual(new Graph(probe.meta, probe.encode().buffer), probe)
assert.equal(g.offset[g.m], g.meta.bends)
assert(g.kind.every((k) => k <= 9) && g.label.every((k) => k < g.meta.names.length))
assert(g.base.every((x, i) => x >= 15000 * g.signals[i]))
assert.equal(g.meta.stops.length, g.n - g.meta.roads)
assert.equal(g.row[g.n], g.m)
assert.equal(g.back[g.n], g.m)
assert.equal(new Set(g.rev).size, g.m)
assert.equal(tarjan(g.adjacency().map((a) => a.map((e) => g.to[e]))).length, 1)
assert.deepEqual(makeLandmarks(g), landmarks)
const model = new Model(g),
  kd = new KDTree(g.x, g.y, Array.from(g.x.keys()))
assert.throws(() => model.snapshot({ ...defaults, beta: -1 }))
for (let i = 0; i < 100; i++) {
  const x = 116.2 + rng() * 0.35,
    y = 39.75 + rng() * 0.28
  let best = Infinity,
    id = -1
  for (let u = 0; u < g.n; u++) {
    const d = ((g.x[u] - x) * 85200) ** 2 + ((g.y[u] - y) * 111200) ** 2
    if (d < best) {
      best = d
      id = u
    }
  }
  assert.equal(kd.nearest(x, y), id)
}
const snap = model.snapshot(defaults)
assert.equal(g.meta.lines.find((l) => l.name === '18号线')?.ids.length, 11)
assert.equal(g.meta.lines.find((l) => l.name === '22号线')?.ids.length, 20)
const rail = model.snapshot({ ...defaults, mode: 'rail' })
const station = (name: string, line: string) =>
  g.meta.stops.find((p) => p.line === line && p.name === name)!.id
const home = station('北京大学东门', '4号线'),
  office = station('国贸', '1号线')
const commute = search(g, rail.time, home, office)
assert.equal(commute.path.filter((e) => g.kind[e] === CHANGE).length, 1)
assert(commute.path.every((e) => g.kind[e] === TRAIN || g.kind[e] === CHANGE))
for (const [name, line] of [
  ['红庙', '14号线'],
  ['管庄', '1号线'],
  ['运河商务区', '6号线'],
  ['北运河东', '6号线']
]) {
  const a = station(name, line),
    b = station(name, '22号线')
  assert(g.adjacency()[a].some((e) => g.to[e] === b && g.kind[e] === CHANGE))
}
const mid = commute.path[0]
const shut = model.snapshot({ ...defaults, mode: 'rail', blocked: [mid] })
assert(!search(g, shut.time, home, office).path.includes(mid))
assert.equal(
  search(g, model.snapshot({ ...defaults, closed: [home] }).time, home, office).cost,
  Infinity
)
const alternate = yen(g, rail.time, home, office, 3, landmarks)
assert.equal(alternate.length, 3)
assert.equal(alternate[0].cost, commute.cost)
for (const r of alternate) assert.equal(costOf(g, rail.time, home, office, r.path), r.cost)
const multi = isochrone(g, snap.time, [home, office], 45)
const orig = flood(g, snap.time, [home]).d,
  dest = flood(g, snap.time, [office]).d
for (let u = 0; u < g.n; u++) {
  const min = Math.min(orig[u], dest[u])
  assert.equal(multi[u], min > 2700000 ? Infinity : min)
}
assert(g.kind.some((k, e) => k === WALK && g.to[e] === home))
console.log(
  'PASS rail coverage, interchange edges, closures, real Yen, multi-source vs two independent floods'
)
for (let u = 0; u < g.n; u++) {
  for (let j = g.back[u]; j < g.back[u + 1]; j++) assert.equal(g.to[g.rev[j]], u)
  for (let e = g.row[u]; e < g.row[u + 1]; e++) {
    assert.equal(g.from[e], u)
    assert(g.base[e] >= lower(g, u, g.to[e]))
    for (const t of [18, 10056, g.n - 1])
      assert(lower(g, u, t, landmarks) <= g.base[e] + lower(g, g.to[e], t, landmarks))
    for (const time of [-1, 0, 1, 3600000, 5399999, 36000000])
      assert(snap.dynamic(e, time) <= 1 + snap.dynamic(e, time + 1))
  }
}
console.log(
  'PASS reverse CSR, strong connectivity, ALT rebuild and consistency, all-edge FIFO samples, KD vs scan'
)
let count = 0,
  noPath = 0
for (let i = 0; i < 20; i++) {
  const p = {
    ...defaults,
    alpha: [0.5, 1, 1.5][i % 3],
    beta: (i % 4) / 4,
    gamma: i % 3,
    minute: 360 + Math.floor(rng() * 840),
    mode: (['mixed', 'road', 'bike', 'mixed'] as const)[i % 4],
    blocked: [Math.floor(rng() * g.m)],
    closed: [Math.floor(rng() * g.n)]
  }
  const { cost } = model.snapshot(p)
  for (let j = 0; j < 50; j++) {
    const s = Math.floor(rng() * g.n),
      t = Math.floor(rng() * g.n)
    const oracle = search(g, cost, s, t)
    if (!isFinite(oracle.cost)) noPath++
    for (const method of ['astar', 'bi', 'alt'] as const) {
      const r = search(g, cost, s, t, method, { scale: p.alpha, landmarks })
      assert.equal(r.cost, oracle.cost, JSON.stringify({ s, t, method, p }))
      if (isFinite(r.cost)) assert.equal(costOf(g, cost, s, t, r.path), r.cost)
    }
    count++
  }
}
console.log('PASS seeded pairs', count, 'including unreachable', noPath)
const surface = surfaceIndex(g),
  s = surface.nearest(116.31, 39.99),
  t = surface.nearest(116.46, 39.91)
const td = search(g, snap.time, s, t, 'td', { dynamic: snap.dynamic })
assert.equal(td.cost, describe(g, snap, td.path, true).ms)
assert(isFinite(td.cost))
console.log('PASS TD reconstructed arrival', td.cost)
