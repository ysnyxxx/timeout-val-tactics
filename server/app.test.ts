import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import type { Server } from 'node:http'
import { request } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { createApp } from './app.ts'

let folder: string
let server: Server
let base: string

beforeAll(async () => {
  folder = mkdtempSync(join(tmpdir(), 'timeout-server-'))
  const root = join(folder, 'dist')
  mkdirSync(join(root, 'assets'), { recursive: true })
  writeFileSync(join(folder, 'secret.txt'), 'secret')
  writeFileSync(join(root, 'index.html'), '<title>TIMEOUT</title>')
  writeFileSync(join(root, 'assets', 'index-abc123.js'), 'console.log(1)')
  writeFileSync(join(root, 'agent.webp'), 'image')
  server = createApp(root)
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})

afterAll(async () => {
  await new Promise((resolve) => server.close(resolve))
  rmSync(folder, { recursive: true })
})

/** Sends the path exactly as written. `fetch` would tidy up `..` first. */
function rawStatus(path: string): Promise<number | undefined> {
  return new Promise((resolve, reject) => {
    request(`${base}/`, { path }, (res) => {
      res.resume()
      resolve(res.statusCode)
    })
      .on('error', reject)
      .end()
  })
}

describe('server', () => {
  it('serves the app at the root and asks browsers to check for a new version', async () => {
    const res = await fetch(`${base}/?from=devpost`)
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('text/html; charset=utf-8')
    expect(res.headers.get('cache-control')).toBe('no-cache')
    expect(await res.text()).toContain('TIMEOUT')
  })

  it('lets browsers keep hashed assets', async () => {
    const res = await fetch(`${base}/assets/index-abc123.js`)
    expect(res.headers.get('cache-control')).toContain('immutable')
    expect(res.headers.get('content-type')).toBe('text/javascript; charset=utf-8')
  })

  it('compresses text only when the browser accepts it', async () => {
    const zipped = await fetch(`${base}/`, { headers: { 'Accept-Encoding': 'gzip' } })
    expect(zipped.headers.get('content-encoding')).toBe('gzip')
    expect(await zipped.text()).toContain('TIMEOUT')
    const plain = await fetch(`${base}/`, { headers: { 'Accept-Encoding': 'identity' } })
    expect(plain.headers.get('content-encoding')).toBeNull()
    const image = await fetch(`${base}/agent.webp`, { headers: { 'Accept-Encoding': 'gzip' } })
    expect(image.headers.get('content-encoding')).toBeNull()
    expect(image.headers.get('content-type')).toBe('image/webp')
  })

  it('reports health', async () => {
    const res = await fetch(`${base}/api/health`)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ status: 'ok' })
  })

  it('answers HEAD without a body', async () => {
    const res = await fetch(`${base}/`, { method: 'HEAD' })
    expect(res.status).toBe(200)
    expect(await res.text()).toBe('')
  })

  it('rejects unknown paths and other methods', async () => {
    expect((await fetch(`${base}/missing.js`)).status).toBe(404)
    expect((await fetch(`${base}/`, { method: 'POST', body: 'x' })).status).toBe(405)
  })

  it.each(['/../secret.txt', '/%2e%2e/secret.txt', '/assets/../../secret.txt'])(
    'does not serve files outside the build folder: %s',
    async (path) => {
      expect(await rawStatus(path)).toBe(404)
    },
  )

  it('refuses to start without a build', () => {
    expect(() => createApp(join(folder, 'dist', 'assets'))).toThrow('npm run build')
  })
})
