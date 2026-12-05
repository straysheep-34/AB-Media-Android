import { describe, expect, it, vi } from 'vitest'
import { excludeLocalFiles, filterLocalFiles } from '../localLibraryExclusion'

describe('local library exclusions', () => {
  it('persists local removal across repeated scans without changing mounted files', () => {
    const values = new Map<string, string>()
    vi.stubGlobal('localStorage', { getItem: (key:string) => values.get(key) ?? null, setItem: (key:string, value:string) => values.set(key,value) })
    const mounted = [{fid:'1'}, {fid:'2'}]
    excludeLocalFiles(['1'])
    expect(filterLocalFiles(mounted)).toEqual([{fid:'2'}])
    expect(filterLocalFiles([...mounted])).toEqual([{fid:'2'}])
    expect(mounted).toHaveLength(2)
    vi.unstubAllGlobals()
  })
})
