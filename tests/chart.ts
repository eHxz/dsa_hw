import { writeFileSync } from 'node:fs'
export function chart(paths: { method: string; ms: { median: number }; expanded: { mean: number } }[]) {
  const labels = ['Dijkstra', 'A*', '双向 A*', 'ALT', '时间依赖']
  const maxTime = Math.max(...paths.map((x) => x.ms.median))
  const maxN = Math.max(...paths.map((x) => x.expanded.mean))
  const rows = paths
    .map(({ ms, expanded }, i) => {
      const w = (ms.median / maxTime) * 225,
        h = (expanded.mean / maxN) * 245
      return (
        '<g transform="translate(0 ' +
        (100 + 45 * i) +
        ')"><text x="28">' +
        labels[i] +
        '</text>' +
        '<rect x="166" y="-14" width="' +
        w +
        '" height="17" fill="#148575" rx="4"/><text x="' +
        (176 + w) +
        '">' +
        ms.median.toFixed(2) +
        '</text>' +
        '<rect x="524" y="-14" width="' +
        h +
        '" height="17" fill="#4377b1" rx="4"/><text x="' +
        (535 + h) +
        '">' +
        Math.round(expanded.mean).toLocaleString('en-US') +
        '</text></g>'
      )
    })
    .join('')
  writeFileSync(
    'docs/benchmark.svg',
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 875 320" font-family="Arial,Microsoft YaHei,sans-serif" font-size="17" fill="#142e43"><rect width="875" height="320" fill="#f3f7fa" rx="15"/><g font-size="19" font-weight="bold"><text x="28" y="45">算法</text><text x="166" y="45">耗时中位数 / ms</text><text x="524" y="45">平均扩展节点数</text></g><path d="M28 62 H840" stroke="#cddbe6"/>' +
      rows +
      '</svg>'
  )
}
