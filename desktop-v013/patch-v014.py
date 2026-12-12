from pathlib import Path
import shutil

here=Path(__file__).resolve().parent
src=here.parent/'master/115master-2.8.17/apps/monkey/src'
for name in ['desktop-controls.ts','DesktopPlayback.vue']:
    shutil.copyfile(here/name, src/'desktop'/name)
def update(file,fn):
    p=src/file
    p.write_text(fn(p.read_text(encoding='utf8')),encoding='utf8')
def replace_once(s,old,new):
    assert s.count(old)==1, old
    return s.replace(old,new,1)

def application(s):
    s=replace_once(s,"import { RouterView, useRoute } from 'vue-router'","import { RouterView, useRoute } from 'vue-router'\nimport DesktopPlayback from '@/desktop/DesktopPlayback.vue'")
    return replace_once(s,'<PreferencesDialog />','<PreferencesDialog />\n              <DesktopPlayback />')
update('app/app.tsx',application)

def sider(s):
    s=replace_once(s,"import SiderMenuButton from './SiderMenuButton'","import SiderMenuButton from './SiderMenuButton'\nimport { desktopFullscreen, sendNative, toggleDesktopFullscreen } from '@/desktop/desktop-controls'")
    marker='<div class="flex items-center justify-between">'
    buttons='''<Button variant="ghost" title="退出 AB Media" class="hover:bg-base-content/5 text-base-content/75 hover:text-base-content justify-start gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition-colors" onClick={() => sendNative('exit')}>
            <Icon class="text-lg" name={I.LOGOUT} /><span>退出</span>
          </Button>
          <Button variant="ghost" title={desktopFullscreen.value ? '切换窗口模式' : '切换全屏模式'} class="hover:bg-base-content/5 text-base-content/75 hover:text-base-content justify-start gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition-colors" onClick={toggleDesktopFullscreen}>
            <Icon class="text-lg" name={desktopFullscreen.value ? I.FULLSCREEN_EXIT : I.FULLSCREEN} /><span>{desktopFullscreen.value ? '窗口模式' : '全屏模式'}</span>
          </Button>
          '''
    return replace_once(s,marker,buttons+marker)
update('components/Sider/DesktopSider.tsx',sider)
update('components/Sider/MobileSider.tsx',sider)
def preferences(s):
    s=replace_once(s,"import ScrapeSources from './ScrapeSources'","import ScrapeSources from './ScrapeSources'\nimport { externalPlayer, useExternal, setExternal, sendNative } from '@/desktop/desktop-controls'")
    # Remove obsolete window/new-tab mode and the separate cinema category.
    start=s.index('              <label\n',s.index('<Card title="功能增强"'))
    end=s.index('              <SettingToggle',start)
    s=s[:start]+s[end:]
    marker='<Card title="功能增强"'
    card='''<Card title="播放器" hint="默认使用内置 XPlayer，选择后立即生效" icon={I.PLAY}>
            <SettingToggle icon={I.WINDOW} label="使用外部播放器" description="开启后使用选择的本地播放器" modelValue={useExternal.value} onUpdate:modelValue={setExternal} />
            {useExternal.value && <div class="flex flex-col gap-2"><span class="pref-text-muted truncate text-xs" title={externalPlayer.value}>{externalPlayer.value || '尚未选择播放器'}</span><button type="button" class="btn btn-sm btn-ghost justify-start" onClick={() => sendNative('player:select')}>选择外部播放器</button></div>}
            <button type="button" class="btn btn-sm btn-ghost justify-start" onClick={() => sendNative('mpv:select')}>选择 MPV 解码库（截图及备用解码）</button>
          </Card>
          '''
    s=replace_once(s,marker,card+marker)
    start=s.index('              {/* 启用院线影视栏目开关 */}')
    end=s.index('            </div>\n          </Card>',start)
    s=s[:start]+s[end:]
    return s
update('components/Preferences/PreferencesContent.tsx',preferences)
def boot(s):
    return replace_once(s,'userSettings.value.enableFilelistPreview = false','userSettings.value.enableFilelistPreview = false\n  userSettings.value.enableCinemaLibrary = false')
update('desktop/main.ts',boot)
def sources(s):
    return replace_once(s,"    if (source.type === 'hls') {","    if ((source as VideoSource & { desktopSoftware?: boolean }).desktopSoftware) return PlayerCoreType.AvPlayer\n    if (source.type === 'hls') {")
update('components/XPlayer/hooks/useSources.ts',sources)
