import { Graph, MAX_SPEED } from './graph'
import { Heap } from './structure'

export type Weights = ArrayLike<number>
export type Method = 'dijkstra' | 'astar' | 'bi' | 'alt' | 'td'
export type Result = {
  cost: number
  path: number[]
  expanded: number
  scanned: number
  tree: number[]
  visits: number[]
}
export type Options = {
  scale?: number
  landmarks?: Uint32Array
  trace?: boolean
  dynamic?: (e: number, elapsed: number) => number
  blocked?: Set<number>
  banned?: Set<number>
  factor?: number
}
function empty(): Result {
  return { cost: Infinity, path: [], expanded: 0, scanned: 0, tree: [], visits: [] }
}

function check(g: Graph, u: number) {
  if (!Number.isInteger(u) || u < 0 || u >= g.n) throw RangeError('顶点越界')
}
export function recover(g: Graph, prev: Int32Array, s: number, t: number) {
  const path: number[] = []
  for (let v = t; v !== s;) {
    const e = prev[v]
    if (e < 0 || path.length >= g.n) throw Error('路径前驱链异常')
    path.push(e)
    v = g.from[e]
  }
  return path.reverse()
}

/** Single pass for multiple sources. A radius cut is valid because weights
 * are non-negative. Reversed mode computes d(u, landmark) on directed roads. */
export function flood(g: Graph, w: Weights, starts: number[], limit = Infinity, reverse = false) {
  const d = new Float64Array(g.n).fill(Infinity),
    q = new Heap()
  const prev = new Int32Array(g.n).fill(-1)
  for (const u of new Set(starts)) {
    check(g, u)
    d[u] = 0
    q.push(u, 0)
  }
  const row = reverse ? g.back : g.row
  while (q.length) {
    const k = q.key,
      u = q.pop()
    if (k !== d[u]) continue
    for (let i = row[u]; i < row[u + 1]; i++) {
      const e = reverse ? g.rev[i] : i,
        v = reverse ? g.from[e] : g.to[e],
        nd = k + w[e]
      if (nd <= limit && nd < d[v]) {
        d[v] = nd
        prev[v] = e
        q.push(v, nd)
      }
    }
  }
  return { d, prev }
}

export function makeLandmarks(g: Graph) {
  const table = new Uint32Array(g.n * 2 * g.meta.landmarks.length)
  let p = 0
  for (const l of g.meta.landmarks)
    for (const rev of [false, true]) {
      const { d } = flood(g, g.base, [l], Infinity, rev)
      for (const x of d) {
        if (x >= 4294967295) throw Error('ALT requires a connected graph and uint32 distances')
        table[p++] = x
      }
    }
  return table
}

export function lower(g: Graph, u: number, t: number, table?: Uint32Array) {
  if (!table) return (g.metresBetween(u, t) * 1000) / MAX_SPEED
  let best = 0
  for (let p = 0; p < table.length; p += 2 * g.n) {
    // d(L,t)-d(L,u) and d(u,L)-d(t,L); absolute differences would be unsafe.
    best = Math.max(best, table[p + t] - table[p + u], table[p + g.n + u] - table[p + g.n + t])
  }
  return best
}

export function search(
  g: Graph,
  w: Weights,
  s: number,
  t: number,
  method: Method = 'dijkstra',
  o: Options = {}
): Result {
  check(g, s)
  check(g, t)
  if (o.banned?.has(s) || o.banned?.has(t)) return empty()
  if (method === 'bi') return bidirectional(g, w, s, t, o)
  if (method === 'td' && !o.dynamic) throw Error('缺少动态权值')
  if (method === 'alt' && (!o.landmarks?.length || o.landmarks.length % (2 * g.n)))
    throw Error('ALT 索引不匹配')
  const scale = method === 'dijkstra' || method === 'td' ? 0 : (o.scale ?? 1) * (o.factor ?? 1)
  const table = method === 'alt' ? o.landmarks : undefined
  const q = new Heap(),
    d = new Float64Array(g.n).fill(Infinity),
    done = new Uint8Array(g.n)
  const prev = new Int32Array(g.n).fill(-1),
    r = empty()
  q.push(s, 0)
  d[s] = 0
  while (q.length) {
    const u = q.pop()
    if (done[u]) continue
    done[u] = 1
    r.expanded++
    if (o.trace && u !== s) r.tree.push(prev[u])
    if (u === t) {
      r.cost = d[t]
      r.path = recover(g, prev, s, t)
      break
    }
    for (let e = g.row[u]; e < g.row[u + 1]; e++) {
      r.scanned++
      if (o.trace) r.visits.push(e)
      const v = g.to[e]
      if (done[v] || o.blocked?.has(e) || o.banned?.has(v)) continue
      const nd = d[u] + (method === 'td' ? o.dynamic!(e, d[u]) : w[e])
      if (nd < d[v]) {
        d[v] = nd
        prev[v] = e
        q.push(v, nd + (scale ? scale * lower(g, v, t, table) : 0))
      }
    }
  }
  return r
}

function bidirectional(g: Graph, w: Weights, s: number, t: number, o: Options) {
  const r = empty()
  if (s === t) {
    r.cost = 0
    r.expanded = 1
    return r
  }
  function side(u: number, k: number) {
    const d = new Float64Array(g.n).fill(Infinity),
      q = new Heap()
    d[u] = 0
    q.push(u, k)
    return { d, q, done: new Uint8Array(g.n), prev: new Int32Array(g.n).fill(-1) }
  }
  // Complementary potentials cancel at the join. Both queues store original
  // distances +/- p (no constant offset). A first intersection is only an upper bound.
  const cache = new Float64Array(g.n).fill(NaN)
  const potential = (u: number) =>
    Number.isNaN(cache[u])
      ? (cache[u] = ((o.scale ?? 1) * (lower(g, u, t) - lower(g, s, u))) / 2)
      : cache[u]
  const f = side(s, potential(s)),
    b = side(t, -potential(t))
  let join = -1
  while (f.q.length && b.q.length && f.q.key + b.q.key < r.cost) {
    const rev = b.q.key < f.q.key,
      A = rev ? b : f,
      B = rev ? f : b,
      row = rev ? g.back : g.row
    const u = A.q.pop()
    if (A.done[u]) continue
    A.done[u] = 1
    r.expanded++
    if (o.trace && A.prev[u] !== -1) r.tree.push(A.prev[u])
    for (let i = row[u]; i < row[u + 1]; i++) {
      const e = rev ? g.rev[i] : i,
        v = rev ? g.from[e] : g.to[e]
      r.scanned++
      if (o.trace) r.visits.push(e)
      if (A.done[v] || o.blocked?.has(e) || o.banned?.has(v)) continue
      const nd = A.d[u] + w[e]
      if (nd < A.d[v]) {
        A.d[v] = nd
        A.prev[v] = e
        A.q.push(v, nd + (rev ? -1 : 1) * potential(v))
        if (nd + B.d[v] < r.cost) {
          r.cost = nd + B.d[v]
          join = v
        }
      }
    }
  }
  if (join >= 0) {
    r.path = recover(g, f.prev, s, join)
    for (let u = join; u !== t; u = g.to[b.prev[u]]) r.path.push(b.prev[u])
  }
  return r
}
