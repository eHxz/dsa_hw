import { Graph, TRAIN, CHANGE } from '../core/graph'
import { Model, defaults, describe } from '../core/model'
import { campuses, surfaceIndex } from '../core/places'
import { search } from '../core/search'
import { meeting } from '../core/applications'

export function scenarios(g: Graph, model: Model) {
  const kd = surfaceIndex(g)
  const campus = (name: string) => {
    const [, x, y] = campuses.find(([n]) => n === name)!
    return kd.nearest(x, y)
  }
  const ids = (name: string) => g.meta.stops.filter((s) => s.name === name).map((s) => s.id)
  const origin = campus('北京大学'),
    target = kd.nearest(...g.point(ids('国贸')[0]))
  const options = [
    { title: '早高峰', p: {} },
    { title: '平峰', p: { minute: 810 } },
    { title: '晚高峰', p: { minute: 1080 } },
    { title: '骑行接驳', p: { mode: 'bike' as const } },
    { title: '舒适优先', p: { beta: 1, gamma: 0.4 } },
    { title: '驾车', p: { mode: 'road' as const } }
  ]
  const journeys = options.map(({ title, p }) => {
    const snap = model.snapshot({ ...defaults, ...p })
    const r = search(g, snap.cost, origin, target)
    const { ms, metres, changes } = describe(g, snap, r.path)
    return {
      title,
      ms,
      metres,
      changes,
      lines: [...new Set(r.path.filter((e) => g.kind[e] === TRAIN).map((e) => g.meta.names[g.label[e]]))]
    }
  })
  const snap = model.snapshot(defaults)
  const schools = ['北京大学', '北京工业大学', '对外经济贸易大学']
  const fair = (['sum', 'max'] as const).map((goal) => {
    const r = meeting(
      g,
      snap.time,
      schools.map(campus),
      g.meta.stops.map((p) => p.id),
      goal
    )!
    return { goal, station: g.meta.stops[r.target - g.meta.roads], ms: r.routes.map((a) => a.cost) }
  })
  const roadClasses = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'residential'].map(
    (name, k) => {
      let t0 = 0,
        delay = 0,
        metres = 0
      for (let e = 0; e < g.m; e++)
        if (g.kind[e] === k) {
          metres += g.metres[e]
          t0 += g.base[e]
          delay += model.am[e]
        }
      return { name, ratio: 1 + delay / t0, kph: (metres * 3600) / (t0 + delay) }
    }
  )
  const mode = model.snapshot({ ...defaults, mode: 'rail' })
  function corridor(a: string, b: string) {
    return ids(a)
      .flatMap((s) => ids(b).map((t) => search(g, mode.time, s, t)))
      .sort((a, b) => a.cost - b.cost)[0]
  }
  const six = corridor('六道口', '五道口')
  const transfers = six.path.filter((e) => g.kind[e] === CHANGE).map((e) => g.meta.names[g.label[e]])
  const outage = model.snapshot({ ...defaults, mode: 'rail', closed: ids('西土城') })
  const detour = Math.min(
    ...ids('六道口').flatMap((s) => ids('五道口').map((t) => search(g, outage.time, s, t).cost))
  )
  return {
    origin,
    target,
    journeys,
    schools,
    fair,
    roadClasses,
    exception: { transfers, ms: six.cost, detour },
    yanjiao: corridor('燕郊', '红庙').cost
  }
}
