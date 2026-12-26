import { readFileSync } from 'node:fs'
import { Graph } from '../core/graph'
export function load() {
  const bytes = (file: string) => Uint8Array.from(readFileSync('data/' + file + '.bin')).buffer
  const g = new Graph(JSON.parse(readFileSync('data/meta.json', 'utf8')), bytes('graph'))
  return { g, landmarks: new Uint32Array(bytes('alt')) }
}
export function random(seed: number) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}
