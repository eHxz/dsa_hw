import 'maplibre-gl/dist/maplibre-gl.css'
import './style.css'
import {
  createElement,
  ArrowUpDown,
  TrainFront,
  CarFront,
  Bike,
  Waypoints,
  ChartNoAxesCombined,
  Route,
  Users,
  Radar,
  CircleHelp,
  RotateCcw,
  Clock3,
  SlidersHorizontal,
  Info,
  Play,
  MapPin,
  Flag,
  Construction,
  TrainFrontTunnel,
  Plus,
  Minus,
  Scan,
  Layers,
  X,
  Pause,
  LocateFixed,
  ChevronDown
} from 'lucide'
import type { Method } from '../core/search'
import type { Mode } from '../core/model'
import type { XY } from '../core/structure'
import type { Answer, Block, Network, Place, Request, Tab } from './engine.worker'
import { City } from './map'
import type { counterexample } from '../core/demo'

const icons = {
  swap: ArrowUpDown,
  rail: TrainFront,
  car: CarFront,
  bike: Bike,
  mixed: Waypoints,
  race: ChartNoAxesCombined,
  route: Route,
  meet: Users,
  iso: Radar,
  help: CircleHelp,
  reset: RotateCcw,
  clock: Clock3,
  sliders: SlidersHorizontal,
  info: Info,
  play: Play,
  pin: MapPin,
  flag: Flag,
  block: Construction,
  stop: TrainFrontTunnel,
  plus: Plus,
  minus: Minus,
  fit: Scan,
  layers: Layers,
  close: X,
  pause: Pause,
  locate: LocateFixed,
  down: ChevronDown
}
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const all = (q: string) => Array.from(document.querySelectorAll<HTMLElement>(q))
const input = (id: string) => $<HTMLInputElement>(id)
const num = (id: string) => Number(input(id).value)
const int = (n: number) => n.toLocaleString('en-US')
const mins = (ms: number) => +(ms / 60000).toFixed(1)
const clock = (n: number) =>
  [Math.floor(n / 60) % 24, n % 60].map((t) => String(t).padStart(2, '0')).join(':')
const escapeText = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
function decorate() {
  for (const el of all('[data-icon]'))
    el.replaceWith(createElement(icons[el.dataset.icon as keyof typeof icons]))
}
const algorithms = { dijkstra: 'Dijkstra', astar: 'A*', bi: '双向 A*', alt: 'ALT', td: 'TD-Dijkstra' }
const titles = { race: '通勤设置', yen: '备选路线', iso: '可达范围', meet: '跨校约饭' }
const actions = { race: '开始竞速', yen: '查找备选路线', iso: '计算等时圈', meet: '寻找会面站' }
const colors = ['#52e3c1', '#ffab68', '#a790ff', '#5eb5ff', '#ff799f']
const worker = new Worker(new URL('./engine.worker.ts', import.meta.url), { type: 'module' })
let seq = 0
const pending = new Map<number, { resolve: (result: any) => void; reject: (error: Error) => void }>()
worker.onmessage = ({ data: { id, result, error } }) => {
  const fn = pending.get(id)
  if (error) fn?.reject(new Error(error))
  else fn?.resolve(result)
  pending.delete(id)
}
worker.onerror = () => {
  for (const p of pending.values()) p.reject(Error('计算线程加载失败，请检查本地文件'))
  pending.clear()
}
function rpc<T>(type: string, body?: unknown): Promise<T> {
  return new Promise((resolve, reject) => {
    pending.set(++seq, { resolve, reject })
    worker.postMessage({ type, id: seq, body })
  })
}
let city: City,
  net: Network,
  tab: Tab = 'race',
  mode: Mode = 'mixed',
  points: Place[] = [],
  blocks: Block[] = [],
  tool = '',
  answer: Answer | undefined
let limit = 30,
  objective: 'sum' | 'max' = 'max',
  generation = 0,
  timer = 0,
  frame = 0,
  speed = 1,
  progress = 1
const run = $<HTMLButtonElement>('run')
const find = (name: string) => net.places.find((p) => p.name === name)!
const show = (id: string, v: boolean) => ($(id).hidden = !v)
function toast(text: string, delay = 3200) {
  clearTimeout(timer)
  $('toast').textContent = text
  show('toast', true)
  if (delay) timer = window.setTimeout(() => show('toast', false), delay)
}
function invalidate() {
  generation++
  pause()
  answer = undefined
  show('results', false)
  city?.reset()
  run.disabled = false
  run.querySelector('span')!.textContent = actions[tab]
}
function active(sel: string, key: string, value: string) {
  for (const el of all(sel)) el.classList.toggle('active', el.dataset[key] === value)
}
function setTool(value = '') {
  tool = value
  active('[data-tool]', 'tool', tool)
  $('map').classList.toggle('selecting', !!tool)
  if (tool)
    toast(
      tool === 'stop'
        ? '点击地图停运最近的同名站台'
        : tool === 'block'
          ? '点击路段模拟双向封闭'
          : '在地图上点击选点',
      0
    )
  else show('toast', false)
}
async function onPick(xy: XY) {
  if (document.querySelector('aside')!.classList.contains('open')) {
    document.querySelector('aside')!.classList.remove('open')
    return
  }
  if (!tool) return
  const action = tool
  setTool()
  try {
    const res = await rpc<Place | Block>('pick', { xy, tool: action, mode })
    if ('shape' in res) {
      if (
        blocks.some(
          (b) =>
            b.blocked.some((e) => res.blocked.includes(e)) ||
            b.closed.some((i) => res.closed.includes(i))
        )
      )
        return toast('此处已受限，可点击左侧记录解除')
      blocks.push(res)
      renderBlocks()
      toast(res.name + ' · 已重新计算')
    } else {
      points[action === 'end' ? 1 : 0] = res
      renderPoints()
    }
    await calculate(false, false)
  } catch (e) {
    toast((e as Error).message)
  }
}
function renderBlocks() {
  $('restrictions').innerHTML = blocks
    .map((b, i) => '<button data-remove="' + i + '">' + escapeText(b.name) + ' ×</button>')
    .join('')
  for (const el of all('[data-remove]'))
    el.onclick = () => {
      blocks.splice(Number(el.dataset.remove), 1)
      renderBlocks()
      calculate(false, false)
    }
  city.blocks(blocks)
}
function renderPoints() {
  const pair = tab === 'race' || tab === 'yen'
  $('points').className = pair ? 'paired' : ''
  $('points').innerHTML =
    points
      .map(
        (p, i) =>
          '<label class="point ' +
          (i && pair ? 'target' : '') +
          '"><input autocomplete="off" aria-label="' +
          (pair ? (i ? '终点' : '起点') : '出发地 ' + (i + 1)) +
          '" placeholder="搜索学校或地铁站" value="' +
          escapeText(p.name) +
          '">' +
          (!pair && points.length > (tab === 'meet' ? 3 : 1)
            ? '<button title="移除起点" data-del="' + i + '"><i data-icon="close"></i></button>'
            : '') +
          '</label>'
      )
      .join('') +
    (pair
      ? '<button id="swap" title="交换起终点"><i data-icon="swap"></i></button>'
      : points.length < 5
        ? '<button id="add"><i data-icon="plus"></i>添加出发地</button>'
        : '')
  if (pair)
    $('swap').onclick = () => {
      points.reverse()
      renderPoints()
      invalidate()
    }
  if ($('add'))
    $('add').onclick = () => {
      points.push(net.places.find((p) => p.school && !points.includes(p))!)
      renderPoints()
      invalidate()
    }
  for (const el of all('[data-del]'))
    el.onclick = () => {
      points.splice(Number(el.dataset.del), 1)
      renderPoints()
      invalidate()
    }
  all('#points input').forEach((el, i) => {
    const box = el as HTMLInputElement
    const panel = $('placeOptions')
    let matches: Place[] = []
    const choose = (place: Place) => {
      points[i] = place
      box.value = place.name
      show('placeOptions', false)
      box.blur()
      invalidate()
    }
    const list = (query: string) => {
      const rect = box.parentElement!.getBoundingClientRect()
      const available = innerHeight - rect.bottom - 12
      Object.assign(panel.style, {
        left: rect.left + 'px',
        top: (available >= 190 ? rect.bottom + 4 : rect.top - 244) + 'px',
        width: rect.width + 'px'
      })
      matches = net.places.filter((p) => p.name.includes(query)).slice(0, 60)
      panel.innerHTML =
        matches
          .map(
            (p) =>
              '<button type="button">' +
              escapeText(p.name) +
              '<small>' +
              (p.school ? '高校' : '地铁站') +
              '</small></button>'
          )
          .join('') || '<p class="muted">未找到，请试试站名或地图选点</p>'
      all('#placeOptions button').forEach((btn, j) => {
        btn.onmousedown = (e) => e.preventDefault()
        btn.onclick = () => choose(matches[j])
      })
      panel.scrollTop = 0
      show('placeOptions', true)
    }
    box.onfocus = () => {
      box.select()
      list('')
    }
    box.oninput = () => list(box.value.trim())
    box.onblur = () => {
      show('placeOptions', false)
      box.value = points[i]?.name ?? ''
    }
    box.onkeydown = (e) => {
      if (e.isComposing) return
      if (e.key === 'Escape') box.blur()
      if (e.key === 'Enter' && matches[0])
        choose(matches.find((p) => p.name === box.value) ?? matches[0])
    }
  })
  decorate()
}
function fill(el: HTMLInputElement) {
  el.style.setProperty(
    '--fill',
    ((+el.value - Number(el.min)) / (Number(el.max) - Number(el.min))) * 100 + '%'
  )
}
function settings() {
  const td = tab === 'race' && [input('a').value, input('b').value].includes('td')
  show('raceOptions', tab === 'race')
  show('weights', tab === 'yen' || (tab === 'race' && !td))
  const app = $('application')
  app.hidden = tab === 'race' && !td
  if (tab === 'iso')
    app.innerHTML =
      '<h3>时间上限</h3><div class="chips">' +
      [15, 30, 45, 60].map((t) => '<button data-limit="' + t + '">' + t + ' 分</button>').join('') +
      '</div><p>按最早到达时间着色。多个起点共用优先队列，显示从任一起点可达的节点。</p>'
  else if (tab === 'meet')
    app.innerHTML =
      '<h3>公平目标</h3><div class="chips"><button data-goal="max">最慢者用时最短</button><button data-goal="sum">总耗时最短</button></div><p>选择 3–5 个不同起点，比较可共同抵达的地铁站台。换乘站以同一站台为会面位置。</p>'
  else if (tab === 'yen')
    app.innerHTML =
      '<h3>Yen · 前三条无环路径</h3><p>按当前偏好从低到高排列，相邻方案可能只在一个路口不同。</p>'
  else if (td)
    app.innerHTML =
      '<h3>动态时间比较</h3><p>TD 沿途更新拥堵程度，其他算法固定出发时的路况。双方均以耗时为目标。</p>'
  for (const e of all('[data-limit]'))
    e.onclick = () => {
      limit = Number(e.dataset.limit)
      settings()
      invalidate()
    }
  for (const e of all('[data-goal]'))
    e.onclick = () => {
      objective = e.dataset.goal as 'sum' | 'max'
      settings()
      invalidate()
    }
  active('[data-limit]', 'limit', String(limit))
  active('[data-goal]', 'goal', objective)
  active('[data-mode]', 'mode', mode)
  active('[data-tab]', 'tab', tab)
  $('title').textContent = titles[tab]
  all('[data-tool="end"]')[0].hidden = tab === 'iso' || tab === 'meet'
  all('[data-tool="block"]')[0].hidden = mode === 'rail'
  all('[data-tool="stop"]')[0].hidden = mode === 'road'
  if ((tool === 'block' && mode === 'rail') || (tool === 'stop' && mode === 'road')) setTool()
  for (const e of all('[data-mode]'))
    (e as HTMLButtonElement).disabled = tab === 'meet' && e.dataset.mode === 'road'
  run.querySelector('span')!.textContent = actions[tab]
}
function setTime(t: number) {
  input('minute').value = String(t)
  fill(input('minute'))
  $('time').textContent = clock(t)
  $('peak').textContent = Math.abs(t - 480) < 90 ? '早高峰' : Math.abs(t - 1080) < 90 ? '晚高峰' : '平峰'
}
function preset(i: number) {
  const values = [
    [1, 0, 0],
    [1, 1, 0.4],
    [1, 0.1, 2]
  ][i]
  ;['alpha', 'beta', 'gamma'].forEach((k, j) => {
    input(k).value = String(values[j])
    weight(k)
  })
  active('[data-preset]', 'preset', String(i))
}
function weight(k: string) {
  const el = input(k)
  fill(el)
  el.nextElementSibling!.textContent = num(k).toFixed(2)
}
function chooseTab(next: Tab, reset = false) {
  const wasPair = tab === 'race' || tab === 'yen'
  tab = next
  setTool()
  invalidate()
  if (reset) {
    blocks = []
    renderBlocks()
    input('a').value = 'dijkstra'
    input('b').value = 'alt'
    mode = 'mixed'
    setTime(480)
    preset(0)
    limit = 30
    objective = 'max'
  }
  if (tab === 'meet') {
    if (mode === 'road') mode = 'mixed'
    points = ['北京大学', '北京工业大学', '对外经济贸易大学'].map(find)
  } else if (tab === 'iso') points = [find('北京大学')]
  else if (reset || !wasPair) points = [find('北京大学'), find('国贸')]
  renderPoints()
  settings()
  document.querySelector('.scroll')!.scrollTop = 0
  calculate(false, true)
}
function pause() {
  cancelAnimationFrame(frame)
  frame = 0
  if ($('toggle')) {
    $('toggle').replaceChildren(createElement(Play))
    $('toggle').title = '播放'
  }
}
function seek(f: number) {
  progress = f
  city.progress(f)
  const r = answer!
  const max = Math.max(...r.races.map((a) => a.expanded))
  input('progress').value = String(Math.round(f * 1000))
  fill(input('progress'))
  for (const [i, a] of r.races.entries())
    $('expanded' + i).textContent = int(Math.min(a.expanded, Math.floor(f * max)))
  $('counter').textContent = int(Math.floor(max * f)) + ' / ' + int(max)
}
function play() {
  if (!answer?.races.length) return
  if (progress >= 1) seek(0)
  $('toggle').replaceChildren(createElement(Pause))
  $('toggle').title = '暂停'
  let last = performance.now()
  function tick(t: number) {
    seek(Math.min(1, progress + (Math.max(0, t - last) * speed) / 5600))
    last = t
    if (progress < 1) frame = requestAnimationFrame(tick)
    else pause()
  }
  frame = requestAnimationFrame(tick)
}
function journey(r: Answer, i: number) {
  const route = r.routes[i]
  const origin = r.pins[r.tab === 'meet' ? i : 0].name
  const destination = r.pins.at(-1)!.name
  $('legs').innerHTML =
    '<h3>' +
    escapeText(origin) +
    ' → ' +
    escapeText(destination) +
    '</h3><p>' +
    clock(num('minute')) +
    ' 出发 · ' +
    clock(num('minute') + Math.round(route.ms / 60000)) +
    ' 抵达 · ' +
    (route.metres / 1000).toFixed(2) +
    ' km</p>' +
    '<p class="equation">预计 ' +
    mins(route.ms) +
    ' 分钟　换乘 ' +
    route.changes +
    ' 次　加权成本 ' +
    mins(route.cost) +
    ' 分</p>' +
    route.legs
      .map(
        (l) =>
          '<article><div class="row"><b>' +
          escapeText(l.label) +
          '</b><small>' +
          mins(l.ms) +
          ' 分钟 · ' +
          (l.metres / 1000).toFixed(2) +
          ' km</small></div><p>' +
          escapeText(l.via.join(' → ') || '未命名道路') +
          '</p></article>'
      )
      .join('') +
    '<p class="muted">分段取整可能带来尾差。路线为教学推演，未计班次和临时管制。</p>'
  $<HTMLDialogElement>('journey').showModal()
}
function result(r: Answer, animate: boolean) {
  const panel = $('results')
  show('results', true)
  let selected = 0
  const detail = (i: number) => {
    const a = r.routes[i]
    return escapeText(a.steps.join(' → ') || '起终点重合')
  }
  if (r.tab === 'race') {
    panel.innerHTML =
      '<div class="summary"><div class="arrival" id="arrival"></div>' +
      r.races
        .map(
          (a, i) =>
            '<button data-racer="' +
            i +
            '" title="切换路线 · 扫描 ' +
            int(a.scanned) +
            ' 条边" class="metric ' +
            (i ? 'orange' : 'blue') +
            '"><div>' +
            algorithms[a.method] +
            '</div><span><strong id="expanded' +
            i +
            '">' +
            int(a.expanded) +
            '</strong><small>扩展</small><strong>' +
            a.ms.toFixed(2) +
            '</strong><small>ms</small></span></button>'
        )
        .join('') +
      '</div><div class="playback"><button id="toggle" title="播放"><i data-icon="play"></i></button><span class="caption">搜索回放</span><input aria-label="搜索回放进度" id="progress" type="range" min="0" max="1000" value="1000"><span class="counter num" id="counter"></span><button id="speed">' +
      speed +
      '×</button><button id="again" title="从头播放"><i data-icon="reset"></i></button></div>'
    const select = (i: number) => {
      selected = i
      const a = r.routes[i]
      $('arrival').innerHTML =
        '<div><strong>' +
        mins(a.ms) +
        '</strong><span>分钟</span><small>' +
        (a.metres / 1000).toFixed(1) +
        ' km　' +
        a.changes +
        ' 次换乘</small></div><div class="steps" title="' +
        detail(i) +
        '">' +
        detail(i) +
        '</div>'
      if (r.races.some((b) => b.method === 'td'))
        $('arrival').querySelector('.steps')!.textContent =
          algorithms[r.races[i].method] +
          ' · ' +
          clock(num('minute') + Math.round(a.ms / 60000)) +
          ' 抵达'
      $('arrival').insertAdjacentHTML('beforeend', '<button id="trip">行程详情 ›</button>')
      $('trip').onclick = () => journey(r, i)
      all('[data-racer]').forEach((e, j) => e.classList.toggle('chosen', j === i))
      city.choose(i)
    }
    select(0)
    all('[data-racer]').forEach((el, i) => (el.onclick = () => select(i)))
    $('toggle').onclick = () => (frame ? pause() : play())
    $('again').onclick = () => {
      pause()
      seek(0)
      play()
    }
    $('speed').onclick = () => {
      speed = speed === 4 ? 0.5 : speed * 2
      $('speed').textContent = speed + '×'
    }
    input('progress').oninput = () => {
      pause()
      seek(num('progress') / 1000)
    }
    seek(1)
    if (animate) play()
  } else if (r.tab === 'iso') {
    panel.innerHTML =
      '<h3>' +
      limit +
      ' 分钟内可达 ' +
      int(r.counts.reduce((a, b) => a + b, 0)) +
      ' 个节点</h3><div class="bands">' +
      r.counts
        .slice(0, limit / 15)
        .map(
          (c, i) =>
            '<span class="swatch" style="--c:' +
            ['#44f2c9', '#42acff', '#9e84f9', '#fba25b'][i] +
            '">' +
            15 * i +
            '–' +
            (15 * i + 15) +
            ' 分 · ' +
            int(c) +
            '</span>'
        )
        .join('') +
      '</div>'
  } else if (r.tab === 'meet') {
    const times = r.routes.map((a) => a.ms)
    panel.innerHTML =
      '<h3>相约 ' +
      escapeText(r.pins.at(-1)!.name) +
      '　<small>最长 ' +
      mins(Math.max(...times)) +
      ' 分钟 · 合计 ' +
      mins(times.reduce((s, t) => s + t, 0)) +
      ' 分钟</small></h3><div class="bands">' +
      times
        .map(
          (v, i) =>
            '<span class="swatch" style="--c:' +
            colors[i] +
            '">' +
            escapeText(points[i].name) +
            ' · ' +
            mins(v) +
            ' 分</span>'
        )
        .join('') +
      '</div>'
  } else {
    panel.innerHTML =
      '<div class="summary">' +
      r.routes
        .map(
          (a, i) =>
            '<button class="option" data-option="' +
            i +
            '" style="--c:' +
            colors[i] +
            '"><span>方案 ' +
            (i + 1) +
            '<small>权值 ' +
            mins(a.cost) +
            '</small></span><strong>' +
            mins(a.ms) +
            ' 分钟<small>' +
            a.changes +
            ' 次换乘</small></strong></button>'
        )
        .join('') +
      '</div><div class="detail" id="details"></div>'
    all('[data-option]').forEach(
      (el, i) =>
        (el.onclick = () => {
          selected = i
          active('[data-option]', 'option', String(i))
          city.choose(i)
          $('details').innerHTML =
            detail(i) +
            ' · ' +
            (r.routes[i].metres / 1000).toFixed(2) +
            ' km　<button id="trip">行程详情 ›</button>'
          $('trip').onclick = () => journey(r, selected)
        })
    )
    all('[data-option]')[0].click()
  }
  if (r.tab === 'meet')
    all('.bands .swatch').forEach((el, i) => {
      const btn = document.createElement('button')
      btn.className = 'swatch'
      btn.style.cssText = el.style.cssText
      btn.textContent = el.textContent + ' ›'
      btn.onclick = () => journey(r, i)
      el.replaceWith(btn)
    })
  decorate()
}
async function calculate(animate = true, fit = true) {
  invalidate()
  const version = generation
  run.disabled = true
  run.querySelector('span')!.textContent = '计算中…'
  const request: Request = {
    tab,
    points,
    profile: {
      minute: num('minute'),
      alpha: num('alpha'),
      beta: num('beta'),
      gamma: num('gamma'),
      mode,
      closed: blocks.flatMap((b) => b.closed),
      blocked: blocks.flatMap((b) => b.blocked)
    },
    methods: [input('a').value, input('b').value] as Method[],
    limit,
    objective
  }
  try {
    const r = await rpc<Answer>('run', request)
    if (version !== generation) return
    answer = r
    city.display(r, fit)
    result(r, animate)
  } catch (e) {
    if (version === generation) toast((e as Error).message, 5500)
  } finally {
    if (version === generation) {
      run.disabled = false
      run.querySelector('span')!.textContent = actions[tab]
    }
  }
}
async function start() {
  decorate()
  net = await rpc<Network>('init')
  city = new City(net, onPick)
  $('scale').textContent = int(net.n) + ' 顶点　·　' + int(net.m) + ' 有向边'
  for (const k of ['a', 'b']) {
    $(k).innerHTML = Object.entries(algorithms)
      .map(([id, name]) => '<option value="' + id + '">' + name + '</option>')
      .join('')
    $(k).onchange = () => {
      settings()
      invalidate()
    }
  }
  for (const e of all('[data-tab]')) e.onclick = () => chooseTab(e.dataset.tab as Tab)
  for (const e of all('[data-mode]'))
    e.onclick = () => {
      mode = e.dataset.mode as Mode
      settings()
      invalidate()
    }
  for (const e of all('[data-min]'))
    e.onclick = () => {
      setTime(Number(e.dataset.min))
      invalidate()
    }
  for (const e of all('[data-preset]'))
    e.onclick = () => {
      preset(Number(e.dataset.preset))
      invalidate()
    }
  for (const e of all('[data-tool]'))
    e.onclick = () => setTool(e.dataset.tool === tool ? '' : e.dataset.tool)
  for (const k of ['alpha', 'beta', 'gamma'])
    $(k).oninput = () => {
      weight(k)
      active('[data-preset]', 'preset', '')
      invalidate()
    }
  $('minute').oninput = () => {
    setTime(num('minute'))
    invalidate()
  }
  $('settings').onclick = () => document.querySelector('aside')!.classList.toggle('open')
  $('plus').onclick = () => city.map.zoomIn()
  $('minus').onclick = () => city.map.zoomOut()
  $('fit').onclick = () => city.fit()
  $('tilt').onclick = () => city.tilt()
  $('layers').onclick = () => ($('visibility').hidden = !$('visibility').hidden)
  $('metro').onchange = () => city.transit(input('metro').checked)
  $('tree').onchange = () => city.tree(input('tree').checked)
  $('reset').onclick = () => chooseTab(tab, true)
  $('help').onclick = $('formula').onclick = () => $<HTMLDialogElement>('guide').showModal()
  $('close').onclick = () => $<HTMLDialogElement>('guide').close()
  $('closeTrip').onclick = () => $<HTMLDialogElement>('journey').close()
  const experiment = async () => {
    const k = num('factor')
    fill(input('factor'))
    $('factorValue').textContent = k.toFixed(1)
    const a = await rpc<ReturnType<typeof counterexample>>('demo', k)
    $('priority').textContent =
      'f(A) = 4.5 + ' +
      k.toFixed(1) +
      ' × ' +
      a.lower.toFixed(2) +
      ' ≈ ' +
      a.priority.toFixed(2) +
      ' 秒　|　f(T) = 10 秒'
    const good = a.exact === a.weighted
    $('direct').style.stroke = good ? '#526881' : '#ffab68'
    $('detour').style.stroke = good ? '#52e3c1' : '#526881'
    $('demoResult').textContent =
      'Dijkstra 为 ' +
      a.exact +
      ' 秒，A* 为 ' +
      a.weighted +
      ' 秒，扩展 ' +
      a.expanded +
      ' 个点。' +
      (good ? '先扩展 A，随后用更短的路线更新 T。' : 'T 提前出堆，错过了经 A 的更短路线。')
  }
  $('demo').onclick = () => {
    input('factor').value = '1'
    experiment()
    $<HTMLDialogElement>('lab').showModal()
  }
  $('factor').oninput = experiment
  $('closeLab').onclick = () => $<HTMLDialogElement>('lab').close()
  run.onclick = () => {
    document.querySelector('aside')!.classList.remove('open')
    setTool()
    calculate()
  }
  window.onkeydown = (e) => {
    if (e.key === 'Escape') {
      setTool()
      show('visibility', false)
      document.querySelector('aside')!.classList.remove('open')
    }
  }
  chooseTab('race', true)
}
start().catch((e) => {
  console.error(e)
  toast('初始化失败 · ' + e.message, 0)
})
