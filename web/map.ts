import maplibregl, { type StyleSpecification } from 'maplibre-gl'
import { MapboxOverlay } from '@deck.gl/mapbox'
import { LineLayer, PathLayer, ScatterplotLayer } from '@deck.gl/layers'
import { DataFilterExtension, type DataFilterExtensionProps } from '@deck.gl/extensions'
import type { Layer, Color } from '@deck.gl/core'
import type { Answer, Network, Block, Place } from './engine.worker'
import type { XY } from '../core/structure'

const palette: Color[] = [
  [69, 238, 201],
  [255, 161, 84],
  [167, 144, 255],
  [94, 181, 255],
  [255, 121, 159]
]
export const bands: Color[] = [
  [68, 242, 201],
  [66, 172, 255],
  [158, 132, 249],
  [251, 162, 91]
]
const rgb = (hex: string): Color => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16)
]
const filter = new DataFilterExtension({ filterSize: 1 })
const source = { source: 'bj' }
const style: StyleSpecification = {
  version: 8,
  sources: {
    context: {
      type: 'vector',
      tiles: [location.origin + '/data/context/{z}/{x}/{y}.pbf'],
      minzoom: 8,
      maxzoom: 10,
      bounds: [115.87, 39.42, 117.26, 40.39]
    },
    bj: {
      type: 'vector',
      tiles: [location.origin + '/data/tiles/{z}/{x}/{y}.pbf'],
      minzoom: 10,
      maxzoom: 14,
      bounds: [116.2, 39.75, 116.55, 40.03]
    }
  },
  layers: [
    { id: 'base', type: 'background', paint: { 'background-color': '#101e30' } },
    {
      id: 'outside-parks',
      source: 'context',
      'source-layer': 'parks',
      type: 'fill',
      paint: { 'fill-color': '#142d31' }
    },
    {
      id: 'outside-water',
      source: 'context',
      'source-layer': 'water',
      type: 'fill',
      paint: { 'fill-color': '#193e58' }
    },
    {
      id: 'outside-rivers',
      source: 'context',
      'source-layer': 'rivers',
      type: 'line',
      paint: { 'line-color': '#1c475f', 'line-width': 1.4 }
    },
    {
      id: 'outside-roads',
      source: 'context',
      'source-layer': 'roads',
      type: 'line',
      paint: { 'line-color': '#243b50', 'line-width': 1.1 }
    },
    {
      id: 'parks',
      ...source,
      'source-layer': 'parks',
      type: 'fill',
      paint: { 'fill-color': '#153635' }
    },
    {
      id: 'water',
      ...source,
      'source-layer': 'water',
      type: 'fill',
      paint: { 'fill-color': '#17466a' }
    },
    {
      id: 'rivers',
      ...source,
      'source-layer': 'rivers',
      type: 'line',
      paint: {
        'line-color': '#225675',
        'line-width': ['interpolate', ['linear'], ['zoom'], 10, 1.4, 15, 6]
      }
    },
    {
      id: 'roads',
      ...source,
      'source-layer': 'roads',
      type: 'line',
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: {
        'line-color': [
          'step',
          ['get', 'k'],
          '#435970',
          2,
          '#374f68',
          3,
          '#2c445b',
          4,
          '#24394f',
          5,
          '#213447'
        ],
        'line-width': [
          'interpolate',
          ['exponential', 1.45],
          ['zoom'],
          9,
          0.45,
          12,
          ['step', ['get', 'k'], 2.2, 2, 1.65, 3, 1.05, 4, 0.72],
          16,
          ['step', ['get', 'k'], 12, 2, 9, 3, 6, 4, 4, 5, 2]
        ]
      }
    },
    {
      id: 'blocks',
      ...source,
      'source-layer': 'buildings',
      type: 'fill-extrusion',
      minzoom: 14,
      paint: {
        'fill-extrusion-height': ['get', 'h'],
        'fill-extrusion-color': [
          'interpolate',
          ['linear'],
          ['get', 'h'],
          3,
          '#334860',
          45,
          '#46668a',
          140,
          '#6ca3b6',
          310,
          '#82d8cc'
        ],
        'fill-extrusion-opacity': 0.91
      }
    }
  ]
}

const districts: [string, number, number][] = [
  ['海淀区', 116.29, 39.965],
  ['朝阳区', 116.486, 39.945],
  ['东城区', 116.414, 39.926],
  ['西城区', 116.354, 39.91],
  ['丰台区', 116.32, 39.855],
  ['石景山区', 116.219, 39.903]
]
const major =
  '中关村 西直门 东直门 海淀黄庄 五道口 国家图书馆 人民大学 知春路 魏公村 积水潭 鼓楼大街 奥林匹克公园 望京 望京西 太阳宫 三元桥 亮马桥 朝阳门 呼家楼 四惠 大望路 建国门 东单 王府井 前门 西单 北京站 北京南站 北京西站 丰台站 公主坟 军事博物馆 国贸 双井 角门西 宋家庄 巴沟 清河站 西二旗 颐和园 北土城 朝阳公园 十里河 六里桥 复兴门 平安里 北新桥 北海北 天坛东门 天安门东'.split(
    ' '
  )
type Label = { el: HTMLElement; xy: XY; min: number }
type Seg = { path: XY[]; color: Color }
export class City {
  map: maplibregl.Map
  private overlay = new MapboxOverlay({
    interleaved: false,
    layers: [],
    parameters: { depthCompare: 'always', depthWriteEnabled: false },
    useDevicePixels: Math.min(devicePixelRatio, 1.5)
  })
  private layers: Layer[] = []
  private tracks: Layer[] = []
  private paths: Layer[] = []
  private traces: LineLayer<unknown, DataFilterExtensionProps>[] = []
  private labels: Label[] = []
  private pins: Label[] = []
  private result?: Answer
  private showTransit = true
  private showTree = true
  private step = 0
  private hazards: Layer[] = []
  private markerRoot = document.getElementById('labels')!
  constructor(network: Network, onpick: (xy: XY) => void) {
    this.map = new maplibregl.Map({
      container: 'map',
      style,
      center: [116.386, 39.946],
      zoom: 11.4,
      pitch: 22,
      minZoom: 8,
      maxZoom: 18,
      attributionControl: false,
      renderWorldCopies: false,
      fadeDuration: 0
    })
    this.map.addControl(this.overlay)
    this.map.on('click', (e) => onpick([e.lngLat.lng, e.lngLat.lat]))
    this.map.on('move', () => this.position())
    this.map.on('resize', () => this.position())
    const stops = network.places.filter((p) => p.station)
    const lines: Seg[] = network.lines.map((l) => ({ path: l.path, color: rgb(l.color) }))
    this.tracks = [
      new PathLayer<Seg>({
        id: 'metro',
        data: lines,
        getPath: (d) => d.path,
        getColor: (d) => d.color,
        getWidth: 1.8,
        widthUnits: 'pixels',
        opacity: 0.6,
        jointRounded: true
      }),
      new ScatterplotLayer<Place>({
        id: 'stations',
        data: stops,
        getPosition: (d) => d.xy,
        getFillColor: [27, 47, 65],
        getLineColor: [141, 166, 189],
        getRadius: 2,
        radiusUnits: 'pixels',
        stroked: true,
        lineWidthUnits: 'pixels',
        getLineWidth: 1,
        opacity: 0.88
      })
    ]
    for (const [name, x, y] of districts) this.labels.push(this.label([x, y], name, 'district', 10))
    this.labels.push(this.label([116.3913, 39.9163], '故宫', 'poi', 11))
    const hubs = [
      '燕郊',
      '平谷',
      '运河商务区',
      '大兴机场',
      '首都机场3号航站楼',
      '沙河高教园',
      '良乡大学城',
      '顺义',
      '昌平',
      '天宫院',
      '香山',
      '环球度假区',
      '红庙',
      '新首钢',
      '西直门',
      '望京',
      '国贸',
      '北京南站',
      '北京大学东门'
    ]
    for (const p of stops)
      this.labels.push(
        this.label(
          p.xy,
          p.name,
          'station',
          hubs.includes(p.name) ? 8 : major.includes(p.name) ? 10.85 : 13.25
        )
      )
    this.position()
    this.draw()
  }
  private label(xy: XY, name: string, cls: string, min = 0) {
    const el = document.createElement('div')
    el.className = cls
    el.textContent = name
    this.markerRoot.append(el)
    return { el, xy, min }
  }
  private position() {
    const zoom = this.map.getZoom()
    const w = this.markerRoot.clientWidth,
      h = this.markerRoot.clientHeight
    const used: number[][] = []
    for (const l of [...this.pins, ...this.labels]) {
      const el = l.el,
        pin = el.classList.contains('pin')
      if (zoom < l.min || (!this.showTransit && el.className === 'station')) {
        el.hidden = true
        continue
      }
      const { x, y } = this.map.project(l.xy)
      const half = pin ? 65 : el.textContent!.length * 6.5 + 6
      if (
        x < 0 ||
        x > w ||
        y < 0 ||
        y > h ||
        (!pin && used.some(([X, Y, W]) => Math.abs(X - x) < half + W + 5 && Math.abs(Y - y) < 31))
      ) {
        el.hidden = true
        continue
      }
      el.hidden = false
      el.style.transform =
        'translate(' +
        Math.round(x) +
        'px,' +
        Math.round(y) +
        'px) translate(-50%,' +
        (pin ? '-145%' : el.className === 'district' ? '-50%' : '7px') +
        ')'
      used.push([x, y, half])
      if (pin) used.push([x, y - 30, half])
    }
  }
  private draw() {
    this.overlay.setProps({
      layers: [...this.tracks, ...this.layers, ...this.traces, ...this.paths, ...this.hazards]
    })
  }
  // Removing layers finalizes their GPU state. Toggle visibility instead so
  // the same buffers remain valid when the user brings the overlay back.
  transit(v: boolean) {
    this.showTransit = v
    this.tracks = this.tracks.map((l) => l.clone({ visible: v }))
    this.position()
    this.draw()
  }
  tree(v: boolean) {
    this.showTree = v
    this.traces = this.traces.map((l) => l.clone({ visible: v }))
    this.draw()
  }
  blocks(items: Block[]) {
    this.hazards = [
      new PathLayer<Block>({
        id: 'blocks',
        data: items.filter((i) => i.blocked.length),
        getPath: (d) => d.shape,
        getColor: [255, 74, 105],
        widthUnits: 'pixels',
        getWidth: 7
      }),
      new ScatterplotLayer<Block>({
        id: 'alerts',
        data: items,
        getPosition: (d) => d.shape[d.shape.length >> 1],
        getRadius: 9,
        radiusUnits: 'pixels',
        getFillColor: [249, 68, 102, 170],
        stroked: true,
        getLineColor: [255, 220, 220],
        getLineWidth: 2,
        lineWidthUnits: 'pixels'
      })
    ]
    this.draw()
  }
  reset() {
    this.result = undefined
    this.layers = []
    this.paths = []
    this.traces = []
    for (const l of this.pins) l.el.remove()
    this.pins = []
    this.draw()
  }
  display(r: Answer, fit: boolean) {
    this.reset()
    this.result = r
    this.pins = r.pins.map((p, i) => {
      const goal =
        (r.tab === 'meet' && i === r.pins.length - 1) || (i === 1 && r.tab !== 'meet' && r.tab !== 'iso')
      const pin = this.label(p.xy, p.name, 'pin ' + (goal ? 'target' : 'origin'))
      if (r.tab === 'meet' && !goal) {
        const [red, green, blue] = palette[i]
        pin.el.style.setProperty('--pin', 'rgb(' + [red, green, blue].join(',') + ')')
      }
      return pin
    })
    this.traces = r.races.map(({ tree }, i) => {
      const length = tree.length / 4
      const steps = Float32Array.from({ length }, (_, j) => j + 1)
      return new LineLayer<unknown, DataFilterExtensionProps>({
        id: 'trace-' + i,
        visible: this.showTree,
        data: {
          length,
          attributes: {
            getSourcePosition: { value: tree, size: 2, stride: 16, offset: 0 },
            getTargetPosition: { value: tree, size: 2, stride: 16, offset: 8 },
            getFilterValue: { value: steps, size: 1 }
          }
        },
        getColor: i ? [255, 160, 70] : [68, 176, 255],
        getWidth: i ? 2 : 1.45,
        opacity: 0.55,
        extensions: [filter],
        filterRange: [0, 0]
      })
    })
    if (r.reach) {
      const coords = r.reach
      const points = Array.from({ length: coords.length / 3 }, (_, i) => i)
      this.layers = [
        new ScatterplotLayer<number>({
          id: 'reach',
          data: points,
          getPosition: (i) => [coords[3 * i], coords[3 * i + 1]],
          getFillColor: (i) => bands[coords[3 * i + 2]],
          opacity: 0.63,
          getRadius: 58,
          radiusMinPixels: 2,
          radiusMaxPixels: 9
        })
      ]
    }
    this.choose(0)
    this.position()
    if (fit) this.fit()
  }
  choose(selected: number) {
    const r = this.result
    if (!r) return
    const paths: Seg[] = []
    r.routes.forEach((a, i) => {
      if (!a.path.length || (r.tab === 'race' && selected !== i)) return
      const color = r.tab === 'race' ? palette[0] : palette[i]
      const seg = { path: a.path, color }
      if (i === selected) paths.push(seg)
      else paths.unshift(seg)
    })
    this.paths = [
      new PathLayer<Seg>({
        id: 'halo',
        data: paths,
        getPath: (d) => d.path,
        getWidth: 10,
        widthUnits: 'pixels',
        getColor: [2, 13, 27, 195],
        jointRounded: true,
        capRounded: true
      }),
      new PathLayer<Seg>({
        id: 'route',
        data: paths,
        getPath: (d) => d.path,
        getWidth: 5,
        widthUnits: 'pixels',
        getColor: (d) => d.color,
        jointRounded: true,
        capRounded: true
      }),
      new ScatterplotLayer<Place>({
        id: 'ends',
        data: r.pins,
        getPosition: (p) => p.xy,
        getFillColor: (_, i) =>
          this.pins[i.index].el.classList.contains('target')
            ? palette[1]
            : palette[r.tab === 'meet' ? i.index : 0],
        getLineColor: [255, 255, 255],
        stroked: true,
        getLineWidth: 2.5,
        lineWidthUnits: 'pixels',
        getRadius: 7,
        radiusUnits: 'pixels'
      })
    ]
    this.draw()
  }
  progress(fraction: number) {
    if (!this.result?.races.length) return
    this.step = fraction * Math.max(...this.result.races.map((a) => a.tree.length / 4))
    this.traces = this.traces.map((layer) =>
      layer.clone({ filterRange: [0, this.step], opacity: fraction === 1 ? 0.035 : 0.36 })
    )
    this.draw()
  }
  fit() {
    const r = this.result
    if (!r) return
    const b = new maplibregl.LngLatBounds()
    for (const p of r.pins) b.extend(p.xy)
    for (const a of r.routes) for (const p of a.path) b.extend(p)
    if (r.reach) for (let i = 0; i < r.reach.length; i += 3) b.extend([r.reach[i], r.reach[i + 1]])
    const w = this.map.getContainer().clientWidth,
      h = this.map.getContainer().clientHeight
    const px = Math.min(w * 0.16, 126)
    this.map.fitBounds(b, {
      padding: { left: px, right: px, top: Math.min(110, h * 0.21), bottom: Math.min(238, h * 0.38) },
      duration: 480,
      maxZoom: 14,
      pitch: 18
    })
  }
  tilt() {
    if (this.map.getPitch() > 40) {
      this.fit()
      return
    }
    const end = this.result?.pins.at(-1)?.xy
    this.map.easeTo({
      center: end ?? this.map.getCenter(),
      zoom: Math.max(this.map.getZoom(), 15.6),
      bearing: -24,
      pitch: 58,
      duration: 750
    })
  }
}
