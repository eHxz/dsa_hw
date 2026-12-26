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

export function isochrone(g: Graph, w: Weights, sources: number[], minutes = 60) {
  if (!sources.length || !Number.isFinite(minutes) || minutes < 0) throw RangeError('出发点或时限无效')
  return flood(g, w, sources, minutes * 60000).d
}

export function meeting(
  g: Graph,
  w: Weights,
  sources: number[],
  candidates: number[],
  objective: 'sum' | 'max'
) {
  if (sources.length < 3 || sources.length > 5 || new Set(sources).size !== sources.length)
    throw RangeError('请选择 3–5 个不同起点')
  const trees = sources.map((s) => flood(g, w, [s]))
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
    routes: trees.map((r, i) => ({ cost: r.d[target], path: recover(g, r.prev, sources[i], target) }))
  }
}
