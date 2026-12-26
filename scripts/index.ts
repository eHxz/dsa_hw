import { readFileSync, writeFileSync } from 'node:fs'
import { tarjan, KDTree, distance, type XY } from '../core/structure'
import { build, TRAIN, WALK, CHANGE, type Stop, type Arc, type Service } from '../core/graph'
import { makeLandmarks } from '../core/search'

type Road = [number, number, number, number, number, number, number, number, string, XY[], number]
type Line = {
  name: string
  relation: number
  color: string
  stops: [string, number, number][]
  shapes: ([number, XY[]] | null)[]
}
const {
  nodes,
  edges,
  lines,
  raw,
  timestamp,
  bbox,
  sha256
}: {
  nodes: XY[]
  edges: Road[]
  lines: Line[]
  raw: number
  timestamp: string
  bbox: number[]
  sha256: string
} = JSON.parse(readFileSync('raw/roads.json', 'utf8'))
const adj: number[][] = nodes.map(() => [])
for (const [u, v] of edges) adj[u].push(v)
const parts = tarjan(adj),
  main = parts.reduce((a, b) => (a.length > b.length ? a : b)).sort((a, b) => a - b)
const remap = new Int32Array(nodes.length).fill(-1)
main.forEach((id, i) => (remap[id] = i))
const points = main.map((i) => nodes[i]),
  roads = points.length,
  arcs: Arc[] = []
const accessible = new Set<number>()
for (const [a, b, kind, metres, speed, signals, lanes, layer, name, geometry, flags] of edges) {
  const u = remap[a],
    v = remap[b]
  if (u < 0 || v < 0) continue
  const base = (3600 * metres) / speed + signals * 15000
  arcs.push({ u, v, kind, metres, base, name, geometry, lanes, layer, signals, speed, flags })
  if (kind >= 2 && kind < 6 && layer === 0 && !(flags & 7)) {
    accessible.add(u)
    accessible.add(v)
  }
}
const removedEdges = edges.length - arcs.length
const kd = new KDTree(
  points.map((p) => p[0]),
  points.map((p) => p[1]),
  [...accessible]
)
const services: Service[] = [],
  stops: Stop[] = [],
  byName = new Map<string, Stop[]>()
const length = (a: number, b: number) => distance(...points[a], ...points[b])
const wait = (line: string) => (line.includes('机场') ? 240 : 90)
const major = new Set(['西直门', '国贸', '东直门', '望京西', '木樨地'])
for (const { name: line, relation, color, stops: seq, shapes } of lines) {
  const ids = seq.map(([name, x, y]) => {
    const group = byName.get(name) ?? []
    const same = group.find((s) => s.line === line)
    if (same) return same.id
    const id = points.length
    points.push([x, y])
    const stop = { name, line, id, color }
    stops.push(stop)
    for (const other of group) {
      const metres = length(id, other.id)
      if (metres > 1000) throw Error('同名异站 ' + name)
      const time = Math.max(metres / 1.25, major.has(name) ? 330 : 175)
      for (const [a, b] of [
        [stop, other],
        [other, stop]
      ])
        arcs.push({ u: a.id, v: b.id, kind: CHANGE, name, metres, base: 1000 * (time + wait(b.line)) })
    }
    group.push(stop)
    byName.set(name, group)
    const near = kd.nearest(x, y),
      metres = length(near, id)
    if (x >= bbox[0] && x <= bbox[2] && y >= bbox[1] && y <= bbox[3] && metres <= 1300) {
      const walk = metres / 1.32
      arcs.push({ u: near, v: id, kind: WALK, name, metres, base: 1000 * (walk + 160 + wait(line)) })
      arcs.push({ u: id, v: near, kind: WALK, name, metres, base: 1000 * (walk + 140) })
    }
    return id
  })
  services.push({ name: line, relation, color, ids })
  const speed =
    line === '大兴机场线'
      ? 88
      : line === '22号线'
        ? 65
        : line === '首都机场线'
          ? 61
          : ['亦庄T1线', '西郊线'].includes(line)
            ? 26
            : ['17号线', '18号线', '19号线'].includes(line)
              ? 58
              : 43
  for (let i = 1; i < ids.length; i++) {
    const u = ids[i - 1],
      v = ids[i]
    const [metres, geometry] = shapes[i - 1] ?? [length(u, v) * 1.065, []]
    const base = (metres * 3600) / speed + 28500
    arcs.push({ u, v, kind: TRAIN, name: line, metres, base, speed, geometry })
    if (line !== '首都机场线')
      arcs.push({
        u: v,
        v: u,
        kind: TRAIN,
        name: line,
        metres,
        base,
        speed,
        geometry: geometry.slice().reverse()
      })
  }
}
const ring: XY[] = [
  [116.22, 40.01],
  [116.4, 40.02],
  [116.53, 40],
  [116.54, 39.9],
  [116.52, 39.77],
  [116.39, 39.76],
  [116.23, 39.77],
  [116.21, 39.91]
]
const landmarks = [
  ...ring.map((p) => kd.nearest(...p)),
  ...['西直门', '国贸', '望京', '北京南站', '北京大学东门', '北京西站', '东直门', '西单'].map(
    (n) => byName.get(n)![0].id
  )
]
const g = build(points, arcs, {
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
})
const table = makeLandmarks(g)
writeFileSync('data/meta.json', JSON.stringify(g.meta))
writeFileSync('data/graph.bin', g.encode())
writeFileSync('data/alt.bin', table)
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
})
