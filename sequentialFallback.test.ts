import { describe, expect, it, vi } from 'vitest'
const { cache } = vi.hoisted(() => ({ cache: { get: vi.fn(), set: vi.fn(async () => {}) } }))
vi.mock('@/utils/logger', () => ({ appLogger: { sub: () => ({ info: vi.fn(), warn: vi.fn() }) } }))
vi.mock('@/utils/request/gmRequest', () => ({ GMRequest: class {} }))
vi.mock('@/utils/cache/javCache', () => ({ javCache: cache }))
const { loadJavInfo } = await import('../loadInfo')
const { JAV_SOURCE } = await import('../jav')
const make = (id: string, number: string) => ({ source: id, avNumber: number, title: 'Test film', cover: { url: 'https://example.com/cover.jpg' } }) as any
const provider = (source: string, fn: () => any) => ({ source, getInfo: vi.fn(async () => fn()), getInfoByCache: vi.fn(async () => undefined) })
describe('v0.6 sequential fallback', () => {
  it('continues through failures and mismatches, stops on the first valid hit', async () => {
    const a=provider(JAV_SOURCE.JAVLIBRARY,()=>{throw new Error('offline')})
    const b=provider(JAV_SOURCE.JAVBUS,()=>make(JAV_SOURCE.JAVBUS,'TEST-002'))
    const c=provider(JAV_SOURCE.JAVDB,()=>make(JAV_SOURCE.JAVDB,'TEST-001'))
    const d=provider(JAV_SOURCE.MISSAV,()=>make(JAV_SOURCE.MISSAV,'TEST-001'))
    expect((await loadJavInfo('TEST-001',[a,b,c,d],{forceRefresh:true}))?.source).toBe(JAV_SOURCE.JAVDB)
    expect(a.getInfo).toHaveBeenCalledTimes(1);expect(b.getInfo).toHaveBeenCalledTimes(1);expect(c.getInfo).toHaveBeenCalledTimes(1);expect(d.getInfo).not.toHaveBeenCalled()
  })
  it('tries every source if none returns complete metadata', async () => {
    const a=provider(JAV_SOURCE.JAVLIBRARY,()=>undefined)
    const b=provider(JAV_SOURCE.JAVBUS,()=>({...make(JAV_SOURCE.JAVBUS,'TEST-003'),cover:undefined}))
    expect(await loadJavInfo('TEST-003',[a,b],{forceRefresh:true})).toBeNull()
    expect(a.getInfo).toHaveBeenCalled();expect(b.getInfo).toHaveBeenCalled()
  })
})
