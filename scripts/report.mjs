// Render the editable Chinese Markdown source with the locally installed browser.
// Each page is deliberately checked before printing, including its image assets.
import { chromium } from 'playwright-core'
import { marked } from 'marked'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

const md = readFileSync('docs/报告.md', 'utf8')
const text = md.split('<!-- page -->')
const labels = ['项目概览', '路网建模', '搜索原理', '性能实验', '场景应用', '外部对照', '交互演示', '工程交付']
assert.equal(text.length, labels.length)
const sections = text
  .map((section, i) => {
    const parsed = marked
      .parse(section.trim())
      .replace(/<img src="([\w.-]+)" alt="([^"]+)">/g, (_, src, alt) => {
        const mime = src.endsWith('.svg') ? 'svg+xml' : 'png'
        return (
          '<img src="data:image/' +
          mime +
          ';base64,' +
          readFileSync('docs/' + src).toString('base64') +
          '" alt="' +
          alt +
          '">'
        )
      })
    return (
      '<section id="p' +
      (i + 1) +
      '"><header><span>BEIJING COMMUTE GRAPH</span><span>0' +
      (i + 1) +
      '　' +
      labels[i] +
      '</span></header><main>' +
      parsed +
      '</main><footer><span>数据结构与算法　 /　 信息科学技术学院 · 宋佳程</span><span>v1.0.0　　' +
      (i + 1) +
      ' / ' +
      text.length +
      '</span></footer></section>'
    )
  })
  .join('')
const html =
  '<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><title>京行 · 北京通勤沙盘 | 宋佳程</title><style>' +
  readFileSync('scripts/report.css', 'utf8') +
  '</style></head><body>' +
  sections +
  '</body></html>'
mkdirSync('tmp/pdfs', { recursive: true })
const source = resolve('tmp/pdfs/report.html')
writeFileSync(source, html)
const browser = await chromium.launch({ channel: process.env.BROWSER || 'chrome', headless: true })
try {
  const page = await browser.newPage()
  await page.emulateMedia({ media: 'print' })
  await page.goto(pathToFileURL(source).href)
  const checks = await page.evaluate(async () => {
    await document.fonts.ready
    await Promise.all(Array.from(document.images, (img) => img.decode()))
    return Array.from(document.querySelectorAll('section'), (s) => {
      const m = s.querySelector('main'),
        f = s.querySelector('footer')
      return {
        page: s.id,
        space: Math.round(f.getBoundingClientRect().top - m.getBoundingClientRect().bottom),
        overflow: m.scrollWidth - m.clientWidth
      }
    })
  })
  console.table(checks)
  const valid = checks.every((c) => c.space >= 8 && c.overflow <= 1)
  const output = valid ? 'docs/宋佳程-京行通勤沙盘.pdf' : 'tmp/pdfs/preview.pdf'
  await page.pdf({
    path: output,
    preferCSSPageSize: true,
    printBackground: true,
    tagged: true,
    outline: true
  })
  assert(valid, 'Page content too close to footer or wider than text column')
} finally {
  await browser.close()
}
