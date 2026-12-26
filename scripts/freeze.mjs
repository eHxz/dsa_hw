// Bundle a dependency-free review harness for an air-gapped Node.js machine.
import { build } from 'esbuild'
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
await build({
  entryPoints: { check: 'tests/test.ts', benchmark: 'tests/bench.ts', index: 'scripts/index.ts' },
  platform: 'node',
  target: 'node22',
  bundle: true,
  format: 'esm',
  outdir: 'dist',
  outExtension: { '.js': '.mjs' }
})
const read = (file) => readFileSync(file, 'utf8').replaceAll('\r\n', '\n').trim()
const notices = new Map()
for (const [path, pkg] of Object.entries(JSON.parse(read('package-lock.json')).packages)) {
  if (!path || pkg.dev) continue
  const name = path.split('node_modules/').at(-1)
  let text = ''
  if (name.startsWith('@math.gl/')) text = read('node_modules/@deck.gl/core/LICENSE')
  else if (name === 'murmurhash-js')
    text = read(path + '/README.md')
      .split('## License (MIT)')
      .at(-1)
      .trim()
  else
    text = readdirSync(path)
      .filter((f) => /^(license|notice|copying)/i.test(f))
      .map((f) => read(path + '/' + f))
      .join('\n')
  if (!text) throw Error('License missing: ' + name)
  if (!notices.has(text)) notices.set(text, [])
  notices.get(text).push(name + ' ' + pkg.version + ' (' + pkg.license + ')')
}
writeFileSync(
  'dist/THIRD_PARTY.txt',
  [...notices].map(([text, names]) => names.join('\n') + '\n\n' + text).join('\n\n==========\n\n') + '\n'
)
