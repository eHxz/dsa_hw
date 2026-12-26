import { Graph, CHANGE, TRAIN, WALK, type Meta } from '../core/graph'
import { KDTree, type XY } from '../core/structure'
import { surfaceIndex, campuses } from '../core/places'
import { Model, describe, type Profile } from '../core/model'
import { search, flood, type Method } from '../core/search'
import { isochrone, meeting, stationAlternatives, type Route } from '../core/applications'
import { counterexample } from '../core/demo'

export type Tab = 'race' | 'yen' | 'iso' | 'meet'
export type Place = { name: string; xy: XY; school?: boolean; station?: boolean }
export type Request = {
  tab: Tab
  points: Place[]
  profile: Profile
  methods: Method[]
  objective: 'sum' | 'max'
  limit: number
}
export type Block = { name: string; closed: number[]; blocked: number[]; shape: XY[] }
type Pick = { xy: XY; tool: 'start' | 'end' | 'block' | 'stop'; mode: Profile['mode'] }
let g: Graph, model: Model, alt: Uint32Array, surface: KDTree, stations: KDTree
const groups = new Map<string, number[]>()
async function init() {
  const get = async (file: string) => {
    const r = await fetch('/data/' + file)
    if (!r.ok) throw Error('数据加载失败 ' + file)
    return r
  }
  const [meta, graph, table]: [Meta, ArrayBuffer, ArrayBuffer] = await Promise.all([
    get('meta.json').then((r) => r.json()),
    get('graph.bin').then((r) => r.arrayBuffer()),
    get('alt.bin').then((r) => r.arrayBuffer())
  ])
  g = new Graph(meta, graph)
  model = new Model(g)
  alt = new Uint32Array(table)
  if (alt.length !== meta.landmarks.length * 2 * g.n) throw Error('地标索引版本不匹配')
  surface = surfaceIndex(g)
  stations = new KDTree(
    g.x,
    g.y,
    meta.stops.map((s) => s.id)
  )
  for (const s of meta.stops) {
    if (!groups.has(s.name)) groups.set(s.name, [])
    groups.get(s.name)!.push(s.id)
  }
  const places: Place[] = campuses.map(([name, x, y]) => ({ name, xy: [x, y], school: true }))
  for (const [name, ids] of groups) places.push({ name, xy: g.point(ids[0]), station: true })
  return {
    places,
    lines: meta.lines.map((l) => {
      const path = [g.point(l.ids[0])]
      for (let i = 1; i < l.ids.length; i++) {
        const u = l.ids[i - 1],
          v = l.ids[i]
        for (let e = g.row[u]; e < g.row[u + 1]; e++)
          if (g.to[e] === v && g.kind[e] === TRAIN) path.push(...g.shape(e).slice(1))
      }
      return { name: l.name, color: l.color, path }
    }),
    n: g.n,
    m: g.m,
    bbox: meta.bbox
  }
}
export type Network = Awaited<ReturnType<typeof init>>
function stop(id: number) {
  return g.meta.stops[id - g.meta.roads]
}
function pick({ xy, tool, mode }: Pick): Block | Place {
  const nearest = stations.nearest(...xy)
  if (tool === 'stop') {
    const name = stop(nearest).name
    return { name: name + '站停运', closed: groups.get(name)!, blocked: [], shape: [g.point(nearest)] }
  }
  const id = surface.nearest(...xy)
  const [x, y] = xy
  const [w, s, e, n] = g.meta.bbox
  if (x < w || x > e || y < s || y > n) {
    if (tool === 'block') throw Error('五环数据框外仅提供轨道站点')
    return { name: stop(nearest).name, xy: g.point(nearest), station: true }
  }
  if (tool === 'block') {
    let best = Infinity,
      edge = -1
    // A click can be halfway along a long polyline. Compare segment projections.
    for (let i = 0; i < g.m; i++) {
      if (g.kind[i] >= TRAIN || (mode === 'bike' ? g.kind[i] <= 1 : g.kind[i] === 6)) continue
      const u = g.from[i],
        radius = g.metres[i] + Math.min(600, Math.sqrt(best))
      if (Math.abs(g.x[u] - x) * 85000 > radius || Math.abs(g.y[u] - y) * 111000 > radius) continue
      const path = g.shape(i)
      for (let j = 1; j < path.length; j++) {
        const [a, b] = path[j - 1],
          [c, d] = path[j]
        const X = (x - a) * 85200,
          Y = (y - b) * 111200,
          dx = (c - a) * 85200,
          dy = (d - b) * 111200
        const k = Math.max(0, Math.min(1, (X * dx + Y * dy) / (dx * dx + dy * dy || 1)))
        const dist = (X - k * dx) ** 2 + (Y - k * dy) ** 2
        if (dist < best) {
          best = dist
          edge = i
        }
      }
    }
    if (edge < 0) throw Error('附近没有可封闭道路')
    const blocked = [edge],
      v = g.to[edge]
    for (let i = g.row[v]; i < g.row[v + 1]; i++)
      if (g.to[i] === g.from[edge] && g.kind[i] === g.kind[edge]) blocked.push(i)
    return {
      name: (g.meta.names[g.label[edge]] || '路段 #' + edge) + '封闭',
      closed: [],
      blocked,
      shape: g.shape(edge)
    }
  }
  const street = g.meta.names[g.label[g.row[id]]]
  return { name: (street || '地图选点') + ' · ' + id, xy: g.point(id) }
}

function run(r: Request) {
  const { tab, points, profile, methods } = r
  const td = tab === 'race' && methods.includes('td')
  const p = td || tab === 'iso' || tab === 'meet' ? { ...profile, alpha: 1, beta: 0, gamma: 0 } : profile
  const snap = model.snapshot(p),
    w = snap.cost
  // Rail-only queries allow any platform at the named station. Select the
  // best pair before timing the algorithms so they race on identical inputs.
  const choices = points.map((place) => {
    if (p.mode === 'rail') {
      const name = place.station ? place.name : stop(stations.nearest(...place.xy)).name
      return groups.get(name)!
    }
    const id = surface.nearest(...place.xy)
    const [x, y] = place.xy,
      [l, b, h, t] = g.meta.bbox
    return place.station && (x < l || y < b || x > h || y > t) ? groups.get(place.name)! : [id]
  })
  let [s, t] = choices.map((a) => a[0])
  if (tab === 'race') {
    if (choices[0].length > 1 || choices[1].length > 1) {
      let best = Infinity
      for (const u of choices[0]) {
        const { d } = flood(g, w, [u])
        for (const v of choices[1])
          if (d[v] < best) {
            s = u
            t = v
            best = d[v]
          }
      }
    }
  }
  const starts = choices.map((c) => c[0])
  const pins = points.map((place, i) => {
    const id = tab === 'race' || tab === 'yen' ? (i ? t : s) : starts[i]
    return { ...place, name: id >= g.meta.roads ? stop(id).name : place.name, xy: g.point(id) }
  })
  if (pins.some((_, i) => choices[i].every((id) => p.closed.includes(id))))
    throw Error('起点或终点站已停运，请解除停站或更换站点')
  const routes: ReturnType<typeof pack>[] = []
  const races: { method: Method; expanded: number; scanned: number; ms: number; tree: Float32Array }[] =
    []
  let reach: Float32Array | undefined
  const counts = [0, 0, 0, 0]
  function pack(route: Route, dynamic = false) {
    const path: XY[] = [],
      steps: string[] = []
    const legs: {
      label: string
      ms: number
      metres: number
      via: string[]
      count: number
      first: number
      last: number
    }[] = []
    let elapsed = 0
    let last = ''
    for (const e of route.path) {
      const shape = g.shape(e)
      path.push(...(path.length ? shape.slice(1) : shape))
      const k = g.kind[e],
        name = g.meta.names[g.label[e]]
      const label =
        k === TRAIN
          ? name
          : k === WALK
            ? name + (g.to[e] >= g.meta.roads ? '进站' : '出站')
            : k === CHANGE
              ? name + '换乘'
              : p.mode === 'bike'
                ? '骑行'
                : '地面道路'
      if (label !== last) {
        steps.push(label)
        legs.push({
          label,
          ms: 0,
          metres: 0,
          via: [],
          count: 0,
          first: path.length - shape.length,
          last: 0
        })
      }
      const leg = legs.at(-1)!
      const duration = dynamic ? snap.dynamic(e, elapsed) : snap.time[e]
      elapsed += duration
      leg.ms += duration
      leg.metres += g.metres[e]
      leg.count++
      leg.last = path.length - 1
      if (k === TRAIN) {
        if (leg.via.length === 0) leg.via.push(stop(g.from[e]).name)
        leg.via.push(stop(g.to[e]).name)
      } else if (k === CHANGE) leg.via.push(stop(g.from[e]).line + ' → ' + stop(g.to[e]).line)
      else if (k === WALK) leg.via.push(g.to[e] >= g.meta.roads ? '步行、进站与候车' : '出站步行')
      else if (name && name !== leg.via.at(-1)) leg.via.push(name)
      last = label
    }
    return { path, steps, legs, cost: route.cost, ...describe(g, snap, route.path, dynamic) }
  }
  const begin = performance.now()
  if (tab === 'race') {
    for (const method of methods) {
      const start = performance.now()
      const res = search(g, w, s, t, method, {
        trace: true,
        scale: p.alpha,
        landmarks: alt,
        dynamic: snap.dynamic
      })
      const ms = performance.now() - start
      if (!isFinite(res.cost)) throw Error('当前条件下不可达，请检查封路、停站或出行方式')
      const tree = new Float32Array(res.tree.length * 4)
      res.tree.forEach((e, i) => {
        const u = g.from[e],
          v = g.to[e]
        tree[4 * i] = g.x[u]
        tree[4 * i + 1] = g.y[u]
        tree[4 * i + 2] = g.x[v]
        tree[4 * i + 3] = g.y[v]
      })
      races.push({ method, expanded: res.expanded, scanned: res.scanned, ms, tree })
      routes.push(pack(res, method === 'td'))
    }
  } else if (tab === 'yen') {
    for (const route of stationAlternatives(g, w, choices[0], choices[1], 3, alt, p.alpha))
      routes.push(pack(route))
    if (!routes.length) throw Error('无可达路线，请更换起终点或解除限制')
  } else if (tab === 'iso') {
    const d = isochrone(g, snap.time, choices.flat(), r.limit)
    const a: number[] = []
    for (let i = 0; i < d.length; i++)
      if (isFinite(d[i])) {
        const band = Math.max(0, Math.ceil(d[i] / 900000) - 1)
        counts[band]++
        a.push(g.x[i], g.y[i], band)
      }
    reach = new Float32Array(a)
  } else {
    const result = meeting(
      g,
      snap.time,
      choices,
      g.meta.stops.map((x) => x.id),
      r.objective
    )
    if (!result) throw Error('找不到所有人都能抵达的站点')
    pins.push({ name: stop(result.target).name, xy: g.point(result.target) })
    for (const [i, route] of result.routes.entries()) {
      pins[i].xy = g.point(route.source)
      routes.push(pack(route))
    }
  }
  return { tab, routes, races, pins, reach, counts, elapsed: performance.now() - begin }
}
export type Answer = ReturnType<typeof run>
self.onmessage = async ({ data: { id, type, body } }) => {
  try {
    const result =
      type === 'init'
        ? await init()
        : type === 'pick'
          ? pick(body)
          : type === 'demo'
            ? counterexample(body)
            : run(body)
    const transfer: ArrayBufferLike[] = []
    if ('races' in result) {
      for (const a of result.races) transfer.push(a.tree.buffer)
      if (result.reach) transfer.push(result.reach.buffer)
    }
    self.postMessage({ id, result }, { transfer: transfer as ArrayBuffer[] })
  } catch (e) {
    self.postMessage({ id, error: (e as Error).message })
  }
}
