import { Graph } from './graph'
import { KDTree, tarjan, type XY } from './structure'
export const campuses: [string, ...XY][] = [
  ['北京大学', 116.3101, 39.9903],
  ['清华大学', 116.3218, 40.0003],
  ['中国人民大学', 116.3132, 39.969],
  ['北京师范大学', 116.361, 39.9608],
  ['北京航空航天大学', 116.3483, 39.9818],
  ['北京理工大学', 116.313, 39.9595],
  ['北京邮电大学', 116.355, 39.962],
  ['中央财经大学', 116.341, 39.956],
  ['中国传媒大学', 116.55, 39.91],
  ['北京工业大学', 116.475, 39.874],
  ['北京交通大学', 116.3376, 39.949],
  ['对外经济贸易大学', 116.421, 39.979],
  ['北京科技大学', 116.352, 39.991],
  ['中国农业大学东校区', 116.353, 40.001]
]
/** Surface entrances must be reachable even without cycle tracks. Avoid
 * snapping student origins directly onto expressways, ramps and tunnels. */
export function surfaceIndex(g: Graph) {
  const adj: number[][] = Array.from({ length: g.meta.roads }, () => [])
  const eligible = new Set<number>()
  for (let e = 0; e < g.m; e++) {
    if (g.kind[e] >= 6) continue
    const u = g.from[e],
      v = g.to[e]
    adj[u].push(v)
    if (g.kind[e] >= 2 && !g.layer[e] && !(g.flags[e] & 7)) {
      eligible.add(u)
      eligible.add(v)
    }
  }
  const main = tarjan(adj).reduce((a, b) => (a.length > b.length ? a : b))
  return new KDTree(
    g.x,
    g.y,
    main.filter((i) => eligible.has(i))
  )
}
