import { afterEach, describe, expect, it, vi } from 'vitest'

import { loadCloud, loadSharedPlan, matchClips, NO_CLOUD, skillClips } from '../cloud.ts'

const answer = (body: string, type: string, status = 200) =>
  vi.stubGlobal('fetch', async () => new Response(body, { status, headers: { 'Content-Type': type } }))

afterEach(() => vi.unstubAllGlobals())

describe('cloud', () => {
  it('is off when the server is missing or answers with a page', async () => {
    answer('<html>', 'text/html')
    expect(await loadCloud()).toEqual(NO_CLOUD)
    vi.stubGlobal('fetch', async () => { throw new TypeError('offline') })
    expect(await loadCloud()).toEqual(NO_CLOUD)
  })

  it('reads what the server has', async () => {
    answer('{"share":true,"videos":["matches/haven/a.mp4",5]}', 'application/json; charset=utf-8')
    expect(await loadCloud()).toEqual({ share: true, coach: false, videos: ['matches/haven/a.mp4'] })
  })

  it('tells a plan that is gone from a failure', async () => {
    answer('{}', 'application/json', 404)
    expect(await loadSharedPlan('x')).toBeNull()
    answer('{}', 'application/json', 503)
    await expect(loadSharedPlan('x')).rejects.toThrow('503')
  })
})

describe('video names', () => {
  const titles = (videos: string[], agent: string, ability: string) => skillClips(videos, agent, ability).map((c) => c.title)

  it('find the skill, however the name is written', () => {
    const videos = ['skills/kayo/flash-drive.mp4', 'skills/KAY-O/Flash Drive 2.mp4', 'skills/KAY/O/FLASH_drive_haven A.webm', 'skills/sova/flash-drive.mp4', 'matches/kayo/flash-drive.mp4']
    expect(titles(videos, 'kay/o', 'flash-drive')).toEqual(['flash drive', 'Flash Drive 2', 'FLASH drive haven A'])
    expect(titles(videos, 'kay/o', 'zero-point')).toEqual([])
    expect(titles(['skills/sova/hunters-fury.mp4'], 'sova', "hunter's-fury")).toHaveLength(1)
  })

  it('find match videos by map and make safe links', () => {
    expect(matchClips(['matches/Haven/my game #1.mp4', 'matches/bind/x.mp4', 'matches/loose.mp4'], 'haven')).toEqual([
      { title: 'my game #1', url: '/videos/matches/Haven/my%20game%20%231.mp4' },
    ])
  })
})
