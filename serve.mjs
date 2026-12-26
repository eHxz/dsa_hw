// No npm dependencies needed to review the built application.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { spawn } from 'node:child_process'
const port = Number(process.env.PORT || 4173)
const types = {
  html: 'text/html; charset=utf-8',
  css: 'text/css',
  js: 'text/javascript',
  json: 'application/json',
  pbf: 'application/x-protobuf',
  bin: 'application/octet-stream'
}
const server = createServer(async (req, res) => {
  const pathname = new URL(req.url, 'http://localhost').pathname
  const file =
    pathname === '/'
      ? 'dist/index.html'
      : pathname.startsWith('/data/')
        ? pathname.slice(1)
        : 'dist' + pathname
  if (!/^(?:data|dist)\/(?:[\w-]+\/)*[\w.-]+\.(?:bin|pbf|js|css|html|json)$/.test(file)) {
    res.writeHead(404)
    res.end()
    return
  }
  try {
    const bytes = await readFile(fileURLToPath(new URL(file, import.meta.url)))
    res.writeHead(200, { 'Content-Type': types[file.split('.').at(-1)], 'Cache-Control': 'no-cache' })
    res.end(bytes)
  } catch {
    res.writeHead(404)
    res.end()
  }
})
server.listen(port, '127.0.0.1', () => {
  const address = 'http://127.0.0.1:' + server.address().port
  console.log('Beijing Commute Graph  ' + address)
  if (process.platform === 'win32' && process.argv.includes('--open')) {
    spawn('explorer.exe', [address], { windowsHide: true, stdio: 'ignore' }).on('error', () =>
      console.log('Open the URL above in a browser.')
    )
  }
})
export default server
