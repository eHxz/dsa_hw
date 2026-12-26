import { build } from './graph'
import { search, lower } from './search'

/** Three vertices on the equator. At factor 1, the speed bound is valid.
 * Raising the factor makes the direct 10 s edge look better than the 9 s detour. */
export function counterexample(factor: number) {
  const g = build(
    [
      [0, 0],
      [0.001, 0],
      [0.002, 0]
    ],
    [
      { u: 0, v: 1, base: 4500, metres: 111.2, kind: 0 },
      { u: 1, v: 2, base: 4500, metres: 111.2, kind: 0 },
      { u: 0, v: 2, base: 10000, metres: 222.4, kind: 0 }
    ]
  )
  const exact = search(g, g.base, 0, 2)
  const guess = search(g, g.base, 0, 2, 'astar', { factor })
  return {
    exact: exact.cost / 1000,
    weighted: guess.cost / 1000,
    expanded: guess.expanded,
    lower: lower(g, 1, 2) / 1000,
    priority: (4500 + factor * lower(g, 1, 2)) / 1000
  }
}
