/** Exercise the real production bundle, with all external requests forbidden. */
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { writeFileSync, mkdirSync } from 'node:fs'
process.env.PORT = '0'
const { default: server } = await import('../serve.mjs')
if (!server.listening) await new Promise((resolve) => server.once('listening', resolve))
const base = 'http://127.0.0.1:' + server.address().port
const errors = [],
  remote = []
const browser = await chromium.launch({
  channel: process.env.BROWSER || 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader']
})
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })
  await ctx.route('**/*', (route) => {
    const url = route.request().url()
    if (url.startsWith(base + '/') || url.startsWith('blob:') || url.startsWith('data:'))
      return route.continue()
    remote.push(url)
    return route.abort()
  })
  const p = await ctx.newPage()
  // Count real WebGL submissions of large instanced layers separately from
  // animation callbacks. No instrumentation is shipped with the application.
  await p.addInitScript(() => {
    window.traceFrames = 0
    const gl = WebGL2RenderingContext.prototype
    for (const name of ['drawArraysInstanced', 'drawElementsInstanced']) {
      const draw = gl[name]
      gl[name] = function (...args) {
        if (args.at(-1) > 20000) window.traceFrames++
        return draw.apply(this, args)
      }
    }
  })
  p.setDefaultTimeout(12000)
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 200))
  })
  p.on('response', (r) => {
    if (!r.ok()) errors.push(r.status() + ' ' + r.url())
  })
  const shots = process.argv.includes('--shots')
  const shot = async (name) => {
    if (shots) {
      await p.mouse.move(6, 4)
      await p.waitForTimeout(900)
      await p.screenshot({ path: 'docs/' + name + '.png' })
    }
  }
  const click = (s) => p.locator(s).click()
  const text = (s) => p.locator(s).innerText()
  const wait = () => p.locator('#results').waitFor({ state: 'visible' })
  const choose = async (i, name) => {
    const el = p.locator('.point input').nth(i)
    await el.focus()
    await el.fill(name)
    await el.press('Enter')
    assert.equal(await el.inputValue(), name)
  }
  const run = async () => {
    await click('#run')
    await wait()
  }
  const tab = async (name) => {
    await click('[data-tab=' + name + ']')
    await wait()
  }
  const mapClick = async (x, y) => {
    const b = await p.locator('#map').boundingBox()
    await p.mouse.click(b.x + x * b.width, b.y + y * b.height)
  }
  await p.goto(base)
  await wait()
  await p.waitForTimeout(1050)
  const example = await text('#arrival')
  console.log('Default', example, await text('#expanded0'), await text('#expanded1'))
  assert.match(example, /分钟/)
  assert.equal(await p.locator('#map canvas').count(), 2)
  await shot('race')
  await click('#demo')
  await p.locator('#factor').fill('3')
  await p.getByText(/T 提前出堆/).waitFor()
  await shot('counterexample')
  await click('#closeLab')
  await click('#trip')
  assert.match(await text('#legs'), /加权成本/)
  await click('#closeTrip')
  await click('#tilt')
  await p.waitForTimeout(1000)
  await shot('city')
  await click('#fit')
  await p.waitForTimeout(650)
  await click('#toggle')
  const { frames, submissions } = await p.evaluate(
    () =>
      new Promise((resolve) => {
        window.traceFrames = 0
        const t = []
        function next(at) {
          t.push(at)
          if (at - t[0] > 1800) resolve({ frames: t, submissions: window.traceFrames })
          else requestAnimationFrame(next)
        }
        requestAnimationFrame(next)
      })
  )
  const fps = +((1000 * (frames.length - 1)) / (frames.at(-1) - frames[0])).toFixed(1)
  const traceHz = +((submissions * 1000) / (frames.at(-1) - frames[0])).toFixed(1)
  console.log('Replay rAF/s', fps, 'large trace draws/s', traceHz)
  assert(submissions > 0, 'No GPU trace submitted during replay')
  await click('#toggle')
  const pct = Number(await p.inputValue('#progress'))
  assert(pct > 0 && pct < 1000)
  await shot('replay')
  await click('#speed')
  assert.equal(await text('#speed'), '2×')
  await click('#layers')
  await click('#tree')
  await click('#metro')
  await click('#metro')
  await click('#tree')
  await click('#layers')
  await click('[data-tool=block]')
  await mapClick(0.43, 0.42)
  await p.locator('#restrictions button').waitFor()
  await click('#restrictions button')
  await wait()
  await choose(1, '北京大学')
  await run()
  assert.match(await text('#arrival'), /起终点重合/)
  await click('[data-tool=stop]')
  await mapClick(0.58, 0.48)
  await p.locator('#restrictions button').waitFor()
  assert.match(await text('#restrictions'), /停运/)
  await click('#restrictions button')
  await wait()
  await click('[data-tool=start]')
  await mapClick(0.48, 0.46)
  await p.waitForTimeout(350)
  assert.notEqual(await p.locator('.point input').first().inputValue(), '北京大学')
  await choose(0, '北京大学东门')
  await choose(1, '国贸')
  await click('[data-mode=rail]')
  await run()
  assert.match(await text('#arrival'), /42.3/)
  await click('#trip')
  assert.match(await text('#legs'), /换乘/)
  await shot('journey')
  await click('#closeTrip')
  await tab('yen')
  assert.equal(await p.locator('[data-option]').count(), 3)
  await tab('race')
  await wait()
  await p.selectOption('#b', 'td')
  assert(await p.isHidden('#weights'))
  await run()
  await click('[data-racer="1"]')
  assert.match(await text('#arrival'), /TD-Dijkstra/)
  await click('[data-mode=bike]')
  await p.selectOption('#b', 'bi')
  await click('[data-preset="2"]')
  assert.equal(await p.inputValue('#gamma'), '2')
  await click('[data-min="1080"]')
  await run()
  await choose(0, '红庙')
  await choose(1, '平谷')
  await click('[data-mode=rail]')
  await run()
  assert.match(await text('#arrival'), /22号线/)
  await shot('express')
  console.log('Line 22', await text('#arrival'))
  await click('#reset')
  await wait()
  await tab('yen')
  assert.equal(await p.locator('[data-option]').count(), 3)
  await click('[data-option="1"]')
  await shot('alternatives')
  await tab('iso')
  assert.match(await text('#results'), /30 分钟/)
  await shot('iso')
  await click('#add')
  await click('[data-limit="45"]')
  await run()
  assert.match(await text('#results'), /45 分钟/)
  await tab('meet')
  console.log('Minimax', await text('#results'))
  await shot('meeting')
  await click('[data-goal=sum]')
  await run()
  console.log('MinSum', await text('#results'))
  await click('#add')
  await click('#add')
  await run()
  assert.equal(await p.locator('.swatch').count(), 5)
  await click('.swatch:first-child')
  await click('#closeTrip')
  await tab('race')
  await run()
  await p.setViewportSize({ width: 390, height: 844 })
  await click('#fit')
  await shot('mobile')
  await click('#settings')
  assert(await p.locator('aside.open').count())
  await click('#run')
  await wait()
  assert.equal(await p.locator('aside.open').count(), 0)
  assert.deepEqual(errors, [])
  assert.deepEqual(remote, [])
  const renderer = await p.evaluate(() => {
    const ctx = document.createElement('canvas').getContext('webgl2')
    return ctx.getParameter(ctx.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
  })
  const result = {
    chrome: browser.version(),
    renderer,
    viewport: '1440 × 900',
    fps,
    traceHz,
    observedMs: Math.round(frames.at(-1) - frames[0]),
    errors,
    remote,
    example
  }
  console.log('PASS offline UI', result)
  if (shots) writeFileSync('docs/browser.json', JSON.stringify(result, null, 2) + '\n')
} catch (e) {
  console.error('browser errors', errors, remote)
  mkdirSync('tmp', { recursive: true })
  const page = browser.contexts()[0]?.pages()[0]
  if (page) await page.screenshot({ path: 'tmp/browser-error.png' })
  throw e
} finally {
  await browser.close()
  server.close()
}
