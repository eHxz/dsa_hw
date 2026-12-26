/** A min-heap of (vertex, priority). An improvement inserts another entry.
 * Reading key before pop avoids allocating a pair on each extraction. */
export class Heap {
  private ids: number[] = []
  private keys: number[] = []
  get length() {
    return this.ids.length
  }
  get key() {
    return this.keys[0] ?? Infinity
  }
  push(id: number, k: number) {
    let i = this.ids.length
    while (i > 0) {
      const p = (i - 1) >> 1
      if (this.keys[p] <= k) break
      this.ids[i] = this.ids[p]
      this.keys[i] = this.keys[p]
      i = p
    }
    this.ids[i] = id
    this.keys[i] = k
  }
  pop() {
    const first = this.ids[0],
      id = this.ids.pop()!,
      key = this.keys.pop()!
    const n = this.ids.length
    if (!n) return first
    let i = 0
    while (2 * i + 1 < n) {
      let j = 2 * i + 1
      if (j + 1 < n && this.keys[j + 1] < this.keys[j]) j++
      if (key <= this.keys[j]) break
      this.ids[i] = this.ids[j]
      this.keys[i] = this.keys[j]
      i = j
    }
    this.ids[i] = id
    this.keys[i] = key
    return first
  }
}

/** Iterative Tarjan. frames simulate suspended recursive calls. The SCC stack
 * contains vertices discovered but not yet assigned to a component. */
export function tarjan(adj: number[][]) {
  const n = adj.length,
    low = new Int32Array(n),
    index = new Int32Array(n),
    active = new Uint8Array(n)
  const cursor = new Uint32Array(n),
    stack: number[] = [],
    frames: number[] = [],
    components: number[][] = []
  let tick = 0
  function discover(u: number) {
    low[u] = index[u] = ++tick
    active[u] = 1
    stack.push(u)
    frames.push(u)
  }
  for (let root = 0; root < n; root++) {
    if (index[root]) continue
    discover(root)
    while (frames.length) {
      const u = frames[frames.length - 1]
      if (cursor[u] < adj[u].length) {
        const v = adj[u][cursor[u]++]
        if (!index[v]) discover(v)
        else if (active[v]) low[u] = Math.min(low[u], index[v])
        continue
      }
      frames.pop()
      if (frames.length) {
        const p = frames[frames.length - 1]
        low[p] = Math.min(low[p], low[u])
      }
      if (low[u] === index[u]) {
        const c: number[] = []
        let v
        do {
          v = stack.pop()!
          active[v] = 0
          c.push(v)
        } while (v !== u)
        components.push(c)
      }
    }
  }
  return components
}

export type XY = [number, number]
export function distance(x: number, y: number, X: number, Y: number) {
  const r = Math.PI / 180,
    a = Math.sin(((y - Y) * r) / 2),
    b = Math.sin(((x - X) * r) / 2)
  return 12742000 * Math.asin(Math.sqrt(Math.min(1, a * a + Math.cos(y * r) * Math.cos(Y * r) * b * b)))
}

/** Project locally into metres for snapping. Split planes give an exact
 * pruning test in this metric. Routing itself uses great-circle distance. */
export class KDTree {
  private left: Int32Array
  private right: Int32Array
  private root: number
  constructor(
    private x: ArrayLike<number>,
    private y: ArrayLike<number>,
    ids: number[]
  ) {
    this.left = new Int32Array(x.length)
    this.right = new Int32Array(x.length)
    const build = (a: number[], d: number): number => {
      if (!a.length) return -1
      const c = d % 2 ? y : x
      a.sort((i, j) => c[i] - c[j] || i - j)
      const mid = a.length >> 1,
        u = a[mid]
      this.left[u] = build(a.slice(0, mid), d + 1)
      this.right[u] = build(a.slice(mid + 1), d + 1)
      return u
    }
    this.root = build(ids.slice(), 0)
  }
  nearest(x: number, y: number) {
    let best = -1,
      sq = Infinity
    const visit = (u: number, d: number) => {
      if (u < 0) return
      const dx = (this.x[u] - x) * 85200,
        dy = (this.y[u] - y) * 111200,
        q = dx * dx + dy * dy
      if (q < sq || (q === sq && u < best)) {
        best = u
        sq = q
      }
      const delta = d % 2 ? dy : dx
      visit(delta > 0 ? this.left[u] : this.right[u], d + 1)
      if (delta * delta <= sq) visit(delta > 0 ? this.right[u] : this.left[u], d + 1)
    }
    visit(this.root, 0)
    return best
  }
}
