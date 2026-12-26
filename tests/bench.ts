import { surfaceIndex } from '../core/places'
import { writeFileSync, readFileSync } from 'node:fs'
import { cpus } from 'node:os'
import { load, random } from './load'
import { KDTree, type XY } from '../core/structure'
import { Model, defaults, describe } from '../core/model'
import { search, flood, type Method } from '../core/search'
import { yen } from '../core/applications'
import { scenarios } from './scenarios'
import { chart } from './chart'

const { g, landmarks } = load(),
  rng = random(268),
  model = new Model(g)
const snap = model.snapshot(defaults)
const ids = Array.from({ length: g.meta.roads }, (_, i) => i)
const tree = new KDTree(g.x, g.y, ids)
const pairs = Array.from({ length: 110 }, () => [
  ids[Math.floor(rng() * ids.length)],
  ids[Math.floor(rng() * ids.length)]
])
function stats(values: number[]) {
  const sorted = values.slice().sort((a, b) => a - b)
  return {
    mean: +(values.reduce((s, x) => s + x, 0) / values.length).toFixed(4),
    median: +sorted[Math.floor(values.length / 2)].toFixed(4),
    p95: +sorted[Math.ceil(0.95 * values.length) - 1].toFixed(4)
  }
}
let checksum = 0
function measure(fn: () => number, n = 100) {
  const a: number[] = []
  for (let i = 0; i < n + 10; i++) {
    const start = performance.now()
    checksum += fn()
    if (i >= 10) a.push(performance.now() - start)
  }
  return stats(a)
}
const methods: Method[] = ['dijkstra', 'astar', 'bi', 'alt', 'td']
const paths = methods.map((method) => {
  const ms: number[] = [],
    expanded: number[] = [],
    scan: number[] = []
  for (const [i, [s, t]] of pairs.entries()) {
    const start = performance.now()
    const r = search(g, snap.time, s, t, method, { trace: true, landmarks, dynamic: snap.dynamic })
    const elapsed = performance.now() - start
    if (i >= 10) {
      ms.push(elapsed)
      expanded.push(r.expanded)
      scan.push(r.scanned)
    }
  }
  return { method, ms: stats(ms), expanded: stats(expanded), scanned: stats(scan) }
})
const qs: XY[] = pairs.map(([s, t]) => [g.x[s], g.y[t]])
let i = 0
const kd = measure(() => tree.nearest(...qs[i++]))
i = 0
const scan = measure(() => {
  const [x, y] = qs[i++]
  let best = Infinity,
    id = -1
  for (const u of ids) {
    const sq = ((g.x[u] - x) * 85200) ** 2 + ((g.y[u] - y) * 111200) ** 2
    if (sq < best) {
      best = sq
      id = u
    }
  }
  return id
})
const gc = globalThis.gc
gc?.()
const mem = process.memoryUsage().heapUsed
const adj = g.adjacency(),
  rev = g.adjacency(true)
gc?.()
const heapDelta = gc ? process.memoryUsage().heapUsed - mem : null
const csr = measure(() => {
  let sum = 0
  for (let u = 0; u < g.n; u++) {
    for (let e = g.row[u]; e < g.row[u + 1]; e++) sum += g.base[e]
    for (let j = g.back[u]; j < g.back[u + 1]; j++) sum += g.base[g.rev[j]]
  }
  return sum
})
const list = measure(() => {
  let sum = 0
  for (let u = 0; u < g.n; u++) {
    for (const e of adj[u]) sum += g.base[e]
    for (const e of rev[u]) sum += g.base[e]
  }
  return sum
})
const csrBytes = g.row.byteLength + g.back.byteLength + g.rev.byteLength
const rail = model.snapshot({ ...defaults, mode: 'rail' })
const refs: [string, string, number, string][] = JSON.parse(readFileSync('tests/routes.json', 'utf8'))
const station = (name: string) => g.meta.stops.filter((x) => x.name === name).map((x) => x.id)
const comparisons = refs.map(([a, b, ref, url]) => {
  const { d } = flood(g, rail.time, station(a))
  const estimate = +(Math.min(...station(b).map((t) => d[t])) / 60000).toFixed(2)
  if (!Number.isFinite(estimate)) throw Error(a + ' → ' + b)
  return { a, b, ref, estimate, error: +(estimate - ref).toFixed(2), url }
})
const mae = stats(comparisons.map((x) => Math.abs(x.error))).mean
const mape = stats(comparisons.map((x) => (Math.abs(x.error) * 100) / x.ref)).mean
const surface = surfaceIndex(g),
  s = surface.nearest(116.31, 39.99),
  t = surface.nearest(116.46, 39.91)
const example = methods.map((method) => {
  const r = search(g, snap.time, s, t, method, { landmarks, dynamic: snap.dynamic })
  return { method, cost: r.cost, expanded: r.expanded, ...describe(g, snap, r.path, method === 'td') }
})
const top3 = yen(g, snap.time, s, t, 3, landmarks).map((r) => r.cost)
chart(paths)
const report = {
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
}
writeFileSync('docs/benchmark.json', JSON.stringify(report, null, 2) + '\n')
console.table(paths.map((x) => ({ method: x.method, ...x.ms, expanded: x.expanded.mean })))
console.log({ kd, scan, csr, list, csrBytes, heapDelta, mae, mape, s, t, top3 })
console.table(example)
console.table(comparisons.map(({ url, ...rest }) => rest))
