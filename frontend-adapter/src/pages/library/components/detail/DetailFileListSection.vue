<template>
  <section class="flex flex-col gap-3">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex flex-wrap items-center gap-2">
        <h2 class="text-base-content text-base font-semibold">
          {{ isCollection ? `合集视频列表 (${displayedFiles.length})` : isEpisodeEntry ? `分集视频列表 (${displayedFiles.length})` : `网盘文件版本 (${displayedFiles.length})` }}
        </h2>
        <template v-if="!isCollection && entry.files.length > 1">
          <span
            v-if="hasExactSha1Duplicate"
            class="badge badge-error badge-soft badge-xs rounded-full"
          >
            SHA1 重复
          </span>
          <span
            v-else-if="isEpisodeEntry"
            class="badge badge-info badge-soft badge-xs rounded-full"
          >
            同目录分集
          </span>
          <span
            v-else
            class="badge badge-warning badge-soft badge-xs rounded-full"
          >
            多源版本
          </span>
          <span
            v-if="isDetailMultiPart && !isEpisodeEntry"
            class="badge badge-warning badge-outline badge-xs rounded-full"
          >
            疑似分段 (CD1/CD2)
          </span>
        </template>
      </div>

      <div v-if="isCollection" class="flex items-center gap-2">
        <select
          v-model="collectionSortByModel"
          aria-label="合集视频排序"
          class="select select-xs select-bordered bg-base-200/70 rounded-full text-xs"
        >
          <option value="name">
            按文件名排序
          </option>
          <option value="mtime">
            按最近更新
          </option>
          <option value="size">
            按文件体积
          </option>
          <option value="duration">
            按视频时长
          </option>
        </select>
      </div>
    </div>

    <div class="flex flex-col gap-2">
      <div
        v-for="(file, index) in displayedFiles"
        :key="file.fid"
        class="border-base-content/8 flex cursor-pointer flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 transition-colors"
        :class="dedupeMode
          ? (keepFileFids.has(file.fid) ? 'bg-success/8 border-success/30' : 'bg-error/10 border-error/30')
          : (file.fid === activeFile?.fid
            ? 'bg-primary/8 border-primary/35'
            : 'bg-base-200/40 hover:bg-base-200/70')"
        @click="dedupeMode ? toggleKeepDetailFile(file.fid) : emit('selectFile', file)"
      >
        <div class="flex min-w-0 flex-1 items-center gap-3">
          <label
            v-if="dedupeMode"
            class="flex shrink-0 cursor-pointer items-center gap-1.5 text-xs"
            @click.stop
          >
            <input
              type="checkbox"
              class="checkbox checkbox-xs"
              :checked="keepFileFids.has(file.fid)"
              @change="toggleKeepDetailFile(file.fid)"
            >
            <span :class="keepFileFids.has(file.fid) ? 'text-success font-medium' : 'text-error'">
              {{ keepFileFids.has(file.fid) ? '保留' : '删除' }}
            </span>
          </label>

          <div class="flex min-w-0 flex-1 flex-col gap-1">
            <div class="flex flex-wrap items-center gap-2">
              <span
                v-if="displayedFiles.length > 1"
                class="badge badge-xs rounded-full"
                :class="file.fid === activeFile?.fid ? 'badge-primary' : 'badge-ghost'"
              >
                {{ isCollection ? `#${index + 1}` : isEpisodeEntry ? `第 ${index + 1} 集` : `版本 ${index + 1}` }}
              </span>
              <span
                v-if="getFileUncensoredBadge(file.name)"
                :title="getFileUncensoredBadge(file.name)!.title"
                class="inline-flex items-center rounded-full px-2 py-0.5 font-mono text-[10px] font-bold tracking-wider"
                :class="getFileUncensoredBadge(file.name)!.badgeClass"
              >
                {{ getFileUncensoredBadge(file.name)!.shortLabel }}
              </span>
              <span
                v-if="dedupeMode && dedupeScoreByFid.get(file.fid)?.recommendedKeep"
                class="badge badge-success badge-soft badge-xs rounded-full"
              >
                推荐保留
              </span>
              <span
                v-for="reason in (dedupeMode ? (dedupeScoreByFid.get(file.fid)?.keepReasons.slice(0, 2) ?? []) : [])"
                :key="reason"
                class="badge badge-ghost badge-xs rounded-full"
              >
                {{ reason }}
              </span>
              <span class="truncate text-sm font-medium">{{ file.name }}</span>
            </div>
            <div class="text-base-content/55 flex flex-wrap items-center gap-3 text-xs">
              <span>{{ format.fileSize(file.size) }}</span>
              <span v-if="file.duration > 0">{{ formatTime(file.duration) }}</span>
              <span v-if="file.mtime > 0">{{ format.dateTime(file.mtime) }}</span>
            </div>
          </div>
        </div>
        <div class="flex shrink-0 items-center gap-1.5">
          <Button
            variant="ghost"
            size="sm"
            class="max-w-52 gap-1 rounded-full px-2.5 text-xs sm:max-w-64"
            :title="folderPaths.getTooltip(file.cid)"
            @click.stop="fileActions.openNativeFolder(file.cid)"
          >
            <Icon :name="I.FOLDER_OPEN" class="shrink-0 text-sm" />
            <span class="min-w-0 truncate">{{ folderPaths.getLabel(file.cid) }}</span>
          </Button>
          <Button
            color="primary"
            variant="soft"
            size="sm"
            class="gap-1 rounded-full px-3 text-xs"
            @click.stop="emit('playAt', file.pickCode)"
          >
            <Icon :name="I.PLAY" class="text-sm" />
            <span>播放</span>
          </Button>
          <Button
            variant="ghost"
            size="sm"
            shape="circle"
            title="文件操作"
            aria-label="文件操作"
            @click.stop="openFileMenu($event, file)"
          >
            <Icon :name="I.MORE" class="text-base" />
          </Button>
        </div>
      </div>
    </div>

    <ActionMenu
      aria-label="文件操作"
      :groups="fileMenuGroups"
      :open="fileMenuOpen"
      :position="fileMenuPosition"
      @update:open="fileMenuOpen = $event"
    />
  </section>
</template>

<script setup lang="ts">
import type { LibraryEntry, LibraryFileItem } from '@/utils/mediaIndex'
import { ActionMenu, Button } from '@115master/ui'
import { format } from '@115master/utils'
import { computed, ref, shallowRef } from 'vue'
import { useRouter } from 'vue-router'
import { useAppDialog } from '@/app/dialog'
import { useToast } from '@/components'
import { formatTime } from '@/components/XPlayer/utils/time'
import { I, Icon } from '@/icons'
import { useLibraryFileActions } from '@/pages/library/useLibraryFileActions'
import { useMediaLibraryStore } from '@/store/mediaLibrary'
import { useFolderPathLabels } from '@/utils/driveFolderPath'
import {
  detectFileUncensoredKind,
  getUncensoredBadgeMeta,
  hasUniformSha1,
  isSameFolderEpisodeGroup,
  isSuspectedMultiPartGroup,
  scoreEntryFilesForDedupe,
} from '@/utils/mediaIndex'

const props = defineProps<{
  entry: LibraryEntry
  displayedFiles: LibraryFileItem[]
  activeFile?: LibraryFileItem
  isCollection: boolean
}>()

const emit = defineEmits<{
  selectFile: [file: LibraryFileItem]
  playAt: [pickCode: string]
  resetActiveFile: []
}>()

const collectionSortByModel = defineModel<'name' | 'mtime' | 'size' | 'duration'>('collectionSortBy', {
  required: true,
})

const router = useRouter()
const store = useMediaLibraryStore()
const dialog = useAppDialog()
const toast = useToast()
const fileActions = useLibraryFileActions()
const folderPaths = useFolderPathLabels()

const dedupeMode = shallowRef(false)
const keepFileFids = ref(new Set<string>())
const dedupeDeleteEmptyParent = shallowRef(false)
const dedupeDeleting = shallowRef(false)

const dedupeScoredFiles = computed(() => {
  const files = props.entry.files
  if (files.length <= 1)
    return []
  const markerMap = new Map<string, number>()
  for (const f of files) {
    const doc = store.markerDocs[f.pickCode]
    const count = doc?.markers?.filter(m => !m.deleted).length ?? 0
    if (count > 0)
      markerMap.set(f.pickCode, count)
  }
  return scoreEntryFilesForDedupe(files, markerMap)
})

const dedupeScoreByFid = computed(() => {
  const map = new Map<string, (typeof dedupeScoredFiles.value)[number]>()
  for (const item of dedupeScoredFiles.value)
    map.set(item.file.fid, item)
  return map
})

const hasExactSha1Duplicate = computed(() => {
  const seen = new Set<string>()
  for (const file of props.entry.files) {
    const sha1 = file.sha1?.trim().toUpperCase()
    if (!sha1)
      continue
    if (seen.has(sha1))
      return true
    seen.add(sha1)
  }
  return false
})

const isEpisodeEntry = computed(() =>
  props.entry.kind === 'tv' || isSameFolderEpisodeGroup(props.entry.files),
)

const isDetailMultiPart = computed(() => {
  const files = props.entry.files
  return files.length > 1
    && !hasUniformSha1(files)
    && isSuspectedMultiPartGroup(files.map(f => f.name))
})

const detailFilesToDelete = computed(() =>
  props.entry.files.filter(file => !keepFileFids.value.has(file.fid)),
)

function getFileUncensoredBadge(fileName: string) {
  const allowNativeCode = props.entry.kind !== 'movie' && props.entry.kind !== 'tv'
  const kind = detectFileUncensoredKind(fileName, {
    externalId: props.entry.externalId,
    allowNativeCode,
  })
  return getUncensoredBadgeMeta(kind)
}

function toggleDetailDedupeMode() {
  dedupeMode.value = !dedupeMode.value
  if (!dedupeMode.value)
    return
  const files = props.entry.files
  if (isDetailMultiPart.value || isEpisodeEntry.value) {
    keepFileFids.value = new Set(files.map(f => f.fid))
    return
  }
  const recommended = dedupeScoredFiles.value.find(item => item.recommendedKeep)?.file ?? files[0]
  keepFileFids.value = recommended ? new Set([recommended.fid]) : new Set()
}

function toggleKeepDetailFile(fid: string) {
  const next = new Set(keepFileFids.value)
  if (next.has(fid))
    next.delete(fid)
  else
    next.add(fid)
  keepFileFids.value = next
}

async function executeDetailDedupe() { return }

const fileMenuTarget = shallowRef<LibraryFileItem | undefined>(undefined)
const fileMenuOpen = shallowRef(false)
const fileMenuPosition = shallowRef({ x: 0, y: 0 })

const fileMenuGroups = fileActions.buildFileMenuGroups(
  () => fileMenuTarget.value,
  {
    hooks: {
      onDeleted: () => {
        if (!store.getEntry(props.entry.mediaKey))
          void router.push({ name: 'library' })
      },
    },
  },
)

function openFileMenu(event: MouseEvent, file: LibraryFileItem) {
  fileMenuTarget.value = file
  const rect = (event.currentTarget as HTMLElement | null)?.getBoundingClientRect()
  fileMenuPosition.value = rect
    ? { x: rect.left, y: rect.bottom + 4 }
    : { x: event.clientX, y: event.clientY }
  fileMenuOpen.value = true
}

defineExpose({
  openFileMenu,
})
</script>
