import type { Readable } from 'node:stream'
import { Storage } from '@google-cloud/storage'

export interface StoredVideo {
  /** Path in the bucket, such as `skills/kayo/flash-drive.mp4`. */
  readonly path: string
  readonly size: number
  readonly contentType: string
}

export interface VideoStore {
  list(): Promise<readonly StoredVideo[]>
  /** Reads bytes `start` to `end`, both included. */
  read(path: string, start: number, end: number): Readable
}

/** The kinds of video every browser can play. */
const VIDEO_TYPES: Readonly<Record<string, string>> = { mp4: 'video/mp4', webm: 'video/webm' }

/** Videos in a private Cloud Storage bucket. Only the two folders below are ever shown. */
export function bucketVideos(bucketName: string, storage = new Storage()): VideoStore {
  const bucket = storage.bucket(bucketName)
  return {
    async list() {
      const folders = await Promise.all(
        ['skills/', 'matches/'].map((prefix) => bucket.getFiles({ prefix })),
      )
      return folders.flatMap(([files]) =>
        files.flatMap((file) => {
          const contentType = VIDEO_TYPES[file.name.split('.').at(-1)!.toLowerCase()]
          const size = Number(file.metadata.size)
          return contentType === undefined || !(size > 0) ? [] : [{ path: file.name, size, contentType }]
        }),
      )
    },
    read: (path, start, end) => bucket.file(path).createReadStream({ start, end, validation: false }),
  }
}

/** Keeps the list for a minute, so page views don't each cost a call. */
export function cachedVideos(store: VideoStore, keepMs = 60_000): VideoStore {
  let latest: Promise<readonly StoredVideo[]> | null = null
  let until = 0
  return {
    list() {
      if (latest === null || Date.now() >= until) {
        const request = store.list()
        latest = request
        until = Date.now() + keepMs
        request.catch(() => {
          if (latest === request) latest = null
        })
      }
      return latest
    },
    read: store.read,
  }
}

export interface ByteRange {
  readonly start: number
  readonly end: number
}

/**
 * Reads a `Range` header. Undefined means send the whole file, and null means
 * the range is outside it.
 */
export function parseRange(header: string | undefined, size: number): ByteRange | null | undefined {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header ?? '')
  if (match === null || (match[1] === '' && match[2] === '')) return undefined
  if (match[1] === '') {
    const last = Number(match[2])
    return last === 0 ? null : { start: Math.max(0, size - last), end: size - 1 }
  }
  const start = Number(match[1])
  const end = match[2] === '' ? size - 1 : Math.min(Number(match[2]), size - 1)
  if (match[2] !== '' && Number(match[2]) < start) return undefined
  return start >= size ? null : { start, end }
}
