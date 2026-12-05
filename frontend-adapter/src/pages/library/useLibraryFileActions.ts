import type { Share } from '@115master/drive115'
import type { ActionMenuGroup } from '@115master/ui'
import type { IndexedVideoLabel, LibraryFileItem } from '@/utils/mediaIndex'
import { h, ref } from 'vue'
import { useAppDialog } from '@/app/dialog'
import { useToast } from '@/components'
import { useEd2kAction } from '@/hooks/useDriveAction/useEd2kAction'
import { useFileAction } from '@/hooks/useDriveAction/useFileAction'
import { useMoveAction } from '@/hooks/useDriveAction/useMoveAction'
import { useTagAction } from '@/hooks/useDriveAction/useTagAction'
import { I } from '@/icons'
import { useMediaLibraryStore } from '@/store/mediaLibrary'
import { useTagStore } from '@/store/tagList'
import { actionIcon } from '@/utils/action'
import { buildNativeFolderUrl } from '@/utils/userSettings'

/** 将影视库文件项映射为 useDriveAction 兼容的最小文件结构 */
function toDriveFileItem(file: LibraryFileItem): Share.Entity.FileItem {
  return {
    fc: 1,
    fid: file.fid,
    cid: file.cid,
    pc: file.pickCode,
    n: file.name,
    s: file.size,
    sha1: file.sha1 ?? '',
    iv: 1,
    m: file.starred ? 1 : 0,
    fl: (file.labels ?? []).map(label => ({
      id: label.id,
      name: label.name,
      color: label.color ?? '',
      sort: '',
      is_default: 0,
      update_time: '',
      create_time: '',
    })),
  } as unknown as Share.Entity.FileItem
}

/** 在新标签页打开原生 115 对应目录 */
export function openNativeFolder(cid: string) {
  const url = buildNativeFolderUrl(cid)
  window.open(url, '_blank', 'noopener,noreferrer')
}

export interface LibraryFileActionHooks {
  onDeleted?: (file: LibraryFileItem) => void
  onRenamed?: (file: LibraryFileItem, nextName: string) => void
}

/** 影视库单文件管理操作（星标、打标签、ED2K、重命名、移动、删除、打开原生目录） */
export function useLibraryFileActions() {
  const store = useMediaLibraryStore()
  const tagStore = useTagStore()
  const dialog = useAppDialog()
  const toast = useToast()
  const fileAction = useFileAction()
  const tagAction = useTagAction()
  const ed2kAction = useEd2kAction()
  const moveAction = useMoveAction()

  async function toggleStar(file: LibraryFileItem): Promise<boolean> {
    const ok = await fileAction.starBatch([toDriveFileItem(file)])
    if (!ok)
      return false
    const next = !file.starred
    await store.applyFileStar(file.fid, next)
    toast.success(next ? '已星标收藏' : '已取消星标')
    return true
  }

  async function editTags(file: LibraryFileItem): Promise<void> {
    await tagAction.tagBatch([toDriveFileItem(file)], {
      onApplied: async (applied) => {
        const change = applied.find(item => item.fileId === file.fid)
        if (!change)
          return
        const labels: IndexedVideoLabel[] = change.labelIds.map((id) => {
          const found = tagStore.tags.find(tag => tag.id === id)
          return {
            id,
            name: found?.name ?? id,
            ...(found?.color ? { color: found.color } : {}),
          }
        })
        await store.applyFileLabels(file.fid, labels)
      },
    })
  }

  async function generateEd2k(file: LibraryFileItem): Promise<void> {
    await ed2kAction.ed2k(toDriveFileItem(file))
  }

  async function renameFile(file: LibraryFileItem, hooks?: LibraryFileActionHooks): Promise<boolean> {
    const nextName = await fileAction.renameItem(toDriveFileItem(file))
    if (!nextName)
      return false
    await store.applyFileRename(file.fid, nextName)
    toast.success('已重命名')
    hooks?.onRenamed?.(file, nextName)
    return true
  }

  async function moveFile(file: LibraryFileItem): Promise<boolean> {
    const res = await moveAction.moveBatch(file.cid || '0', [toDriveFileItem(file)])
    if (!res.success)
      return false
    await store.applyFileMove(file.fid, res.pid)
    toast.success('已移动到目标目录')
    return true
  }

  async function moveFilesBatch(files: LibraryFileItem[]): Promise<boolean> {
    if (files.length === 0)
      return false
    const defaultCid = files[0]?.cid || '0'
    const res = await moveAction.moveBatch(defaultCid, files.map(toDriveFileItem))
    if (!res.success || !res.pid)
      return false
    await store.applyMovedFiles(files.map(file => ({ fid: file.fid, targetCid: res.pid })))
    toast.success(`已移动 ${files.length} 个文件到目标目录`)
    return true
  }

  async function tagFilesBatch(files: LibraryFileItem[]): Promise<void> {
    if (files.length === 0)
      return
    await tagAction.tagBatch(files.map(toDriveFileItem), {
      onApplied: async (applied) => {
        for (const change of applied) {
          const labels: IndexedVideoLabel[] = change.labelIds.map((id) => {
            const found = tagStore.tags.find(tag => tag.id === id)
            return {
              id,
              name: found?.name ?? id,
              ...(found?.color ? { color: found.color } : {}),
            }
          })
          await store.applyFileLabels(change.fileId, labels)
        }
        toast.success(`已为 ${applied.length} 个文件更新标签`)
      },
    })
  }

  async function starFilesBatch(files: LibraryFileItem[], nextStar = true): Promise<boolean> {
    if (files.length === 0)
      return false
    const ok = await fileAction.starBatch(files.map(toDriveFileItem))
    if (!ok)
      return false
    for (const file of files)
      await store.applyFileStar(file.fid, nextStar)
    toast.success(nextStar ? `已星标 ${files.length} 个文件` : `已取消 ${files.length} 个星标`)
    return true
  }

  async function deleteFilesBatch(files: LibraryFileItem[]): Promise<boolean> {
    if (!files.length) return false
    const confirmed = await dialog.confirm({
      title: '从影视库移除',
      content: `确定从本地影视库移除 ${files.length} 个文件？115 网盘中的文件不会被修改。`,
      confirmText: '移除',
      cancelText: '取消',
    })
    if (!confirmed) return false
    await store.applyFilesDelete(files.map(file => file.fid))
    toast.success(`已从本地影视库移除 ${files.length} 个文件`)
    return true
  }

  async function deleteFile(file: LibraryFileItem, hooks?: LibraryFileActionHooks): Promise<boolean> {
    const ok = await deleteFilesBatch([file])
    if (ok) hooks?.onDeleted?.(file)
    return ok
  }

  /** 生成单文件操作菜单分组（供详情页下拉与卡片右键复用） */
  function buildFileMenuGroups(
    getFile: () => LibraryFileItem | undefined,
    options?: {
      onPlay?: (file: LibraryFileItem) => void
      onOpenDetail?: () => void
      onChangeCover?: () => void
      hooks?: LibraryFileActionHooks
    },
  ): ActionMenuGroup[] {
    const groups: ActionMenuGroup[] = []

    if (options?.onPlay || options?.onOpenDetail || options?.onChangeCover) {
      groups.push([
        ...(options.onPlay
          ? [{
              id: 'play',
              label: 'MASTER 播放',
              leading: actionIcon(I.PLAY),
              onSelect: () => {
                const file = getFile()
                if (file)
                  options.onPlay?.(file)
              },
            }]
          : []),
        ...(options.onOpenDetail
          ? [{
              id: 'detail',
              label: '查看详情',
              leading: actionIcon(I.DOCUMENT),
              onSelect: () => options.onOpenDetail?.(),
            }]
          : []),
        ...(options.onChangeCover
          ? [{
              id: 'change-cover',
              label: '更换封面',
              leading: actionIcon(I.RENAME),
              onSelect: () => options.onChangeCover?.(),
            }]
          : []),
      ])
    }

    groups.push([
      {
        id: 'star',
        label: () => getFile()?.starred ? '取消星标' : '星标收藏',
        leading: actionIcon(() => getFile()?.starred ? I.STAR_FILL : I.STAR),
        tone: () => getFile()?.starred ? 'primary' : 'default',
        onSelect: () => {
          const file = getFile()
          if (file)
            void toggleStar(file)
        },
      },
      {
        id: 'tag',
        label: '打标签',
        leading: actionIcon(I.TAG),
        onSelect: () => {
          const file = getFile()
          if (file)
            void editTags(file)
        },
      },
    ])

    groups.push([
      {
        id: 'delete',
        label: '从影视库移除',
        leading: actionIcon(I.DELETE),
        tone: 'destructive',
        onSelect: () => {
          const file = getFile()
          if (file)
            void deleteFile(file, options?.hooks)
        },
      },
    ])

    return groups
  }

  return {
    toggleStar,
    editTags,
    generateEd2k,
    renameFile,
    moveFile,
    moveFilesBatch,
    tagFilesBatch,
    starFilesBatch,
    deleteFilesBatch,
    deleteFile,
    openNativeFolder,
    buildFileMenuGroups,
  }
}
