import { distance, type XY } from './structure'

export const TRAIN = 7,
  WALK = 8,
  CHANGE = 9
export type Stop = { id: number; name: string; line: string; color: string }
export type Service = { name: string; color: string; relation: number; ids: number[] }
export type Meta = {
  n: number
  m: number
  bends: number
  roads: number
  names: string[]
  stops: Stop[]
  lines: Service[]
  landmarks: number[]
  bbox: number[]
  timestamp: string
  sha256: string
  raw: number
  components: number
  before: number
  removedEdges: number
}
export type Arc = {
  u: number
  v: number
  kind: number
  metres: number
  base: number
  name?: string
  geometry?: XY[]
  signals?: number
  lanes?: number
  layer?: number
  flags?: number
  speed?: number
}

/** Forward edge IDs are CSR indices. Reverse arcs reference the same IDs
 * so closures and costs are always evaluated in the original direction. */
export class Graph {
  readonly n: number
  readonly m: number
  readonly x: Float64Array
  readonly y: Float64Array
  readonly row: Uint32Array
  readonly to: Uint32Array
  readonly from: Uint32Array
  readonly back: Uint32Array
  readonly rev: Uint32Array
  readonly base: Uint32Array
  readonly metres: Float32Array
  readonly kind: Uint8Array
  readonly lanes: Uint8Array
  readonly layer: Int8Array
  readonly speed: Uint8Array
  readonly signals: Uint8Array
  readonly flags: Uint8Array
  readonly label: Uint16Array
  readonly offset: Uint32Array
  readonly bends: Int32Array
  readonly bytes: number
  constructor(
    readonly meta: Meta,
    buffer?: ArrayBuffer
  ) {
    const { n, m } = meta
    this.n = n
    this.m = m
    let p = 0
    // All columns use native little endian on the supported targets.
    function col<T extends ArrayBufferView>(
      type: {
        new (length: number): T
        new (buffer: ArrayBuffer, offset: number, length: number): T
        BYTES_PER_ELEMENT: number
      },
      length: number
    ) {
      const a = buffer ? new type(buffer, p, length) : new type(length)
      p += a.byteLength
      return a
    }
    this.x = col(Float64Array, n)
    this.y = col(Float64Array, n)
    this.row = col(Uint32Array, n + 1)
    this.to = col(Uint32Array, m)
    this.from = col(Uint32Array, m)
    this.back = col(Uint32Array, n + 1)
    this.rev = col(Uint32Array, m)
    this.base = col(Uint32Array, m)
    this.metres = col(Float32Array, m)
    this.offset = col(Uint32Array, m + 1)
    this.bends = col(Int32Array, meta.bends * 2)
    this.label = col(Uint16Array, m)
    this.kind = col(Uint8Array, m)
    this.lanes = col(Uint8Array, m)
    this.layer = col(Int8Array, m)
    this.speed = col(Uint8Array, m)
    this.signals = col(Uint8Array, m)
    this.flags = col(Uint8Array, m)
    this.bytes = p
    if (buffer && p !== buffer.byteLength) throw Error('图文件长度异常，请检查数据版本')
  }
  encode() {
    const out = new Uint8Array(this.bytes)
    let p = 0
    // Explicit wire order. Class field emission differs across TS compilers.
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
      out.set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), p)
      p += a.byteLength
    }
    return out
  }
  point(u: number): XY {
    return [this.x[u], this.y[u]]
  }
  metresBetween(u: number, v: number) {
    return distance(this.x[u], this.y[u], this.x[v], this.y[v])
  }
  shape(e: number) {
    const p = [this.point(this.from[e])]
    for (let i = this.offset[e]; i < this.offset[e + 1]; i++)
      p.push([this.bends[2 * i] / 1e7, this.bends[2 * i + 1] / 1e7])
    p.push(this.point(this.to[e]))
    return p
  }
  adjacency(reverse = false) {
    const lists: number[][] = Array.from({ length: this.n }, () => [])
    for (let e = 0; e < this.m; e++) lists[reverse ? this.to[e] : this.from[e]].push(e)
    return lists
  }
}

export function build(points: XY[], arcs: Arc[], info: Partial<Meta> = {}) {
  const n = points.length,
    m = arcs.length
  const names = [''],
    index = new Map([['', 0]])
  const g = new Graph({
    roads: n,
    stops: [],
    lines: [],
    landmarks: [],
    bbox: [],
    timestamp: '',
    sha256: '',
    raw: n,
    components: 1,
    before: n,
    removedEdges: 0,
    ...info,
    n,
    m,
    names,
    bends: arcs.reduce((s, e) => s + (e.geometry?.length ?? 0), 0)
  })
  points.forEach(([x, y], u) => {
    g.x[u] = x
    g.y[u] = y
  })
  for (const { u, v, base } of arcs) {
    if (!(u >= 0 && u < n && v >= 0 && v < n && base > 0 && base < 4294967295))
      throw Error('Invalid arc')
    g.row[u + 1]++
    g.back[v + 1]++
  }
  for (let i = 1; i <= n; i++) {
    g.row[i] += g.row[i - 1]
    g.back[i] += g.back[i - 1]
  }
  const next = g.row.slice(),
    prev = g.back.slice(),
    ordered: Arc[] = []
  for (const a of arcs) ordered[next[a.u]++] = a
  let bend = 0
  ordered.forEach((a, e) => {
    g.to[e] = a.v
    g.from[e] = a.u
    g.rev[prev[a.v]++] = e
    // Integer milliseconds; enforce the speed bound even after coordinate rounding.
    g.base[e] = Math.ceil(Math.max(a.base, (1000 * g.metresBetween(a.u, a.v)) / MAX_SPEED))
    g.metres[e] = a.metres
    g.kind[e] = a.kind
    g.speed[e] = a.speed ?? 0
    g.lanes[e] = a.lanes ?? 0
    g.signals[e] = a.signals ?? 0
    g.layer[e] = a.layer ?? 0
    g.flags[e] = a.flags ?? 0
    const name = a.name ?? ''
    if (!index.has(name)) {
      index.set(name, names.length)
      names.push(name)
    }
    g.label[e] = index.get(name)!
    g.offset[e] = bend
    for (const [x, y] of a.geometry ?? []) {
      g.bends[bend * 2] = Math.round(x * 1e7)
      g.bends[bend * 2 + 1] = Math.round(y * 1e7)
      bend++
    }
  })
  g.offset[m] = bend
  if (names.length > 65536) throw Error('Too many labels')
  return g
}
export const MAX_SPEED = 26 // m/s
