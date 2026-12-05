import type { SlotsType } from 'vue'
import { Button, Drawer, scrollbar } from '@115master/ui'
import { defineComponent, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useToast } from '@/components'
import { I, Icon } from '@/icons'
import { useMediaLibraryStore } from '@/store/mediaLibrary'
import { buildNativeFolderUrl } from '@/utils/userSettings'
import SiderMenuButton from './SiderMenuButton'

const MobileSider = defineComponent({
  name: 'MobileSider',
  slots: Object as SlotsType<{
    default: () => void
    left: () => void
    right: () => void
  }>,
  setup(_, { slots }) {
    const isOpen = ref(false)
    const store = useMediaLibraryStore()
    const route = useRoute()
    const router = useRouter()
    const toast = useToast()
    const waiters: Array<() => void> = []
    const open = () => isOpen.value = true
    const close = () => isOpen.value = false

    function prepare() {
      if (!isOpen.value)
        return Promise.resolve()

      return new Promise<void>((resolve) => {
        waiters.push(resolve)
        close()
      })
    }

    function closed() {
      waiters.splice(0).forEach(resolve => resolve())
    }

    async function triggerCreateCustomSection() {
      await prepare()
      const created = await store.createCustomSection()
      if (created) {
        toast.success(`已创建栏目「${created.name}」`)
        if (route.name !== 'library') {
          store.scrollTop = 0
          void router.push({ name: 'library' })
        }
      }
    }

    watch(() => route.fullPath, close)

    return () => (
      <>
        <Button
          color="primary"
          size="lg"
          shape="circle"
          aria-label="打开菜单"
          data-ui-mobile-sider-trigger
          class="ui-z-fab fixed left-4 bottom-4 shadow-lg lg:hidden"
          onClick={open}
        >
          <Icon name={I.MENU} class="text-xl" />
        </Button>

        <Drawer
          open={isOpen.value}
          label="导航菜单"
          placement="start"
          size="lg"
          class="lg:hidden"
          style="--ui-drawer-size: min(86vw, 22rem)"
          onUpdate:open={value => isOpen.value = value}
          onClosed={closed}
        >
          <div
            data-ui-mobile-sider
            class={[
              ...scrollbar(),
              'flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-4 pb-4',
            ]}
          >
            {slots.default?.()}
            <div class="flex w-full shrink-0 flex-col gap-2 pt-4">
              {slots.left?.()}
              <Button
                variant="ghost"
                class="hover:bg-base-content/5 text-base-content/75 hover:text-base-content w-full shrink-0 justify-start gap-2.5 rounded-xl px-3 py-3 text-sm font-medium transition-colors"
                onClick={triggerCreateCustomSection}
                title="新建自定义栏目"
              >
                <Icon class="text-lg" name={I.PLUS} />
                <span>新建栏目</span>
              </Button>
              <Button
                variant="ghost"
                class="hover:bg-base-content/5 text-base-content/75 hover:text-base-content w-full shrink-0 justify-start gap-2.5 rounded-xl px-3 py-3 text-sm font-medium transition-colors"
                onClick={() => {
                  window.location.href = buildNativeFolderUrl('0')
                }}
                title="打开本地网盘浏览器"
              >
                <Icon class="text-lg" name={I.LEFT} />
                <span>挂载目录</span>
              </Button>
              <div class="flex items-center justify-between">
                <SiderMenuButton beforeOpen={prepare} />
                <span class="text-base-content/40 px-1 text-[10px] tabular-nums select-none">
                  {`v${__115MASTER_VERSION__}`}
                </span>
              </div>
            </div>
          </div>
        </Drawer>
      </>
    )
  },
})

export default MobileSider

