from pathlib import Path
src=Path(__file__).resolve().parent.parent/'master/115master-2.8.17/apps/monkey/src/components/XPlayer/hooks'
# Desktop supports original streams, not the web client's experimental HLS failover.
p=src/'useSources.ts'
s=p.read_text()
s=s.replace("import { EVENTS } from '@/components/XPlayer/events'\n",'').replace("import { VIDEO_CATCH_ERROES } from './playerCore/useCatchVideo'\n",'')
a=s.index('  /** 获取 hls 视频源 */')
b=s.index('  const getDefaultPlayerCore',a)
s=s[:a]+s[b:]
s=s.replace('    const hlsSource = getHlsSource()\n','')
a=s.index('      ctx.eventMitt.on(EVENTS.ERROR')
b=s.index('      // 初始化播放器',a)
s=s[:a]+s[b:]
a=s.index('        if (hlsSource &&')
b=s.index('        return',a)
s=s[:a]+s[b:]
assert 'confirm(' not in s and 'hlsSource' not in s
p.write_text(s)
# Frame counts at startup are unreliable in WebView2. Do not interrupt a
# playing original stream for these experimental checks. Actual media errors
# still propagate through EVENTS.ERROR and DesktopPlayback retries decoding.
p=src/'playerCore/useNativePlayerCore.ts'
s=p.read_text()
s=s.replace("import { useCatchVideoFramedDropped, useCatchVideoTrackLoss } from './useCatchVideo'\n",'')
a=s.index('  /** 捕获视频轨道丢失异常 */')
b=s.index('  /** 获取视频元素 */',a)
s=s[:a]+s[b:]
assert 'useCatchVideo' not in s
p.write_text(s)
