from pathlib import Path

# Apply to the v0.5 frontend source after extraction, preserving its local-library changes.
p = Path('master/115master-2.8.17/apps/monkey/src/utils/jav/loadInfo.ts')
s = p.read_text()
s = s.replace('const inflightKey = options.forceRefresh ? `${lookupKey}:force` : lookupKey', 'const inflightKey = `${lookupKey}:${sources.map(source => source.source).join(",")}:${options.forceRefresh ? "force" : "normal"}`')
marker = '): Promise<JavInfo | null> {\n  const mergedCache = forceRefresh'
assert s.count(marker) == 1
start = s.index(marker)
body = s.index('{', start)
# This is the last function in the source module.
assert s.rstrip().endswith('}')
s = s[:body+1] + '''
  // Sequential fallback: no later source is contacted after a valid hit.
  void hedgeDelay
  void onUpgrade
  if (!sources.length) return null
  if (!forceRefresh) {
    for (const source of sources) {
      try {
        const cached = await source.getInfoByCache(avNumber)
        if (isJavInfoDisplayable(avNumber, cached ?? null)) return cached!
      } catch (error) { onSourceError?.(source.source, error) }
    }
  }
  const release = await acquireNetworkLoadSlot()
  try {
    for (const source of sources) {
      logger.info('依次请求番号资料源', source.source, avNumber)
      const scheduled = scheduleSource(source, avNumber, 0, onSourceError, forceRefresh)
      const result = await waitForScheduledSource(scheduled, Math.max(20000, sourceWaitTimeout ?? 0))
      if (!result) {
        onSourceTimeout?.(source.source)
        scheduled.cancel()
        continue
      }
      if (isJavInfoDisplayable(avNumber, result.info)) {
        await cacheMergedInfo(avNumber, result.info).catch(() => {})
        return result.info
      }
    }
    return null
  } finally { release() }
}
'''
p.write_text(s)
