import { ref } from 'vue'
import { desktop } from '@/desktop/bridge'

const webview = () => (window as any).chrome?.webview
export const nativeDesktop = Boolean(webview())
export const desktopFullscreen = ref(localStorage.getItem('ab.desktop.fullscreen') !== 'false')
export const externalPlayer = ref(localStorage.getItem('ab.desktop.external') || '')
export const useExternal = ref(localStorage.getItem('ab.desktop.useExternal') === 'true')
export const sendNative = (message: string) => webview()?.postMessage(message)
export function toggleDesktopFullscreen() {
  desktopFullscreen.value = !desktopFullscreen.value
  localStorage.setItem('ab.desktop.fullscreen', String(desktopFullscreen.value))
  sendNative(desktopFullscreen.value ? 'window:full' : 'window:normal')
}
export function setExternal(value: boolean) {
  useExternal.value = value
  localStorage.setItem('ab.desktop.useExternal', String(value))
}
webview()?.addEventListener('message', async (event: MessageEvent) => {
  const result = event.data
  if (result?.type === 'windowState' && typeof result.fullscreen === 'boolean') {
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
