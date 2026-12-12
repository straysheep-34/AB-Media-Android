<template>
  <div v-if="active" data-theme="dark" class="fixed inset-0 z-[2147483000] bg-black">
    <XPlayer
      :key="active.request + ':' + decoderAttempt"
      class="h-full w-full"
      v-model:show-playlist="preferences.showPlaylist"
      v-model:theatre="preferences.theatre"
      v-model:volume="preferences.volume"
      v-model:muted="preferences.muted"
      v-model:playback-rate="preferences.playbackRate"
      v-model:quality="preferences.quality"
      v-model:auto-load-thumbnails="preferences.autoLoadThumbnails"
      v-model:disabled-h-d-r="preferences.disabledHDR"
      v-model:thumbnails-sampling-interval="preferences.thumbnailsSamplingInterval"
      v-model:auto-play="preferences.autoPlay"
      v-model:auto-load-subtitle="preferences.autoLoadSubtitle"
      v-model:shortcuts-preference="preferences.shortcutsPreference"
      v-model:long-press-playback-rate="preferences.longPressPlaybackRate"
      v-model:seek-seconds="preferences.seekSeconds"
      v-model:high-speed-seek-seconds="preferences.highSpeedSeekSeconds"
      v-model:percentage-seek="preferences.percentageSeek"
      :sources="data.sources"
      :subtitles="data.subtitles"
      :subtitles-ready="data.ready"
      :subtitles-loading="data.loading"
      :last-time="active.start"
      :has-previous="false"
      :has-next="false"
      @error="playError"
    >
      <template #headerLeft>
        <div class="flex min-w-0 items-center gap-3 text-white">
          <button class="flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-2 hover:bg-white/20" @click="close"><Icon :name="I.LEFT" /> 返回</button>
          <span class="truncate text-sm font-medium">{{ active.title }}</span>
        </div>
      </template>
      <template #headerRight>
        <button class="rounded-lg bg-white/10 px-3 py-2 text-sm text-white hover:bg-white/20" @click="nativeFallback">使用 MPV 解码</button>
      </template>
    </XPlayer>
    <div v-if="error" class="absolute left-1/2 top-16 -translate-x-1/2 rounded-lg bg-black/80 px-4 py-2 text-sm text-white">{{ error }}</div>
  </div>
</template>
<script setup lang="ts">
import { shallowRef, onMounted, onUnmounted } from 'vue'
import XPlayer from '@/components/XPlayer/index.vue'
import type { VideoSource, Subtitle } from '@/components/XPlayer/types'
import type { PlayerContext } from '@/components/XPlayer/hooks/usePlayerProvide'
import { PlayerCoreType } from '@/components/XPlayer/hooks/playerCore/types'
import { I, Icon } from '@/icons'
import { usePreferences } from '@/pages/video/data/usePreferences'
import { useDataSubtitles } from '@/pages/video/data/useSubtitlesData'
import { getAvNumber } from '@/utils/getNumber'
import { sendNative } from '@/desktop/desktop-controls'
import { desktop } from '@/desktop/bridge'

type Playback = { request: string; pick: string; title: string; start: number; sources: VideoSource[]; ticket: string }
const active = shallowRef<Playback|null>(null)
const preferences = usePreferences()
const data = { sources: shallowRef<VideoSource[]>([]), subtitles: shallowRef<Subtitle[]|null>(null), ready: shallowRef(false), loading: shallowRef(false) }
const search=useDataSubtitles()
const error=shallowRef('')
const decoderAttempt=shallowRef(0)
let revision=0
function close(){
  ++revision
  const current=active.value
  active.value=null; data.sources.value=[]; data.subtitles.value=null
  if(current) void desktop('stream/close',{ticket:current.ticket}).catch(()=>{})
  sendNative('player:close')
}
function nativeFallback(){
  const current=active.value
  if(!current)return
  ++revision;active.value=null;data.sources.value=[]
  void desktop('stream/close',{ticket:current.ticket,preserve:true}).catch(()=>{})
  if(current.request)sendNative('play:'+current.request)
}
async function playError([ctx, cause]: [PlayerContext, unknown]){
  const current=active.value
  if(!current)return
  const token=revision
  const attempt=decoderAttempt.value
  const source=ctx?.source?.current.value
  const diagnostic=await desktop('stream/status',{ticket:current.ticket}).catch(()=>({}))
  if(token!==revision||active.value!==current||decoderAttempt.value!==attempt)return
  if(diagnostic.status>=400||diagnostic.error){
    error.value=diagnostic.status?'115 视频请求失败（HTTP '+diagnostic.status+'）':'原画网络请求失败（'+diagnostic.error+'）'
    return
  }
  if(decoderAttempt.value===0&&source?.type==='auto'&&ctx.playerCore.value?.type===PlayerCoreType.Native){
    // Browser codec support may differ from MPV; keep XPlayer and retry
    // through its own software/wasm demuxing and decoding core.
    decoderAttempt.value=1
    const start=Math.max(current.start,ctx.playerCore.value?.currentTime||0)
    const compatible={...source,desktopSoftware:true}
    data.sources.value=data.sources.value.map(s=>s.quality===source.quality?compatible:s)
    active.value={...current,start}
    error.value=''
    return
  }
  const detail=cause instanceof Error?cause.message:'浏览器解码失败'
  error.value='原画已连接，但 XPlayer 无法解码：'+detail.slice(0,140)+'。可使用 MPV 备用解码。'
}
async function play(event: Event){
  const payload=(event as CustomEvent<Playback>).detail
  const token=++revision
  if(active.value)void desktop('stream/close',{ticket:active.value.ticket}).catch(()=>{})
  preferences.value.quality=0;preferences.value.autoPlay=true
  preferences.value.autoLoadSubtitle=true;preferences.value.autoLoadThumbnails=false
  preferences.value.showPlaylist=false;preferences.value.theatre=false
  const originals=payload.sources.filter(source=>source.type!=='hls'&&source.extension!=='m3u8')
  if(!originals.length){void desktop('stream/close',{ticket:payload.ticket}).catch(()=>{});return}
  data.sources.value=originals;data.subtitles.value=null;data.ready.value=false;data.loading.value=true
  error.value='';decoderAttempt.value=0;active.value=payload
  sendNative('player:open')
  try {
    const items=await search.execute(0,payload.pick,payload.title,getAvNumber(payload.title)||payload.title.replace(/\.[^.]+$/,''),0)
    if(token===revision)data.subtitles.value=items.map((s,i)=>({...s,default:items.some(item=>item.default)?s.default:i===0}))
    if(token===revision&&payload.request){
      const results=await Promise.all(items.slice(0,12).filter(s=>s.raw&&s.raw.size<800000).map(async s=>({label:s.label,source:s.source,format:s.format,body:await new Promise<string>((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result).split(',')[1]||'');r.onerror=reject;r.readAsDataURL(s.raw!);})})))
      await desktop('subtitle/results',{pick:payload.pick,items:results}).catch(()=>{})
    }
  }catch{}finally{if(token===revision){data.loading.value=false;data.ready.value=true;}}
}
function escape(e:KeyboardEvent){if(e.key==='Escape'&&active.value&&!document.fullscreenElement){e.preventDefault();close();}}
onMounted(()=>{window.addEventListener('ab:desktop-play',play);window.addEventListener('keydown',escape)})
onUnmounted(()=>{window.removeEventListener('ab:desktop-play',play);window.removeEventListener('keydown',escape);close()})
</script>
