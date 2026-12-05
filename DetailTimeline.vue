<template>
  <section v-if="activeFile?.pickCode" class="flex flex-col gap-3" aria-label="影片分段截图">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h2 class="text-base-content text-base font-semibold">影片分段截图 <span class="text-base-content/50 text-xs font-normal">{{ frames.length }}/{{ count }}</span></h2>
      <div class="flex items-center gap-2 text-xs">
        <select v-model.number="count" aria-label="截图数量" class="select select-sm w-auto" :disabled="!activeFile?.pickCode">
          <option v-for="n in [4, 6, 8, 12]" :key="n" :value="n">{{ n }} 张</option>
        </select>
        <button v-if="state !== 'ready' && state !== 'loading'" type="button" class="btn btn-sm btn-ghost" @click="refresh">重试</button>
      </div>
    </div>
    <p v-if="state === 'loading'" class="text-base-content/60 text-xs">正在从原画提取截图，完成后自动显示…</p>
    <p v-else-if="error" class="text-base-content/60 text-xs">{{ error }}</p>
    <div class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      <button v-for="frame in frames" :key="`${activeFile.pickCode}-${count}-${frame.index}`" type="button" class="group bg-base-300/60 relative aspect-video overflow-hidden rounded-xl text-left" :aria-label="`从 ${formatTime(frame.seconds)} 开始播放`" @click="emit('playAt', activeFile.pickCode, frame.seconds)">
        <img :src="frame.url" alt="影片预览" class="size-full object-cover transition-opacity group-hover:opacity-80">
        <span class="absolute inset-x-0 bottom-0 flex items-center justify-between bg-black/65 px-2 py-1 text-xs text-white"><span>{{ formatTime(frame.seconds) }}</span><span aria-hidden="true">▶</span></span>
      </button>
      <div v-for="n in state === 'loading' ? Math.max(0, count - frames.length) : 0" :key="`pending-${n}`" class="bg-base-300/60 aspect-video animate-pulse rounded-xl" aria-hidden="true" />
    </div>
    <p v-if="frames.length" class="text-base-content/50 text-xs">点击截图，从对应时间开始播放。</p>
  </section>
</template>

<script setup lang="ts">
import type { LibraryFileItem } from '@/utils/mediaIndex'
import { onUnmounted, ref, watch } from 'vue'
import { desktop } from '@/desktop/bridge'
import { formatTime } from '@/components/XPlayer/utils/time'

const props = defineProps<{ activeFile?: LibraryFileItem }>()
const emit = defineEmits<{ playAt: [pickCode: string, seconds: number] }>()
type Frame = { index: number; seconds: number; url: string }
type Result = { state: string; frames: Frame[]; error?: string }
const stored = Number(localStorage.getItem('ab.timeline.count') || 6)
const count = ref([4, 6, 8, 12].includes(stored) ? stored : 6)
const frames = ref<Frame[]>([])
const state = ref('idle')
const error = ref('')
let revision = 0
let timer: ReturnType<typeof setTimeout> | undefined

function stop() { revision++; if (timer !== undefined) clearTimeout(timer); timer = undefined }
async function refresh() {
  stop()
  const token = revision
  const pickCode = props.activeFile?.pickCode
  frames.value = []; error.value = ''; state.value = 'idle'
  if (!pickCode) return
  const payload = { pickCode, count: count.value }
  state.value = 'loading'
  const update = async (action: string) => {
    try {
      const result = await desktop(action, payload) as Result
      if (token !== revision) return
      frames.value = result.frames || []
      state.value = result.state
      error.value = result.error || ''
      if (result.state === 'loading') timer = setTimeout(() => { void update('timeline/status') }, 1000)
      else if (result.state === 'idle') { state.value = 'error'; error.value = '截图任务已结束，可重新生成。' }
    } catch {
      if (token !== revision) return
      state.value = 'error'; error.value = '截图读取失败，请重试。'
    }
  }
  await update('timeline/start')
}
watch([() => props.activeFile?.pickCode, count], () => { localStorage.setItem('ab.timeline.count', String(count.value)); void refresh() }, { immediate: true })
onUnmounted(stop)
</script>
