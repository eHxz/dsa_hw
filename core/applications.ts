import { Graph } from './graph'
import { Heap } from './structure'
import { flood, recover, search, type Weights } from './search'

export type Route = { cost: number; path: number[] }
/** Yen's loopless paths. Prefix comparisons use edge IDs to retain parallel
 * arcs. The candidate heap survives each round. No change to the CSR. */
export function yen(
  g: Graph,
  w: Weights,
  s: number,
  t: number,
  k = 3,
  landmarks?: Uint32Array,
  scale = 1
) {
  const shortest = (u: number, blocked?: Set<number>, banned?: Set<number>) =>
    search(g, w, u, t, landmarks ? 'alt' : 'dijkstra', { landmarks, scale, blocked, banned })
  const first = shortest(s)
  if (k <= 0 || !Number.isFinite(first.cost)) return []
  const picked: Route[] = [{ cost: first.cost, path: first.path }]
  const seen = new Set([first.path.join(',')]),
    q = new Heap(),
    pool: Route[] = []
  while (picked.length < k) {
    const last = picked[picked.length - 1].path,
      banned = new Set<number>()
    let u = s,
      base = 0
    for (let i = 0; i < last.length; i++) {
      const root = last.slice(0, i),
        blocked = new Set<number>()
      for (const r of picked)
        if (r.path.length > i && root.every((e, j) => e === r.path[j])) blocked.add(r.path[i])
      const tail = shortest(u, blocked, banned)
      if (Number.isFinite(tail.cost)) {
        const path = root.concat(tail.path),
          key = path.join(',')
        if (!seen.has(key)) {
          seen.add(key)
          q.push(pool.length, base + tail.cost)
          pool.push({ path, cost: base + tail.cost })
        }
      }
      banned.add(u)
      base += w[last[i]]
      u = g.to[last[i]]
    }
    if (!q.length) break
    picked.push(pool[q.pop()])
  }
  return picked
}

/** A station can offer several departure/arrival platforms. No fourth path
 * for one pair can precede all three cheaper paths for that same pair.
 * Exclude transfers inside the origin/destination, where a passenger may
 * already choose the desired platform at zero cost. */
export function stationAlternatives(
  g: Graph,
  w: Weights,
  origins: number[],
  goals: number[],
  k = 3,
  landmarks?: Uint32Array,
  scale = 1
): Route[] {
  if (k <= 0) return []
  if (origins.length === 1 && goals.length === 1)
    return yen(g, w, origins[0], goals[0], k, landmarks, scale)
  const from = new Set(origins),
    to = new Set(goals)
  if (origins.some((id) => to.has(id))) return [{ path: [], cost: 0 }]
  const restricted = Float64Array.from(w)
  for (const u of from) for (let j = g.back[u]; j < g.back[u + 1]; j++) restricted[g.rev[j]] = Infinity
  for (const u of to) for (let e = g.row[u]; e < g.row[u + 1]; e++) restricted[e] = Infinity
  const paths: Route[] = []
  for (const u of from) for (const v of to) paths.push(...yen(g, restricted, u, v, k, landmarks, scale))
  return paths.sort((a, b) => a.cost - b.cost).slice(0, k)
}

export function isochrone(g: Graph, w: Weights, sources: number[], minutes = 60) {
  if (!sources.length || !Number.isFinite(minutes) || minutes < 0) throw RangeError('出发点或时限无效')
  return flood(g, w, sources, minutes * 60000).d
}

export function meeting(
  g: Graph,
  w: Weights,
  sources: (number | number[])[],
  candidates: number[],
  objective: 'sum' | 'max'
) {
  const groups = sources.map((s) => (typeof s === 'number' ? [s] : [...new Set(s)]))
  if (
    sources.length < 3 ||
    sources.length > 5 ||
    groups.some((s) => !s.length) ||
    new Set(groups.flat()).size !== groups.flat().length
  )
    throw RangeError('请选择 3–5 个不同起点')
  const trees = groups.map((s) => flood(g, w, s))
  let best = Infinity,
    tie = Infinity,
    winner = -1
  for (const u of candidates) {
    const times = trees.map((r) => r.d[u]),
      sum = times.reduce((a, b) => a + b, 0),
      max = Math.max(...times)
    const [p, q] = objective === 'sum' ? [sum, max] : [max, sum]
    if (p < best || (p === best && q < tie)) {
      winner = u
      best = p
      tie = q
    }
  }
  if (winner < 0) return null
  const target = winner
  return {
    target,
    score: best,
    routes: trees.map((r) => {
      let source = target
      while (r.prev[source] !== -1) source = g.from[r.prev[source]]
      return { source, cost: r.d[target], path: recover(g, r.prev, source, target) }
    })
  }
}
