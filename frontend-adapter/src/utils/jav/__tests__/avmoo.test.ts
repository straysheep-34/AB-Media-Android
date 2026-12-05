import { describe, expect, it, vi } from 'vitest'
const request = vi.hoisted(() => vi.fn())
vi.mock('@/utils/request/gmRequest', () => ({ GMRequestInstance: { request }, GMRequest: class {} }))
vi.mock('@/utils/logger', () => ({ appLogger: { sub: () => ({ info: vi.fn(), warn: vi.fn() }) } }))
vi.mock('@/utils/cache/javCache', () => ({ javCache: {} }))
import { AvmooMetadata, parseAvmoo } from '../avmoo'

describe('AVMOO metadata', () => {
  const movie = { movieId: 'fixture-movie', movieFanHao: 'ABC-123', title_ja: 'Fixture title', posterLarge: 'https://jp.netcdn.space/cover.jpg', length: 120, star: [{ starName_ja: 'Fixture actor' }], genre: [{ genreName_ja: 'Fixture genre' }], sampleLarge: ['https://jp.netcdn.space/sample.jpg'] }
  it('maps metadata only when the catalogue number matches', () => {
    expect(parseAvmoo('ABC-123', movie)?.actors?.[0]?.name).toBe('Fixture actor')
    expect(parseAvmoo('ABC-124', movie)).toBeUndefined()
  })
  it('uses the exact search result for the detail request', async () => {
    request.mockResolvedValueOnce(new Response(JSON.stringify({ code: 200, data: [{ ...movie, movieId: 'wrong', movieFanHao: 'ABC-124' }, movie] }))).mockResolvedValueOnce(new Response(JSON.stringify({ code: 200, data: movie })))
    const result = await new AvmooMetadata().getInfo('ABC-123')
    expect(result?.title).toBe('Fixture title')
    expect(JSON.parse(request.mock.calls[1][1].body)).toEqual(['fixture-movie', 'ja'])
  })
})
