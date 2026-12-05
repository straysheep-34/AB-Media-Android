const KEY = 'ab.media.local-exclusions.v1'

export function excludedLocalFiles(): Set<string> {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(KEY) || '[]')
    return new Set(Array.isArray(list) ? list.filter((id): id is string => typeof id === 'string') : [])
  } catch { return new Set() }
}

export function excludeLocalFiles(ids: string[]) {
  const exclusions = excludedLocalFiles()
  ids.filter(Boolean).forEach(id => exclusions.add(id))
  localStorage.setItem(KEY, JSON.stringify([...exclusions]))
}

export function filterLocalFiles<T extends { fid: string }>(items: T[]): T[] {
  const exclusions = excludedLocalFiles()
  return items.filter(item => !exclusions.has(item.fid))
}
