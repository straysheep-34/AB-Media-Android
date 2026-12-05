import { defineComponent, ref } from 'vue'
import { SCRAPE_SOURCES, readSourceSettings, saveSourceSettings } from '@/utils/jav/sourceSettings'
import { desktop } from '@/desktop/bridge'

export default defineComponent({
  name:'ScrapeSources',
  setup() {
    const old=readSourceSettings()
    const rows=ref(Object.fromEntries(SCRAPE_SOURCES.map(s=>[s.id,{enabled:old[s.id]?.enabled!==false,url:old[s.id]?.url||s.url}])))
    const status=ref(''),busy=ref(false),tests=ref<Record<string,string>>({})
    async function save() {
      busy.value=true;status.value=''
      try { await saveSourceSettings(rows.value);status.value='已保存，下次刮削立即生效' } catch(e) { status.value=String(e) } finally {busy.value=false}
    }
    async function test(id:string) {
      tests.value[id]='测试中…';try {await saveSourceSettings(rows.value);const res=await desktop('metadata/test',{id});tests.value[id]=`HTTP ${res.status} · ${res.ms}ms`}catch(e){tests.value[id]=String(e)}
    }
    return ()=><div class="flex min-w-0 flex-col gap-3">
      <p class="text-xs text-base-content/65">关闭不可用来源可减少等待。网址仅填写 HTTPS 域名，保留原站点的资料查询结构；连接测试不代表页面解析成功。</p>
      {SCRAPE_SOURCES.map(s=><div class="pref-surface-2 flex min-w-0 flex-col gap-2 rounded-xl border p-3" key={s.id}>
        <label class="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" class="checkbox checkbox-sm" checked={rows.value[s.id].enabled} onChange={e=>rows.value[s.id].enabled=(e.target as HTMLInputElement).checked}/>{s.id}<span class="text-xs font-normal text-base-content/50">{s.note}</span></label>
        <input class="input input-sm w-full min-w-0 text-xs" type="url" value={rows.value[s.id].url} onInput={e=>rows.value[s.id].url=(e.target as HTMLInputElement).value} placeholder={s.url}/>
        <div class="flex flex-wrap items-center gap-2 text-xs"><button class="btn btn-xs btn-ghost" onClick={()=>rows.value[s.id].url=s.url}>恢复默认</button><button class="btn btn-xs btn-ghost" onClick={()=>void test(s.id)}>连接测试</button><span class="min-w-0 break-all text-base-content/65">{tests.value[s.id]}</span></div>
      </div>)}
      <button class="btn btn-primary btn-sm w-full" disabled={busy.value} onClick={()=>void save()}>保存刮削源设置</button><span class="text-xs break-words">{status.value}</span>
    </div>
  },
})
