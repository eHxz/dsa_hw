import { Graph, CHANGE, TRAIN, WALK } from './graph'
export type Mode = 'mixed' | 'bike' | 'road' | 'rail'
export type Profile = {
  minute: number
  alpha: number
  beta: number
  gamma: number
  mode: Mode
  closed: number[]
  blocked: number[]
}
export const defaults: Profile = {
  minute: 480,
  alpha: 1,
  beta: 0,
  gamma: 0,
  mode: 'mixed',
  closed: [],
  blocked: []
}
const DAY = 86400000
/** Linear morning and evening ramps, including midnight wrap. */
export function peaks(ms: number) {
  const t = (((ms % DAY) + DAY) % DAY) / 60000
  return [Math.max(0, 1 - Math.abs(t - 480) / 90), Math.max(0, 1 - Math.abs(t - 1080) / 90)]
}

/** Cache directional sensitivities once. Each road's delay is bounded below
 * the 90 min falling ramp, so even the steepest arrival curve is increasing. */
export class Model {
  am: Float64Array
  pm: Float64Array
  constructor(readonly g: Graph) {
    this.am = new Float64Array(g.m)
    this.pm = new Float64Array(g.m)
    const centres = [
      [116.391, 39.907],
      [116.455, 39.909],
      [116.31, 39.98],
      [116.474, 39.996]
    ]
    for (let e = 0; e < g.m; e++) {
      const k = g.kind[e]
      if (k >= 6) continue
      const u = g.from[e],
        v = g.to[e],
        x = g.x[u],
        y = g.y[u]
      let closest = Infinity,
        dir = 0
      for (const [cx, cy] of centres) {
        const dx = (cx - x) * 0.767,
          dy = cy - y,
          d = Math.hypot(dx, dy)
        if (d < closest) {
          closest = d
          const a = (g.x[v] - x) * 0.767,
            b = g.y[v] - y
          dir = (dx * a + dy * b) / Math.max(1e-12, d * Math.hypot(a, b))
        }
      }
      const ring = /[二三四234]环/.test(g.meta.names[g.label[e]])
      const gain = [1.02, 1.11, 1.13, 1.04, 0.84, 0.48][k] + (ring ? 0.21 : 0)
      const time = g.base[e] - 15000 * g.signals[e]
      this.am[e] = Math.min(4500000, time * gain * (1 + 0.32 * dir))
      this.pm[e] = Math.min(4500000, time * gain * (1 - 0.32 * dir))
    }
  }
  snapshot(p: Profile) {
    if (
      ![p.minute, p.alpha, p.beta, p.gamma].every(Number.isFinite) ||
      p.alpha <= 0 ||
      p.beta < 0 ||
      p.gamma < 0 ||
      p.minute < 0 ||
      p.minute >= 1440
    )
      throw RangeError('时间或权重无效')
    const g = this.g,
      m = g.m
    const base = new Float64Array(m),
      time = new Float64Array(m),
      cost = new Float64Array(m),
      stress = new Float64Array(m)
    const [a, b] = peaks(p.minute * 60000),
      blocked = new Set(p.blocked),
      closed = new Set(p.closed)
    const cycling = p.mode === 'bike'
    for (let e = 0; e < m; e++) {
      const k = g.kind[e]
      if (
        blocked.has(e) ||
        closed.has(g.from[e]) ||
        closed.has(g.to[e]) ||
        (p.mode === 'road' && k >= 6) ||
        (p.mode === 'rail' && k !== TRAIN && k !== CHANGE) ||
        (cycling && k <= 1) ||
        (p.mode === 'mixed' && k === 6)
      ) {
        base[e] = time[e] = cost[e] = Infinity
        continue
      }
      base[e] =
        cycling && k < TRAIN
          ? Math.max(g.base[e], Math.ceil(g.metres[e] * 225 + g.signals[e] * 15000))
          : g.base[e]
      const delay = cycling ? 0 : Math.round(this.am[e] * a + this.pm[e] * b)
      time[e] = base[e] + delay
      stress[e] =
        k === TRAIN
          ? base[e] * (0.08 + 0.6 * (a + b))
          : k === WALK || k === CHANGE
            ? base[e] * 0.28
            : delay + (k <= 2 ? 0.22 : 0.045) * base[e]
      // Round upward once per edge to preserve lower bounds and exact sums
      // regardless of the order used by bidirectional search.
      cost[e] = Math.ceil(p.alpha * time[e] + p.beta * stress[e] + (k === CHANGE ? p.gamma * 300000 : 0))
    }
    function dynamic(e: number, elapsed: number) {
      if (cycling || g.kind[e] >= 6) return base[e]
      const [am, pm] = peaks(p.minute * 60000 + elapsed)
      return base[e] + Math.round(am * model.am[e] + pm * model.pm[e])
    }
    const model = this
    return { cost, time, stress, dynamic }
  }
}
export type Snapshot = ReturnType<Model['snapshot']>
export function describe(g: Graph, s: Snapshot, path: number[], td = false) {
  let ms = 0,
    metres = 0,
    changes = 0,
    stress = 0,
    rail = 0
  for (const e of path) {
    ms += td ? s.dynamic(e, ms) : s.time[e]
    metres += g.metres[e]
    if (g.kind[e] === CHANGE) changes++
    if (g.kind[e] === TRAIN) rail++
    stress += s.stress[e]
  }
  return { ms, metres, changes, stress, rail }
}
