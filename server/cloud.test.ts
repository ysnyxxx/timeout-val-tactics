import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import type { Services } from './app.ts'
import { createApp } from './app.ts'
import type { PlanStore } from './plans.ts'
import { PLAN_MAX_BYTES } from './plans.ts'
import { Quota } from './quota.ts'
import type { VideoStore } from './videos.ts'
import { cachedVideos, parseRange } from './videos.ts'

const MB = 1024 * 1024
const big = Buffer.alloc(9 * MB, 'abcdefg')
const plan = { mapId: 'haven', side: 'attack', roster: ['sova'], showPros: true, boards: {} }

const saved = new Map<string, string>()
const plans: PlanStore = {
  async save(text) {
    const id = String(saved.size).padStart(22, 'a')
    saved.set(id, text)
    return id
  },
  load: async (id) => saved.get(id) ?? null,
}
const videos: VideoStore = {
  list: async () => [{ path: 'skills/kayo/flash drive.mp4', size: big.length, contentType: 'video/mp4' }],
  read: (_path, start, end) => Readable.from([big.subarray(start, end + 1)]),
}
const VIDEO = '/videos/skills/kayo/flash%20drive.mp4'

let folder: string
const servers: Server[] = []

async function start(services?: Services): Promise<string> {
  const server = createApp(folder, services)
  servers.push(server)
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`
}

let base: string
beforeAll(async () => {
  folder = mkdtempSync(join(tmpdir(), 'timeout-cloud-'))
  writeFileSync(join(folder, 'index.html'), 'app')
  base = await start({ plans, videos })
})
afterAll(async () => {
  await Promise.all(servers.map((server) => new Promise((resolve) => server.close(resolve))))
  rmSync(folder, { recursive: true })
})

const post = (body: string, headers: Record<string, string> = {}, to = base) =>
  fetch(`${to}/api/plans`, { method: 'POST', body, headers: { 'Content-Type': 'application/json', ...headers } })

describe('without Google services', () => {
  it('says so, and refuses plans and videos', async () => {
    const plain = await start()
    expect(await (await fetch(`${plain}/api/cloud`)).json()).toEqual({ share: false, coach: false, videos: [] })
    expect((await post(JSON.stringify(plan), {}, plain)).status).toBe(405)
    expect((await fetch(plain + VIDEO)).status).toBe(404)
  })
})

describe('shared plans', () => {
  it('saves a plan and gives it back without the extra parts', async () => {
    const res = await post(JSON.stringify({ ...plan, extra: 'x' }))
    expect(res.status).toBe(201)
    const { id } = (await res.json()) as { id: string }
    const back = await fetch(`${base}/api/plans/${id}`)
    expect(back.headers.get('content-type')).toContain('application/json')
    expect(await back.json()).toEqual(plan)
  })

  it('refuses things that are not a plan', async () => {
    for (const bad of ['', '{', '[]', '{}', JSON.stringify({ ...plan, side: 'both' }), JSON.stringify({ ...plan, boards: [] })]) {
      expect((await post(bad)).status).toBe(400)
    }
    expect((await post(JSON.stringify(plan), { 'Content-Type': 'text/plain' })).status).toBe(415)
    expect((await post(' '.repeat(PLAN_MAX_BYTES + 1))).status).toBe(413)
  })

  it('does not find unknown or odd ids', async () => {
    for (const id of ['b'.repeat(22), 'short', '%2e%2e', '']) {
      expect((await fetch(`${base}/api/plans/${id}`)).status).toBe(404)
    }
  })

  it('stops one address that shares too much, going by the address Google adds', async () => {
    const from = (list: string) => post(JSON.stringify(plan), { 'X-Forwarded-For': list })
    for (let i = 0; i < 30; i++) expect((await from(`${i}.0.0.1, 9.9.9.9`)).status).toBe(201)
    expect((await from('1.1.1.1, 9.9.9.9')).status).toBe(429)
    expect((await from('9.9.9.9, 8.8.8.8')).status).toBe(201)
  })

  it('answers 503 when the database fails', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const fail = async () => { throw new Error('down') }
    const broken = await start({ plans: { save: fail, load: fail }, videos: { ...videos, list: fail } })
    expect((await post(JSON.stringify(plan), {}, broken)).status).toBe(503)
    expect((await fetch(`${broken}/api/plans/${'a'.repeat(22)}`)).status).toBe(503)
    expect(await (await fetch(`${broken}/api/cloud`)).json()).toEqual({ share: true, coach: false, videos: [] })
    expect(log).toHaveBeenCalledTimes(3)
    log.mockRestore()
  })
})

describe('videos', () => {
  it('lists them for the app', async () => {
    expect(await (await fetch(`${base}/api/cloud`)).json()).toEqual({ share: true, coach: false, videos: ['skills/kayo/flash drive.mp4'] })
  })

  it('sends the part asked for, at most 8 MB at once', async () => {
    const part = await fetch(base + VIDEO, { headers: { Range: 'bytes=5-9' } })
    expect(part.status).toBe(206)
    expect(part.headers.get('content-range')).toBe(`bytes 5-9/${big.length}`)
    expect(Buffer.from(await part.arrayBuffer())).toEqual(big.subarray(5, 10))
    const open = await fetch(base + VIDEO, { headers: { Range: 'bytes=0-' } })
    expect(open.headers.get('content-range')).toBe(`bytes 0-${8 * MB - 1}/${big.length}`)
    expect((await open.arrayBuffer()).byteLength).toBe(8 * MB)
  })

  it('sends the whole video without a length, which Cloud Run needs for big files', async () => {
    const res = await fetch(base + VIDEO)
    expect(res.status).toBe(200)
    expect(res.headers.get('content-length')).toBeNull()
    expect((await res.arrayBuffer()).byteLength).toBe(big.length)
  })

  it('refuses unknown files and parts outside the video', async () => {
    for (const path of ['/videos/skills/READ-ME.txt', '/videos/', '/videos/%E0%A4%A']) {
      expect((await fetch(base + path)).status).toBe(404)
    }
    expect((await fetch(base + VIDEO, { headers: { Range: `bytes=${big.length}-` } })).status).toBe(416)
  })

  it('reads every kind of range', () => {
    expect(parseRange('bytes=2-', 10)).toEqual({ start: 2, end: 9 })
    expect(parseRange('bytes=2-99', 10)).toEqual({ start: 2, end: 9 })
    expect(parseRange('bytes=-3', 10)).toEqual({ start: 7, end: 9 })
    expect(parseRange('bytes=-0', 10)).toBeNull()
    expect(parseRange('bytes=10-', 10)).toBeNull()
    for (const odd of [undefined, 'bytes=-', 'bytes=5-2', 'bytes=0-1,4-5', 'lines=1-2']) expect(parseRange(odd, 10)).toBeUndefined()
  })

  it('keeps the list for a while, but not a failure', async () => {
    const list = vi.fn(videos.list)
    list.mockRejectedValueOnce(new Error('down'))
    const cached = cachedVideos({ ...videos, list })
    await expect(cached.list()).rejects.toThrow('down')
    await cached.list()
    await cached.list()
    expect(list).toHaveBeenCalledTimes(2)
  })
})

describe('quota', () => {
  it('counts per key and starts again after the window', () => {
    const quota = new Quota(2, 1000)
    expect([quota.take('a', 2, 0), quota.take('a', 1, 999), quota.take('b', 1, 999), quota.take('a', 1, 1000)]).toEqual([true, false, true, true])
  })
})
