import { ref } from 'vue'
import { desktop } from '@/desktop/bridge'

const webview = () => (window as any).chrome?.webview
export const nativeDesktop = Boolean(webview())
export const desktopFullscreen = ref(localStorage.getItem('ab.desktop.fullscreen') !== 'false')
export const externalPlayer = ref(localStorage.getItem('ab.desktop.external') || '')
export const useExternal = ref(localStorage.getItem('ab.desktop.useExternal') === 'true')
export const sendNative = (message: string) => webview()?.postMessage(message)
export const desktopWindowChanging = ref(false)
let windowTimeout: ReturnType<typeof setTimeout> | undefined
export function toggleDesktopFullscreen() {
  if (desktopWindowChanging.value) return
  desktopWindowChanging.value = true
  sendNative(desktopFullscreen.value ? 'window:normal' : 'window:full')
  windowTimeout = setTimeout(() => {
    desktopWindowChanging.value = false
    sendNative('window:state')
  }, 3000)
}
export function setExternal(value: boolean) {
  useExternal.value = value
  localStorage.setItem('ab.desktop.useExternal', String(value))
}
webview()?.addEventListener('message', async (event: MessageEvent) => {
  const result = event.data
  if (result?.type === 'windowState' && typeof result.fullscreen === 'boolean') {
    clearTimeout(windowTimeout)
    desktopWindowChanging.value = false
    desktopFullscreen.value = result.fullscreen
    localStorage.setItem('ab.desktop.fullscreen', String(result.fullscreen))
  }
  if (result?.type === 'playerSelected') {
    try {
      await desktop('player/path', { path: result.path })
      externalPlayer.value = result.path
      localStorage.setItem('ab.desktop.external', result.path)
    } catch (e) { window.alert(String(e)) }
  }
})
sendNative('window:state')
