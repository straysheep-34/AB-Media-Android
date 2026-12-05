<template>

  <!-- 官方预览剧照画廊 -->
  <section v-if="visiblePreviews.length > 0" class="flex flex-col gap-3">
    <h2 class="text-base-content text-base font-semibold">
      官方剧照 ({{ visiblePreviews.length }})
    </h2>
    <div
      ref="previewGalleryRef"
      class="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5"
    >
      <a
        v-for="preview in visiblePreviews"
        :key="preview.key"
        :href="preview.src"
        class="bg-base-300/60 aspect-video overflow-hidden rounded-xl transition-opacity hover:opacity-85"
      >
        <Image
          :src="preview.src"
          alt="官方剧照"
          :loader="preview.loader"
          :fallback="preview.fallback"
          class="size-full"
          fit="cover"
          lazy
        />
      </a>
    </div>
  </section>
</template>

<script setup lang="ts">
import type { Marker } from '@/utils/markers/types'
import type { LibraryFileItem, MediaPreview } from '@/utils/mediaIndex'
import { Image } from '@115master/ui'
import PhotoSwipe from 'photoswipe'
import PhotoSwipeLightbox from 'photoswipe/lightbox'
import { computed, h, nextTick, onUnmounted, ref, shallowRef, watch } from 'vue'
import { formatTime } from '@/components/XPlayer/utils/time'
import { I, Icon } from '@/icons'
import { useMediaLibraryStore } from '@/store/mediaLibrary'
import { markerStore } from '@/utils/cache/markerStore'
import { createGMImageFallbackLoader } from '@/utils/imageLoader'
import { syncMarkersFromFileDesc } from '@/utils/markers'
import { userSettings } from '@/utils/userSettings'
import 'photoswipe/style.css'

const props = defineProps<{
  mediaKey: string
  activeFile?: LibraryFileItem
  previews?: MediaPreview[]
  detailUrl?: string
}>()

const emit = defineEmits<{
  playAt: [pickCode: string, seconds?: number]
}>()

const store = useMediaLibraryStore()
const activeMarkers = shallowRef<Marker[]>([])
const failedPreviews = ref(new Set<string>())
const previewGalleryRef = ref<HTMLElement | null>(null)
let lightbox: PhotoSwipeLightbox | null = null
function getPreviewUrls(item: MediaPreview): string[] {
  return Array.from(new Set([item.raw, item.thumbnail].filter((url): url is string => Boolean(url))))
}

const visiblePreviews = computed(() => {
  const list = props.previews ?? []
  return list
    .map((item, index) => {
      const key = item.thumbnail || item.raw || String(index)
      const urls = getPreviewUrls(item)
      const candidates = urls.map(url => ({ url, referer: props.detailUrl }))
      return {
        key,
        src: urls[0] ?? '',
        urls,
        loader: candidates.length > 0
          ? createGMImageFallbackLoader(candidates, {
              transform: { maxWidth: 1280, maxHeight: 1280 },
            })
          : undefined,
        fallback: () => {
          let fallbackIndex = 0
          return h('img', {
            alt: '官方剧照',
            class: 'block size-full object-cover',
            referrerpolicy: 'no-referrer',
            src: urls[0] ?? '',
            onError: (event: Event) => {
              const img = event.currentTarget as HTMLImageElement
              fallbackIndex += 1
              if (urls[fallbackIndex]) {
                img.src = urls[fallbackIndex]
                return
              }
              failedPreviews.value = new Set([...failedPreviews.value, key])
            },
          })
        },
      }
    })
    .filter(item => item.src && !failedPreviews.value.has(item.key))
})

watch(() => props.mediaKey, () => {
  failedPreviews.value = new Set()
})


watch(
  [previewGalleryRef, () => visiblePreviews.value.length],
  async ([container, count]) => {
    lightbox?.destroy()
    lightbox = null
    if (!container || count === 0)
      return

    await nextTick()
    lightbox = new PhotoSwipeLightbox({
      gallery: container,
      children: 'a',
      pswpModule: PhotoSwipe,
      mouseMovePan: true,
      initialZoomLevel: 'fit',
      wheelToZoom: true,
    })
    lightbox.addFilter('domItemData', (itemData, element) => {
      const img = element.querySelector('img')
      if (img?.currentSrc || img?.src)
        itemData.src = img.currentSrc || img.src
      itemData.width = img?.naturalWidth
      itemData.height = img?.naturalHeight
      return itemData
    })
    lightbox.init()
  },
)

onUnmounted(() => {
  lightbox?.destroy()
  lightbox = null
})
</script>
