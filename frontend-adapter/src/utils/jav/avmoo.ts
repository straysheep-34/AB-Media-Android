import type { JavInfo } from './jav'
import type { JavInfoSource } from './loadInfo'
import { GMRequestInstance } from '@/utils/request/gmRequest'
import { JAV_SOURCE, isSameAvNumber } from './jav'

type Row = Record<string, unknown>
const BASE = 'https://avmoo.shop'
const obj = (value: unknown): Row => value && typeof value === 'object' && !Array.isArray(value) ? value as Row : {}
const list = (value: unknown): Row[] => Array.isArray(value) ? value.map(obj) : []
const string = (value: unknown) => typeof value === 'string' ? value.trim() : ''
const pick = (row: Row, field: string) => ['_ja', '', '_en', '_cn', '_tw'].map(s => string(row[field + s])).find(Boolean) || ''
const https = (value: unknown) => { try { const u = new URL(string(value)); return u.protocol === 'https:' && !u.username && !u.password ? u.href : '' } catch { return '' } }
const named = (value: unknown, field: string) => { const name = pick(obj(value), field); return name ? [{ name }] : undefined }

export function parseAvmoo(number: string, movie: Row): JavInfo | undefined {
  if (!string(movie.movieId) || !isSameAvNumber(number, string(movie.movieFanHao))) return
  const title = pick(movie, 'title')
  if (!title) return
  const large = https(movie.posterLarge), small = https(movie.posterSmall)
  const date = Date.parse(string(movie.releaseDate))
  const sampleLarge = Array.isArray(movie.sampleLarge) ? movie.sampleLarge : []
  const sampleSmall = Array.isArray(movie.sampleSmall) ? movie.sampleSmall : []
  return {
    source: JAV_SOURCE.AVMOO, baseUrl: BASE, detailUrl: BASE, searchUrl: BASE,
    avNumber: string(movie.movieFanHao), title,
    ...(Number.isFinite(date) ? { date } : {}),
    ...(typeof movie.length === 'number' && movie.length > 0 ? { duration: movie.length } : {}),
    ...(large || small ? { cover: { url: large || small }, coverSingle: { url: small || large } } : {}),
    actors: list(movie.star).map(r => ({ name: pick(r, 'starName'), face: https(r.avatarUrl) || undefined })).filter(r => r.name),
    category: list(movie.genre).map(r => ({ name: pick(r, 'genreName') })).filter(r => r.name),
    studio: named(movie.studio, 'studioName'), publisher: named(movie.label, 'labelName'),
    series: named(movie.series, 'seriesName'), director: named(movie.director, 'directorName'),
    preview: sampleLarge.map((raw, i) => ({ raw: https(raw), thumbnail: https(sampleSmall[i]) || https(raw) })).filter(x => x.raw),
  }
}

/** Port of the previous AVDB scraper's two-stage catalogue lookup. */
export class AvmooMetadata implements JavInfoSource {
  source = JAV_SOURCE.AVMOO
  async getInfoByCache(): Promise<JavInfo | undefined> { return undefined }
  private async post(path: string, body: unknown[]) {
    const response = await GMRequestInstance.request(BASE + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), timeout: 8000 })
    if (!response.ok) throw new Error(`AVMOO HTTP ${response.status}`)
    const data = obj(await response.json())
    if (data.code !== 200) throw new Error(`AVMOO API ${String(data.code)}`)
    return data.data
  }
  async getInfo(number: string): Promise<JavInfo | undefined> {
    const result = list(await this.post('/jav/data/api/search', [{ search: number, lang: 'ja' }, 60, 1]))
    const exact = result.find(r => string(r.movieId) && isSameAvNumber(number, string(r.movieFanHao)))
    if (!exact) return
    return parseAvmoo(number, obj(await this.post('/jav/data/api/getMovie', [string(exact.movieId), 'ja'])))
  }
}
