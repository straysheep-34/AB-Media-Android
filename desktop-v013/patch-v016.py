from pathlib import Path
root=Path(__file__).resolve().parent.parent
src=root/'master/115master-2.8.17/apps/monkey/src'
def patch(path, pairs):
    p=src/path
    s=p.read_text(encoding='utf8')
    for old,new in pairs:
        assert old in s, (path,old)
        s=s.replace(old,new)
    p.write_text(s,encoding='utf8')

# Do not leave a hidden native modal drawer mounted when crossing the CSS breakpoint.
patch('components/Sider/Sider.tsx',[
    ("import { defineComponent } from 'vue'", "import { defineComponent } from 'vue'\nimport { useMediaQuery } from '@vueuse/core'"),
    ('    return () => (\n      <>\n        <DesktopSider>', "    const wide = useMediaQuery('(min-width: 64rem)')\n    return () => wide.value ? (\n        <DesktopSider>"),
    ('        </DesktopSider>\n        <MobileSider>', '        </DesktopSider>\n    ) : (\n        <MobileSider>'),
    ('        </MobileSider>\n      </>', '        </MobileSider>'),
])
for name in ['DesktopSider','MobileSider']:
    p=src/f'components/Sider/{name}.tsx'
    s=p.read_text(encoding='utf8')
    # On mobile the drawer must actually close before issuing the resize.
    if 'toggleDesktopFullscreen' not in s:
        continue
    patch(f'components/Sider/{name}.tsx',[
        ('desktopFullscreen, sendNative, toggleDesktopFullscreen', 'desktopFullscreen, desktopWindowChanging, sendNative, toggleDesktopFullscreen'),
        ('onClick={toggleDesktopFullscreen}', 'disabled={desktopWindowChanging.value} onClick='+('{async () => { await prepare(); toggleDesktopFullscreen() }}' if name=='MobileSider' else '{toggleDesktopFullscreen}')),
    ])
patch('pages/library/detail.vue',[
    ('flex w-full min-w-0 flex-col gap-6 xl:flex-row xl:items-stretch xl:gap-8','flex w-full min-w-0 flex-col items-center gap-6'),
    ('aspect-[2/3] w-full max-w-[250px] self-center xl:h-[400px] xl:w-auto xl:self-start','aspect-[2/3] w-full max-w-[300px] self-center'),
    ('aspect-[3/2] w-full max-w-[520px] self-center xl:h-[320px] xl:w-auto xl:self-start','aspect-[3/2] w-full max-w-[520px] self-center'),
])
